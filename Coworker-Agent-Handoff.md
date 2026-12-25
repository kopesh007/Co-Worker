# Coworker Project Documentary and Agent Handoff

## Purpose of this document

This document is the working history and continuation guide for the Coworker project in `K:\College_Demo`. It is written for a new agent who has no previous conversation context. It explains what the app is, where the requirements came from, what the user approved or changed, which visual references shaped the design, how the code is organized, what has already been verified, and how to continue development without accidentally undoing the product decisions.

The record below summarizes the project conversations and the repository state available in this workspace. It records decisions and implementation facts. It does not attempt to reproduce private model reasoning.

## One-paragraph handoff

Coworker is a mobile-first Chennai local-shift marketplace. Shop owners post one paid opening. Workers search by locality, radius and schedule, review the complete terms, and send a request. The owner reviews the first request and accepts it. The worker may withdraw while the request is pending. After owner approval, the worker cannot cancel. Only the owner can cancel a confirmed booking before the start time. Cash and UPI are settled directly between the owner and worker. The app records payment statements and reports payment issues for manual review. It does not send, verify or reverse money. The visual identity uses the preserved hand-illustrated Chennai textile-shop hero, cobalt blue, warm ivory, bright orange, dark ink, turquoise accents, translucent glass cards, a Chennai marina sign-in scene, and spring-based liquid selection transitions. The current implementation is a working React, Vite, TypeScript, Express and MongoDB demo with English and Tamil UI, real API authorization, transaction-safe booking logic, responsive layouts, and passing automated tests.

## Source material and instruction precedence

### User request

The project was requested in the `K:\College_Demo` workspace. The user asked for the app to be built using the available skills and supplied visual references. Later user messages renamed the app and refined the behavior and visual design.

The latest user decisions take precedence over earlier product text when they conflict. The most important later decisions are listed below.

- The product name is **Coworker**, not ShiftNear.
- The hero image is already correct and should be preserved.
- The sign-in page must not reuse the hero image.
- The layout must use the available desktop width well and avoid content sitting in the upper-left corner with empty window space.
- Nearby, Saved and the other sections need centered content, consistent padding and responsive alignment.
- Cards should visibly use glassmorphism.
- Selection controls should use a liquid slide interaction that feels like an iPhone control.
- A worker request is pending until the owner accepts it.
- A worker may withdraw a pending request.
- Once the owner accepts, only the owner may cancel the booking before the shift starts.
- “Dispute payment” should be explained as a cash or UPI issue report. The app does not process or reverse funds.

### Attached master prompt

The file `C:\Users\kopes\Downloads\ShiftNear-Master-Prompt.md` was supplied as a project specification. It originally asked for a working app named ShiftNear and described an immediate worker confirmation model with no owner approval queue. The app was implemented from that prompt first, then the later user decision introduced the owner approval step. The attached prompt remains valuable for the full product scope, security requirements, data model, accessibility requirements, test journey and original visual playbook.

The new agent should read the complete file before making broad changes. It contains the original acceptance journey, role requirements, owner posting flow, distance search, booking privacy, lifecycle states, payment and review rules, technical stack, API expectations, transaction design, security requirements, motion requirements and testing expectations.

### Visual reference files

The user supplied three WhatsApp images from `C:\Users\kopes\Downloads`.

1. `WhatsApp Image 2026-12-24 at 8.21.03 PM.jpeg`
   - Cream `#E9D9CA`
   - Blue `#4D6080`
   - Orange `#F4721E`
   - The reference uses large rounded palette cards over a warm editorial interior scene.

2. `WhatsApp Image 2026-12-24 at 8.20.59 PM.jpeg`
   - Black Pearl `#04141E`
   - Turquoise Sea `#64DBE8`
   - Flush Orange `#FF6D04`
   - The reference uses dark atmospheric space, bright cyan and saturated orange.

3. `WhatsApp Image 2026-12-24 at 8.20.58 PM.jpeg`
   - Cobalt blue approximately `#0055FF`
   - Lively orange approximately `#FF6430`
   - Light gray or ivory approximately `#EEF4FD`
   - Ink black approximately `#16191B`
   - The reference uses clean color swatches, large typography, rounded cards and a restrained black accent.

