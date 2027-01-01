import { sql } from 'drizzle-orm'
import { boolean, check, date, foreignKey, index, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { customers } from './customers'
import { jobs } from './jobs'
import { jobTypes } from './job-types'
import { profiles } from './profiles'
import { organisations } from './teams'

export const jobTimeKind = pgEnum('job_time_kind', ['driving', 'on_site'])
export const jobMediaKind = pgEnum('job_media_kind', ['before', 'after', 'receipt'])

export const jobTimeEntries = pgTable('job_time_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  jobId: uuid('job_id').notNull(),
  profileId: uuid('profile_id').notNull(),
  kind: jobTimeKind('kind').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('job_time_entries_org_id_id_key').on(t.orgId, t.id),
  index('job_time_entries_org_id_job_id_started_at_idx').on(t.orgId, t.jobId, t.startedAt),
  foreignKey({ name: 'job_time_entries_job_fk', columns: [t.orgId, t.jobId], foreignColumns: [jobs.orgId, jobs.id] }),
  foreignKey({ name: 'job_time_entries_profile_fk', columns: [t.orgId, t.profileId], foreignColumns: [profiles.orgId, profiles.id] }),
  check('job_time_entries_ended_at_check', sql`${t.endedAt} >= ${t.startedAt}`),
])

export const jobCompletionProofs = pgTable('job_completion_proofs', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  jobId: uuid('job_id').notNull(),
  recordedByProfileId: uuid('recorded_by_profile_id').notNull(),
  summary: text('summary'),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('job_completion_proofs_job_key').on(t.orgId, t.jobId),
  unique('job_completion_proofs_media_key').on(t.orgId, t.jobId, t.id),
  foreignKey({
    name: 'job_completion_proofs_job_fk',
    columns: [t.orgId, t.jobId],
    foreignColumns: [jobs.orgId, jobs.id],
  }).onDelete('cascade'),
  foreignKey({
    name: 'job_completion_proofs_profile_fk',
    columns: [t.orgId, t.recordedByProfileId],
    foreignColumns: [profiles.orgId, profiles.id],
  }),
  check('job_completion_proofs_summary_check', sql`char_length(${t.summary}) <= 2000 AND btrim(${t.summary}) <> ''`),
]).enableRLS()

export const jobMedia = pgTable('job_media', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  jobId: uuid('job_id').notNull(),
  completionProofId: uuid('completion_proof_id'),
  fileKey: text('file_key').notNull(),
  kind: jobMediaKind('kind').notNull(),
  showOnSite: boolean('show_on_site').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('job_media_org_id_id_key').on(t.orgId, t.id),
  index('job_media_org_id_job_id_idx').on(t.orgId, t.jobId),
  foreignKey({ name: 'job_media_job_fk', columns: [t.orgId, t.jobId], foreignColumns: [jobs.orgId, jobs.id] }).onDelete('cascade'),
  foreignKey({
    name: 'job_media_completion_proof_fk',
    columns: [t.orgId, t.jobId, t.completionProofId],
    foreignColumns: [jobCompletionProofs.orgId, jobCompletionProofs.jobId, jobCompletionProofs.id],
  }).onDelete('cascade'),
  uniqueIndex('job_media_completion_file_key').on(t.completionProofId, t.fileKey)
    .where(sql`${t.completionProofId} IS NOT NULL`),
  check('job_media_completion_private', sql`${t.completionProofId} IS NULL OR
    (NOT ${t.showOnSite} AND ${t.kind} IN ('before', 'after'))`),
]).enableRLS()

export const serviceReminders = pgTable('service_reminders', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  customerId: uuid('customer_id').notNull(),
  jobTypeId: uuid('job_type_id'),
  quiet: boolean('quiet').default(false).notNull(),
  sourceJobId: uuid('source_job_id'),
  pendingAt: timestamp('pending_at', { withTimezone: true }),
  dueOn: date('due_on').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  bookedJobId: uuid('booked_job_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('service_reminders_source_key').on(t.orgId, t.sourceJobId),
  uniqueIndex('service_reminders_quiet_cycle').on(t.orgId, t.customerId, t.dueOn).where(sql`${t.quiet}`),
  check('service_reminders_source_check', sql`${t.jobTypeId} is not null or ${t.sourceJobId} is not null or ${t.quiet}`),
  foreignKey({ name: 'service_reminders_source_fk', columns: [t.orgId, t.sourceJobId], foreignColumns: [jobs.orgId, jobs.id] }),
  unique('service_reminders_org_id_id_key').on(t.orgId, t.id),
  index('service_reminders_org_id_due_on_idx').on(t.orgId, t.dueOn),
  foreignKey({ name: 'service_reminders_customer_fk', columns: [t.orgId, t.customerId], foreignColumns: [customers.orgId, customers.id] }),
  foreignKey({ name: 'service_reminders_job_type_fk', columns: [t.orgId, t.jobTypeId], foreignColumns: [jobTypes.orgId, jobTypes.id] }),
  foreignKey({ name: 'service_reminders_booked_job_fk', columns: [t.orgId, t.bookedJobId], foreignColumns: [jobs.orgId, jobs.id] }),
])
