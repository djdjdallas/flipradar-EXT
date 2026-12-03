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
- Response shapes below are what the extension code consumes. They have not been re-verified against the
  current web app.

---

# FlipChecker Web - Reference

## What FlipChecker Is

FlipChecker is a SaaS platform + Chrome extension for Facebook Marketplace flippers. Users browse FB Marketplace, and the extension overlays real-time eBay pricing data so they can instantly see profit potential. The web app provides a dashboard to track deals, manage subscriptions, and configure alerts.

**Stack:** Next.js 16 (App Router) · React 19 · Supabase (auth + Postgres) · Stripe (subscriptions) · Tailwind CSS + shadcn/ui · Anthropic Claude (AI extraction) · eBay Browse API

---

## API Endpoints the Extension Calls

All endpoints require a Supabase JWT: `Authorization: Bearer <access_token>`. The service worker attaches it.

### `POST /api/extract` — AI-Powered Data Extraction
- **Input:** `{ content: string }` (page text/HTML)
- **Output:** `{ title, price, originalPrice, location, seller, daysListed, condition, extractionMethod: 'ai' }`
- Uses Claude Sonnet to parse FB listing data from raw page content
- Detects price drops (strikethrough prices)

### `POST /api/price-lookup` — eBay Price Estimates
- **Input:** `{ query: string, category?: string, dealId?: string }`
- **Output (as consumed by the extension):** `{ source, prices: { low, high, avg, median, sample_count }, samples[], ebay_search_url, usage: { used, limit } }`
- `429` when the daily lookup limit is reached
- Fetches active eBay listings via Browse API, removes outliers (10th-90th percentile)
- Caches results for 24 hours in `price_cache` table
- If `dealId` provided, auto-updates the deal with price data
- **Tier-based discount factor:** free=20%, flipper=15%, pro=10% (applied to active listing prices to estimate actual sale prices)

### `POST /api/deals` — Save a Deal
- **Supports two payload formats:**
  - **New format (camelCase, preferred):** `{ url, title, price, itemId, extractionMethod, location, seller, condition, priceData: { ebayLow, ebayHigh, ebayAvg, ebaySearchUrl } }`
  - **Legacy format (snake_case):** `{ source_url, user_title, user_asking_price, ebay_estimate_low, ... }`
- Auto-detects format via presence of `itemId`/`extractionMethod`/camelCase fields
- **Upsert:** If `fb_listing_id` (from `itemId`) matches existing deal for user, updates instead of duplicating
- **Deal limits:** free=25, flipper=500, pro=unlimited. Over the limit returns `403` (the extension also treats `429` as a limit). The deal is then not saved anywhere.
- **Profit calculation:** `estimated_profit = (ebayEstimate * 0.87) - askingPrice`

### `GET /api/deals` — List Deals
- **Query params:** `limit`, `offset`, `status`
- **Output:** `{ deals[], total }`

### `PATCH /api/deals` — Update Deal
- **Input:** `{ id, status?, purchase_price?, sold_price?, notes? }`
- Status options: `watching`, `contacted`, `purchased`, `sold`, `passed`, `expired`
- On "sold": calculates `actual_profit = (sold_price * 0.84) - purchase_price`

### `DELETE /api/deals` — Remove Deal
- **Input:** `{ id }`

### `GET /api/usage` — Check Limits
- **Output:** `{ tier, lookupsUsed, lookupsLimit, lookupsRemaining, dealsSaved, dealsLimit }`

### `POST /api/vision-extract` - Screenshot Extraction
- **Input:** `{ screenshot: <base64 jpeg>, url }` **Output:** same shape as `/api/extract`

### `POST /api/auth/refresh` - Token Refresh
- **Input:** `{ refresh_token }` **Output:** `{ access_token, refresh_token }`
- Called only by the service worker. Not on the content-script allowlist.

### `GET /api/alerts`, `POST /api/alerts/match`, `POST /api/watchlist/alerts`
- Alert definitions and match reporting

The API-key endpoints (`/api/api-key`) and `profiles.api_key` were removed in migration 008.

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
| Price lookups/day | 10 | 100 | 500 |
| Saved deals | 25 | 500 | Unlimited |
| Price alerts | 1 | 10 | 50 |
| eBay data | Active listings (20% discount) | Active listings (15% discount) | Active listings (10% discount) |

---

## Key Business Logic

- **Profit estimation:** `(ebayPrice * 0.87) - askingPrice` (13% eBay+PayPal fees). The extension uses the same 0.87 via `EBAY_FEE_MULTIPLIER`.
- **Actual profit (on sale):** `(soldPrice * 0.84) - purchasePrice` (16% total fees)
- **eBay price calculation:** Fetches active listings, strips outliers at 10th/90th percentile, calculates low/high/avg/median
- **Usage tracking:** RPC function `increment_usage()` checks tier limits before allowing lookups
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