These images are inspiration and palette direction. They are not copied assets. The current app uses original local artwork.

### Skills and playbooks

The user said the same skills would be uploaded to the next agent. The new agent should upload or otherwise make available the same skills before continuing.

Skills used in this project include the following.

- `animated-editorial-sites` from `C:\Users\kopes\.codex\skills\animated-editorial-sites\SKILL.md`. This guided the coherent motion system, native scrolling, reduced-motion behavior, responsive checks and preservation of the useful initial state.
- The documents skill was used to prepare this handoff document.
- The original master prompt asks the implementer to use its Interactive Website Design and Production Playbook, including premium frontend UI, frontend UI engineering, immersive web design, motion UI and advanced motion handling.

The new agent should keep the animation guidance coherent. The app should use a small number of intentional transitions rather than adding unrelated animation to every element. Native scrolling and reduced motion must remain intact.

## Project history from the first request to the current state

### Starting point

The project started in `K:\College_Demo` as a request to build the app from the attached ShiftNear master prompt. The requested role was broad. The implementer was expected to act as product designer, full-stack engineer and QA lead, inspect the existing project, build the working app, run it, test it and fix it through a usable product.

The original journey centered on a textile shop in T. Nagar. At 8 AM, Loom Lane Textiles needs a counter assistant from 10 AM to 5 PM at ₹100 per hour. The listing displays ₹700 total, about 1.2 km away, seven paid hours, duties and UPI settlement. Two workers review the same opening. The original prompt expected one committed confirmation to win, followed by completion, payment recording and a review.

### Visual direction was established

The three supplied palette images established the desired taste. The direction became warm ivory, cobalt blue, orange and dark ink, with turquoise and dark teal supporting colors. The UI should feel editorial and premium, with generous type, clear rounded controls and an expressive Chennai sense of place.

### The first working app was built

The app was implemented as a React and Vite frontend with an Express and TypeScript API, MongoDB persistence, shared Zod contracts and browser automation tests. It includes worker and owner accounts, role-specific onboarding, worker search, owner posting, saved and skipped shifts, booking slips, payment statements, reviews, reports, notifications and bilingual English and Tamil copy.

The hero illustration was generated as an original Chennai textile-shop screenprint and stored at `public/chennai.webp`. It shows a cobalt-and-ivory textile shop, a shopkeeper, a worker arriving, an orange scooter, palms and a warm Chennai street. The user later said this hero image was perfect. It must remain unchanged unless the user explicitly asks for a new hero asset.

### The product was renamed

The user said, “Name this app as Coworker instead of shiftnear.” The brand configuration was updated in `shared/brand.ts`, the document title and visible brand references were updated, and the source ZIP was regenerated with the Coworker name.

### Local startup problems were diagnosed and fixed

The user posted a failed `npm run dev` log showing two issues.

- Vite port 5173 was already in use.
- MongoDB reported `DBPathInUse` for `.data\db\mongod.lock` because another local MongoDB process was already using the persistent database path.

The development launcher in `api/dev.ts` was made safer. It checks whether the Coworker app is already running, verifies the API health endpoint, checks the API and MongoDB ports and gives a clear message instead of launching a duplicate process. The correct recovery is to use the already running Coworker instance or stop the owning process cleanly. Do not delete `mongod.lock` while MongoDB is running.

### Immediate confirmation changed to owner approval

The user later clarified the desired booking behavior. The earlier prompt asked for immediate confirmation. The current product decision is different.

The worker’s action is now **Request shift · ₹amount**. The request claims the opening and is stored as `REQUESTED`. The worker receives a request reference and sees that the owner must approve it. The owner sees the applicant’s name and general area, without phone number or precise address, and can choose **Accept request**. Acceptance changes the booking to `CONFIRMED` and then exposes the matched contact details.

