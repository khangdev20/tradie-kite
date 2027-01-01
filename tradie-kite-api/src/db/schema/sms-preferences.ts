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
  // A separate opt-in for quote reminders. STOP still applies to the whole number.
  quoteConsentAt: timestamp('quote_consent_at', { withTimezone: true }),
  quoteConsentSource: text('quote_consent_source'),
  quoteConsentVersion: text('quote_consent_version'),
  scheduleConsentAt: timestamp('schedule_consent_at', { withTimezone: true }),
  scheduleConsentSource: text('schedule_consent_source'),
  scheduleConsentVersion: text('schedule_consent_version'),
  serviceConsentAt: timestamp('service_consent_at', { withTimezone: true }),
  serviceConsentSource: text('service_consent_source'),
  serviceConsentVersion: text('service_consent_version'),
  lastServiceSmsAt: timestamp('last_service_sms_at', { withTimezone: true }),
  reviewConsentAt: timestamp('review_consent_at', { withTimezone: true }),
  reviewConsentSource: text('review_consent_source'),
  reviewConsentVersion: text('review_consent_version'),
  reservedAt: timestamp('reserved_at', { withTimezone: true }),
  uncertainId: uuid('uncertain_id'),
}, t => [
  unique('sms_org_phone').on(t.orgId, t.phoneHash),
  index('sms_org_key_version').on(t.orgId, t.keyVersion),
])
