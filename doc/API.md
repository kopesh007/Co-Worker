# Local API

The web client talks to `/api` on its own origin. Vite proxies those requests to Express on loopback. Serve the built client and this same path behind a TLS reverse proxy when deploying. The backend sends JSON, except for the event stream. [Shared contracts](../shared/model.ts) define all field names and units.

## Sessions and registration

Start with `GET /session`. Persist its HttpOnly cookie using the browser cookie jar. Send its `csrf` value in `X-CSRF-Token` on **every** non-GET request, including login and search. Send JSON bodies using `Content-Type: application/json`. The 32 KiB body limit, strict request schemas and role checks apply server-side. Authentication and sign-out rotate the session ID and CSRF token. Always use values from the most recent session response.

| Method and path | Access and input | Result |
| --- | --- | --- |
| GET /health | Public | `{ok:true}` after a database ping |
| GET /session | Public, creates a guest session if needed | `{user,csrf,now,demo}`. A signed-out user is null. The ISO server time is UTC. |
| POST /register | `{name,phone,password,role}` | New session. Role is `owner` or `worker`. |
| POST /login | `{phone,password,role?}` | Session. If supplied, the role must match the account. |
| POST /logout | Current session | Fresh guest session |
| PUT /profile | Signed-in user, complete `Profile` | Session with updated profile |
| POST /demo/time | Local demo only, `{now: ISO timestamp with offset}` or `{now:null}` | Session reflecting this API process's clock. Null returns to real time. |

An account returns only `id, name, phone, role, profile?` to itself. Indian mobile numbers normalize to their 10 digits. Passwords require at least eight characters and at most 72 UTF-8 bytes. The API hashes passwords with bcrypt at cost 11. Guest sessions expire in one hour and signed-in sessions in seven days, measured in real time. Session IDs contain 32 random bytes, stored as digests in the database. Cookies use HttpOnly, SameSite=Lax and Secure in production or over HTTPS. Login and registration share a local limit of 20 failed attempts per source IP per 15 minutes. No phone verification occurs.

All profiles need `area` and `point`, a longitude-latitude pair. The owner profile requires `shopName, category, address` and accepts `opens, closes`. The worker profile accepts `skills, experience, languages, availability, categories, radius` and rejects a street address. A worker may read their own aggregate profile. A matched owner never receives the worker's coordinates.

## Openings

Calendar dates use `YYYY-MM-DD` and civil times use `HH:mm` in Asia/Kolkata. Money uses integer paise. A point is `[longitude, latitude]`. Allowed categories are Textiles, Bakery, Stationery, Grocery, Restaurant and Other.

`ShiftInput` requires `role, category, duties, area, address, point, skills, languages, instructions, date, start, end, basis, amount, method, due`. Use empty strings for absent skills, languages and instructions. Choose `hourly` or `fixed` and `Cash` or `UPI`. The amount must be positive and at most 100,000,000 paise. The start must be in the future and the end must fall later on the same date. The entire interval is paid. Hourly totals use `floor((amount × minutes + 30) / 60)`, rounded once, while fixed totals equal the input amount.

A **public shift** exposes `id, role, category, duties, area, skills, languages, date, start, end, basis, amount, method, due, shopName, version, total, minutes, startAt, endAt, status`. UTC instants are ISO strings. Owner responses add `address, point, instructions` and the linked `bookingId` when applicable. Search and saved results add `saved`. Only search results contain `distance` in metres. Names and duties are user-entered. Keep public text free of personal details. The API rejects common phone, coordinate, URL and copied work-address patterns, but arbitrary free text still needs moderation before public deployment.

| Method and path | Access and input | Result |
| --- | --- | --- |
| GET /shifts | Owner | This owner's shifts ordered by start |
| POST /shifts | Owner, `ShiftInput` and `Idempotency-Key` | One open shift, version 1, or the existing result for the same request |
| PUT /shifts/:id | Owning shop, `ShiftInput` plus `version` | Updated open shift with incremented version |
| POST /shifts/:id/withdraw | Owning shop, `{version}` | Withdrawn shift |
| GET /shifts/:id | Worker or owning shop | Current shift without reserving it |
| POST /shifts/search | Worker, `Search` | `{shifts,more}` |
| POST /shifts/:id/save | Worker, `{saved:boolean}` | `{ok:true}` |
| POST /shifts/:id/skip | Worker, `{skipped:boolean}` | `{ok:true}`. False restores the result. |
| GET /saved | Worker | Saved shifts with current availability, including filled or expired ones |
| POST /shifts/:id/accept | Worker, `{version,meeting?}` and `Idempotency-Key` | Reserve the opening as `REQUESTED`, pending owner approval |
| GET /requests/:key | Worker | `{booking}` or `{booking:null}` for this worker's own intent |

