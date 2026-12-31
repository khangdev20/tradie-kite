# TradieKite — Privacy Policy

**Version:** 2026-12-31
**Effective date:** 31 December 2026

> **Draft — pending Australian legal review.** This document is a working draft written to match how the TradieKite service works. It is not final legal advice and must be reviewed by an Australian lawyer before launch. Some data-location details are marked "to be confirmed" and must be verified before this policy is published.

---

## 1. About this policy

This Privacy Policy explains how TradieKite ("we", "us", "our") collects, uses, stores and discloses personal information. We handle personal information in line with the **Privacy Act 1988 (Cth)** and the **Australian Privacy Principles (APPs)**.

It covers the TradieKite mobile app, API, and the web pages we provide for tradies and their customers.

## 2. Whose information we handle

- **Tradies** — the people who sign up and use TradieKite to run their business.
- **Customers** — people a tradie does work for, whose details the tradie adds, and who may open a tracking page, customer home page, quote page or pay page by link.

Tradies are responsible for having the right to add their customers' details and for giving customers any notice those customers need.

## 3. What we collect

**From tradies:**
- Account and business details: name, mobile number, email, ABN, business name, logo, address.
- Verification documents you upload: trade licence, public liability insurance, White Card and optional supporting documents (photos or PDFs and their expiry dates).
- Job data: jobs, notes, photos, parts, quotes, invoices, signatures, expenses and receipts.
- Payment-related data includes payout setup status and payment records. Stripe handles the card and bank account numbers used for payments. Files you upload can also contain financial details visible in the image.
- Location data: your live location **only while live tracking is on** for a job.
- Device and technical data: sign-in sessions, push-notification tokens, app and sync logs.

**From customers:**
- Contact details the tradie enters or a customer submits via a booking request (name, phone, email, address, suburb).
- Job, quote and invoice history with that tradie.
- Information shown when a customer opens a tracking page, quote page, pay page or customer home page by link.

## 4. How we collect it

We collect most information directly from you when you use the app. Some comes from third parties we use to run the Service, for example Stripe (payment and payout status) and Xero (if you connect it).

**Receipts and documents.** You can enter an expense by hand and attach a receipt. When you upload a document for verification, a person reviews it. We store files you upload in Cloudflare R2. Check the whole image first. Removing photo metadata does not hide visible card details or signatures. Keep unnecessary personal information out of the photo.

**Image scanning.** We test receipt and document scanning with sample images and simulated OpenAI responses. We do not send your receipts or documents to OpenAI for scanning. Uploading a file or accepting our Terms does not give permission to send it for AI scanning.

## 5. Why we use it (purposes)

We use personal information to:
- create and run your account and verify your mobile number and ABN;
- run jobs, quotes, invoices, payments, payouts and the tax report;
- send SMS (arrival alerts, sign-in codes, payment links) and push notifications;
- show a customer the live tracking, quote and pay pages for their own job;
- keep the Service secure, prevent fraud and misuse, and fix problems;
- meet our legal, tax and record-keeping obligations.

We do not sell your personal information. We do not take a cut of your payments, and we do not use your customer lists for our own marketing.

## 6. Direct marketing and SMS consent

We do not use your customer lists for our own marketing. Any promotional or follow-up SMS sent through the Service must follow the **Spam Act 2003 (Cth)**, including valid consent and a working opt-out (such as replying **STOP** on SMS channels where opt-out handling is enabled). Transactional messages you ask us to send (such as a payment link, sign-in code or arrival alert) are sent on your behalf as part of the Service.

## 7. Who we share it with

We share personal information only as needed to run the Service, with:
- **Stripe** — card payments, subscriptions and payouts; Stripe holds card and bank details.
- **Cloudflare R2** — storage of documents, receipts, job photos, PDFs and signatures.
- **Managed PostgreSQL hosting (such as Neon)** — primary application database storage.
- **Twilio** — sending SMS verification codes and notifications.
- **Firebase** — push notifications (Firebase Cloud Messaging) and live tracking sync.
- **Mapbox** — maps, address geocoding, driving routes and live tracking. (Opening external turn-by-turn directions may hand off to Google Maps outside the Service.)
- **Xero** — only if you connect it, to sync invoices, payments and expenses.
- **OpenAI** — disabled by default for live customer accounts; optional beta AI features (such as invoice line suggestions or missed-call voice pilots) only send inputs where explicitly enabled and consented to.
- The **customer** on a job — their own tracking, quote, pay and customer-home pages.

We may also disclose information if required by law, to protect our rights or safety, or as part of a business sale (with your rights preserved). We do not otherwise sell or rent personal information.

## 8. Where your data is stored (overseas disclosure)

We use a managed PostgreSQL database for data and Cloudflare R2 for files. We aim to keep data in an **Australian region**. The database and file regions are **to be confirmed** before launch. Cloudflare R2 location hints do not guarantee where files are stored.

Some providers, including Stripe, Cloudflare, Twilio, Firebase, Mapbox and (where explicitly enabled for optional AI features) OpenAI, may process or store data **overseas** (including in the United States). Where that happens, we take reasonable steps to require appropriate protection, consistent with APP 8. We must confirm the regions and review this section with an Australian lawyer before publication.

## 9. Location data

Your live location is collected **only while live tracking is on** for a job, is shared **only with the customer on that job**, and the tracking link stops showing your location once the trip or job ends. Stored location logs are deleted when you delete your account; automated periodic deletion after job completion is planned before public launch (retention period to be confirmed with privacy advice).

## 10. How long we keep it

We keep personal information while your account is active and for as long as we need it for the purposes above or to meet legal and tax record-keeping obligations (for example, invoice and payment records).

This includes receipt attachments and documents you upload for review. Finishing a review does not automatically delete the file.

When you delete a **customer** who is referenced by an invoice, we **anonymise** that customer's details rather than delete them, so the invoice record stays complete.

Tracking, quote and pay links use random tokens that expire after their set period or when revoked.

## 11. Deleting your account

You can delete your account in the app (Account, Security) after re-authenticating, provided you are not the owner of an organisation with other active members. When you delete your account, we revoke sessions, push tokens and active links, delete your uploaded verification documents, location logs and sign-in credentials, and delete or anonymise personal workspace details while retaining required invoice, payment and audit records for statutory tax and legal obligations. Deleting your account does not automatically cancel an active paid subscription — please cancel your subscription and download any invoices or tax reports you need before closing your account.

## 12. Security

We take reasonable steps to protect personal information. We check sessions, restrict access to account records and limit how often sign-in codes can be requested. These codes expire after 5 minutes. No system is perfectly secure, so we cannot guarantee absolute security.

## 13. Your privacy rights

Under the Privacy Act and APPs you can:
- ask what personal information we hold about you and get access to it;
- ask us to correct information that is wrong or out of date;
- opt out of promotional messages;
- make a privacy complaint.

To make a request, contact us (clause 15). If you are not satisfied with our response, you can complain to the **Office of the Australian Information Commissioner (OAIC)** at [oaic.gov.au](https://www.oaic.gov.au).

## 14. Children

The Service is for tradies running a business and is not intended for children.

## 15. Contact

Privacy questions, access or correction requests, and complaints: _[privacy contact email / company name, ABN, address and Privacy Officer to be added before launch]_.

## 16. Changes to this policy

We may update this policy. When we do, we change the version and effective date above. Material changes will be notified in the app where required.
