# tradie-kite-business/panel — Business Panel and API

`app/` contains the Panel UI and `server/` contains its server-only Business HTTP code. The Node entry point `server.ts` serves both on port `4200` by default. Panel browser requests use relative `/v1` URLs. Use `npm run dev -w @tradiemate/business-panel` in development and `npm run start -w @tradiemate/business-panel` after a production build.

For an existing checkout, copy the server values from the old Business API environment into the Panel environment using [`.env.example`](.env.example). Set `PORT` in the Panel dotenv file or shell to override the default. `PANEL_URL` determines the Panel hostname. The listener resolves published sites from the original customer hostname or the hostname provided by a trusted proxy.

Set `BUSINESS_WEBHOOK_URL=http://localhost:4200/events/core` in the Core API's local `.env` and use the same `OUTBOX_WEBHOOK_SECRET` in both services. If you change the Panel port, update the port in `PANEL_URL` and `BUSINESS_WEBHOOK_URL` to match.

From a fresh checkout, build the shared server packages with `npm run build -w @tradiemate/business-db` and `npm run build -w @tradiemate/auth` before starting the Panel. Build the Panel itself with `npm run build -w @tradiemate/business-panel`.

Run `npm run test -w @tradiemate/business-panel` for the UI suite. Run `npm run test:server -w @tradiemate/business-panel` with disposable loopback PostgreSQL and Redis fixtures for the HTTP suite.

## Enquiries and Customer CRM

Run the Core migration `0026_enquiry_quote.sql` before deploying these routes. A quote draft and a job created from the same enquiry share one customer. A shared number with a different name requires an explicit choice. Creating a job leaves the appointment time unset.

The Node server accepts four JPEG, PNG or WebP photos per enquiry, each up to 5 MiB and 32 megapixels. Configure `PANEL_PHOTO_BUCKET` as a private bucket separate from `R2_BUCKET`, with `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` granted read, write and delete access to that bucket. The server re-encodes images as WebP without EXIF and checks the session and organisation on each five-minute view link. Without photo storage, text intake still works. The standalone OpenNext Worker supports text intake only. A Worker proxy to the Node service can forward photo requests. Public intake in production needs `PANEL_INTAKE_RATE_SECRET` and a working rate limiter.

The confirmed-call inbox is scoped to the active profile. Run the Core queue worker to purge expired messages after seven days. Moving a confirmed message copies it to Enquiries before clearing the original. The voice pilot stays in rehearsal. [Missed-call text-back](../../docs/business-panel-missed-call-sms.md) is off by default. Open **Settings → SMS & Automations** or follow the link from Missed calls. Managers can inspect the setting. Only the owner can change it. Viewing a message never sends a text.

For customer imports, use a UTF-8 CSV with `Name,Phone,Email,Address,Suburb` or supported equivalent headers. Only name and Australian telephone number are required. The Panel accepts up to 2,000 customer rows and 400 KB. Preview skips invalid and duplicate rows by default. Review creates or updates before saving. When a matching customer changes during review, preview the file again.

## Panel UI

The Panel owns its [shadcn/ui](https://ui.shadcn.com/) components in [`components/ui/`](components/ui/) using the Radix Nova registry and the aliases in [`components.json`](components.json). Run the shadcn CLI from this directory. Review registry updates against local variants, native form semantics and focus handling before accepting them.

[ADR-0168](../../docs/decisions/2026-12-31-business-panel-shadcn-ui.md) keeps the existing TradieKite tokens, icons and page layouts from `@tradiemate/ui`. Map semantic colours in [`app/globals.css`](app/globals.css) and check both regular and compact (`.tm-os`) pages, including menus and dialogs. Use `cn` from [`lib/utils.ts`](lib/utils.ts) to merge classes without dropping custom text sizes.

## Cloudflare Workers source and local verification

With Node.js 22 or newer, `npm run build:worker -w @tradiemate/business-panel` generates `.open-next/worker.js` as the combined entry point. It routes the Panel pages to the Next.js adapter and Business HTTP to the shared handlers on the Worker. Build in a clean checkout with the public `CORE_AUTH_URL`, `NEXT_PUBLIC_WEB_URL` and `PANEL_URL` values. The build rejects server variables in dotenv files because OpenNext embeds those files in its output.

Run `npm run test:worker -w @tradiemate/business-panel` after the build. Set `WORKER_TEST_OWNER_DATABASE_URL`, `WORKER_TEST_DATABASE_URL` for the restricted runtime role, and `WORKER_TEST_REDIS_URL` to disposable, migrated fixtures on `127.0.0.1`. The test creates its own local Workers configuration, temporary R2 storage and Core fixture, then tears them down.

For later deployment, the binding contract includes `ASSETS`, `PUBLISHED_SITES`, and the server variables in [`.env.example`](.env.example). The Panel's public URLs must match the Worker hostname and the sign-in origin. Set the asset binding to run the Worker first so it can isolate Panel assets from customer hostnames. Production requires a verified TLS connection to the Business database, a reachable TLS Redis endpoint, and authenticated Core connectivity. The existing Business background worker consumes the same BullMQ queues.
