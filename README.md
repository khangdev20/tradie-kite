# TradieKite

TradieKite includes a React Native app, a Next.js website and a Fastify Core API.

Start with the [Free and Solo launch baseline](docs/first-launch.md) for the next task and release criteria. Use the [decision queue](docs/decisions/PRIORITIES.md) for unresolved choices and the [ADR inventory](docs/decisions/LAUNCH-AUDIT.md) to look up implementation evidence.

See the [Core API deployment guide](docs/deploy-api-gcp.md) for manual Cloud Run releases and rollback on dev.

## Project structure

- `tradie-kite-app`: React Native mobile app.
- `tradie-kite-api`: Fastify + TypeScript backend API.
- `tradie-kite-web`: Next.js web app.
- `tradie-kite-business`: Next.js Panel with its Business HTTP endpoints, Astro publishing, and background jobs.
- `docs`: Supporting documentation and implementation notes.

### Existing checkouts

The four project folders moved from `tradie-mate-*` to `tradie-kite-*`. The checkout folder and npm package names stay the same. Older decision records may use the previous paths.

After pulling the rename, move any local `.env*` files from the old folders to the corresponding new folders, keeping any existing local overrides. Run `npm ci` at the root to refresh workspace links and `npm ci` in `tradie-kite-app` for mobile. For iOS, run `pod install` in `tradie-kite-app/ios`.

## Getting started

### All services (fixed ports)

Each service owns a fixed port so they never collide:

| Service            | Port | URL / command                          |
| ------------------ | ---- | -------------------------------------- |
| Backend API        | 3032 | http://localhost:3032 (`npm run dev:api`) |
| Web app            | 3001 | http://localhost:3001 (`npm run dev:web`) |
| Business Panel     | 4200 | http://localhost:4200 (`npm run dev:business`) |
| Mobile Metro       | 8081 | `npm run dev:mobile`                   |
| Redis              | 6379 | `redis-server`                         |

```bash
npm install
npm run dev          # API :3032 + Web :3001
npm run dev:business # Panel and Business HTTP at :4200 + Business worker
npm run dev:all      # every service above
npm run dev:mobile   # React Native Metro on :8081
```

In `tradie-kite-app/.env`, set `API_URL` to `http://localhost:3032` for the
iOS simulator or `http://10.0.2.2:3032` for the Android emulator. On a physical
phone, use the Mac's LAN address with port `3032` and rebuild the app.

### Local 1Password configuration

Sign in with `op signin` before starting a workspace that has `op://` references
in its local environment file. The API, web, Panel, and worker scripts resolve
those references at launch. Keep local environment files in Git's ignore list.

The mobile build scripts resolve the selected `ENVFILE` into a temporary file
for Xcode or Gradle. For a direct Xcode device build, set
`ENVFILE=.env.local-device` and run Xcode through
`node ../scripts/with-1password.mjs --native-env -- xcodebuild` from
`tradie-kite-app`, with your usual workspace, scheme and destination flags.

For a standalone command that reads a workspace's environment, run from the repo root.

```bash
node scripts/with-1password.mjs --dotenv=path/to/.env -- command
```

### Mobile app

```bash
cd tradie-kite-app
npm install
npm run start
```

### Backend API

```bash
cd tradie-kite-api
npm install
npm run dev
```

#### Solo on Stripe Sandbox

From `tradie-kite-api`, run `npm run stripe:setup-solo` to inspect the sandbox and
the Solo row without writing. Use `--stripe-only` to skip PostgreSQL.

```bash
npm run stripe:setup-solo -- --dry-run --stripe-only
npm run stripe:setup-solo -- --apply --tier=founding
```

The second command creates or reuses both monthly AUD prices and selects A$19
for new checkouts. Use `--tier=standard` to select A$29. Verify the target
before adding `--allow-remote-db` for a remote dev or staging database.
The CLI uses the sandbox `STRIPE_SECRET_KEY` and an owner `DIRECT_DATABASE_URL`
through 1Password. It accepts `DATABASE_URL` as a loopback fallback only.
Check `GET /api/v1/billing/plans` for Solo with `checkoutAvailable: true`.
Subscriptions still go through Checkout and webhooks.

## Notes

- Each subproject can keep its own local `.gitignore` for project-specific rules.
- Root `.gitignore` handles shared workspace-level exclusions.

