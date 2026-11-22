# Didban · دیدبان

Persian stock arbitrage panel with a Next.js frontend, NestJS API,
Prisma/SQLite persistence, and session-based login. The original `index.html` remains the
approved design reference.

## Production deployment

For client/server handoff, follow [the production deployment guide](docs/PRODUCTION.md).
It covers environment files, installation/build, database setup, PM2, main page
addresses, logs, and updates. Configure client login credentials before first seeding.

## Workspace

```text
.
├── index.html                  # Original UI prototype
├── apps/
│   ├── web/                    # Next.js App Router, React, TypeScript
│   │   ├── public/
│   │   └── src/
│   │       ├── app/
│   │       │   ├── (auth)/login/
│   │       │   └── (panel)/dashboard/
│   │       ├── components/     # Reusable UI
│   │       ├── features/       # Auth and stocks UI
│   │       └── lib/            # Frontend utilities and API configuration
│   └── api/                    # NestJS, TypeScript
│       ├── prisma/             # SQLite schema, migrations, and seed
│       ├── prisma.config.ts
│       └── src/
│           ├── common/
│           ├── config/
│           ├── generated/      # Prisma Client; generated, not committed
│           ├── prisma/         # Injectable database service
│           └── modules/
│               ├── auth/
│               ├── users/
│               ├── stocks/
│               └── health/
├── package.json                # npm workspaces and orchestration
└── tsconfig.base.json
```

Next.js owns the UI. NestJS owns authentication, business logic, and all database
access. SQLite and Prisma stay inside the API workspace. No database or secret
is exposed to the frontend.

## Local setup

Requires Node.js **22.12+ on the 22.x line** and npm **10+**. With nvm installed:

```bash
nvm install
nvm use
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

- Frontend: <http://localhost:3000> (redirects to `/login`).
- Stock dashboard: <http://localhost:3000/dashboard>.
- Swagger UI: <http://localhost:3001/api/docs>.
- OpenAPI JSON: <http://localhost:3001/api/docs-json>.
- API health: <http://localhost:3001/api/health>.
- SQLite file: `apps/api/prisma/dev.db` (ignored by Git).

The environment examples work locally. API configuration also has local defaults,
so Prisma generation and builds do not require an environment file. Relative
SQLite URLs resolve against `apps/api/prisma` in both the CLI and running API.
Absolute file paths are supported. Keep migrations in version control; keep the
database file out of version control. Commit `package-lock.json` after the first
successful install and use `npm ci` for subsequent reproducible installs.

## Commands

| Command                                    | Purpose                                                    |
| ------------------------------------------ | ---------------------------------------------------------- |
| `npm run dev`                              | Run web and API together                                   |
| `npm run dev:web` / `npm run dev:api`      | Run one application                                        |
| `npm run typecheck`                        | Generate Next/Prisma types and check both applications     |
| `npm run build`                            | Build both applications                                    |
| `npm run db:validate`                      | Validate the Prisma schema                                 |
| `npm run db:generate`                      | Generate Prisma Client                                     |
| `npm run db:migrate -- --name description` | Create/apply a development migration                       |
| `npm run db:deploy`                        | Apply committed migrations for deployment                  |
| `npm run db:studio`                        | Inspect the SQLite database                                |
| `npm run db:seed`                          | Create the initial account if absent                       |
| `npm run test:api`                         | Build API and run isolated API/logging/market-update tests |

After a build, start each app in separate processes:

```bash
npm run start --workspace=@didban/api
npm run start --workspace=@didban/web
```

## Login and sessions

For local development, run `npm run db:seed` after migrations and client generation.
Development account definitions are in `apps/api/prisma/seed.ts`. For production,
follow the initial login setup in [the deployment guide](docs/PRODUCTION.md#2-install-and-build).

The seed hashes the password with scrypt and does not overwrite an existing
account. Re-running it keeps the same user and password hash. No stock data is seeded.

The Persian login page uses a Next.js Server Action to call the NestJS login API.
Only the server sees the returned token; the browser receives an HTTP-only,
SameSite=Lax session cookie. The cookie uses Secure in production, so production
hosting requires HTTPS. Sessions expire after eight hours and only token hashes
are stored in SQLite. Logout revokes the session before clearing the cookie.
An API outage during logout is reported so the user can retry revocation.

Both the dashboard layout and page validate the session through the API. Invalid
or expired sessions redirect to `/login`. The login page redirects signed-in
users to `/dashboard`. `API_URL` in `apps/web/.env.local` configures the internal
server-to-server API address; it defaults to `http://localhost:3001/api`.
The original `NEXT_PUBLIC_API_URL` remains available for future public API calls.

## API and Swagger

| Method | Endpoint                          | Authentication                    |
| ------ | --------------------------------- | --------------------------------- |
| POST   | `/api/auth/login`                 | Username/password JSON            |
| GET    | `/api/auth/me`                    | Bearer session token              |
| POST   | `/api/auth/logout`                | Bearer session token; returns 204 |
| GET    | `/api/stocks?page=1&search=...`   | Bearer session token              |
| POST   | `/api/stocks`                     | Bearer session token              |
| PATCH  | `/api/stocks/:id`                 | Bearer session token              |
| POST   | `/api/stocks/observe`             | Bearer session token              |
| GET    | `/api/stocks/observations?page=1` | Bearer session token              |
| GET    | `/api/health`                     | Public                            |

