# ADR-0118 · Reviewing a pending application

Run this command only from the restricted Core operator environment. Use a named login with membership in `tm_core_runtime`, the normal API configuration and private read access to document storage. The command checks the role and takes a single decision on stdin. There is no public review endpoint.

1. Find the applicant in the restricted Core console. Check their identity against the review case. For each required document, use the newest completed upload with a positive size, ordered by `created_at DESC, id DESC`. Wait at least five minutes from creation before inspecting the object so the signed upload window is closed.
2. Check the private original against the applicant, the relevant registry or issuer, coverage and expiry. OCR text by itself is insufficient. For an ABN awaiting manual review, verify the matching active ABN and GST status in the register. Record the evidence against the case outside the app.
3. Prepare a private JSON file for one decision. Replace the sample IDs and dates below. Use an opaque case reference and keep personal details out of rejection messages. From the repository root run `./node_modules/.bin/tsx tradie-mate-api/src/review-onboarding.ts < /secure/path/decision.json`. Use the API workspace as the working directory if loading its local environment file, with `../node_modules/.bin/tsx src/review-onboarding.ts`.
4. Check the returned blockers. The transaction writes the decision and an `OPERATOR_REVIEW` event with the database login, case reference, document ID and action. Once all checks pass the account activates once. The applicant can use **Check Status** or sign in again. For rejected uploads they can submit a replacement.

Applicants see the rejection reason on the document they need to replace. Explain what needs to change. Keep reviewer names, case references and private notes in the case record. A completed replacement supersedes the rejected upload and clears the old guidance.

Each example is a separate decision.

```json
{"tradieId":"<account-uuid>","reference":"CASE-123","decision":{"kind":"approve","documentId":"<latest-document-uuid>","expiresAt":"2027-12-31T14:00:00Z"}}
```

```json
{"tradieId":"<account-uuid>","reference":"CASE-124","decision":{"kind":"reject","documentId":"<latest-document-uuid>","reason":"Please upload both sides of the licence."}}
```

```json
{"tradieId":"<account-uuid>","reference":"CASE-125","decision":{"kind":"abn","abn":"<11 digits>","gstRegistered":true}}
```

An unresolved ABN, manual account hold or missing consent stays blocked. Escalate any disputed decision using the case reference. Never overwrite an existing verified record to clear a blocker.

## Solo release configuration

The seed keeps checkout disabled. During the founding offer configure the public `SOLO` row with a verified monthly Stripe price for AUD 1900 cents. For new signups after the first three months, switch the row to the standard AUD 2900-cent price. Keep existing subscriptions on their original Stripe price. The public catalogue omits invalid configurations. Checkout verifies the amount and billing interval against Stripe before creating a session. Check the corresponding offer copy when the launch window closes.
