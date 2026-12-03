// FlipChecker Configuration Constants

// IDs for DOM elements
export const OVERLAY_ID = 'flipchecker-overlay';
export const TRIGGER_BUTTON_ID = 'flipchecker-trigger';

// API base URL and fee multiplier live in src/shared/constants.js (single source
// of truth shared with the service worker and popup)
export { API_BASE_URL, EBAY_FEE_MULTIPLIER } from '../shared/constants.js';

// Cache Configuration
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// Local Storage Limits
export const MAX_LOCAL_DEALS = 100;

// Timing Constants
export const DEBOUNCE_MS = 100;
export const MIN_WAIT_MS = 500;
export const CONTENT_WAIT_TIMEOUT_MS = 5000;
export const DOM_SETTLE_DELAY_MS = 1000;

// Extraction Limits
export const PAGE_TEXT_MAX_LENGTH = 10000;
export const TITLE_MIN_LENGTH = 5;
export const TITLE_MAX_LENGTH = 300;
export const PRICE_MIN_VALUE = 5;
export const PRICE_MIN_FONT_SIZE = 14;

// Watchlist Scanner
// Disabled: it spends the user's daily lookups automatically on search pages and
// is being replaced by backend deal discovery. Flip to true only for local testing.
export const WATCHLIST_SCANNER_ENABLED = false;
export const WATCHLIST_SCAN_DELAY_MS = 500;
export const WATCHLIST_SCANNED_TTL_MS = 60 * 60 * 1000; // 60 minutes
export const WATCHLIST_MAX_SCANS_PER_PAGE = 10;
