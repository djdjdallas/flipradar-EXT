// FlipChecker Authentication State (content script side)
//
// The content script only tracks WHETHER the user is signed in. Tokens are
// stored, attached to requests and refreshed by the service worker.

import { setState, getState, isAuthenticated } from './state.js';

/**
 * Load auth status from the service worker.
 * @returns {Promise<void>}
 */
export function initAuth() {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type: 'getAuthStatus' }, (res) => {
        if (chrome.runtime.lastError || !res) {
          console.error('[FlipChecker] Could not read auth status:', chrome.runtime.lastError);
          resolve();
          return;
        }
        setState({ loggedIn: !!res.loggedIn, currentUser: res.loggedIn ? (res.user || null) : null });
        console.log('[FlipChecker] Auth status:', res.loggedIn ? (res.user?.email || 'signed in') : 'signed out');
        resolve();
      });
    } catch (e) {
      resolve();
    }
  });
}

/**
 * Listen for sign-in / sign-out events from the service worker
 *
 * @param {Function} callback - Called after sign-in succeeds
 * @returns {Function} - Cleanup function to remove listener
 */
export function onAuthSuccess(callback) {
  const listener = (message) => {
    if (message.type === 'authSuccess') {
      console.log('[FlipChecker] Auth success received');
      initAuth().then(callback);
    } else if (message.type === 'authCleared') {
      console.log('[FlipChecker] Signed out');
      setState({ loggedIn: false, currentUser: null });
    }
  };

  chrome.runtime.onMessage.addListener(listener);

  // Return cleanup function
  return () => {
    chrome.runtime.onMessage.removeListener(listener);
  };
}

/**
 * Listen for sold data updates from eBay reader tabs
 * @param {Function} callback - Called with sold data when received
 * @returns {Function} - Cleanup function to remove listener
 */
export function onSoldDataReceived(callback) {
  const listener = (message) => {
    if (message.type === 'soldDataAvailable') {
      console.log('[FlipChecker] Received sold data from eBay:', message.data);
      callback(message.data);
    }
  };

  chrome.runtime.onMessage.addListener(listener);

  // Return cleanup function
  return () => {
    chrome.runtime.onMessage.removeListener(listener);
  };
}

/**
 * Check if user is currently logged in
 * @returns {boolean}
 */
export function isLoggedIn() {
  return isAuthenticated();
}

/**
 * Get current user info
 * @returns {object|null}
 */
export function getCurrentUser() {
  return getState().currentUser;
}

/**
 * Open login page
 */
export function openLogin() {
  chrome.runtime.sendMessage({ type: 'openLogin' });
}

/**
 * Open upgrade/pricing page
 */
export function openUpgrade() {
  chrome.runtime.sendMessage({ type: 'openUpgrade' });
}