The pending request may be withdrawn by the worker or cancelled by the owner. Once accepted, a worker cancellation is rejected with `OWNER_ONLY_CANCELLATION`. The owner can cancel before the start time. A pending request that reaches its start time is returned as `EXPIRED`, does not retain the schedule reservation and does not expose contacts.

This approval change was applied in the API, UI, seed data, integration tests, browser journey and documentation.

### Payment wording was clarified

The UI label **Dispute payment** became **Report a payment issue**. The explanation says that the owner pays the worker directly. The report is suitable for a cash shortage, an incorrect cash amount, a missing UPI payment or an incorrect UPI amount. Reporting creates a manual-review report and pauses payment updates. Coworker cannot transfer, verify or reverse funds.

### The hero and sign-in screens were refined

The user said the hero art was excellent but the layout left too much empty space at the sides. The hero section was widened, the content and typography were scaled fluidly and the responsive layout was checked at desktop and phone widths.

The user also said the sign-in page should not show the hero illustration again. The sign-in screen now uses the separate original vector scene at `public/marina.svg`. It depicts a Chennai marina landscape with a lighthouse, palms, sailboats, a warm sun and turquoise water. The form is a frosted glass panel over this scene.

### Glassmorphism and liquid selection motion were added

Workspace cards now use translucent gradient layers, a reflective white rim, soft layered shadows, backdrop blur and saturation. The final workspace setting uses approximately 24px blur and 145% saturation. Public cards and the sign-in card use their own tuned settings.

The liquid selection highlight is implemented in `web/Liquid.tsx` with `motion/react` and a shared spring from `web/lib/motion-tokens.ts`. It moves between active navigation links, role switches, date controls and owner filters. The motion respects reduced motion. When reduced motion is requested, the animation count is zero and the active state remains immediate.

### Nearby, Saved and the other screens were aligned

The user reported that Nearby and Saved were sitting in the upper-left corner with too much empty window space. The root cause was a narrow list width and a lack of centered empty-state treatment.

The current layout does the following.

- Nearby results use the available desktop width and switch to a responsive two-column card grid when several results are present.
- Closing the desktop detail panel leaves a centered full-width result area.
- Empty Nearby, Empty Saved and empty My Shifts use centered frosted surfaces with original vector illustrations from `web/worker/EmptyArt.tsx`.
- Short My Shifts lists are vertically centered on large screens while longer lists remain practical to scroll.
- Profiles, owner history, posting, bookings and other workspaces share consistent insets and gaps.
- Mobile bottom navigation remains safe-area aware.

The user said the background, buttons and liquid effect were already good. Those parts were preserved while the content alignment and card treatment were improved.

## Design language and taste to preserve

### Color and atmosphere

Use warm ivory or pale paper for the public editorial surface. Use cobalt blue for primary actions and strong information. Use lively orange for time markers, accents and selected decorative moments. Use dark ink for body text. Use turquoise or dark teal for positive and confirmation states. Use a subtle blue, cyan and peach gradient behind authenticated workspace pages so glass cards have a visible background to refract.

Avoid a flat all-white dashboard. Avoid a random collection of colors. The supplied palette references should remain recognizable in the overall mood.

### Typography

The app uses Manrope Variable for English and Noto Sans Tamil Variable for Tamil. Headings are bold, compact and editorial. Body text remains readable at mobile sizes. Tamil copy must be tested at 320px and 390px widths for wrapping and clipping.

### Cards

Cards should visibly read as glass. Use a translucent surface with a slight color gradient, a bright inner border or rim, a soft shadow and a visible background behind the card. Keep text opaque and high contrast. Maintain a solid fallback when the browser does not support backdrop filtering or when reduced transparency is requested.

### Motion

The preferred motion is springy and directional. The liquid selection surface travels to the active control. Panels enter with restrained transform and opacity. The confirmation sheet can be dragged by its handle and dismissed, with Close and Escape available. Motion must never trigger a booking, cancellation or payment update. Use the motion tokens already present instead of inventing separate timings.

### Layout

Do not leave major content pinned to the upper-left of a large viewport. Center short empty states and short collections. Use the full width for result grids. Keep a two-column list and detail layout when a shift is selected. Use consistent page insets and gaps. On mobile, preserve a clear vertical reading order and keep actions above the bottom navigation and keyboard.