In Swagger, execute `POST /api/auth/login` with the seeded credentials. Copy the
returned `accessToken`, click **Authorize**, and paste the token without the
`Bearer` prefix. You can now test `/api/auth/me` and `/api/auth/logout`. The token
is opaque, not a JWT. Login validates input, rejects unexpected fields, and limits
attempts to ten per minute per source IP in each API process.

## Request and response logs

The global `HttpLoggingInterceptor` writes JSON entries to the backend terminal
under the `HttpLoggingInterceptor` logger context. Each controller request logs
method, path, parameters, query, and request body. Its response logs status,
body, and duration in milliseconds. A generated `requestId` links both entries
and is returned in the `X-Request-ID` response header.

Passwords, password hashes, tokens, authorization/cookie headers, API keys, and
secrets are recursively redacted. Payload depth, field counts, and string lengths
are bounded. Successful responses use LOG, HTTP errors use WARN, and unexpected
server errors use ERROR without exposing internal exception messages. Logging
does not modify API responses.

Nest guards run before interceptors, so guard rejections (including missing
sessions and rate limits), unmatched routes, and Swagger's directly served
assets are outside this interceptor's scope. Validation errors and exceptions
from controller handlers are logged.

## Verification

`npm run test:api` uses a temporary SQLite database, applies the committed
migrations, runs the seed twice, and checks password hashing, successful login,
invalid credentials, request validation, missing/forged/expired sessions,
logout revocation, Swagger, rate limiting, and stock pagination/search/validation. It never changes the development
database. `npm run typecheck` checks both apps; `npm run build` builds both.

## Stock list and pagination

The existing Prisma `Stock` table is used by `GET /api/stocks`. Authenticate with
the same Bearer session as the auth endpoints. The endpoint is documented in
Swagger under **Stocks**.

- `page`: optional positive integer, defaults to 1 (maximum 1,000,000).
- `search`: optional stock name or code substring, maximum 100 characters.
- Page size is fixed at **10**; there is no caller-controlled page-size parameter.
- Response: `{ items, page, pageSize, total, totalPages }`.
- Rows are ordered by name, then ID. Counts reflect the current search.
- Decimal fields are strings; missing last prices/bubbles are null.
- Empty results return `items: []`, `total: 0`, and `totalPages: 0`.
- Requests beyond the last page return an empty list with the original page.

The dashboard reads this API on the server, using the HTTP-only session cookie.
It includes all six stock fields, Persian numbers, range highlighting, search,
refresh, and previous/next links that retain the search. Search starts at page 1.
Invalid frontend page numbers use page 1; pages beyond the end redirect to the
last valid page. The in-range summary explicitly counts stocks on the current
page. Missing data is displayed as `—`, and zero is displayed as a number.

No demonstration stocks are inserted into your database. If it is empty, the
panel displays an empty state. Existing stock records are displayed immediately;
you can inspect or add development records with `npm run db:studio`.

## Create a stock

Use **افزودن سهم** above the dashboard list to open the modal form. Enter name, code,
minimum bubble range, and maximum bubble range, then submit. Persian/Arabic
numerals are accepted by the form. Escape, clicking outside, or Cancel closes
the modal. Successful creation closes it and displays a success notification at
the bottom of the page. Errors appear as notifications while the modal stays
open. Each notification disappears automatically after three seconds.
A successful submission refreshes the list
and summary while retaining the current search/page. The new record may appear
on another page or outside the current search.

The authenticated `POST /api/stocks` endpoint is also available in Swagger:

```json
{
  "name": "فولاد مبارکه اصفهان",
  "code": "IRO1FOLD0001",
  "minBubbleRange": "-3",
  "maxBubbleRange": "3",
  "isActive": true
}
```

The response is the created stock with status 201. Last price and last bubble
start as null. Codes must be unique (duplicate: 409). Name and code are required,
trimmed, and limited to 200/100 characters. Decimal ranges accept JSON numbers or
decimal strings up to 32 characters; scientific notation is not accepted. Minimum
must be less than or equal to maximum; negative values and zero are allowed.
Invalid fields, reversed ranges, or unexpected fields return 400. The active-status migration adds `isActive` with default true, preserving existing
rows and marking them active. Run `npm run db:migrate` on other development
checkouts or `npm run db:deploy` when deploying committed migrations.

## Edit stocks and active status

Each row has a **ویرایش** action that opens the same modal as creation, prefilled
with that stock's name, code, bubble range, and active switch. Saving refreshes the
list and shows a three-second success/error notification. The table displays
**فعال** / **غیرفعال**; inactive stocks remain in the list.

`isActive` is an optional JSON boolean on creation and defaults to `true`. The
create form's toggle starts enabled. Set it to `false` to create an inactive stock.

