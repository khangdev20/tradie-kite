# TradieMate Business: Panel API spec (skeleton)

> **Status: DRAFT.** This is a skeleton, not an approved contract. It lists what the Panel needs from the API, what already exists, and what is open. Nothing here authorises code. New endpoints need an ADR first (`AGENTS.md` §2) and, for anything outside the approved Business scope, scope approval under [ADR-0015](../decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) §5.

- **Date:** 2026-12-02
- **Applies to:** `tradie-kite-business/api` (Fastify), `tradie-kite-business/panel` (Next.js), core internal API
- **Related:** [Business website and panel spec](2026-11-28-business-website-and-panel.md), [Auth flow spec](2026-11-30-auth-flow.md), [ADR-0006](../decisions/2026-11-28-business-website-service-architecture.md), [ADR-0009](../decisions/2026-11-29-business-init.md), [ADR-0013](../decisions/2026-11-30-auth-step-2-session-profiles.md), [ADR-0016/ADR-0017 launch sequence](../decisions/2026-12-01-launch-delivery-sequence.md)
- **Design:** `docs/design/Site*.dc.html` (30 control panel and site builder boards)

---

## 1. Purpose and non-goals

**Purpose.** Give the Panel one place to read and change everything it shows, with one error shape, one auth model and one rule for who owns which data.

**Non-goals**
- Not the mobile app API (`tradie-kite-api` routes under `/jobs`, `/invoices`, ...).
- Not the public site ingest (visitors posting enquiries or page views). Listed in §8 only so the two sides agree on tables.
- Not a schema or UI change. Missing columns are listed in §9 as gaps, not designed here.

## 2. What exists today

Verified against `tradie-kite-business/api/src` on 2026-12-02.

| Endpoint | Status | Notes |
| --- | --- | --- |
| `GET /health` | Live | Postgres + Redis check, 200 or 503. |
| `POST /events/core` | Live | HMAC-signed core webhook, queued, not a Panel call. |
| `GET /v1/me` | Live | Returns the session: `accountId, profileId, orgId, role, expiresAt`. |
| `GET /v1/sites` | Live | Org's sites. |
| `POST /v1/sites` | Live | Needs `website` plan, owner or manager. |
| `PUT /v1/sites/:id/draft` | Live | Saves a parsed `SiteDocument` v2. No revision check yet (see §9). |
| `PUT /v1/sites/:id/template` | Live | Switches template, keeps content. |
| `POST /v1/sites/:id/publish` | Live | Returns `202 { versionId, number, status: "queued" }`. |
| `GET /v1/templates` | Live | Live templates with `owned`. |

Everything else the boards show is **not in the API yet**. The Panel pages under `panel/src/app/dashboard/*` use sample data from `_data/*.ts`.

## 3. Conventions

These already hold in code unless marked *(proposed)*.

**Base and versioning.** All Panel routes live under `/v1/`. Responses carry `Cache-Control: no-store`.

**Auth.** Cookie (Better Auth) from the Panel, or `Authorization: Bearer` from the app. The session comes from core's `POST /internal/sessions/resolve`. Today only `owner` and `manager` pass; `tradie` gets `FORBIDDEN_ROLE`.

**Writes.**
- Cookie writes must come from the configured panel origin, otherwise `FORBIDDEN_ORIGIN`.
- Every write sends `X-Expected-Profile-Id`. A mismatch returns `PROFILE_CHANGED` (409) so a profile switch in another tab cannot change the wrong business.
- Writes force a fresh session check with core.
- CORS allows only `GET, POST, PUT, OPTIONS`. `PATCH` and `DELETE` need adding before use *(proposed)*.

**Error body.** `{ error: string, code: string, details?: unknown }`, same as core.

| Code | HTTP | Existing |
| --- | --- | --- |
| `UNAUTHORIZED` | 401 | Yes |
| `FORBIDDEN_ROLE`, `FORBIDDEN_ORIGIN`, `PLAN_REQUIRED`, `TEMPLATE_REQUIRED` | 403 | Yes |
| `NOT_FOUND` | 404 | Yes |
| `PROFILE_CHANGED` | 409 | Yes |
| `VALIDATION` | 422 | Yes |
| `INTERNAL` | 500 | Yes |
| `CORE_UNREACHABLE` | 503 | Yes |
| `CONFLICT` (stale revision, duplicate) | 409 | *Proposed* |
| `RATE_LIMITED` (with `Retry-After`) | 429 | *Proposed* |
| `NOT_ENOUGH_DATA` (insight below its minimum) | 200 with `state`, not an error | *Proposed* |

