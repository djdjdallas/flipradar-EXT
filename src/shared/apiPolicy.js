// FlipChecker API proxy policy
//
// Content scripts cannot call the API directly (CORS), so the service worker
// proxies for them. A proxy that fetches any URL it is handed is an SSRF-style
// hole, and a string-prefix check is not enough: "https://www.flipchecker.io.evil.com"
// starts with the API base URL.
//
// So callers send a PATH, never a URL, and it must be on this allowlist with an
// allowed method. The service worker builds the URL and attaches the token itself.

import { API_BASE_URL, VISION_EXTRACTION_ENABLED, WATCHLIST_SCANNER_ENABLED } from './constants.js';

// Routes for disabled features are not reachable at all, so a bug elsewhere
// cannot upload a screenshot or fire scanner alerts while the flag is off.
export const ALLOWED_API_ROUTES = {
  '/api/price-lookup': ['POST'],
  '/api/deals': ['POST'],
  '/api/extract': ['POST'],
  '/api/alerts': ['GET'],
  '/api/alerts/match': ['POST'],
  ...(VISION_EXTRACTION_ENABLED ? { '/api/vision-extract': ['POST'] } : {}),
  ...(WATCHLIST_SCANNER_ENABLED ? { '/api/watchlist/alerts': ['POST'] } : {})
};

/**
 * Build the request URL for an allowlisted path and prove it is on the API origin.
 * new URL(path, base) would happily resolve "//evil.com/x" or "https://evil.com"
 * to another host, so the result's origin is compared exactly (not by prefix).
 * @param {string} path
 * @returns {string|null} - Absolute URL, or null if it would leave the API origin
 */
export function buildApiUrl(path) {
  const api = new URL(API_BASE_URL);
  let url;
  try {
    url = new URL(path, api.origin);
  } catch {
    return null;
  }
  if (url.origin !== api.origin || url.pathname !== path || url.search || url.hash) return null;
  return url.href;
}

/**
 * Validate a proxy request against the allowlist.
 * @param {string} path - API path, e.g. "/api/deals"
 * @param {string} [method] - HTTP method (defaults to GET)
 * @returns {{ ok: true, path: string, method: string } | { ok: false, error: string }}
 */
export function validateApiRequest(path, method) {
  const m = String(method || 'GET').toUpperCase();

  // Exact match only: no query strings, traversal, absolute URLs or prototype keys.
  if (typeof path !== 'string' || !Object.prototype.hasOwnProperty.call(ALLOWED_API_ROUTES, path)) {
    return { ok: false, error: 'Path not allowed' };
  }
  if (!ALLOWED_API_ROUTES[path].includes(m)) {
    return { ok: false, error: 'Method not allowed' };
  }
  return { ok: true, path, method: m };
}