Use authenticated `PATCH /api/stocks/:id` to edit any subset of these five fields.
Omitted fields remain unchanged, including an inactive status and market prices.
The API checks the merged minimum/maximum range, rejects duplicate codes with
409, and returns 404 for missing stocks. Null values and nonboolean active flags
are rejected with 400. Both endpoints are documented in Swagger.

## Scheduled stock observations

While the NestJS API is running, `stock-observation` runs at minute **15**, hourly from **12:15 through
17:15** (Asia/Tehran), Saturday through Wednesday. The first run is at the next
scheduled boundary; starting the API does not trigger an immediate refresh.
The job uses Nest's [task scheduler](https://docs.nestjs.com/techniques/task-scheduling).

For each active stock, it requests these TSETMC endpoints, following
`old/observation.usecase.ts`:

- `https://cdn.tsetmc.com/api/Fund/GetETFByInsCode/{code}`
- `https://cdn.tsetmc.com/api/ClosingPrice/GetClosingPriceInfo/{code}`

The stock code must be the TSETMC numeric instrument code (`InsCode`), rather
than an ISIN such as `IRO1FOLD0001`. The calculation requires an ETF redemption
value; unsupported instruments retain their previous observations.

`lastPrice` is the closing price (`pClosing`, rial), and `lastBubble` is
`(pClosing - pRedTran) / pRedTran * 100`, calculated with decimal arithmetic.
Both values are saved together. Editable fields and inactive stocks remain
unchanged. Raw upstream payloads are not stored.

Every completed manual or scheduled run appends a `StockObservation` row with
`createdAt`, `updated`, `failed`, `skipped`, and `messages` (a JSON array of the
exact Persian alert texts, including message splitting). Reports are saved before
Bale delivery and retained if delivery fails. Alert messages are generated and
stored even when Bale is not configured; no out-of-range observations means an
empty array. Stocks within their current saved bubble range (including either
boundary) are excluded from alerts. Bale receives no request when there are no
successful observations or all observed stocks are in range; old values from
failed observations are never used for alerts. These rows record generated
reports, not confirmed delivery status.
Runs that fail to load stocks or save the report return 503 rather than recording
a completed run; stock updates already made are retained. No automatic retention
cleanup is provided. Reports appear in the dashboard history section and can also
be inspected with `npm run db:studio`.
Apply the additive migration with `npm run db:deploy` before starting the updated API.

Requests have a 15-second timeout; at most five stocks are processed concurrently.
HTTP errors, malformed payloads, negative/nonfinite prices, and zero redemption
values preserve previous observations and log a warning. Other stocks continue.
A stock disabled or recoded during a request is skipped when saving.
Completion logs contain updated/failed/skipped counts. Overlapping scheduled runs
are skipped within one API process; run a single API instance to avoid duplicate
polling across replicas. No requests run while the API is stopped.

Use **به‌روزرسانی قیمت و حباب** beside **افزودن سهم** to run the same job
immediately for all active stocks, across every page and search. The button is
disabled while running and displays updated/failed/skipped counts on completion,
including partial failures. The dashboard refreshes while preserving search/page.
The result stays visible until the next attempt or navigation.

The authenticated `POST /api/stocks/observe` endpoint returns status 200 with
`{ updated, failed, skipped }`. Manual and scheduled updates share one process-local
lock: a manual request during either kind of run returns 409; a scheduled tick
during a manual run is skipped. Failure to load stocks or save the report returns 503 and releases
the lock. Individual market failures are counted in the normal result.
The Server Action waits up to two minutes; a timeout does not cancel the API job,
and the message advises reloading the list to check progress.

Reload the dashboard or use its list refresh button to see scheduled observations.
The browser does not automatically poll for changes.

## Observation history

Open **تاریخچه پایش** from the dashboard menu to view the table at
`/dashboard/observations`. It shows saved runs, newest first,
with Persian dates/times in Asia/Tehran and updated/failed/skipped counts. Expand
**مشاهده پیام‌ها** to read the exact stored alert messages. A report without alerts
shows an explicit empty-message state. Stored messages do not confirm delivery.

History has 10 reports per page, controlled by `page` in its own URL (for example,
`/dashboard/observations?page=2`). Invalid page values fall back to 1; pages beyond
the final available page redirect to the final page. The stock page keeps its
own `page` and `search` parameters and no longer fetches or displays history.
Both menu links remain available on mobile, with the current page highlighted
and named in the breadcrumb. Use the refresh button to reload history; manual
observation runs revalidate both pages. Direct history access requires login.

Authenticated `GET /api/stocks/observations?page=1` returns
`{ items, page, pageSize, total, totalPages }`. Items contain `id`, ISO `createdAt`,
`updated`, `failed`, `skipped`, and `messages` (string array). The API validates
pages from 1 to 1,000,000, fixes the page size at 10, and sorts by timestamp then
ID descending. Counts and rows are read in a transaction. Empty history has
`totalPages: 0`; out-of-range API pages return empty items. Swagger documents it.

## Notes for future work

[AGENTS.md](./AGENTS.md) records architecture, conventions, commands, decisions, and
completed work. Keep them
current as implementation progresses.

## Remaining work

Stock deletion is not implemented yet.
The login and stock-list dashboard follow the approved `index.html` design.