**Plan gating.** A route that needs a plan flag calls `requirePlan(orgId, flag)`. Flags in use: `website`, `template:<id>`. Panel pages for Insights and the Monday email would use a new flag (open question Q4).

**Money.** Integer cents, always a number field named `...Cents`. Every figure says whether it includes GST (`gstIncluded: boolean` or separate `gstCents`). The DB uses `bigint`; the API serialises as a JSON number (safe below 2^53) *(proposed)*.

**Dates.** ISO 8601 UTC for instants. Calendar days (`day`, `weekStart`) are `YYYY-MM-DD` in the organisation's time zone *(proposed)*.

**Lists.** Cursor pagination: `?limit=50&cursor=...`, response `{ items, nextCursor }` *(proposed; Q3)*. Filters are plain query params. Core's lists use `limit` and `offset`, so facade routes translate.

**Idempotency.** Side-effecting `POST`s (send quote nudge, export, connect domain) accept `Idempotency-Key`, stored in `idempotency_keys` (scope + key, 24 h) *(proposed; table exists)*.

**Audit.** Every write adds an `audit_log` row with `source: 'panel'`, the profile and the request id. The Settings activity log reads it.

**Privacy.** Customer fields are returned only to roles that may see them (spec "Roles and access"). Redacted enquiries (`redactedAt`) return `name: null`, `phone: null`.

## 4. Where the data lives (decision D1)

The spec says Customers, Schedule and Payments **read from core and are not copied** into the Business database ([ADR-0006](../decisions/2026-11-28-business-website-service-architecture.md)). That leaves one choice for how the browser gets core data.

| Option | How | For | Against |
| --- | --- | --- | --- |
| **A. Business API facade (recommended)** | Panel talks only to Business API. For core data, Business API calls core's internal API with the service token and the org id from the session. | One origin, one CORS rule, one error shape, one session path. Core stays private. Business can add plan checks and audit. | Core needs new `/internal/orgs/:id/...` read routes. Business adds a hop. |
| B. Panel calls core directly | Panel uses core's public routes with the user's session. | No new Business routes for core data. | Two origins, two CORS setups. Core's public routes are per-tradie (`requireAuth`), not per-org, so owners cannot see a crew's data. |

This skeleton assumes **A**. Every route is tagged **Native** (Business DB) or **Facade** (read through core) in §6. Facade routes in v1 are read-only except where marked.

## 5. Screen to resource map

One row per control panel board. "State" is what exists today.

| Board | Reads | Writes | Owner | Plan | State |
| --- | --- | --- | --- | --- | --- |
| SiteDashboard (Overview) | Money paid, owed, next 30 days, keep for BAS; today's jobs; needs-attention list; recent payments | none | Facade + Native | any | Design only |
| Enquiries | Organisation Inbox | Reply, draft quote, close, add to jobs | Native + Core links | any | Built independently of website |
| Quotes | Quotes, draft, linked job and appointment | Edit draft, create link, confirm send, select SMS reminders | Facade | any | Built |
| Customers | Customers, detail, job history and appointment | Edit notes | Facade | any | Built, CSV deferred |
| Schedule | Week by person, dated unassigned jobs, waiting jobs across weeks | Set first appointment, assign dated jobs | Facade (write) | any | Built |
| SitePayments | Owed, overdue, paid, payouts, fees, sync status | Send reminder | Facade | any | Design only |
| SiteReviews | Reviews, breakdown | Public reply, request review | Facade | any | Design only |
| SiteTraffic | Visits, actions, sources, pages, devices | none | Native | `website` | Table only |
| SiteEditor, SiteTemplates, SiteTemplateStore, SiteTemplatePreview, SiteTemplateBuy | Sites, templates, ownership | Draft, template, publish, buy | Native | `website` | **Live** (except assets, buy) |
| SiteDomain | Domain state | Connect, verify, remove, set primary | Native | `website` | Table only |
| SiteInsights (4 tabs) | Money, sources, crew, repeat work | Nudge, send repeat text | Native + Facade | Business (proposed) | Tables partly |
| SiteDigest | Last send, settings | Turn off, change day | Native | Business (proposed) | Table only |
| SiteTeam | People, roles, documents status, invites | Invite, resend, cancel, change role, remove | Facade (write) | any | Design only, **frozen** |
| SiteReports | Totals by period and person, GST for BAS | Export | Facade | any | Design only |
| SiteIntegrations | Connection status | Connect, disconnect | Facade | any | Design only |
| SiteSettings | Business details, hours, SEO, sessions, activity | Update details and SEO, sign out a session | Facade + Native | any | Design only |
| SitePlan | Plan, add-ons, card, next bill | Add or remove website | Facade (core billing) | any | Design only |
| SiteSms, SiteTrack, SitePublished | Customer-facing pages on the tradie's domain | none from the Panel | Sites service | `website` | Not Panel API |

