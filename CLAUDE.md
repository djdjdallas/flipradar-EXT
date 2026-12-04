# FlipChecker Chrome Extension

This repo is the Chrome extension (Manifest V3). The second half of this file is a
reference for the companion web app (`flipradar` repo) that the extension talks to.

## Extension layout

- `src/background/service-worker.js` - auth storage, token refresh, API proxy, screenshot capture
- `src/content/` - Facebook Marketplace content script (entry: `main.js`), eBay sold-page reader
- `src/popup/` - toolbar popup
- `src/shared/` - pure modules shared by all three bundles (constants, proxy allowlist, save states, validation)
- `dist/` - esbuild output, committed, referenced by `manifest.json`. Never edit by hand.
- `tests/` - `npm test` (unit, Node test runner), `npm run test:e2e` (Playwright + mock API)

Commands: `npm run build`, `npm run watch`, `npm test`, `npm run test:e2e`, `npm run package` (zip for the Web Store).
Always run `npm run build` and commit `dist/` after changing `src/`.

## Extension rules (do not regress)

- **Auth is Supabase JWT + refresh token only.** The `fr_` API-key system was removed from
  the backend (migration 008). Do not add `X-API-Key` headers or `/api/api-key` calls.
- **Only the service worker touches tokens.** Content scripts and the popup send
  `{ type: 'apiRequest', path, method, body }`. They never send a URL or an `Authorization` header.
  New endpoints must be added to the allowlist in `src/shared/apiPolicy.js`.
- **Token refresh is single-flight** in the service worker (refresh tokens rotate, so concurrent
  refreshes would log the user out). Do not add refresh logic anywhere else.
- **Sign-out clears `AUTH_STORAGE_KEYS`** (`authToken`, `refreshToken`, `user`). Add any new credential key there.
- **No valuation without market data.** Never derive a price range from the seller's asking price.
  Show "Insufficient market data" instead.
- **A listing needs both title and price** (`isCompleteListing`) before a lookup. Otherwise show the confirm form.
- **eBay sold data is matched by exact key** (`soldQueryKey`). No fuzzy or word-overlap reuse.
- **One fee multiplier**: `EBAY_FEE_MULTIPLIER` in `src/shared/constants.js`. Long term the backend should return profit.
- **Page-world data is untrusted** (`window.postMessage` from the GraphQL interceptor, URL params on eBay).
  Sanitize it and insert it with `textContent` / `escapeHtml`, never raw `innerHTML`.
- **Screenshots are bound to the requesting tab** and discarded if the tab or URL changed.
- The watchlist scanner is disabled (`WATCHLIST_SCANNER_ENABLED`). The GraphQL interceptor, eBay reader
  and DOM cascade are scheduled for removal in V2. Do not extend them.

## Known gaps

- Login still receives tokens as URL query params on `/auth/extension/callback`. Needs a web app change
  (single-use code exchange).
- `captureVisibleTab` needs `activeTab` or `<all_urls>`. The manifest has neither for a click on the in-page
  Check Flip button, so vision extraction only works if the user clicked the toolbar icon on that tab first.
  Otherwise it fails closed and the cascade falls through to text extraction.
- Tokens live in `chrome.storage.local`, which content scripts can read (isolated world, not page scripts).
- The web app must accept `Authorization: Bearer <jwt>` on every endpoint below. That needs the
  `fix/extension-bearer-auth` change in `flipradar` deployed. Before it, only `/api/extract`,
  `/api/vision-extract` and `/api/auth/refresh` work from the extension; the rest return 401.

---

# FlipChecker Web - Reference

## What FlipChecker Is

FlipChecker is a SaaS platform + Chrome extension for Facebook Marketplace flippers. Users browse FB Marketplace, and the extension overlays real-time eBay pricing data so they can instantly see profit potential. The web app provides a dashboard to track deals, manage subscriptions, and configure alerts.

**Stack:** Next.js 16 (App Router) · React 19 · Supabase (auth + Postgres) · Stripe (subscriptions) · Tailwind CSS + shadcn/ui · Anthropic Claude (AI extraction) · eBay Browse API

