// FlipChecker API client (content script side)
//
// Content scripts never build API URLs or handle the bearer token. They ask the
// service worker to call an allowlisted path; it attaches the token, refreshes
// it on 401 and retries. See src/shared/apiPolicy.js for the allowlist.

import { setState } from './state.js';

/**
 * Call the FlipChecker API through the service worker.
 * Always resolves (never rejects) with a uniform shape.
 *
 * @param {string} path - Allowlisted API path, e.g. "/api/deals"
 * @param {string} [method='GET']
 * @param {object} [body] - JSON body for non-GET requests
 * @returns {Promise<{ok: boolean, status: number, data?: any, error?: string}>}
 */
export function apiRequest(path, method = 'GET', body) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type: 'apiRequest', path, method, body }, (response) => {
        if (chrome.runtime.lastError || !response) {
          resolve({ ok: false, status: 0, error: chrome.runtime.lastError?.message || 'No response' });
          return;
        }

        // A 401 here is final: the worker already tried to refresh.
        if (response.status === 401) {
          setState({ loggedIn: false, currentUser: null });
        }
        resolve(response);
      });
    } catch (e) {
      // Extension was reloaded/updated and this content script is orphaned
      resolve({ ok: false, status: 0, error: e.message });
    }
  });
}