## 6. Endpoint catalogue

`R` = owner or manager read. `W` = owner or manager write. `O` = owner only. Request and response bodies are sketched, not final.

### 6.1 Session and shell

| Method and path | Role | Status | Notes |
| --- | --- | --- | --- |
| `GET /v1/me` | R | **Live** | Enriched with `orgName`, `plan` flags summary, `profiles[]` (ADR-0037). |
| `POST /v1/me/profile` | R | **Built** | Forwards caller's cookie/bearer to core `POST /auth/profile`. |
| `GET /v1/overview` | R | **Built** | Facade + Native (website visits / booking requests). |

### 6.2 Sites, templates, assets (Native)

| Method and path | Role | Status |
| --- | --- | --- |
| `GET /v1/sites`, `POST /v1/sites` | R, W | Live |
| `GET /v1/sites/:id` | R | Live |
| `PUT /v1/sites/:id/draft` | W | Live (`If-Match` / `draftRevision`) |
| `PUT /v1/sites/:id/template` | W | Live |
| `POST /v1/sites/:id/publish` | W | Live |
| `GET /v1/sites/:id/versions` | R | Live |
| `POST /v1/sites/:id/rollback` | W | **Built** |
| `GET /v1/templates` | R | Live |
| `POST /v1/templates/:id/checkout` | O | **Built** (core `payments/start` purpose `template`) |
| `POST /v1/sites/:id/assets` | W | Live |
| `GET /v1/sites/:id/assets`, `DELETE .../assets/:assetId` | R, W | Live |

### 6.3 Domain (Native)

| Method and path | Role | Status | Notes |
| --- | --- | --- | --- |
| `GET /v1/sites/:id/domains` | R | Live | |
| `POST /v1/sites/:id/domains` | O | Live | |
| `POST /v1/sites/:id/domains/:domainId/verify` | O | Live | Plain DNS lookup (ADR-0036); not Cloudflare DNS API |
| `PUT /v1/sites/:id/domains/:domainId/primary` | O | Live | |
| `DELETE /v1/sites/:id/domains/:domainId` | O | Live | |

### 6.4 Enquiries (Native)

| Method and path | Role | Status | Notes |
| --- | --- | --- | --- |
| `GET /v1/enquiries?status=&siteId=&q=&cursor=` | R | Live | |
| `GET /v1/enquiries/:id` | R | Live | |
| `POST /v1/enquiries/:id/reply` | W | **Live** | Via core `POST /sms` (required) |
| `POST /v1/enquiries/:id/accept` | W | **Live** | Via core `POST /jobs/from-enquiry` |
| `POST /v1/enquiries/:id/quote` | W | Live | Creates or returns the Core draft linked to this enquiry |
| `POST /v1/enquiries/:id/close` | W | Live | |
| Worker rule | | Deferred | No-reply auto-close not built in this tranche |

### 6.5 Traffic (Native, read-only)

| Method and path | Role | Status | Notes |
| --- | --- | --- | --- |
| `GET /v1/traffic?siteId=&range=7d\|30d\|12m&compare=true` | R | Live | |
| `GET /v1/traffic/breakdown?by=page\|device` | R | Live | Last 90 days from `traffic_events` |

### 6.6 Customers, schedule, payments, quotes, compliance and reviews (Facade over core)

**ADR-0173 Phase 1A · TRAD-234.** An enquiry has one job within its organisation, regardless of who acts first. Creating a draft keeps the source and service location in a private, nullable quote field until the job is linked or a decision is made. Public acceptance and Inbox conversion lock the quote before resolving the original job. Only the transaction that creates a job consumes a slot and increments the customer count. A conflicting pair of historical job IDs requires manual review. The application never merges historical jobs automatically.