## Product roles and user journeys

### Public entry

The landing page shows the Coworker logo, Chennai location label, hero copy, the original textile-shop illustration, **Find work near me**, **I need a worker**, **How it works**, **FAQs**, language toggle and **Sign in**.

The worker narrative explains choosing an area, checking hours and pay, sending a request, waiting for owner approval, then travelling after approval. The owner narrative explains posting a shift, reviewing a worker request, accepting, paying directly and leaving a work-related review.

### Authentication

Routes include `/signin`, `/signin/worker`, `/signin/owner`, `/join/worker` and `/join/owner`. The shared form accepts name during registration, phone and password. Demo accounts appear when the API is in demo mode. The app keeps one role per account for the first release. Sessions use an HttpOnly cookie and CSRF protection for writes.

### Worker profile

Workers provide a general locality, point, skills, preferred categories and optional experience, languages, availability and radius. A worker does not need a home address. The worker workspace has Nearby, My shifts, Saved and Profile navigation.

### Owner profile and posting

Owners provide shop name, category, contact name, phone, area, exact shop address, point and opening hours. The owner workspace has Today, Post shift, History and Profile navigation.

Posting is a four-step flow.

1. Work and location.
2. Time.
3. Pay.
4. Review and publish.

The post supports hourly or fixed pay, Cash or UPI, payment due timing, duties, skills, languages and practical instructions. Terms are calculated on the server and frozen into the booking snapshot.

### Nearby search

Workers can use a named Chennai area or explicitly choose **Use my location**. Search begins with Today and the saved radius, normally 5 km. Available radii include 1, 3, 5, 10 and 20 km with a custom maximum of 100 km. Filters include date, availability window, category, pay basis and minimum total.

Search results contain role, shop, area, approximate distance, date, time, pay basis, total pay, payment method, paid duration, Save, Skip, Undo and View shift. Distance is straight-line and approximate. Coordinates are not put in the URL.

### Shift detail and review

On a phone, details open in a bottom sheet. On desktop, details open in a side panel. Details show duties, skills, shop, area, dates, times, paid duration, pay, settlement terms and a timeline showing whether the work fits around existing shifts.

The final action is **Request shift · ₹amount**. Before submission, the UI explains what the owner sees and that address and phone details appear after owner approval. An optional meeting point is unchecked by default and the exact text to be shared is shown.

### Owner approval

The owner opens **Review request**, sees the applicant’s name and area, and chooses **Accept request**. A confirmation sheet explains that acceptance shares contact details and makes the owner the only party who can cancel before the start time.

### Booking slip

After approval, the worker sees the exact shop address, instructions and owner phone. The owner sees the worker name, phone, area, experience, rating and optional meeting point. The slip includes Copy address, Add to calendar, call actions, payment status, history, reports and owner-only cancellation behavior.

### Payment and review

The app tracks Pending, Owner marked paid, Worker confirmed receipt and Disputed. These are statements about direct settlement. The app does not verify a transfer. The owner can complete a booking after its end time or report a no-show. Only the owner of a completed booking can submit one rating from 1 to 5 with optional tags and a work-related comment. Workers can report abusive or identifying review text.

## Booking state machine

| Layer | States and meaning |
| --- | --- |
| Shift | `OPEN`, `BOOKED`, `COMPLETED`, `CANCELLED`, `EXPIRED`, `WITHDRAWN`, `NO_SHOW` |
| Booking | `REQUESTED`, `EXPIRED`, `CONFIRMED`, `CANCELLED`, `COMPLETED`, `NO_SHOW` |
| Payment | `PENDING`, `PAID`, `RECEIVED`, `DISPUTED` |

Important transitions:

