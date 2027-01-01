import { and, eq, isNotNull, sql } from 'drizzle-orm'
import {
  priceBookItemSchema, priceBookPageSchema, priceBookSavedSchema, priceBookTotal,
  type PriceBookItem, type PriceBookQuery, type PriceBookUpdate,
} from '@tradiemate/contracts'
import { db } from '../config/db'
import { partsLibraryItems as parts } from '../db/schema/parts'
import { AppError } from '../utils/errors'
import { InternalAuditService, InternalIdempotency } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { panelWriteIntent, requirePanelActor, type PanelWriteContext } from './panel-create.service'

function activePrices(orgId: string) {
  // Legacy unpriced parts are not free items. Global parts are never tenant data.
  return and(eq(parts.orgId, orgId), eq(parts.isActive, true), isNotNull(parts.defaultPriceCents))
}

function entry(row: typeof parts.$inferSelect) {
  const item = priceBookItemSchema.parse({
    name: row.name, itemKind: row.itemKind, gstIncluded: row.gstIncluded,
    ...(row.itemKind === 'KIT' ? { kitLines: row.kitLines } : { unitPriceCents: row.defaultPriceCents }),
  })
  // Compare only the editable, normalised fields, including all kit components.
  return { id: row.id, item, revision: InternalIdempotency.hashRequest(item) }
}

export function listPriceBook(org: ResolvedOrg, profileId: string, { q, limit, cursor }: PriceBookQuery) {
  return db.transaction(async tx => {
    const actor = await requirePanelActor(tx, org, profileId)
    const rows = await tx.select().from(parts).where(and(
      activePrices(org.orgId),
      cursor ? sql`(${parts.name}, ${parts.id}) > (
        select name, id from parts_library_items where org_id = ${org.orgId} and id = ${cursor}
      )` : undefined,
      q ? sql`(strpos(lower(${parts.name}), lower(${q})) > 0 or exists (
        select 1 from jsonb_array_elements(${parts.kitLines}) component
        where strpos(lower(component->>'description'), lower(${q})) > 0
      ))` : undefined,
    )).orderBy(parts.name, parts.id).limit(limit + 1)
    return priceBookPageSchema.parse({
      gstRegistered: actor.gstRegistered === true,
      items: rows.slice(0, limit).map(entry), nextCursor: rows.length > limit ? rows[limit - 1].id : null,
    })
  })
}

type Change =
  | { action: 'price_book.created'; item: PriceBookItem }
  | ({ action: 'price_book.updated'; id: string } & PriceBookUpdate)
  | { action: 'price_book.archived'; id: string; revision: string }

function values(item: PriceBookItem) {
  return {
    name: item.name, itemKind: item.itemKind, gstIncluded: item.gstIncluded,
    defaultPriceCents: priceBookTotal(item), kitLines: item.itemKind === 'KIT' ? item.kitLines : null,
  }
}

export function changePriceBook(org: ResolvedOrg, ctx: PanelWriteContext, change: Change) {
  const { orgId } = org
  const { profileId, requestId } = ctx
  const intent = panelWriteIntent(orgId, ctx, change.action, change)
  return db.transaction(async tx => {
    const actor = await requirePanelActor(tx, org, profileId)
    const saved = await intent.claim(tx)
    if (saved) return priceBookSavedSchema.parse(saved.response)
    let id: string
    if (change.action === 'price_book.created') {
      const [created] = await tx.insert(parts).values({
        orgId, tradeType: actor.tradeType, ...values(change.item),
      }).returning({ id: parts.id })
      id = created.id
    } else {
      id = change.id
      const match = and(activePrices(orgId), eq(parts.id, id))
      const [current] = await tx.select().from(parts).where(match).for('update')
      if (!current) throw new AppError('Price Book item not found.', 404, 'PRICE_BOOK_NOT_FOUND')
      if (entry(current).revision !== change.revision) {
        throw new AppError('This item changed. Reopen it to see the latest price.', 409, 'PRICE_BOOK_CHANGED')
      }
      await tx.update(parts).set(change.action === 'price_book.archived'
        ? { isActive: false } : values(change.item)).where(match)
    }
    await InternalAuditService.write({
      orgId, accountId: actor.accountId, requestId, profileId, entity: 'price_book', entityId: id, action: change.action,
    }, tx)
    await intent.complete(tx, { id })
    return { id }
  })
}