Inbox list and detail project the current Core `linkedJob` when present. The compatibility status `booked` means a job exists. The Panel displays **Waiting to schedule** only for an upcoming job with no time. The waiting list is independent of the displayed week and includes jobs that already have a team member. The calendar's `unassigned` list holds dated work without an active assignee.

For a first appointment send `X-Expected-Profile-Id` and `Idempotency-Key` with `profileId`, `day` (YYYY-MM-DD), `time` (HH:mm), `timezone` and `expectedVersion`. Owner and Manager can schedule an existing upcoming job. Core validates the local time, assignee and licence, then writes one version and one audit entry. A missing or ambiguous wall time returns 422. A stale version or a job already scheduled returns 409. Retrying the same intent returns the original success. The action sends no SMS.

**Rollout.** Apply Core migration `0028_enquiry_job.sql` after 0027. Deploy Core before Panel and retire old Core writers before accepting live traffic. Keep the nullable column during rollback. Verify both creation orders, retries and a competing first appointment. For any pre-existing duplicate, compare the original enquiry, accepted quote and invoice links before manual reconciliation.

#### ADR-0173 Phase 2A + 2B · Dispatch · TRAD-239

- Schedule cards include `version` and `durationMinutes` (60 when unset). The second of two consecutive jobs for a person on the same local day may include `travel` with `gapMinutes`, `minutes`, `fromSuburb` and `source`. Core uses the existing rounded-coordinate Mapbox route cache. A 450 ms budget covers the board. If directions fail, two known coordinates give a straight-line estimate at 40 km/h. No estimate is shown for an unresolved stop. Panel warns when the gap is shorter than the trip.
- Owner and Manager send `X-Expected-Profile-Id` and a distinct `Idempotency-Key` per intent. For an existing appointment, POST the same five appointment fields listed above to `/v1/jobs/:id/assignment/preview`. The response contains `review` with optional `overlap` and `sms`. No schedule change, notification or approval follows from preview alone. PUT the fields to `/v1/jobs/:id/assignment` to save. A legacy day/person request preserves local time and cannot request an SMS or override.
- The first booking and moves share a per-person lock. Overlap uses half-open intervals, including jobs spanning midnight. Both operations recheck the conflict set before writing. A collision needs a deliberate `overrideRevision` matching the current conflict. Otherwise Core returns 409 `SCHEDULE_OVERLAP` with the first conflict and count. A licence block or stale job cannot be overridden.
- The SMS option starts unchecked. To opt in, a customer texts `START SCHEDULE SMS` to the verified two-way line. Signed inbound and provider evidence must agree. STOP applies across purposes. Quote or missed-call consent does not enable schedule updates. Preview requires a future appointment and local sending hours from 08:00 to before 19:00. Review the masked mobile suffix, exact text and segment count. Only send `notifyCustomer: true` with the reviewed `smsRevision`. If the preview has changed, refresh it or save without sending.
- Core commits the appointment first, checks the saved version and consent again, and submits at most once for that intent. The response field `notification` is omitted for save-only. `submitted` means provider acceptance. `not_sent` and `unknown` leave the appointment saved. Reconcile an unknown submission before contacting the customer. No automatic retry.
- Roll out migration `0033_schedule_sms_consent.sql`, Core, then Panel. Keep verified SMS lines, preference keys, Redis, inbound callbacks and Mapbox configuration in Core. No Website Add-on dependency.

#### ADR-0173 Phase 2C + 3A · Compliance and review invitations · TRAD-240