---

## Cross-Repository API Contract

Verified against the `flipradar` route handlers (branch `fix/extension-bearer-auth`, based on `main` `fb26c15`).

**Auth for every row marked JWT:** `Authorization: Bearer <Supabase access token>`, attached by the
service worker. If an Authorization header is present the server uses only that: a bad or expired
token is `401` and it never falls back to cookies. The dashboard uses cookie sessions on the same routes.

| Endpoint | Method | Auth | Extension consumer | Notable errors |
|---|---|---|---|---|
| `/api/auth/refresh` | POST | none (refresh token in body) | service worker only | `400` missing token, `401` refresh failed |
| `/api/usage` | GET | JWT | service worker (30-min token check) | `401` |
| `/api/extract` | POST | JWT only | `aiExtractor.js` | `401`, `429` daily limit |
| `/api/vision-extract` | POST | JWT only | `visionExtractor.js` | `401`, `429`, `400` over 5MB |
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

---

## Authentication

Supabase session tokens only.

- User logs in via `/auth/extension` in the web app
- Page redirects to `/auth/extension/callback?token=...&refresh_token=...&user=...`
- The service worker reads the tokens from that URL (exact origin and path check), stores them in
  `chrome.storage.local` and closes the tab
- Requests carry `Authorization: Bearer <access_token>`
- On a `401` the service worker calls `/api/auth/refresh` once and retries

---

## Database Schema (Key Tables)

### `profiles`
- `id` (UUID, matches auth.users), `email`, `tier` (free/flipper/pro)
- `stripe_customer_id`, `stripe_subscription_id`, `subscription_status`
- `lookups_used_today`, `lookups_reset_at`, `deals_saved_count`

### `deals`
- `user_id`, `fb_listing_id` (unique per user for dedup)
- `extraction_method` (graphql/ai/dom/meta)
- `source_url`, `listing_title`, `user_asking_price`
- `location`, `seller_name`, `condition`, `description`, `images` (JSONB)
- `ebay_estimate_low/high/avg`, `ebay_search_url`, `estimated_profit_low/high`
- `status` (watching/contacted/purchased/sold/passed/expired)
- `purchase_price`, `sold_price`, `actual_profit`, `notes`

### `price_cache`
- `search_query`, `source`, `price_low/high/avg/median`, `sample_count`
- `expires_at` (24h TTL), shared across all users

### `alerts` / `alert_matches`
- Price alert definitions and triggered match notifications

---

## Tier System

| | Free | Flipper ($19/mo) | Pro ($39/mo) |
|---|---|---|---|
| Price lookups/day | 10 | 150 | 10,000 |
| Saved deals | 25 | 1000 | Unlimited |
| Price alerts | 1 | 20 | 100 |
| Watchlist filters | 1 | 20 | 100 |
| eBay data | Active listings less 20% (`estimate`) | Active listings less 15% (`ebay_active`) | Sold listings (`ebay_sold`) |

Limits are as enforced in code (`increment_usage`, `get_tier_limits`, route handlers), which may differ from the pricing page.

---

## Key Business Logic

- **Profit estimation:** `(ebayPrice * 0.87) - askingPrice` (13% eBay+PayPal fees). The extension uses the same 0.87 via `EBAY_FEE_MULTIPLIER`.
- **Actual profit (on sale):** `(soldPrice * 0.84) - purchasePrice` (16% total fees)
- **eBay price calculation:** Fetches active listings, strips outliers at 10th/90th percentile, calculates low/high/avg/median
- **Usage tracking:** RPC function `increment_usage()` checks tier limits before allowing lookups and extractions (service role only since migration 007)
- **Daily reset:** `reset_daily_usage()` resets counters (cron-triggered)

---

## Environment Variables (Web App)

```
NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
EBAY_APP_ID / EBAY_CERT_ID
ANTHROPIC_API_KEY
STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET / STRIPE_PRICE_FLIPPER / STRIPE_PRICE_PRO
NEXT_PUBLIC_APP_URL
```
