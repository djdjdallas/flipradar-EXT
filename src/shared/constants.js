// FlipChecker shared constants
// Imported by the service worker, content scripts and popup so there is exactly
// one definition of each value (the fee multiplier used to differ per file).

export const API_BASE_URL = 'https://www.flipchecker.io';

// Share of the eBay sale price the seller keeps after fees.
// 0.87 matches the web app's estimated_profit formula, so the overlay, the popup
// and the dashboard all show the same number for the same deal.
// Stopgap: the backend should return profit so the client stops calculating it.
export const EBAY_FEE_MULTIPLIER = 0.87;

// Feature flags (enforced in the service worker, not just hidden in the UI)
//
// Vision extraction screenshots the visible tab and uploads it for AI
// extraction. It ran automatically on every Check Flip with no notice or
// consent, so it is OFF until there is a user-initiated, consented flow (V2).
export const VISION_EXTRACTION_ENABLED = false;

// Watchlist scanner spends the user's daily lookups automatically on search
// pages and is being replaced by backend deal discovery.
export const WATCHLIST_SCANNER_ENABLED = false;

// Keys in chrome.storage.local that hold credentials / identity.
// Sign-out and failed refresh must clear ALL of them.
export const AUTH_STORAGE_KEYS = ['authToken', 'refreshToken', 'user'];