- Compliance lists active holders for the owner. A manager can share their own profile. Members' documents require an explicit grant to that profile in the organisation. Only verified, unexpired trade licences, public liability, workers compensation and white cards appear. The summary masks numbers and omits file references and internal identifiers.
- Writes use `X-Expected-Profile-Id`, `Idempotency-Key` and the observed revision. Issue a link for 1–30 days (default 30). Replacing a link invalidates the previous QR code too. The URL and QR are available once, immediately after issue. If that response is lost, refresh and replace the link.
- The customer page reads the fragment, sending it in `X-Customer-Link` to `GET /public/compliance` or `GET /public/compliance/pdf`. Both revalidate access and credentials on every request. The single-page A4 snapshot lists up to seven credentials in expiry order with an overflow notice. Revocation cannot recall downloaded copies.
- Only owners can configure **Reviews → Manage invitations**. Use a direct HTTPS Google review or Maps place link, or leave it empty for a TradieKite review. Changing the destination or disabling invitations cancels pending requests. Historical payments are excluded.
- A new full job invoice settlement schedules an invitation 48 hours after the transition to paid. The clock uses elapsed hours, including for a backdated cash receipt. The worker sends between 08:00 inclusive and 19:00 exclusive in the business timezone. Customers opt in by texting `START REVIEW SMS` to the verified two-way number. Verify the signed callback and provider record. STOP and older opt-outs are respected. Changing the customer, phone, settings or payment, or recording a review, prevents the old invitation from being sent.
- The Business scheduler calls the authenticated Core endpoint `POST /internal/reviews/dispatch` every minute. Only the count is returned. Core reserves an invoice before submission, rechecks eligibility and sends at most once when the provider outcome is uncertain. Submitted counts provider acknowledgements, not handset deliveries. Reconcile unconfirmed claims against provider records before any manual follow-up.

**Rollout.** Apply Core migration `0034_compliance_and_review_requests.sql`. Deploy Core, customer Web and Panel with the correct HTTPS `WEB_APP_URL` and `NEXT_PUBLIC_API_URL`. Run the Business worker in `panel` mode with its database and durable Redis, Core URL and internal service token. Configure the verified line, SMS preference keys and inbound callback as in [SMS setup](../business-panel-missed-call-sms.md). Enable `SMS_REVIEW_AUTOMATION_ENABLED=true` on Core including any payment workers. The default is off. A worker heartbeat expires after 180 seconds. Wait for readiness before the owner enables invitations. Website Add-on is independent.

#### ADR-0173 Phase 3B + 3C · Repeat work and accounts receivable · TRAD-241

**Repeat work**

- Owners and managers use `/dashboard/insights/repeat`. Read `/v1/insights/repeat?view=due|quiet|history|drafts` with optional customer or service search (`q`) and one-based `page`. Each page contains up to 20 records.
- In Completed jobs, attach a named service and an interval of 1–3,650 days or remove the association. An interval shared with other jobs needs a new service name to change it. Due soon uses the latest completed or invoiced job per customer and service, with local calendar dates through the next 60 days including overdue services. An existing open job for that service suppresses another suggestion.
- Quiet customers shows up to 20 customers with positive spend, no active work and no job for at least 12 months. Core ranks by paid spend, falling back to the customer record if there are no relevant invoices. Spend and full phone numbers stay in Core.
- Review the exact selections before creating drafts or submitting reminders. Send the observed IDs and revisions, up to 20 per batch. A draft consumes a job slot, has no appointment and leaves the customer's last job date unchanged. Moving a draft to Waiting to schedule activates the same job without sending SMS.
- Customers opt in with `START SERVICE SMS` on a verified, two-way business line. The signed callback and provider record must agree. A STOP blocks new drafts and reminders. Other SMS subscriptions do not authorise service reminders. Core checks consent, sender, content, local time (08:00 inclusive to 19:00 exclusive) and the 24-hour per-mobile limit. The preview includes masked phone endings and SMS segments. An uncertain submission stays pending for reconciliation. Never blindly resend it.

**Accounts receivable**

- Managers opening Payments see only the receivables list, including from an invoice deep link. The server returns issued invoices with positive unpaid balances, the customer name, reference, due date and local overdue flag, latest reminder time and reminder availability. Filter with `overdue=true` before cursor paging.
- An invoice stays due through the end of its business-local due date across Overview, Customers, Payments and the manager view (F08). The stored overdue flag is a fallback only when the date is missing.
- Confirm `expectedOutstandingCents` before creating a payment link or sending a reminder. Recheck the current profile and balance in Core. Only the owner can access invoice details, issue invoices, share receipts or open financial summaries and reports.

**Rollout.** Apply Core migration `0035_repeat_work_and_receivables.sql` after 0034. Deploy Core before Panel. Use the existing HTTPS customer Web origin, durable Redis, SMS preference keys, signed inbound callback and verified SMS line. Validate STOP and delivery with approved test recipients before live use. Reads and writes require `X-Expected-Profile-Id`. Writes also require `Idempotency-Key`. The Website Add-on remains deferred.

#### ADR-0173 Phase 1B · Quote decisions and manual reminders · TRAD-235

