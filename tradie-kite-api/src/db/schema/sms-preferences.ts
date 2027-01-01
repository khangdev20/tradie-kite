import { index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { organisations } from './teams'

// This record belongs to a number in an organisation, independently of customer/profile deletion.
export const smsPreferences = pgTable('org_sms_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  phoneHash: text('phone_hash').notNull(),
  keyVersion: text('key_version').notNull(),
  stoppedAt: timestamp('stopped_at', { withTimezone: true }),
  stopSource: text('stop_source'),
  consentAt: timestamp('consent_at', { withTimezone: true }),
  consentSource: text('consent_source'),
  consentPurpose: text('consent_purpose'),
  consentVersion: text('consent_version'),
  reservedAt: timestamp('reserved_at', { withTimezone: true }),
  uncertainId: uuid('uncertain_id'),
}, t => [
  unique('sms_org_phone').on(t.orgId, t.phoneHash),
  index('sms_org_key_version').on(t.orgId, t.keyVersion),
])
