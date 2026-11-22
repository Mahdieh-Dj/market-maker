# Didban project notes

Read this file before changing the project. Keep it updated when behavior,
architecture, setup commands, or known limitations change. Store project facts
and decisions here; never store tokens, environment secrets, or real user data.

## Product and design

- Persian (`lang="fa"`), right-to-left stock arbitrage dashboard named دیدبان.
- `index.html` is the approved visual reference. Preserve the dark green sidebar,
  light dashboard, restrained green accents, responsive table, and Persian labels.
- Stock columns: name, code, minimum bubble range, maximum bubble range, last
  price, last bubble, active status, and edit action. Price unit is rial; bubble unit is percent.
- Typography uses rem units with a 17px body/input baseline, 15px table rows,
  13–14px supporting text, and larger summary values. Preserve readable mobile
  sizes instead of shrinking labels to 8–10px.
- Stock table section title uses weight 800; column headings use weight 700.
  Table title, headings, and all cell text are black for contrast. Range/status
  badges keep their colored backgrounds while their text stays black.
  Neutral table surfaces use a subtle green tint: header #edf5ef, hover #f3f8f4,
  and footer/pagination #f6faf7.
- Use Persian number formatting. Display missing prices/bubbles as `—`; zero is
  a valid value. Range bounds are inclusive.

## Architecture

- npm workspaces: `apps/web` (Next.js 16 App Router/React 19) and `apps/api`
  (NestJS 11). Shared strict TypeScript configuration is at the repository root.
- Node 22.12+ on the 22.x line and npm 10+. `.nvmrc` selects Node 22.
- Prisma 7 and SQLite belong exclusively to the API. `Stock`, `User`, and
  `Session` already exist in `apps/api/prisma/schema.prisma`.
- Generated Prisma Client goes to `apps/api/src/generated/prisma`, uses CommonJS,
  and is ignored by Git. Use the better-sqlite3 adapter.
- Both CLI and runtime resolve SQLite paths using `src/config/database.ts`.
  Default database: `apps/api/prisma/dev.db`. Never reset/delete user data to
  resolve a migration problem. Commit migrations, not databases.
- Nest build cache lives inside `dist` so `deleteOutDir` cannot leave stale
  incremental build state that skips emitting files.

## Authentication and logging

- Nest exposes `/api/auth/login`, `/api/auth/me`, and `/api/auth/logout`.
- Passwords use scrypt. Eight-hour opaque sessions store SHA-256 token hashes in
  the database. The frontend stores the raw token only in an HTTP-only,
  SameSite=Lax cookie, Secure in production. No localStorage tokens.
- Next.js Server Actions handle login/logout. Server Components validate sessions
  through the API. Use `AuthGuard` on protected API controllers.
- The initial local account is managed by the idempotent Prisma seed. Setup and
  development credentials are documented in README.md. Seeding preserves
  existing users/passwords and does not add sample stocks.
- Swagger: `/api/docs`; JSON: `/api/docs-json`. Login, then use the returned token
  in Swagger's Bearer Authorize control.
- `setupApp` registers validation, Swagger, and the global HTTP logging
  interceptor. Request/response logs redact credentials and bound payload size.
  Nest guard rejections happen before interceptors and are not logged there.

## Stock list

- `GET /api/stocks?page=1&search=...` requires Bearer authentication.
- Fixed page size **10**. `page` is an integer from 1 to 1,000,000; `search` is
  optional (maximum 100 characters) and matches name or code.
- Response: `{ items, page, pageSize, total, totalPages }`. Decimal fields are
  exact strings; missing lastPrice/lastBubble are null. Empty results have
  totalPages 0. Out-of-range API pages return empty items.
- Sort by name ascending, then unique ID for stable pagination. Fetch count and
  rows in a transaction so metadata and records are consistent.
- `/dashboard` fetches stocks server-side using `API_URL` and the session cookie.
  Search/page live in URL parameters; search resets pagination. Pagination links
  preserve search. Out-of-range dashboard pages redirect to the final valid page.
- Dashboard uses actual database rows, not fixture data. In-range summary counts
  the current page and is labeled accordingly. Market observations refresh on the API cron below.