- Worker request: `OPEN` shift plus `REQUESTED` booking.
- Owner approval: `REQUESTED` booking to `CONFIRMED` booking.
- Worker withdrawal while pending: booking closes and the shift reopens under a new version.
- Owner cancellation while pending: booking closes and the shift closes.
- Owner cancellation after approval: booking closes and the shift closes.
- Worker cancellation after approval: rejected with `OWNER_ONLY_CANCELLATION` and HTTP 403.
- Pending request reaches start time: visible as `EXPIRED`, contacts remain hidden and the schedule reservation no longer blocks later work.
- Completion after end time: owner changes the booking and shift to `COMPLETED` or `NO_SHOW`.

## Technical architecture

### Stack

- Frontend: React, Vite, TypeScript, React Router, TanStack Query, `motion/react`, Lucide icons, Manrope Variable and Noto Sans Tamil Variable.
- API: Node.js, Express, TypeScript, shared Zod validation and the official MongoDB driver.
- Database: local MongoDB replica-set capable storage for transactions. The development helper starts a persistent local instance under `.data`.
- Tests: Node test runner with `tsx`, API integration tests, Playwright browser tests and ESLint plus TypeScript checks.

### Important folders and files

| Area | Files | Purpose |
| --- | --- | --- |
| Brand | `shared/brand.ts` | The single Coworker name and brand configuration. |
| Contracts | `shared/model.ts` | Roles, profiles, areas, shifts, bookings, payment states, Zod schemas and calculations. |
| API startup | `api/dev.ts`, `api/index.ts`, `api/http.ts` | Local startup, API entrypoint, routes, request schemas, sessions and CSRF. |
| Database | `api/db.ts`, `api/seed.ts`, `api/admin.ts`, `api/clock.ts` | Store, indexes, demo seed, reports and demo clock. |
| Shifts | `api/shifts.ts` | Posting, editing, withdrawing, search, schedule filtering, visibility and calculations. |
| Bookings | `api/bookings.ts` | Request transaction, owner approval, cancellation, completion, payment, reports, visible contact data and worker statistics. |
| Public UI | `web/Landing.tsx`, `web/Auth.tsx`, `web/landing.css`, `web/app.css`, `web/polish.css` | Landing page, sign-in, public layout, responsive glass treatment and palette. |
| App shell | `web/main.tsx`, `web/core.tsx`, `web/styles.css`, `web/Liquid.tsx` | Routing, session context, query client, sheets, notifications, animation and liquid controls. |
| Worker UI | `web/worker/Feed.tsx`, `Details.tsx`, `SearchTools.tsx`, `Schedule.tsx`, `index.tsx`, `worker.css`, `EmptyArt.tsx` | Nearby, Saved, detail, timeline, request flow, My shifts and empty states. |
| Owner UI | `web/owner/Dashboard.tsx`, `FormSteps.tsx`, `Post.tsx`, `owner.css`, `index.tsx` | Today, posting, history, approval review and owner profile flows. |
| Booking UI | `web/Booking.tsx`, `web/booking.css` | Booking slip, approval panel, payment, cancellation and review actions. |
| Docs | `README.md`, `doc/API.md`, `doc/art-direction.md`, `doc/captures/` | Project setup, API contract, art direction and verified screenshots. |

### API behavior that must remain protected

The booking transaction serializes the worker schedule, checks the current shift version, checks time overlap, claims only an open future shift, writes the immutable booking snapshot, remembers the idempotency key and sends participant notifications. The unique active shift booking index supplies a second race guard.

The `POST /api/shifts/:id/accept` route creates a pending request. The owner approval action is `POST /api/bookings/:id/approve` with `{}`. Cancellation is `POST /api/bookings/:id/cancel` with a reason. Completion is `POST /api/bookings/:id/complete` with `noShow`. Payment is `POST /api/bookings/:id/payment` with `paid`, `received` or `dispute`. Reviews and reports have separate routes.

Private contacts, precise addresses, worksite instructions and coordinates must never leak to public search or unrelated users. The pending applicant summary contains only name and general area. Contact visibility is gated by active, confirmed booking state and participant membership.

## Data and security rules

