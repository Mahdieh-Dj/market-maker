Server-rendered stock list backed by the authenticated NestJS API.
`api.ts` fetches data using the HTTP-only session cookie, `stock-table.tsx` renders
all six fields plus URL-based search/pagination, and `refresh-button.tsx` refreshes server data.
Page size is fixed at 10. Decimal API values are strings; missing values are null.

`observe-stocks-button.tsx` invokes the authenticated market-observation Server
Action for all active stocks. Pending state disables repeated submissions;
updated/failed/skipped counts remain visible after completion. The action
revalidates the dashboard without changing its search or page.

`observation-table.tsx` renders authenticated observation history on the separate
`/dashboard/observations` page, newest first, with Tehran dates, result counts,
and expandable plain-text messages. History uses its own `page` parameter and
10 rows per page; invalid values default to 1 and excessive pages redirect to the
last available page. Empty history and reports without messages have explicit
states. The stock page only fetches stocks. Manual observation revalidates both
pages. Shared navigation highlights the current route, updates the breadcrumb,
and remains available on mobile; the shared layout protects direct history access.
