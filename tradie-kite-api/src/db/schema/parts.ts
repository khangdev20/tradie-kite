import {
  pgTable, uuid, text, integer,
  boolean, check, jsonb, index, unique, foreignKey,
} from 'drizzle-orm/pg-core'
import type { KitLine } from '@tradiemate/contracts'
import { sql } from 'drizzle-orm'
import { tradeTypeEnum } from './enums'
import { organisations } from './teams'

export const partsLibraryItems = pgTable('parts_library_items', {
  id:               uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  tradeType:        tradeTypeEnum('trade_type').notNull(),
  name:             text('name').notNull(),
  description:      text('description'),
  defaultPriceCents: integer('default_price_cents'),
  unit:             text('unit').default('item').notNull(),
  itemKind:         text('item_kind', { enum: ['LABOUR', 'MATERIAL', 'KIT'] }).default('MATERIAL').notNull(),
  gstIncluded:      boolean('gst_included').default(true).notNull(),
  kitLines:         jsonb('kit_lines').$type<KitLine[]>(),
  isActive:         boolean('is_active').default(true).notNull(),
  sortOrder:        integer('sort_order').default(0).notNull(),
  orgId: uuid('org_id'),
}, (table) => [
  check('parts_library_items_kind_check', sql`
    item_kind IN ('LABOUR', 'MATERIAL', 'KIT') AND
    CASE WHEN item_kind = 'KIT' THEN
      kit_lines IS NOT NULL AND jsonb_typeof(kit_lines) = 'array' AND jsonb_array_length(kit_lines) BETWEEN 2 AND 50
    ELSE kit_lines IS NULL END
  `),
  index('parts_org_active_name_idx').on(table.orgId, table.name, table.id).where(sql`${table.isActive}`),
  unique('parts_library_items_org_id_id_key').on(table.orgId, table.id),
  index('parts_library_items_org_id_trade_type_is_active_sort_order_idx').on(table.orgId, table.tradeType, table.isActive, table.sortOrder),
  foreignKey({ name: 'parts_library_items_organisations_fk', columns: [table.orgId], foreignColumns: [organisations.id] }),
  index('parts_trade_active_idx').on(table.tradeType, table.isActive),
])
