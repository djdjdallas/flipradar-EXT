// FlipChecker API proxy policy
//
// Content scripts cannot call the API directly (CORS), so the service worker
// proxies for them. A proxy that fetches any URL it is handed is an SSRF-style
// hole, and a string-prefix check is not enough: "https://www.flipchecker.io.evil.com"
// starts with the API base URL.
//
// So callers send a PATH, never a URL, and it must be on this allowlist with an
// allowed method. The service worker builds the URL and attaches the token itself.

export const ALLOWED_API_ROUTES = {
  '/api/price-lookup': ['POST'],
  '/api/deals': ['POST'],
  '/api/extract': ['POST'],
  '/api/vision-extract': ['POST'],
  '/api/alerts': ['GET'],
  '/api/alerts/match': ['POST'],
  '/api/watchlist/alerts': ['POST'],
  '/api/usage': ['GET']
};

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
