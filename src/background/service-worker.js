// FlipChecker - Background Service Worker
//
// Security model:
// - The service worker is the ONLY place that attaches the bearer token to a
//   request. Content scripts and the popup ask it to call an allowlisted API
//   path; they never send a URL or an Authorization header.
// - Messages are only accepted from this extension's own contexts.
// - Screenshots are bound to the tab that asked for them.

import { API_BASE_URL, AUTH_STORAGE_KEYS } from '../shared/constants.js';
import { validateApiRequest } from '../shared/apiPolicy.js';

const REQUEST_TIMEOUT_MS = 30000;
const MARKETPLACE_TAB_PATTERN = '*://www.facebook.com/marketplace/*';

// ── Helpers ──────────────────────────────────────────────────────────────

/** Send a message to every open Marketplace tab (errors ignored for idle tabs). */
function notifyMarketplaceTabs(message) {
  chrome.tabs.query({ url: MARKETPLACE_TAB_PATTERN }, (tabs) => {
    (tabs || []).forEach(tab => {
      chrome.tabs.sendMessage(tab.id, message).catch(() => {});
    });
  });
}

/** Remove every credential and tell open UIs the session is gone. */
async function clearAuth() {
  await chrome.storage.local.remove(AUTH_STORAGE_KEYS);
  notifyMarketplaceTabs({ type: 'authCleared' });
  chrome.runtime.sendMessage({ type: 'authCleared' }).catch(() => {});
}

// Single-flight refresh. Supabase refresh tokens are single-use (rotated on
// every refresh), so two concurrent refreshes with the same token would make
// the second one fail and log the user out. All callers share one promise.
let refreshInFlight = null;

/**
 * Exchange the stored refresh token for a new access token.
 * @returns {Promise<string|null>} - New access token, or null (auth cleared) on failure
 */
function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const { refreshToken } = await chrome.storage.local.get(['refreshToken']);
      if (!refreshToken) {
        await clearAuth();
        return null;
      }

      const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken })
      });

      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data?.access_token) {
          const update = { authToken: data.access_token };
          if (data.refresh_token) update.refreshToken = data.refresh_token;
          await chrome.storage.local.set(update);
          console.log('[FlipChecker] Token refreshed');
          return data.access_token;
        }
      }

      // Only a definite rejection ends the session. A 5xx is the server's
      // problem, so keep the credentials and let the next request retry.
      if (response.status >= 400 && response.status < 500) {
        console.log('[FlipChecker] Refresh rejected, clearing auth');
        await clearAuth();
      }
      return null;
    } catch (error) {
      // Network failure: keep credentials, the user may just be offline.
      console.error('[FlipChecker] Token refresh failed:', error);
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/** Perform one authenticated API call. */
async function callApi(path, method, body, token) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const options = { method, headers, signal: controller.signal };
    if (body !== undefined && body !== null && method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    const response = await fetch(`${API_BASE_URL}${path}`, options);
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Proxy an API request for a content script or the popup.
 * On 401 it refreshes the token once and retries, so callers never deal with
 * token expiry themselves.
 */
async function handleApiRequest(message) {
  const check = validateApiRequest(message.path, message.method);
  if (!check.ok) {
    console.warn('[FlipChecker] API proxy blocked request:', message.path, message.method);
    return { ok: false, status: 0, error: check.error };
  }

  try {
    const { authToken } = await chrome.storage.local.get(['authToken']);
    if (!authToken) {
      return { ok: false, status: 401, error: 'Not signed in' };
    }

    let result = await callApi(check.path, check.method, message.body, authToken);

    if (result.status === 401) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        result = await callApi(check.path, check.method, message.body, newToken);
      }
    }
    return result;
  } catch (error) {
    console.error('[FlipChecker] API proxy error:', error);
    return {
      ok: false,
      status: 0,
      error: error.name === 'AbortError' ? 'Request timed out' : error.message
    };
  }
}

/**
 * Capture a screenshot for the tab that asked for it, and only that tab.
 *
 * captureVisibleTab() grabs whatever is visible in a window. If the user
 * switches tabs or navigates while extraction runs, that could be an unrelated
 * page (email, banking) which would then be uploaded for AI extraction. So we
 * check before AND after the capture that the requesting tab is still the
 * active tab of its window and still on the same URL, and discard otherwise.
 */