- Phone numbers are normalized and unique.
- Passwords are hashed with a password hashing library.
- Sessions use HttpOnly cookies and CSRF tokens for non-GET writes.
- Login is throttled.
- Request bodies use strict Zod allowlists.
- Resource membership is checked on every booking, review and report route.
- The app uses Asia/Kolkata for local schedule interpretation and stores timestamps as UTC instants.
- Money is integer paise. Hourly totals use paid minutes and one half-up rounding step.
- Booking terms are immutable snapshots after the reservation is created.
- Contacts are removed from cancelled, completed and no-show bookings.
- Report records are retained for manual review.
- The app has no payment processor, map API, SMS service or cloud account requirement.

## Demo accounts and scenario

The demo data includes accounts such as the following.

| Role | Demo person | Phone | Password |
| --- | --- | --- | --- |
| Owner | Priya Raman | `9000000001` | `Demo1234` |
| Worker | Kavya Selvan | `9000000003` | `Demo1234` |
| Worker | Karthik Mani | `9000000004` | `Demo1234` |
| Worker | Meena Ravi | `9000000005` | `Demo1234` |

The seed includes Loom Lane Textiles in T. Nagar, Butter & Crumb in Ashok Nagar, Paper Street Stationery in Saidapet and open shifts for today and tomorrow. It also contains a booked demo shift and a completed historical shift so owner and worker dashboards have meaningful content.

The key end-to-end test creates or uses the textile counter shift, lets Kavya and Karthik send simultaneous requests, lets the owner accept the winning request, completes the shift after the demo clock advances, records direct payment statements and submits a review.

## How to run the project

From PowerShell in `K:\College_Demo`:

```powershell
npm.cmd run dev
```

Open `http://127.0.0.1:5173/`.

Useful checks:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:api
npm.cmd run test:e2e
```

The browser suite launches an isolated test database and server when `E2E_URL` is not set. It does not reset the live demo. The API health endpoint is `http://127.0.0.1:5173/api/health`.

Demo time controls are available through `npm.cmd run clock -- morning`, `npm.cmd run clock -- evening` and `npm.cmd run clock -- live`. These control the running demo API and do not change the computer clock.

If port 5173 is already used by Coworker, the launcher should report that the existing app is already running. If the port belongs to an unrelated application, close that application or use the project’s configured port. If MongoDB reports a lock conflict, identify the running MongoDB process and stop it cleanly. Do not remove a live lock file.

## Verification history

The current project has passed the following checks during this work.

- Seven shared model tests.
- Twelve real-database API integration tests, including 50-worker booking races, rollback injection, idempotent retries, schedule conflicts, expiration, privacy, payment, reports, ratings, change streams and restart persistence.
- Eight Playwright browser tests covering public navigation, Tamil, responsive layouts, reduced motion, onboarding, worker filters, GPS denial, save and skip, offline retry, request flow, owner approval, owner posting, owner history, payment and review.
- ESLint.
- Strict TypeScript typechecking.
- Production Vite build.
- Layout checks at 320, 390, 768, 801, 880, 960, 1024, 1050, 1280, 1400, 1440, 1500, 1600 and 1920 CSS pixels, plus Tamil and reduced-motion checks.
- Manual screenshot review for landing, sign-in, Nearby, Saved empty state, My shifts, owner posting, owner history, profiles, approval request and booking slip.

The latest browser suite passed all eight tests. The current source archive is `Coworker-source.zip` and excludes `.data`, `.cache`, `dist` and `node_modules`.

## Screenshots and visual assets

Verified screenshots are stored under `doc/captures/`.

- `welcome.png` shows the Coworker landing page.
- `signin.png` shows the separate marina sign-in design.
- `nearest.png` shows Nearby with the detail panel.
- `nearby-grid.png` shows Nearby cards using the available desktop width after the detail panel is closed.
- `nearby-empty.png` shows the centered empty Nearby state.
- `saved-empty.png` shows the centered empty Saved state.
- `mobile-feed.png` shows the responsive worker feed.
- `mobile-review.png` shows the request review sheet.
- `owner-request.png` shows the owner request approval screen.
- `confirmation.png` shows the worker request-sent state.
- `confirmed-slip.png` shows the confirmed booking slip.
- `review.png` shows completion, payment and review flow.