- Frontend feature files: `src/features/stocks/{api,stock-table,refresh-button}`.

## Commands and checks

```bash
nvm use
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

- Web: port 3000; API: port 3001, prefix `/api`.
- Copy each app's `.env.example` when setting up. Never overwrite existing env
  files. `API_URL` is the server-to-server address used by Next.js.
- `npm run typecheck`: both apps. `npm run build`: both production builds.
- `npm run test:api`: build API, then Node test runner on `apps/api/test/*.cjs`.
  Authentication/stock integration tests use temporary SQLite databases; logging
  tests check redaction, correlation, and error handling.
- Local HTTP listeners and the tsx seed runner's IPC socket may require sandbox
  escalation. Next.js builds can also require escalation for subprocesses.
- Keep README.md and this file aligned with completed changes. Add meaningful
  regression coverage for API/security behavior; avoid implementation-only tests.

## Recent implementation

- Implemented seeded login, revocable sessions, protected dashboard, and Swagger.
- Added global redacted request/response logging.
- Implemented authenticated stock listing, fixed-size pagination, search,
  decimal/null serialization, and the Persian dashboard table based on index.html.
- Added authenticated `POST /api/stocks` and a Persian create modal
  opened by the button above the table. Accepts name, code, minBubbleRange, maxBubbleRange, and isActive.
  Name/code are trimmed; names normalize Arabic Yeh/Kaf to Persian. Name max 200,
  code max 100 characters. Bubble ranges accept decimal strings or JSON numbers
  (maximum 32 characters after conversion, no scientific notation). Minimum must
  not exceed maximum; equal and negative ranges are supported. Duplicate codes
  return 409, invalid payloads 400, and success 201. New price/bubble values are null.
- Creation uses a Next.js Server Action, including Persian/Arabic digit
  normalization for the form's decimal inputs. Success revalidates the dashboard
  while preserving its current search/page; a new stock may be on another page.
- The create modal uses native dialog for focus trapping and a dimmed backdrop.
  Escape, backdrop click, close, and cancel dismiss it; dismissal is disabled
  during submission. Success closes it and shows a bottom-of-page success toast for three seconds.
  Failures show an error toast for three seconds while keeping the modal open;
  error toasts render inside the native dialog so they remain above its backdrop.
  A new result restarts the timer, including repeated identical errors.
  Reopening starts a fresh form. Body scrolling is locked while the modal is open.
- Native dialog close events are queued. The modal's onClose handler must ignore
  events when the dialog is already open again, so React Strict Mode's effect
  cleanup/replay does not immediately dismiss a freshly opened modal.
- Stock `isActive` is Boolean with database default true. The migration preserves
  existing stocks and marks them active. Create accepts an optional JSON boolean
  defaulting to true; null, strings, and numbers are rejected. List/create/edit
  responses include the flag. Inactive stocks remain visible in the list.
- `PATCH /api/stocks/:id` edits any subset of editable fields. Omitted fields,
  including isActive and market price/bubble values, remain unchanged. Range
  validation uses merged stored/new bounds inside a transaction. Invalid payloads
  return 400, duplicate codes 409, missing stocks 404. Authentication is required.
- The table has status and action columns. Each edit button reuses the create
  modal component with prefilled values and the same active switch, keyboard
  handling, and three-second success/error notifications. Create defaults the
  switch to on. Both Server Actions revalidate the current list after saving.
- The shared StockFormProvider owns the modal/toast outside individual rows so
  editing a name/code can move a stock outside the page/search without losing
  the notification. Focus falls back to the create button if the edited row leaves.
- `StockObservationService` is registered in `StocksModule`; `ScheduleModule.forRoot()`
  starts `stock-observation` at minute 15, hours 12–17 in Asia/Tehran, Saturday through Wednesday. No immediate
  startup run. The API must stay running; overlap prevention is process-local,
  so deploy a single API instance to avoid duplicate polling across replicas.
- Observes active stocks using the two TSETMC ETF/closing-price endpoints in
  `old/observation.usecase.ts`. Codes must be TSETMC InsCode values, not ISINs;
  ETF redemption data is required. Saves `pClosing` to lastPrice and decimal
  `(pClosing - pRedTran) / pRedTran * 100` to lastBubble together. No raw upstream blob
  storage. Inactive/unsupported stocks retain previous values.
- Five concurrent stock workers, 15-second request timeout, per-stock failure
  isolation, HTTP/payload/finite nonnegative price validation, positive redemption
  requirement. Zero closing price is valid. Update conditions recheck code and
  active status to avoid saving observations for recoded/disabled stocks.
- Cron logs updated/failed/skipped counts and warnings without upstream payloads.
  Dashboard refresh/reload reads observations; there is no browser polling.
  `stock-observation.cjs` tests the registered schedule and isolated SQLite updates
  using mocked market responses (no live upstream requests).
- Dashboard button «به‌روزرسانی قیمت و حباب» beside create calls authenticated
  `POST /api/stocks/observe` via a Server Action. It runs the same observation for
  all active stocks, returns 200 `{ updated, failed, skipped }`, revalidates the
  dashboard preserving search/page, and shows persistent Persian result counts.
  The button is disabled while pending; partial failures are shown as errors.
- Manual and scheduled runs share a process-local lock: overlapping manual
  requests return 409, scheduled ticks skip. Stock-load/report-save failures return 503;
  completion/failure releases the lock. The action waits up to two minutes and
  explains that a timed-out request may leave the API job running. Regression
  tests cover authentication, result counts, overlap, and lock release on error.
- Completed manual/scheduled runs append `StockObservation` records with timestamp,
  updated/failed/skipped counts, and `messages` as a JSON array of exact generated
  Persian Bale alert texts. Prepare messages even without Bale configuration;
  empty/no-alert runs store `[]`. Save the report before sending; delivery failures
  retain it and remain nonfatal. Records do not track confirmed delivery status.
  Storage failures return 503 and release the lock; previous stock updates remain.
  Additive migration `20261120120000_add_stock_observations` preserves existing data.
  No automatic retention cleanup yet.
- Authenticated `GET /api/stocks/observations?page=1` lists reports newest first
  (`createdAt` descending, then ID descending) with 10 reports per page. Page is
  1–1,000,000; count and rows share a transaction. Empty results have totalPages 0;
  out-of-range API pages return empty items. Swagger includes the response schema.
- Dashboard menu links to stocks (`/dashboard`) and the separate history table
  (`/dashboard/observations`). Client pathname selects the active link and breadcrumb;
  both menu entries remain accessible on mobile. The shared layout validates login.
- History renders Persian/Asia/Tehran timestamps, updated/failed/skipped counts,
  and expandable messages as escaped plain text in a responsive table. It uses
  its own `page` URL parameter with 10 rows per page, a refresh button, and a
  history-specific loading state. Invalid page values fall back to 1; excessive
  pages redirect to the final page. Empty reports/history have explicit states.
- Stocks no longer fetch history or use `observationPage`. Stock search/pagination
  keep `search`/`page`; manual observation revalidates both stock and history pages.
  No browser polling, API changes, or schema changes for this move.
- Bale alerts exclude observed stocks whose current stored bubble is within the
  current stored range, including both endpoints. Only strictly below/above values
  generate messages. Empty observed lists, all-failed runs, and all-in-range runs
  make no Bale requests while still saving a history row with empty messages.
  Integration coverage enables mocked Bale delivery and verifies inclusive bounds,
  equal/zero ranges, mixed reports, and range edits during market fetching.
- No stock delete endpoint/UI yet.

## Production handoff

- `docs/PRODUCTION.md` is the concise client deployment guide using PM2: Node 22,
  per-app env files, builds/migrations, initial seeding, a two-process ecosystem
  configuration, main addresses/health, logs, and updates. It replaces the earlier
  systemd guide and inline account-provisioning script.
- Current seed has fixed development credentials. The guide requires replacing
  them with client-chosen credentials before initial production seeding, keeping
  the edited seed private and out of commits. Seeding does not reset passwords;
  account credential environment variables are not supported.
- Deployment example keeps SQLite outside releases, uses exactly one API instance,
  requires public HTTPS with the API private, and preserves env/database data
  across updates. Documentation changes do not deploy or edit existing env/data.
