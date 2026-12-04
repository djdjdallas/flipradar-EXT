# FlipChecker cross-repository API contract

Source of truth for what the Chrome extension (`flipradar-EXT`) expects from the web app (`flipradar`).
Update this file and the route handler in the same change.

Verified against the `flipradar` route handlers (branch `fix/extension-bearer-auth`, based on `main` `fb26c15`).

**Auth for every row marked JWT:** `Authorization: Bearer <Supabase access token>`, attached by the
service worker. If an Authorization header is present the server uses only that: a bad or expired
token is `401` and it never falls back to cookies. The dashboard uses cookie sessions on the same routes.

| Endpoint | Method | Auth | Extension consumer | Notable errors |
|---|---|---|---|---|
| `/api/auth/refresh` | POST | none (refresh token in body) | service worker only | `400` missing token, `401` refresh failed |
| `/api/usage` | GET | JWT | service worker (30-min token check) | `401` |
| `/api/extract` | POST | JWT only | `aiExtractor.js` | `401`, `429` daily limit |
| `/api/vision-extract` | POST | JWT only | `visionExtractor.js` (disabled by flag, not on the allowlist) | `401`, `429`, `400` over 5MB |
| `/api/price-lookup` | POST | JWT | `api.js` `fetchPriceData` | `401`, `429` daily limit, `400` query under 2 chars |
| `/api/deals` | POST | JWT | `api.js` `saveDealToApi`, popup | `401`, `403` deal limit, `400` missing url |
| `/api/alerts` | GET | JWT | `alertChecker.js` | `401` |
| `/api/alerts/match` | POST | JWT | `alertChecker.js` | `401`, `404` alert not owned |
| `/api/watchlist/alerts` | POST | JWT | `watchlistScanner.js` (disabled) | `401`, `404` filter not owned |

Not called by the extension: `GET/PATCH/DELETE /api/deals`, `/api/watchlist/filters`, `/api/price-history`,
`/api/analytics`, `/api/checkout`, `/api/billing/portal` (the last two are cookie-only).

### `POST /api/extract` - AI text extraction
- **Input:** `{ pageText: string, url?: string }`
- **Output:** `{ title, price, originalPrice, location, seller, daysListed, condition, extractionMethod: 'ai', usage }`
- On a model/parse failure it still returns `200` with all fields `null` plus `error`. Treat null title/price as incomplete.
- Counts against the daily lookup limit

### `POST /api/vision-extract` - Screenshot extraction
- **Input:** `{ screenshot: <base64 jpeg, max 5MB>, url?: string }`
- **Output:** same shape as `/api/extract` with `extractionMethod: 'vision'`. Same `200`-with-nulls failure mode.

### `POST /api/price-lookup` - eBay price estimates
- **Input:** `{ query: string, category?: string, dealId?: string }`
- **Output:** `{ source, cached, query, prices: { low, high, avg, median, sample_count }, samples[], ebay_search_url, usage: { allowed, used, limit, remaining }, dealUpdated }`
- `source` by tier: free `estimate` (active listings less 20%), flipper `ebay_active` (less 15%), pro `ebay_sold`
- `429` `{ error: 'Daily limit reached', usage }` when over the daily limit
- Results cached 24 hours in `price_cache`

### `POST /api/deals` - Save a deal
- `extractionMethod` must be `graphql`, `ai`, `dom` or `meta`. The extension maps `vision` to `ai` and `document_title` to `meta`; anything else is sent as `null`.
- **Input (extension format):** `{ url, title, price, itemId, extractionMethod, location, sellerName, condition, description, images[], ebay_search_url, priceData: { ebayLow, ebayHigh, ebayAvg, soldCount } }`
- **Output:** `{ deal, isUpdate, format }`
- **Upsert:** if `itemId` matches an existing deal for the user it updates instead of duplicating
- **Deal limits:** free 25, flipper 1000, pro unlimited. Over the limit returns `403` `{ error: 'Deal limit reached', limit, tier }` and nothing is saved.
- **Profit:** `estimated_profit = (ebayEstimate * 0.87) - askingPrice`, calculated server-side

### `GET /api/usage` - Limits and usage
- **Output:** `{ tier, lookups: { used, limit, remaining, resets_at }, deals: { saved, limit }, limits }`

### `POST /api/auth/refresh` - Token refresh
- **Input:** `{ refresh_token }` **Output:** `{ access_token, refresh_token, expires_in }`
- Called only by the service worker. Not on the content-script allowlist.

### `GET /api/alerts`
- **Output:** `{ alerts: [{ id, search_query, max_price, is_active }] }` (active alerts only)

### `POST /api/alerts/match`
- **Input:** `{ alert_id, listing_title, listing_price, source_url }` **Output:** `{ match }`

### `POST /api/watchlist/alerts`
- **Input:** `{ filter_id, listing_title, listing_price, ebay_avg_price, estimated_profit, listing_url, fb_listing_id }`
- **Output:** `{ alert }` or `{ alert, duplicate: true }`

### Dashboard-only deal routes
- `GET /api/deals?limit&offset&status` returns `{ deals[], total, limit, offset }`
- `PATCH /api/deals` takes `{ id, status?, purchase_price?, sold_price?, notes? }`. On `sold`: `actual_profit = (sold_price * 0.84) - purchase_price`
- `DELETE /api/deals?id=<id>`

There is no API-key authentication. The `fr_` key system, `/api/api-key` and `profiles.api_key` were
removed in migration 008 and must not be reintroduced.

## Sign-in hand-off (interim)

| Step | Who | Detail |
|---|---|---|
| 1 | Extension | Opens `https://www.flipchecker.io/auth/extension?v=2` |
| 2 | Web app | User signs in (email or Google). Google returns to `/auth/extension` with cookies set; no tokens in a server redirect. |
| 3 | Web app | Navigates to `/auth/extension/callback#token=<access>&refresh_token=<refresh>&user=<json>` |
| 4 | Extension | Service worker reads the fragment from the tab URL, stores the three values, closes the tab |
| 5 | Web app | Callback page removes the fragment from the address bar and never starts analytics |

Without `v=2` (extensions before 1.4.0) step 3 uses the query string instead of the fragment.
The extension accepts either. `www.flipchecker.io` is the primary host; the apex redirects to it.

## Test evidence

| Suite | Where | Kind | Last result |
|---|---|---|---|
| `npm test` | `flipradar-EXT` | unit | 14 of 14 |
| `npm run test:e2e` | `flipradar-EXT` | real Chromium, mock API, fake facebook/ebay pages | 34 of 34 as shipped; 33 of 33 with the vision flag on in the test build |
| `npm run verify` | `flipradar-EXT` | build reproducibility and package contents | pass |
| `npm run test:auth` | `flipradar` PR 1 | real route handlers, real local Postgres with RLS, stand-in for Supabase Auth/PostgREST | 207 of 207 (84 of 135 on `main` before aborting) |
| `tests/analytics-redaction/redact.test.mjs` | `flipradar` PR 2 | unit | 10 of 10 |
| `tests/analytics-redaction/browser.mjs` | `flipradar` PR 2 | real Chromium, real `next dev`, analytics intercepted | 16 of 16 (2 of 10 on `main`) |

None of these ran against production, a real Facebook page, real eBay, Stripe, PostHog or a real Supabase project.