- A quote is valid through its last local calendar day. List, detail and reminder eligibility use business time. An expiry counts once at midnight on the following local day, even across a month boundary. Accepted and declined quotes use their corresponding decision event. Win rate is accepted divided by accepted, declined and expired. Customer answer time requires both a confirmed send and a decision.
- Creating a private link locks the quote and preserves its expiry. The existing wire status `sent` still denotes an issued document. A null `sentAt` means **Send not confirmed**. Copying, opening or reissuing a link does not start a reminder clock. After sharing the link externally, choose **Mark as sent** and confirm. Core records its current time once. This is an operator confirmation, never a delivery receipt. The Panel keeps the earliest successful reply or confirmed quote send on the linked enquiry. A later reply preserves the quote or Job status.
- Owner and Manager writes require `X-Expected-Profile-Id` and `Idempotency-Key`. The send confirmation accepts the detail's `updatedAt` and returns `id` and `sentAt`. Retry the same intent if the Business write fails after Core succeeds.
- Summary returns at most 20 eligible quotes, oldest confirmed send first. Review the customer, mobile suffix, quote reference, job title, AUD total, GST, exact text and estimated SMS segments. No boxes are preselected. Submit `nudgeRevision` with 1–20 distinct `quoteIds`. The short reference is for display only. A changed preview requires a fresh review. An expired or decided quote is ineligible. The first reminder requires more than 72 hours since confirmation. Allow at least 72 hours between reminders and two at most per quote.
- For this manual flow the customer opts in by texting `START QUOTE SMS` to the verified two-way business number. The signed inbound webhook and provider record must agree. Store this consent separately from missed-call replies. STOP applies across profiles. One-way lines, missing consent, unreadable preferences and unverified STOP routing block reminders. Only send between 08:00 inclusive and 19:00 exclusive in business time. Use the existing SMS routing configuration, preference keys and Redis limits. No automatic reminders run in Phase 1B.
- Core checks the current actor, quote, destination, content and consent before each submission. If the provider outcome is unknown, keep `nudge_pending` until reconciled against the provider. Do not blindly resend a batch or clear the reservation. A confirmed submission increments the count and writes the audit entry in one transaction. General-purpose `/sms` rejects quote reminders.

**Rollout.** Apply Core migration `0029_quote_follow_up.sql` after 0028. It retains previous reminder counts from the audit log and leaves historical send times unconfirmed. Stop older reminder writers, deploy Core and then Panel. Older revision-only writes fail validation. Verify the signed inbound route, STOP history, numbering, consent and unknown delivery handling with test numbers before enabling a live line.

| Method and path | Role | Status | Core call |
| --- | --- | --- | --- |
| `GET /v1/customers`, `GET /v1/customers/:id` | R | **Built** | `/internal/orgs/:id/customers` |
| `PUT /v1/customers/:id/notes` | W | **Built** | `PUT .../customers/:id/notes` |
| `GET /v1/customers/export.csv` | O | **Deferred** | ADR-0036 Q8 |
| `GET /v1/schedule?from=&to=` | R | **Built** | `/schedule` with a separate `unscheduledJobs` list |
| `PATCH /v1/jobs/:id/schedule` | W | **Built** | First appointment on the existing job |
| `POST /v1/jobs/:id/assignment/preview` | W | **Built** | Check conflicts and SMS eligibility |
| `PUT /v1/jobs/:id/assignment` | W | **Built** | Save a reviewed appointment, optionally submit SMS |
| `GET /v1/payments/summary` | O | **Built** | `/payments/summary` |
| `GET /v1/payments/invoices?status=` | O | **Built** | `/payments/invoices` |
| `GET /v1/payments/payouts` | O | **Deferred** | Not in ADR-0037 phase 2/3 surface |
| `GET /v1/payments/receivables` | W | **Built** | Positive balances only |
| `POST /v1/payments/invoices/:id/remind` | W | **Built** | Confirmed open invoice balance |
| `POST /v1/payments/invoices/:id/link` | W | **Built** | Payment link, owner only for receipts |
| `GET /v1/insights/repeat`, `POST /v1/insights/repeat` | W | **Built** | Review, set cycle, draft, submit SMS or move to schedule |
| `GET /v1/quotes?state=`, `GET /v1/quotes/summary` | R | **Built** | `/quotes`, `/quotes/summary` |
| `POST /v1/quotes/:id/share` | W | **Built** | Issue a link without sending |
| `POST /v1/quotes/:id/sent` | W | **Built** | Confirm an external send |
| `POST /v1/quotes/nudge` | W | **Built** | Submit explicitly selected reminders |
| `GET /v1/compliance`, `POST /v1/compliance/:id` | W | **Built** | Active profiles and issue or revoke |
| `GET /v1/settings/review-requests`, `POST /v1/settings/review-requests` | O | **Built** | Owner controls and dispatch counts |
| `GET /v1/reviews?needsReply=&profileId=`, `GET /v1/reviews/summary` | R | **Built** | `/reviews`, `/reviews/summary` |
| `PUT /v1/reviews/:id/reply` | W | **Built** | `PUT .../reviews/:id/reply` |