`Search` requires `date, point, radius`. The radius is in kilometres, greater than zero and at most 100. Optional filters are `from, to, category, basis, minimum, page, alternativeTo`. Minimum refers to total paise. The shift must fit entirely in the time window. Search excludes skipped and overlapping openings before pagination. Pages start at 1 and hold 12 items. The primary sort uses unrounded spherical distance, followed by start instant and stable ID. The database includes a one-micrometre tolerance for floating-point drift at the radius boundary. Only the final distance display is rounded. Pass the original filters and the taken shift ID as `alternativeTo` for up to three alternatives ranked by matching category, similarity of start and end, and distance.

### Concurrency

Use a fresh random UUID for each new publish or shift request intent. Use that same key and payload for retries, including after a timeout. Keys allow 8 to 128 letters, digits and `_.:-`. Keys bind to the actor and a digest of the validated request. A worker can check `GET /requests/:key` before retrying. A null result is a snapshot and the request could still commit, so retain the original key. Replaying a cancelled request returns the cancelled record.

Each worker request writes the existing worker profile's schedule revision before reading bookings. Within one snapshot transaction it checks the key and version, tests half-open schedule intervals, conditionally claims one future open shift, stores immutable public terms and a separate private worksite, links the request and inserts one alert per participant. An active-only unique index on shift ID provides a second guard. The official driver's transaction helper retries transient write conflicts. Committed requests reconcile uncertain outcomes. Approval, cancellation and completion lock the same profile before checking the exact active booking ID and version.

## Booking and feedback

| Method and path | Access and input | Result |
| --- | --- | --- |
| GET /bookings | Signed-in user | Own bookings, most recent scheduled start first |
| GET /bookings/:id | Participant | One booking |
| POST /bookings/:id/approve | Matched owner before start, `{}` | Confirms a pending request. Both participants gain access to contacts. |
| POST /bookings/:id/cancel | Worker before approval or owner before start, `{reason}` | Withdrawal reopens the shift. Owner cancellation closes it. A worker cancelling a confirmed booking receives HTTP 403 `OWNER_ONLY_CANCELLATION`. |
| POST /bookings/:id/complete | Matched owner after end, `{noShow:boolean}` | Completed booking or no-show report with released reservation |
| POST /bookings/:id/payment | Participant, `{action}` | Updated booking. Owner uses `paid`, worker uses `received` after paid, either can `dispute`. When the worker confirms `received` on an active `CONFIRMED` booking, the booking and shift close as `COMPLETED` immediately (even before `endAt`), releasing the schedule and revoking contacts. |
| POST /bookings/:id/review | Matched owner, completed booking | Updated booking. Send `{rating,comment,tags}` once, with integer 1–5, at most 300 comment characters and up to three known tags. Use `""` and `[]` for no comment or tags. |
| POST /bookings/:id/report | Participant, `{reason,reviewId?}` | Booking flagged for manual review. Only a worker may report a review on their own booking. |
| GET /workers/:id | Signed-in owner or the worker themself | `{count,rating,completed,reviews}`. Empty rating is null. Includes up to five visible reviews, no contact data. |
| GET /notifications | Signed-in user | Own `{id,kind,bookingId,at,read}` records |
| POST /notifications/read | Signed-in user, `{id}` or `{}` | `{ok:true}` after marking one or all own notifications |
| GET /events | Signed-in EventSource | Minimal `{id,version?}` invalidations. Refetch authorized records. |

A booking returns `id, shift, status, payment, history, reported` and optional `reason, review, workerId, contact`. The embedded public shift preserves the agreed terms. Use the top-level booking status for the current state. History entries include `action, by, at`. Unresolved reports are flagged, with details limited to local moderation. A review exposes `id, rating, comment, tags`. Owner views include the worker reference to retrieve anonymous feedback. The pending applicant summary exposes only the name and area to the owner. A request still pending at the start is returned as `EXPIRED` and no longer blocks overlapping work. Payment actions are unavailable until approval. A dispute records a report for manual review and locks payment updates, for both cash and UPI. During an active confirmed booking the contact block includes name, phone and locality. Workers receive shop address and reporting instructions. Owners receive experience, rating and any meeting point explicitly shared for that booking. The API drops contact access on cancellation, completion or no-show and removes the optional meeting point from the booking.

