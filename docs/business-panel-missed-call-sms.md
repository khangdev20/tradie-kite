# Business Panel · Missed-call text-back

[ADR-0180](decisions/2027-01-01-business-panel-missed-call-sms-preferences.md) authorises implementation and rehearsal with a fake sender. Live routing, external calls and real messages remain disabled pending separate release approval. Website Add-on and the ADR-0170 direct-line voice trial are independent.

## How it works

An owner opens **Settings → SMS & Automations** in the Panel, checks the example text and confirms activation for the business. Managers have read-only access. Opening the missed-call inbox never sends anything. Turning the switch off takes effect without a confirmation dialog and invalidates pending work by incrementing the settings revision.

The caller must first send **START MISSED CALL SMS** to the verified number after seeing the purpose of these messages. A plain START, an enquiry, a phone call and an imported contact grant no permission. Core checks the original inbound message with the provider. The receipt must be no more than five minutes old and newer than the last STOP. A new opt-in only reopens this specific purpose. It leaves other stopped Panel texts blocked.

A failed AI dial or a connected AI leg lasting at most five seconds can trigger a reply. The five-second threshold is an initial implementation choice for “hangs up early”. Core accepts calls up to five minutes old. It sends at most one text per organisation and Australian mobile number in a rolling 24 hours, between 08:00 inclusive and 19:00 exclusive in the business time zone. No catch-up is scheduled for missed windows.

## Configuration and rollout order

1. Apply Core migration `0027_sms_preferences.sql`. Deploy the matching Core API and worker with automatic replies disabled. Retire older outbox consumers before enabling any producer. The new consumer excludes private SMS events from Business webhook delivery. Use the existing restricted database roles and Redis.
2. Configure both Core processes with the same values below. Store key material in the existing secret manager. Do not put secrets in Next public settings, Worker assets or the repository.
3. Verify that the standalone Panel can accept a request through the organisation's current public link. It needs a working public origin, `PANEL_INTAKE_RATE_SECRET` in production and the normal intake limits. Check the public unsubscribe page and POST route through the same proxy. Neither needs a customer session. The signed unsubscribe link uses a fragment, which the page removes before posting the token in the request body.
4. Reconcile historic STOP records before marking the line ready. Existing Redis keys can be one-way identifiers from older deployments. If the original choices cannot be accounted for, keep the line disabled. Never infer permission from missing Redis records. Keep old number mappings available for inbound STOP. Do not reassign a sender to another organisation while replies may still arrive.
5. After separate release approval, verify the actual number, sender, opt-out path and charging conditions. Deployment readiness alone cannot turn on the organisation switch. Keep the service paused for any unverified dependency. Use the owner switch to stop a single organisation or the global flag to stop dispatch across the fleet. For a prolonged stop, disable the owner switch as well so old work cannot resume when the service is restored.

| Core value | Meaning |
| --- | --- |
| `SMS_TEXT_BACK_ENABLED` | Default `false`. The global send gate does not disable STOP or link handling. |
| `SMS_WEBHOOK_ORIGIN` | Canonical public HTTPS origin of the Core API. The signature check uses this exact origin, independent of forwarded headers. |
| `BUSINESS_PANEL_URL` | Public HTTPS Panel origin for both request and unsubscribe links. No path or credentials. |
| `SMS_PREFERENCE_KEYS` | JSON array of one to eight independent high-entropy secret strings of at least 32 characters, newest first. Keep stable across authentication key changes. |
| `SMS_TEXT_BACK_LINES` | JSON array with a unique `orgId` and a unique Australian `number` in E.164 per line. Each record must include booleans `verified`, `optOutVerified` and `historyReviewed`. Only three true values permit activation. Optional `senderId` selects a one-way alphanumeric sender. The inbound number still belongs to that same organisation. |
| `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` | Existing provider account for signature checks, authoritative call and consent lookup and delivery. The dedicated line selects the sender. OTP routing is unchanged. |

## Event boundaries

- The dedicated AI dial-action callback is `POST /webhooks/twilio/missed-call`. Only a signed inbound call for the configured destination with a failed, busy, unanswered, cancelled or short completed dial leg is considered. Pointing this route at ordinary completed calls or the direct-line trial is outside the approved scope.
- Inbound choices use `POST /webhooks/twilio/sms-choice`. Both endpoints verify the signature on form-encoded fields, account and mapped destination. No organisation ID supplied by the caller is trusted. STOP is accepted even while sending is paused.
- Two-way messages include STOP instructions. A one-way message includes a session-free signed link valid for 31 days. The public Panel endpoint is `POST /public/panel/sms/unsubscribe`. It forwards only the bounded token to Core. Never record tokens or request bodies in application or proxy logs.
- The outbox stores the provider call identifier and references to the preference, revision, consent and intake version. The worker resolves the number from the provider and checks the current settings, organisation, line, local time, intake version, Redis blocks and durable preference again. It stores the reservation before dispatch. The provider request is bounded and has no SDK retry.

## Operations

**Key rotation.** Distribute the new and previous keys to all Core processes before promoting the new key to first position. Allow at least 31 days after the last link issued by an old key and check for remaining preference rows under its version. Migration is lazy on the next verified lookup. Retain the old key while any such rows remain. A missing version blocks sending for that organisation. Never delete old STOP rows to clear a warning.

**Unknown delivery.** A provider timeout or crash can leave `uncertain_id` set and the corresponding outbox entry marked `delivery_unknown`. No automatic retry or later send is allowed for that number, even after 24 hours. Reconcile the specific event against the provider under an authorised operational review. Preserve the rate-limit timestamp and the STOP decision. Leave the hold intact if delivery cannot be established. Do not manually replay the outbox row.

**Data retention.** Keep only the purpose-specific evidence and suppression needed for the organisation. Profile or customer deletion does not delete the preference. Review active key versions, pending holds, original provider records, outbox and audit retention before any production rollout. The SMS body, raw caller number and private links are excluded from new audit and outbox payloads.

## Verification

Use disposable PostgreSQL and Redis fixtures with `npm run ci:db-tests`. The restricted Core integration suite signs synthetic webhooks and replaces the provider module with a fake. The application provider also refuses real traffic in test mode. Run the Panel UI tests, lint, type checks and production build. Manually verify screen-reader announcements and real phone routing only in their authorised environments.