### 6.7 Insights, reports, digest

| Method and path | Role | Status | Notes |
| --- | --- | --- | --- |
| `GET /v1/insights/money`, `/leads`, `/crew`, `/repeat` | O or R | **Deferred** | Phase 4; needs `insights` flag (ADR-0037) |
| `POST /v1/insights/repeat/send` | W | **Deferred** | Phase 4 |
| `GET /v1/reports?period=&from=` | O | **Built** | Rolling day windows (7/30/90/365) via core `/reports` |
| `POST /v1/reports/export` | O | **Deferred** | Not in ADR-0037 phases |
| `GET /v1/digest`, `PUT /v1/digest` | O | **Deferred** | Phase 4 |

Rules carried from the spec: every figure is labelled an estimate; GST and BAS add "not tax advice"; an insight needs its minimum data (10 jobs per type, 20 quotes) or returns `not_enough_data`; crew figures only from jobs a person started.

### 6.8 Team, integrations, settings, plan

| Method and path | Role | Status | Notes |
| --- | --- | --- | --- |
| `GET /v1/team` | O or R | **Deferred** | ADR-0015 Team freeze / ADR-0037 out of scope |
| `POST /v1/team/invites`, `POST /v1/team/invites/:id/resend`, `DELETE /v1/team/invites/:id` | O | **Deferred** | Frozen |
| `PUT /v1/team/:memberId/role`, `DELETE /v1/team/:memberId` | O | **Deferred** | Frozen |
| `GET /v1/integrations` | O | **Deferred** | |
| `POST /v1/integrations/:kind/connect`, `DELETE /v1/integrations/:kind` | O | **Deferred** | |
| `GET /v1/settings`, `PUT /v1/settings` | O | **Deferred** | |
| `GET /v1/settings/sessions`, `DELETE /v1/settings/sessions/:id` | R | **Deferred** | |
| `GET /v1/settings/activity?cursor=` | O | **Deferred** | |
| `GET /v1/plan` | O | **Deferred** | |
| `POST /v1/plan/website` | O | **Deferred** | |

## 7. Business to core: new internal routes this needs

Business API stays read-only on core except the writes marked above. Each route is `/internal/orgs/:id/...`, service bearer token, org-scoped, no per-tradie auth. Status updated 2026-12-02 after ADR-0036/0037 implementation.

| Route | Used by | Status |
| --- | --- | --- |
| `GET customers`, `GET customers/:id` | Customers, Overview | **Built** |
| `PUT customers/:id/notes` | Customers | **Built** |
| `GET schedule?from=&to=` | Schedule, Overview | **Built** (replaces bare `jobs?from=&to=` list) |
| `POST jobs/:id/assignment/preview` | Schedule | **Built** |
| `PUT jobs/:id/assignment` | Schedule | **Built** |
| `PATCH jobs/:id/schedule` | Waiting to schedule | **Built** |
| `POST enquiries/jobs` | Inbox | **Built** · scoped lookup for up to 100 enquiry IDs per call |
| `GET payments/summary`, `GET payments/invoices` | Payments, Overview, Reports | **Built** |
| `GET payouts` | Payments | **Deferred** |
| `GET quotes`, `GET quotes/summary`, `POST quotes/:id/sent`, `POST quotes/nudge` | Quotes | **Built** |
| `GET compliance`, `POST compliance/:id` | Compliance profile | **Built** |
| `GET settings/review-requests`, `POST settings/review-requests` | Review invitations | **Built** |
| `GET reviews`, `GET reviews/summary`, `PUT reviews/:id/reply` | Reviews | **Built** |
| `GET reports` | Reports | **Built** |
| `GET overview` | Home | **Built** |
| `GET members`, `documents/status` | Team, Schedule | **Deferred** (Team freeze); assignment uses document check inline |
| `POST jobs/from-enquiry` | Enquiries accept | **Built** |
| `POST payments/start` | Template buy, plan | **Built** |
| `POST sms` | Enquiry reply and invoice SMS | **Built** |
| `POST payments/invoices/:id/remind` | Payments | **Built** |
| `GET /internal/accounts/:accountId/panel-context` | `/v1/me` enrichment | **Built** |

