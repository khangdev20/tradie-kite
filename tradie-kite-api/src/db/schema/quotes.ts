import { sql } from 'drizzle-orm'
import { boolean, check, date, foreignKey, index, integer, jsonb, numeric, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { customers } from './customers'
import { jobs } from './jobs'
import { invoiceItemKind, invoices } from './invoices'
import { profiles } from './profiles'
import { organisations } from './teams'

export const quoteStatus = pgEnum('quote_status', ['draft', 'sent', 'accepted', 'declined', 'expired'])
export const quoteEventKind = pgEnum('quote_event_kind', ['sent', 'opened', 'accepted', 'declined', 'expired'])

export const quotes = pgTable('quotes', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  customerId: uuid('customer_id').notNull(),
  jobId: uuid('job_id'),
  enquiryId: uuid('enquiry_id'),
  // Private intake context until either path creates the job. Never part of quoteFields.
  enquiryJob: jsonb('enquiry_job').$type<{
    source: 'PHONE_CALL' | 'PANEL' | 'WEBSITE'
    address: string | null
    suburb: string | null
  }>(),
  invoiceId: uuid('invoice_id'),
  status: quoteStatus('status').default('draft').notNull(),
  // NULL for fixed quotes. Freeze GST for the lifetime of an offered choice.
  optionGstRegistered: boolean('option_gst_registered'),
  totalCents: integer('total_cents').notNull(),
  gstCents: integer('gst_cents').notNull(),
  currency: text('currency').default('AUD').notNull(),
  validUntil: date('valid_until'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  depositCents: integer('deposit_cents').default(0).notNull(),
  depositPercentBps: integer('deposit_percent_bps'),
  autoNudgeEnabled: boolean('auto_nudge_enabled').default(false).notNull(),
  autoNudgeProfileId: uuid('auto_nudge_profile_id'),
  nudgeCount: integer('nudge_count').default(0).notNull(),
  lastNudgedAt: timestamp('last_nudged_at', { withTimezone: true }),
  nudgePending: uuid('nudge_pending'),
  linkToken: text('link_token'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  check('quotes_deposit_check', sql`${t.depositCents} between 0 and ${t.totalCents} and
    (${t.depositPercentBps} is null or ${t.depositPercentBps} between 1 and 10000)`),
  check('quotes_auto_nudge_check', sql`not ${t.autoNudgeEnabled} or ${t.autoNudgeProfileId} is not null`),
  foreignKey({ name: 'quotes_auto_nudge_profile_fk', columns: [t.orgId, t.autoNudgeProfileId], foreignColumns: [profiles.orgId, profiles.id] }),
  unique('quotes_org_enquiry_key').on(t.orgId, t.enquiryId),
  unique('quotes_org_id_id_key').on(t.orgId, t.id),
  unique('quotes_link_token_key').on(t.linkToken),
  index('quotes_org_id_status_created_at_idx').on(t.orgId, t.status, t.createdAt.desc()),
  foreignKey({ name: 'quotes_customer_fk', columns: [t.orgId, t.customerId], foreignColumns: [customers.orgId, customers.id] }),
  foreignKey({ name: 'quotes_job_fk', columns: [t.orgId, t.jobId], foreignColumns: [jobs.orgId, jobs.id] }),
  foreignKey({ name: 'quotes_invoice_fk', columns: [t.orgId, t.invoiceId], foreignColumns: [invoices.orgId, invoices.id] }),
  index('quotes_waiting_reminder').on(t.orgId, t.sentAt, t.id)
    .where(sql`${t.status} = 'sent' and ${t.sentAt} is not null and ${t.nudgeCount} < 2`),
  check('quotes_nudge_count_check', sql`${t.nudgeCount} between 0 and 2`),
  check('quotes_total_cents_check', sql`${t.totalCents} >= 0`),
  check('quotes_gst_cents_check', sql`${t.gstCents} between 0 and ${t.totalCents}`),
])

export const quoteItems = pgTable('quote_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  quoteId: uuid('quote_id').notNull(),
  description: text('description').notNull(),
  qty: numeric('qty', { precision: 10, scale: 3 }).notNull(),
  unit: text('unit').default('item').notNull(),
  kind: invoiceItemKind('kind').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
  gstCents: integer('gst_cents').notNull(),
  isOptional: boolean('is_optional').notNull().default(false),
  isSelected: boolean('is_selected').notNull().default(true),
  optionGroup: text('option_group', { enum: ['good', 'better', 'best'] }),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('quote_items_org_id_id_key').on(t.orgId, t.id),
  index('quote_items_org_id_quote_id_sort_order_idx').on(t.orgId, t.quoteId, t.sortOrder),
  foreignKey({
    name: 'quote_items_quote_fk',
    columns: [t.orgId, t.quoteId],
    foreignColumns: [quotes.orgId, quotes.id],
  }).onDelete('cascade'),
  check('quote_items_option_check', sql`${t.optionGroup} is null or (not ${t.isOptional} and ${t.optionGroup} in ('good','better','best'))`),
  check('quote_items_qty_check', sql`${t.qty} > 0`),
  check('quote_items_unit_price_cents_check', sql`${t.unitPriceCents} >= 0`),
  check('quote_items_gst_cents_check', sql`${t.gstCents} between 0 and ${t.lineTotalCents}`),
])

export const quoteEvents = pgTable('quote_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  quoteId: uuid('quote_id').notNull(),
  kind: quoteEventKind('kind').notNull(),
  at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
  reason: text('reason'),
}, (t) => [
  unique('quote_events_org_id_id_key').on(t.orgId, t.id),
  index('quote_events_org_id_quote_id_at_idx').on(t.orgId, t.quoteId, t.at),
  foreignKey({
    name: 'quote_events_quote_fk',
    columns: [t.orgId, t.quoteId],
    foreignColumns: [quotes.orgId, quotes.id],
  }).onDelete('cascade'),
])
