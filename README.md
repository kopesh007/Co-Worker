# Coworker

**Local shifts across Chennai — in English and Tamil.**

A mobile-first local shift marketplace for Chennai shops and workers. A shop owner posts one paid opening, the first eligible worker request holds it for review, and the owner accepts to confirm and share contact details. Workers can withdraw while a request is pending; once accepted, only the owner can cancel before the start time. Cash and UPI payments happen directly between the owner and worker — and once the owner marks paid and the worker confirms receipt, the booking closes as completed immediately, even before the scheduled end time.

[Screenshots](#screenshots) · [Start locally](#start-locally) · [MongoDB Atlas](#connect-mongodb-atlas) · [Deploy to Vercel](#deploy-to-vercel) · [How it works](#how-it-works) · [Verify](#verify)

![Coworker welcome page featuring the Chennai textile-shop screenprint illustration and worker/owner entry actions](doc/captures/welcome.png)

## What you can do

| Workers | Shop owners |
| --- | --- |
| Search open shifts by Chennai area or opt-in device location, date, radius (1–20 km or custom up to 100 km), availability window, category, pay basis, and minimum total pay. | Post a paid opening in four steps: work and location, time, pay (hourly or fixed, Cash or UPI), and preview before publishing. |
| Save, skip, and undo shifts, and preview how each opening fits around existing bookings on the **Will this shift fit?** timeline. | Review incoming requests with applicant name and area before accepting; contact details stay hidden until acceptance. |
| Send a request, withdraw while pending, download a calendar `.ics` file after approval, confirm receipt of direct payment, or report a payment issue. | Mark shifts complete or report a no-show after end time, record direct payments, leave one 1–5 star review with tags, and repost similar openings from **History**. |

## Screenshots

All captures use synthetic demo accounts and sample Chennai shift data.

![Coworker Nearby shifts screen with frosted-glass top navigation, serene search panel, and translucent shift cards](doc/captures/nearby-grid.png)

| Screen | What it shows |
| --- | --- |
| [Sign in](doc/captures/signin.png) | Frosted sign-in panel over the original Chennai Marina vector illustration. |
| [Nearby with preview](doc/captures/nearest.png) | Desktop split view with the **Will this shift fit?** schedule timeline beside the results. |
| [Empty Nearby](doc/captures/nearby-empty.png) and [Empty Saved](doc/captures/saved-empty.png) | Centered frosted empty states with original vector artwork. |
| [Pay preview](doc/captures/pay-preview.png) | Owner posting step showing server-formula pay calculation before publishing. |
| [Owner approval](doc/captures/owner-request.png) | Request review exposing only the applicant’s name and general area prior to approval. |
| [Request sent](doc/captures/confirmation.png) and [Alternatives](doc/captures/alternatives.png) | Winning request confirmation and nearby alternatives shown when another worker requests first. |
| [Confirmed booking slip](doc/captures/confirmed-slip.png) | Contact details, copy-address, calendar download, and payment status after owner approval. |
| [Payment receipt and review](doc/captures/review.png) | Direct settlement tracking, manual issue reporting, and owner rating form. |

<details>
<summary>See mobile screens</summary>

![Coworker mobile welcome view](doc/captures/mobile.png)

[Mobile Nearby feed](doc/captures/mobile-feed.png) · [Mobile request review sheet](doc/captures/mobile-review.png)

</details>

## Start locally

Use Node.js 22.13+ or 24+ and npm. The first install and first embedded MongoDB download require internet access. Run these commands from the repository root (use `npm.cmd` in PowerShell if script execution is restricted):

```powershell
npm.cmd ci
npm.cmd run dev
```

`npm run dev` starts Vite (`http://127.0.0.1:5173/`), the Express API (`http://127.0.0.1:4174/api`), and — when `MONGODB_URI` is blank — a persistent single-node MongoDB replica set stored under `.data/db` on `127.0.0.1:27117`. Check [API health](http://127.0.0.1:5173/api/health) once ready. Stop the foreground server cleanly with `Ctrl+C` (leave `.data/db/mongod.lock` in place while MongoDB is running).

Running `npm run dev` a second time checks the running instance and exits without spawning duplicate servers.

**Optional Docker path:** copy [.env.example](.env.example) to `.env`, set the Docker `MONGODB_URI` shown there, run `docker compose up -d --wait`, and then run `npm run dev`. A standalone MongoDB instance cannot serve bookings — startup requires a writable replica set primary with transaction support.

## Connect MongoDB Atlas

To store data in MongoDB Atlas instead of the embedded local replica set, create a Git-ignored `.env` file in the repository root based on [.env.example](.env.example):

```env
MONGODB_URI=mongodb://<username>:<password>@<cluster-hosts>/coworker?ssl=true&replicaSet=<replica-set>&authSource=admin
API_PORT=4174
```

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Atlas (or replica-set) connection string including a dedicated database name such as `/coworker`. Leave blank to use the local `.data/db` replica set. |
| `API_PORT` | Local loopback port for Express (defaults to `4174`). |
| `DEMO_TIME` | Optional ISO 8601 startup clock with offset (local `shiftnear_demo` development only). |
| `DEMO_MODE` | Set `false` to disable demo mode explicitly. |

Keep credentials strictly inside `.env` or your host’s secret manager — never commit `.env` or paste credentials into source code.

> **Important:** By design in [server/db.ts](server/db.ts), demo mode (auto-seeding, quick-login demo shortcuts, demo clock controls, and `npm run db:reset`) only runs on loopback `shiftnear_demo` databases. When connected to Atlas, `isLocalDemo` is `false`: create real owner and worker accounts through `/join/owner` and `/join/worker`. Allow your machine or deployment IP in Atlas Network Access.

## Deploy to Vercel

The repository includes a single Vercel serverless entrypoint at [api/index.ts](api/index.ts), backend modules under [server](server), and routing/security configuration in [vercel.json](vercel.json).

1. Import `kopesh007/Co-Worker` in Vercel with **Root Directory** `./`, **Application Preset** `Vite`, Build Command `npm run build`, and Output Directory `dist`.
2. Choose an available **Project Name** for your `*.vercel.app` subdomain (e.g. `coworker-chennai`).
3. Add these **Environment Variables** for **Production**:
   - `MONGODB_URI` — your MongoDB Atlas replica-set URI ending in `/coworker`
   - `NODE_ENV` — `production`
   - `DEMO_MODE` — `false`
4. In MongoDB Atlas **Network Access**, allow `0.0.0.0/0` (required for Vercel Hobby dynamic outbound IPs) and use a strong database password restricted to the `coworker` database.
5. Deploy and verify `/api/health`, account signup (`/join/owner` and `/join/worker`), and page refreshes on nested routes. On Vercel serverless, `/api/events` closes cleanly so the client uses focus refresh and 30-second polling instead of holding open change streams.

## Booking lifecycle and payment rules

| Layer | States |
| --- | --- |
| Shift | `OPEN`, `BOOKED`, `COMPLETED`, `CANCELLED`, `EXPIRED`, `WITHDRAWN`, `NO_SHOW` |
| Booking | `REQUESTED`, `EXPIRED`, `CONFIRMED`, `CANCELLED`, `COMPLETED`, `NO_SHOW` |
| Payment | `PENDING`, `PAID`, `RECEIVED`, `DISPUTED` |

- **Request → approval:** Worker requests (`REQUESTED`) hold the opening for owner review without exposing phone numbers or exact addresses. Owner acceptance moves the booking to `CONFIRMED` and unlocks contact details for both participants.
- **Cancellation & expiry:** Workers may withdraw while `REQUESTED`. Once `CONFIRMED`, worker cancellation is rejected server-side with `403 OWNER_ONLY_CANCELLATION`; only the owner may cancel before the start time. Unanswered requests expire at the start time without blocking later work.
- **Close on verified payment receipt:** Owners pay workers directly in Cash or UPI and record **Mark as paid** (`PAID`). On active `CONFIRMED` bookings, when the worker records **Confirm receipt** (`RECEIVED`), both the booking and shift immediately transition to `COMPLETED` (even before the scheduled end time), releasing the worker’s schedule, revoking contact access, and unlocking owner review eligibility. The shared `bookingStatus()` helper in [shared/model.ts](shared/model.ts) keeps this rule consistent across API reads and every UI screen, and API startup reconciles any lingering `CONFIRMED + RECEIVED` rows transactionally.
- **Payment issues:** **Report a payment issue** (`DISPUTED`) logs a manual-review report and pauses payment updates. Coworker never sends, verifies, or reverses money.

## Try the demo

When running against the local embedded `shiftnear_demo` database (with `MONGODB_URI` blank), open **Sign in** to use quick shortcuts or sign in manually with password **`Demo1234`**. These are fictional test numbers — do not call them.

| Account | Phone | Role / starting data |
| --- | --- | --- |
| Priya Raman | `9000000001` | Owner — Loom Lane Textiles, T. Nagar |
| Arun Kumar | `9000000002` | Owner — Butter & Crumb, Ashok Nagar |
| Kavya Selvan | `9000000003` | Worker — West Mambalam |
| Karthik Mani | `9000000004` | Worker — West Mambalam |
| Meena Ravi | `9000000005` | Worker — existing booking |
| Vijay Anand | `9000000006` | Owner — Paper Street Stationery, Saidapet |

### Three-window walkthrough

Use three separate browser profiles (ordinary tabs share a login) and keep a second terminal for clock controls:

1. Run `npm.cmd run clock -- morning` to set the local demo to 8 AM Chennai time, then sign in as Priya, Kavya, and Karthik.
2. In both worker windows, search **Nearby → Today → 5 km** from West Mambalam, open the **Counter assistant** listing (≈ 1.2 km, ₹700 total), and press **Request shift · ₹700**.
3. One worker receives a request reference while the other sees nearby alternatives. In Priya’s **Today** view, choose **Review request → Accept request** and confirm to reveal matched contact details.
4. Once direct payment is made (even before the shift’s scheduled end time), Priya selects **Mark as paid** (her **Today** card updates to **Awaiting receipt**), and the worker selects **Confirm receipt**. The booking closes immediately as **Completed**, contact details hide, it moves from **Today** into **History → Completed**, and Priya can submit a rating.
5. Run `npm.cmd run clock -- evening` to test the post-end-time attendance flow (`Mark complete` / `Report no-show`), and `npm.cmd run clock -- live` to return to real time.

### Reset and reports

- `npm.cmd run db:reset` erases **all** records in the disposable loopback `shiftnear_demo` database and re-seeds fresh shifts. It refuses to run against any other database.
- `npm.cmd run reports` lists unresolved reports locally. See [doc/API.md](doc/API.md) for hiding reported comments and recording resolutions.

## How it works

| Layer | Role |
| --- | --- |
| React 19, TypeScript, Vite | Mobile-first English and Tamil client, frosted-glass UI, `<Liquid>` spring selection transitions, React Router, TanStack Query, and Manrope / Noto Sans Tamil variable fonts. |
| Express 5 & shared Zod contracts | REST API with HttpOnly sessions, CSRF tokens for writes, login rate limiting, strict allowlists, and role/resource authorization. |
| MongoDB replica set | Snapshot transactions (`readConcern: snapshot`, `writeConcern: majority`), `2dsphere` `$geoNear` distance search, unique active-booking partial index, and change streams for real-time invalidations. |
| Node test runner & Playwright | Unit checks, real-database concurrency/privacy integration tests across two API processes, and isolated Chromium end-to-end journeys. |

## Verify

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:api
npx.cmd playwright install chromium --only-shell
npm.cmd run test:e2e
```

Verified locally on Windows:

- **Lint & typecheck:** `eslint` and strict `tsc --noEmit` passed.
- **Unit tests (`npm.cmd test`):** 8/8 passed — INR/paise integer math, Asia/Kolkata boundaries, validation, sort order, privacy-safe URL filters, and `bookingStatus()`.
- **API integration tests (`npm.cmd run test:api`):** 13/13 passed against an isolated real MongoDB replica set — 50-worker races across one and two API processes, schedule serialization, rollback injection, idempotent retries, expiry, radius boundaries, privacy, ratings, disputes, close-on-receipt early completion, legacy reconciliation, change streams, and restart persistence.
- **Browser tests (`npm.cmd run test:e2e`):** 9/9 Chromium tests passed against an isolated build on port `4278` — public navigation, Tamil, reduced motion, onboarding, filters, GPS denial, offline retry, simultaneous requests, owner approval, early paid + receipt close clearing **Today**, owner editing/withdrawal, and responsive layouts across 320–1920 px.
- **Live Atlas check:** Verified connectivity to the `coworker` database on MongoDB Atlas, writable primary status, index creation across all 11 collections, a snapshot transaction, and change stream open/close.

Physical GPS hardware, phone calls, external calendar imports, real payment transfers, assistive hardware, Docker daemon execution, and hosted production deployment were not tested.

## Project map

| Path | What to look for |
| --- | --- |
| [shared](shared) | Brand config (`brand.ts`), Zod schemas, Chennai area centres, pay calculation, and `bookingStatus()`. |
| [api](api) | Single Vercel serverless handler (`index.ts`) wrapping the Express app with cached MongoDB connections. |
| [server](server) | Express server (`http.ts`), replica setup and indexes (`db.ts`), local embedded replica (`local-replica.ts`), shifts and `$geoNear` search (`shifts.ts`), transactions and `reconcileSettled()` (`bookings.ts`), local launcher (`dev.ts`), seed, admin CLI, and integration tests. |
| [vercel.json](vercel.json) | Routes `/api/*` to the serverless function, SPA routes to `/index.html`, and baseline security headers. |
| [web](web) | Shell, routing, sheets, liquid motion, auth, profiles, booking slip, frosted-glass design system (`polish.css`), and lazy-loaded [worker](web/worker) and [owner](web/owner) workspaces. |
| [public](public) | Preserved Chennai textile-shop hero (`chennai.webp`), Marina sign-in vector (`marina.svg`), and brand mark (`mark.svg`). |
| [tests](tests) | Isolated Playwright E2E suite covering entry, worker, owner, and full two-worker journeys. |
| [doc](doc) | [API contract](doc/API.md), [artwork notes](doc/art-direction.md), and screenshots in `doc/captures/`. |

Change the display name in [shared/brand.ts](shared/brand.ts). For full project history and continuation notes, see [Coworker-Agent-Handoff.md](Coworker-Agent-Handoff.md).

## Before public use

Serve the built client and `/api` behind same-origin HTTPS with `NODE_ENV=production`, `DEMO_MODE=false`, and an authenticated replica-set `MONGODB_URI` with TLS, backups, and restricted database permissions. Configure a trusted reverse proxy (`trust proxy`), shared rate limiting, monitoring, and a moderation/retention process for user text and reports. Phone verification, driving-time routing, and live payment processing are outside this release.