async function handleCaptureScreenshot(sender) {
  const requester = sender.tab;
  if (!requester || requester.id == null) {
    return { success: false, error: 'Screenshot must be requested from a tab' };
  }

  const isSameVisibleTab = async () => {
    const tab = await chrome.tabs.get(requester.id).catch(() => null);
    return !!tab && tab.active && tab.windowId === requester.windowId && tab.url === requester.url;
  };

  try {
    if (!(await isSameVisibleTab())) {
      return { success: false, error: 'Requesting tab is not visible' };
    }

    const dataUrl = await chrome.tabs.captureVisibleTab(requester.windowId, { format: 'jpeg', quality: 80 });

    if (!(await isSameVisibleTab())) {
      console.warn('[FlipChecker] Tab changed during capture, screenshot discarded');
      return { success: false, error: 'Tab changed during capture' };
    }

    return { success: true, screenshot: dataUrl.replace(/^data:image\/jpeg;base64,/, '') };
  } catch (error) {
    console.error('[FlipChecker] Screenshot capture error:', error);
    return { success: false, error: error.message };
  }
}

// ── Message router ───────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Only this extension's own contexts may use these handlers.
  if (sender.id !== chrome.runtime.id || !message || typeof message.type !== 'string') {
    return false;
  }

  switch (message.type) {
    case 'openLogin':
      chrome.tabs.create({ url: `${API_BASE_URL}/auth/extension` });
      sendResponse({ success: true });
      return false;

    case 'openUpgrade':
      chrome.tabs.create({ url: `${API_BASE_URL}/pricing` });
      sendResponse({ success: true });
      return false;

    case 'getAuthStatus':
      // Reports WHETHER the user is signed in. The token itself is never
      // handed to another context.
      chrome.storage.local.get(['authToken', 'user'], (result) => {
        sendResponse({ loggedIn: !!result.authToken, user: result.user || null });
      });
      return true; // async response

    case 'logout':
      clearAuth().then(() => sendResponse({ success: true }));
      return true;

    case 'soldDataCaptured':
      // Relay sold data captured on an eBay tab to open Marketplace tabs
      notifyMarketplaceTabs({ type: 'soldDataAvailable', data: message.data });
      sendResponse({ success: true });
      return false;

    case 'captureScreenshot':
      handleCaptureScreenshot(sender).then(sendResponse);
      return true;

    case 'apiRequest':
      handleApiRequest(message).then(sendResponse);
      return true;

    default:
      return false;
  }
});

// ── Auth callback ────────────────────────────────────────────────────────
// TODO(phase 1, needs web app change): tokens still arrive as URL query
// parameters. Replace with a single-use, short-lived code exchanged by POST.

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!changeInfo.url) return;

  let urlObj;
  try {
    urlObj = new URL(changeInfo.url);
  } catch {
    return;
  }

  // Exact origin + exact path. (A substring check on the whole URL would also
  // match the path appearing inside another site's query string.)
  const apiObj = new URL(API_BASE_URL);
  const normalizeHost = (h) => h.replace(/^www\./, '');
  if (urlObj.protocol !== 'https:' ||
      normalizeHost(urlObj.hostname) !== normalizeHost(apiObj.hostname) ||
      urlObj.pathname.replace(/\/$/, '') !== '/auth/extension/callback') {
    return;
  }

  handleAuthCallback(urlObj, tabId);
});

async function handleAuthCallback(urlObj, tabId) {
  try {
    const token = urlObj.searchParams.get('token');
    const refreshToken = urlObj.searchParams.get('refresh_token');
    const userJson = urlObj.searchParams.get('user');
    if (!token) return;

    let user = null;
    if (userJson) {
      try {
        user = JSON.parse(userJson); // searchParams already URL-decodes
      } catch {
        try { user = JSON.parse(decodeURIComponent(userJson)); } catch { user = null; }
      }
    }

    // Start from a clean slate so a previous account's refresh token can
    // never be paired with the new access token.
    await chrome.storage.local.remove(AUTH_STORAGE_KEYS);
    const storageData = { authToken: token, user };
    if (refreshToken) storageData.refreshToken = refreshToken;
    await chrome.storage.local.set(storageData);

    console.log('[FlipChecker] Auth successful (refresh token:', !!refreshToken, ')');

    // Close the tab right away so the token-bearing URL does not linger
    chrome.tabs.remove(tabId).catch(() => {});

    notifyMarketplaceTabs({ type: 'authSuccess', user });
    chrome.runtime.sendMessage({ type: 'authSuccess', user }).catch(() => {});
  } catch (error) {
    console.error('[FlipChecker] Auth callback error:', error);
  }
}

// ── Periodic token check ─────────────────────────────────────────────────

chrome.alarms.create('tokenRefresh', { periodInMinutes: 30 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'tokenRefresh') return;

  const { authToken } = await chrome.storage.local.get(['authToken']);
  if (!authToken) return;

  try {
    // /api/usage is a cheap authenticated call. A 401 means the access token
    // expired, so refresh now rather than on the user's next click.
    const check = await callApi('/api/usage', 'GET', null, authToken);
    if (check.status === 401) {
      await refreshAccessToken();
    }
  } catch (error) {
    console.error('[FlipChecker] Token check failed:', error);
  }
});
