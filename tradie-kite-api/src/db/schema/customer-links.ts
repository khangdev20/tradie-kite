import { sql } from 'drizzle-orm'
import { pgTable, text, timestamp, uuid, uniqueIndex, index, foreignKey, check } from 'drizzle-orm/pg-core'
import { profiles } from './profiles'
import { jobs } from './jobs'
import { invoices } from './invoices'
import { quotes } from './quotes'
import { organisations } from './teams'

export const customerLinkTokens = pgTable('customer_link_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  profileId: uuid('profile_id'),
  targetId: uuid('target_id'),
  invoiceId: uuid('invoice_id'),
  quoteId: uuid('quote_id'),
  purpose: text('purpose', { enum: ['track', 'review', 'quote', 'pay', 'compliance'] }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
}, table => [
  foreignKey({ name: 'customer_links_org_job_fk', columns: [table.orgId, table.targetId],
    foreignColumns: [jobs.orgId, jobs.id] }).onDelete('cascade'),
  foreignKey({ name: 'customer_links_org_quote_fk', columns: [table.orgId, table.quoteId],
    foreignColumns: [quotes.orgId, quotes.id] }).onDelete('cascade'),
  foreignKey({ name: 'customer_links_org_invoice_fk', columns: [table.orgId, table.invoiceId],
    foreignColumns: [invoices.orgId, invoices.id] }).onDelete('cascade'),
  foreignKey({ name: 'customer_links_org_profile_fk', columns: [table.orgId, table.profileId],
    foreignColumns: [profiles.orgId, profiles.id] }).onDelete('cascade'),
  uniqueIndex('customer_links_compliance').on(table.orgId, table.profileId)
    .where(sql`${table.profileId} IS NOT NULL AND ${table.revokedAt} IS NULL`),
  check('customer_link_tokens_purpose_check', sql`num_nonnulls(${table.targetId},${table.quoteId},${table.invoiceId},${table.profileId}) = 1 AND
    ((${table.purpose} IN ('track','review') AND ${table.targetId} IS NOT NULL)
    OR (${table.purpose} = 'compliance' AND ${table.profileId} IS NOT NULL)
    OR (${table.purpose} = 'quote' AND ${table.quoteId} IS NOT NULL)
    OR (${table.purpose} = 'pay' AND ${table.invoiceId} IS NOT NULL))`),
  index('customer_links_quote').on(table.orgId, table.quoteId).where(sql`${table.quoteId} IS NOT NULL AND ${table.revokedAt} IS NULL`),
  index('customer_links_invoice').on(table.orgId, table.invoiceId).where(sql`${table.invoiceId} IS NOT NULL AND ${table.revokedAt} IS NULL`),
  check('customer_link_tokens_token_hash_check', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
  index('customer_links_target').on(table.orgId, table.targetId, table.purpose).where(sql`${table.revokedAt} IS NULL`),
]).enableRLS()