A shift may be `OPEN, BOOKED, EXPIRED, WITHDRAWN, CANCELLED, COMPLETED, NO_SHOW`. An unfilled post is expired at its start even if its stored status is still OPEN. A booking moves from `CONFIRMED` to `CANCELLED, COMPLETED` or `NO_SHOW` only by participant action (including worker receipt confirmation via `payment: 'received'`). Payment is separately `PENDING, PAID, RECEIVED` or `DISPUTED`. It records direct settlement claims. The app handles no funds or transfer verification.

Events use committed database change streams. Workers receive shift invalidations, owners receive their own shift changes and booking updates go only to participants. Notifications go to their recipients. No addresses, phone numbers, coordinates or counterparty IDs are in event payloads. A disconnected stream can recover via EventSource reconnection, focus refresh and periodic queries.

## Errors

The common error shape is `{code}`. Invalid input can include a list of `fields`. Do not display raw error codes as user copy.

| HTTP | Codes and handling |
| --- | --- |
| 400 | `INVALID_INPUT, INVALID_PROFILE, PROFILE_REQUIRED, PRIVATE_TEXT`. Keep drafts and correct the affected fields. |
| 401 | `INVALID_LOGIN, UNAUTHORIZED`. Reauthenticate. |
| 403 | `CSRF, FORBIDDEN`. Refresh session for CSRF or use the authorized role. |
| 404 | `NOT_FOUND`. Also returned for unrelated bookings or shops. |
| 409 | `SHIFT_TAKEN` takes precedence over stale version. Request filtered alternatives. `WORKER_BUSY` includes the worker's own `bookingId, startAt, endAt`. `TERMS_CHANGED` includes `locationChanged` when known. Fetch the new version and review again. `SHIFT_EXPIRED` covers closed or expired posts. |
| 409 | `PHONE_EXISTS, IDEMPOTENCY_MISMATCH, BOOKING_CLOSED, ALREADY_STARTED, TOO_EARLY, PAYMENT_CONFLICT, REVIEW_INELIGIBLE, ALREADY_REVIEWED`. Refetch state and correct the attempted action. |
| 413 / 429 | `INVALID_INPUT` for oversized bodies or `RATE_LIMITED` for repeated failed authentication |
| 503 | `RETRY`. Reconcile a pending request before retrying with its original key. |

## Local operations

The default development backend launches an actual single-member MongoDB replica with WiredTiger files in `.data/db` on `127.0.0.1:27117`. The helper downloads MongoDB 7.0.24 on first use. Set `MONGOMS_SYSTEM_BINARY` to use a compatible installed mongod executable. For Docker, run `docker compose up -d --wait` and configure the loopback URI from `.env.example`. Compose exposes only `127.0.0.1:27118`. The in-container member is `localhost:27017`. The outside driver uses `directConnection=true` to avoid discovery of the container's internal address. A production URI should name a dedicated database on a secure replica set whose members are reachable from the API. Startup checks a writable primary, transaction support and indexes. It never downgrades to standalone booking.

Only loopback `shiftnear_demo` connections outside production can seed or use the test clock. `DEMO_MODE=false` disables both. Set `DEMO_TIME` before the first start for a fixed morning. With the API running, `npm run db:reset` erases **all records in the seeded local demo collections**, including demo signups and sessions, and reseeds for the configured startup time or real day. The command requires a demo marker and preserves indexes. Use a separate URI for any data you intend to keep.

Run `npm run reports` locally with authorized database access to inspect unresolved reports. Report text can contain sensitive details. Review the booking history and speak with the participants outside the app. Use `npx tsx api/admin.ts hide-review REPORT_ID` when a reported review warrants removal from display and aggregates. After reviewing evidence, record the outcome with `npx tsx api/admin.ts resolve REPORT_ID "Resolution notes"`. This preserves the report and clears its unresolved flag. It does not change attendance, transfer money, assert receipt or add a negative rating. Production operations need a named, access-controlled moderation process, retention rules and a dispute-resolution policy.

Run `npm run test:api` for isolated Node HTTP tests against a temporary real replica. The printed `ExpectedRollbackInjection` failure is deliberate. Tests also start a second Node process, verify database records, exercise concurrent claims and restart both API and database. They do not connect to the development database.

Implementation references include the official [MongoDB driver transaction guide](https://www.mongodb.com/docs/drivers/node/current/crud/transactions/), [write conflict notes](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/), [partial index guide](https://www.mongodb.com/docs/manual/core/index-partial/), [geospatial aggregation guide](https://www.mongodb.com/docs/manual/reference/operator/aggregation/geonear/) and [OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