Assets include `public/chennai.webp` for the hero, `public/marina.svg` for sign-in and `public/mark.svg` for the logo mark.

## Rules for the next agent

Before changing a broad visual area, read this document, `README.md`, `doc/API.md`, `doc/art-direction.md` and the relevant source files. Read the complete master prompt if changing product scope.

Keep the following stable.

- Keep the Coworker name in `shared/brand.ts`.
- Keep the original hero illustration unless the user requests a new one.
- Keep sign-in on the marina scene instead of reusing the hero.
- Keep the supplied palette family and the visible glass treatment.
- Keep liquid selection motion and reduced-motion behavior.
- Preserve the owner-approval booking state machine.
- Preserve server-side authorization. UI hiding alone is not sufficient for cancellation or contact privacy.
- Preserve English and Tamil text paths.
- Keep local startup safe when another Coworker or MongoDB process is already running.
- Run tests after changes to booking, schedule, privacy, authentication, layout or motion.

Avoid the following.

- Do not reintroduce immediate worker confirmation without explicit user approval.
- Do not expose phone numbers or addresses before owner approval.
- Do not use the hero image on sign-in.
- Do not replace the glass cards with opaque white cards unless a contrast or accessibility fix requires it.
- Do not use cash or UPI language that implies Coworker processed a payment.
- Do not let a large desktop screen show a narrow list stuck at the upper-left.
- Do not add animation that moves essential actions away from their resting location when reduced motion is enabled.
- Do not create duplicate MongoDB processes or delete a live `mongod.lock` file.

## Conversation decision log

The following is the known user-facing conversation sequence.

1. The user provided the master prompt, three palette reference images and the workspace path `K:\College_Demo`, then asked to use the available skills and reference themes.
2. The user said “continue” while the product was being built.
3. The user said, “Name this app as Coworker instead of shiftnear.”
4. The user posted a failed `npm run dev` log showing Vite port 5173 in use and MongoDB `DBPathInUse` for `.data\db\mongod.lock`.
5. The user said the hero image was excellent but the content was too narrow with empty left and right space. The user asked for more UI enhancements, a different sign-in image, a stronger palette and theme, glassmorphism cards, and an iPhone-like liquid slide transaction.
6. The user asked what “dispute payment” meant and clarified that accepted bookings should only be cancellable by the owner.
7. The implementation changed the booking flow to worker request, owner approval, owner-only cancellation after approval and clear cash or UPI issue reporting.
8. The user said Nearby and Saved still sat at the top-left with empty window space and asked to verify all sections, alignment, padding and glassmorphism.
9. The implementation widened and centered the feeds, added responsive result grids, centered empty states, added original empty-state illustrations, strengthened glass surfaces and verified all major sections.
10. The current request is to create this complete project documentary so another agent can continue from scratch after the user uploads the same skills.

## Immediate next-agent checklist

1. Read this handoff and the original master prompt.
2. Read the skills the user uploads, especially the animated editorial website guidance.
3. Start the app from `K:\College_Demo` and verify `/api/health`.
4. Open the landing page, sign-in, Nearby, Saved, My Shifts, owner Today, owner Post shift, owner History, profiles and a booking slip.
5. Compare the result with the screenshots under `doc/captures/`.
6. Check 320px, 390px, 768px, 1024px, 1440px and 1920px widths, English and Tamil, and reduced motion.
7. Preserve the approval and privacy behavior before making visual changes.
8. Run lint, typecheck, unit tests, API integration tests and Playwright tests before handing off another change.

## Final handoff statement

The working product is Coworker. Its visual taste is editorial Chennai, warm ivory, cobalt, orange, turquoise, dark ink, expressive original illustration, clear typography, visible glass surfaces and restrained spring motion. Its core business rule is request then owner approval. A pending request can be withdrawn. A confirmed booking can be cancelled only by the owner. Cash and UPI are direct settlement methods, with issue reports for manual review. The next agent should treat this document, the master prompt, the uploaded skills and the current source tree as the project baseline.