Events already defined in `packages/contracts`: `entitlements.changed`, `document.checked`, `document.expired`, `member.added`, `member.removed`, `review.added`, `account.deleted`. Business to core: `domain.activated`, `domain.removed` (spec).

## 8. Public ingest (not the Panel, but shares tables)

| Route | Writes | Notes |
| --- | --- | --- |
| `POST /public/enquiries` | `enquiries` | From published sites; origin must match a site's hostname; rate limited per visitor hash; no raw IP stored |
| `POST /public/track` | `traffic_events` | Cookie-less script, bot filtering by user agent and rate |

Neither exists yet. Build them with Enquiries and Traffic so the Panel never shows an empty table in production.

## 9. Gaps found against the schema

1. **Enquiry kind and photos.** The board shows "Booking request" vs "Quote request" and a photo count. `enquiries` has neither a kind column nor a link to `site_assets`.
2. **Draft concurrency.** `sites.draftRevision` exists but `PUT .../draft` does not read or increment it, so two tabs overwrite each other.
3. **Build status.** `siteBuildStatus` exists, but no route exposes it.
4. **Traffic by page and device.** `traffic_daily` has source only. Pages and devices exist in `traffic_events`, which is kept for 90 days, so the "12 months" range cannot show them.
5. **Enquiry reply log.** `repliedAt` records one reply. A thread or message history needs a table.
6. **Enquiry reasons.** `closedReason` is free text; the board wants a fixed list.
7. **CORS methods.** `PATCH` and `DELETE` are not allowed.
8. **Site status.** DB has `draft, live, suspended, archived`; the Panel's `SiteRow` type only knows `draft | live`.

## 10. Open questions

| # | Question | Default if no answer |
| --- | --- | --- |
| Q1 | Gateway: Business API facade (A) or Panel calls core (B)? §4 | A |
| Q2 | Which screens are in launch scope? ADR-0015 freezes panel pages outside ADR-0006 and ADR-0009. Enquiries, Traffic, Domain, Sites and Templates are in scope; Quotes, Insights, Digest, Team, Reports, Integrations, Reviews, Payments, Schedule, Customers are design-only today | Build Native routes first; the rest wait for approval |
| Q3 | Pagination: cursor or offset? | Cursor |
| Q4 | Plan flag for Insights and Digest (spec: "Business", proposed) | New flag `insights` |
| Q5 | Who can read crew and earnings figures? Spec says owner only for earnings; a manager sees jobs and customers | Follow spec table |
| Q6 | OpenAPI: generate from zod in `packages/contracts` and serve `/docs` like core? | Yes, one source for Panel types and docs |
| Q7 | Should `tradie` role get any Panel access (own figures only)? | No; the app covers it |

## 11. Suggested build order

1. **Approve this skeleton and D1** (ADR, `STATUS: PENDING_HUMAN_APPROVAL`).
2. **Native, already in scope:** site versions and build status, assets, domains, enquiries, traffic, plus `/public/enquiries` and `/public/track`. Fixes gaps 2, 3, 7.
3. **Core internal read routes** for customers, jobs, invoices (§7), then Customers, Schedule, Payments, Overview.
4. **Quotes, Reviews, Reports**, then Insights and Digest once Q2 and Q4 are settled.
5. **Team, Integrations, Plan** last (frozen or phase 2 and 3).

Each step ships with route tests in `tradie-kite-business/api/test` and a Panel page switched from `_data/*.ts` sample data to the API.

## 12. Acceptance for this skeleton

- [ ] Every control panel board in §5 has a row, a state and an owner.
- [ ] Every endpoint in §6 is tagged Native or Facade, with a role.
- [ ] §2 matches the routes registered in `app.ts`.
- [ ] Open questions Q1 to Q7 answered or accepted as defaults.
- [ ] An ADR links this spec before any route is written.
