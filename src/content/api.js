// FlipChecker API Communication
// Handles all API calls to the FlipChecker backend via the background service worker

import { MAX_LOCAL_DEALS, CACHE_TTL_MS } from './config.js';
import { isAuthenticated } from './state.js';
import { apiRequest } from './apiClient.js';
import { getEbayUrl, isDataFresh } from './utils/pricing.js';
import { SAVE_STATUS, classifySaveResponse } from '../shared/saveStates.js';
import { soldQueryKey } from '../shared/soldKey.js';
import { toApiExtractionMethod } from '../shared/extractionMethod.js';

/**
 * Fetch eBay price data from API
 * @param {string} title - Item title to search for
 * @returns {Promise<object>} - Price data or error object
 */
export async function fetchPriceData(title) {
  if (!isAuthenticated()) {
    return { error: 'auth_required' };
  }

  const response = await apiRequest('/api/price-lookup', 'POST', { query: title });

  if (response.status === 401) return { error: 'auth_required' };
  if (response.status === 429) return { error: 'limit_reached', message: response.data?.error };
  if (response.status === 0) return { error: 'network_error' };
  if (!response.ok || !response.data) return { error: 'api_error' };

  // Map API response to the format the overlay expects
  const d = response.data;
  return {
    source: d.source,
    ebay_low: d.prices?.low,
    ebay_high: d.prices?.high,
    ebay_avg: d.prices?.avg,
    ebay_median: d.prices?.median,
    sample_count: d.prices?.sample_count,
    samples: d.samples,
    ebay_url: d.ebay_search_url,
    usage: d.usage
  };
}

/**
 * Save a deal. Returns an explicit outcome so the UI never claims a cloud save
 * that did not happen:
 *   cloud    - stored in the dashboard
 *   local    - stored in this browser only (signed out, expired session, network error)
 *   rejected - server refused (plan limit), stored nowhere
 *   failed   - could not be stored anywhere
 *
 * @param {object} data - Listing data
 * @param {object} priceData - Price lookup data
 * @returns {Promise<{status: string, message: string}>}
 */
export async function saveDealToApi(data, priceData) {
  // Local fallback shared by the signed-out and error paths
  const saveLocal = async (message) => {
    const stored = await saveDealLocally(data);
    return stored
      ? { status: SAVE_STATUS.LOCAL, message }
      : { status: SAVE_STATUS.FAILED, message: 'Could not save deal' };
  };

  if (!isAuthenticated()) {
    return saveLocal('Saved on this device only. Sign in to sync.');
  }

  const hasPrices = priceData && !priceData.error;
  const response = await apiRequest('/api/deals', 'POST', {
    url: window.location.href,
    title: data.title,
    price: data.price,
    itemId: data.itemId,
    extractionMethod: toApiExtractionMethod(data.source),
    location: data.location,
    sellerName: data.seller,
    images: data.images?.length ? data.images : (data.imageUrl ? [data.imageUrl] : null),
    ebay_search_url: hasPrices ? priceData.ebay_url || null : null,
    priceData: hasPrices ? {
      ebayLow: priceData.ebay_low,
      ebayHigh: priceData.ebay_high,
      ebayAvg: priceData.ebay_avg
    } : null
  });

  const outcome = classifySaveResponse(response);

  if (outcome.action === 'cloud') {
    console.log('[FlipChecker] Deal saved to cloud');
    return { status: SAVE_STATUS.CLOUD, message: outcome.message };
  }
  if (outcome.action === 'reject') {
    return { status: SAVE_STATUS.REJECTED, message: outcome.message };
  }

  console.error('[FlipChecker] API save failed:', response.error || response.status);
  return saveLocal(outcome.message);
}

/**
 * Save deal to local Chrome storage (this browser only, not synced)
 * @param {object} data - Listing data
 * @returns {Promise<boolean>} - true if the deal was written
 */
export function saveDealLocally(data) {
  const deal = {
    id: Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    title: data.title || 'Unknown Item',
    price: data.price,
    url: window.location.href,
    imageUrl: data.imageUrl || (data.images && data.images[0]) || null,
    ebayUrl: getEbayUrl(data.title),
    savedAt: new Date().toISOString()
  };

  return new Promise((resolve) => {
    chrome.storage.local.get(['savedDeals'], (result) => {
      const deals = result.savedDeals || [];
      deals.unshift(deal);
      if (deals.length > MAX_LOCAL_DEALS) {
        deals.pop();
      }
      chrome.storage.local.set({ savedDeals: deals }, () => {
        if (chrome.runtime.lastError) {
          console.error('[FlipChecker] Failed to save deal locally:', chrome.runtime.lastError.message);
          resolve(false);
        } else {
          resolve(true);
        }
      });
    });
  });
}

/**
 * Get sold data captured by the eBay page reader for THIS item.
 *
 * Only an exact match is accepted: the eBay search query and the listing title
 * must normalise to the same key. The previous word-overlap fallback could show
 * prices for a different variant (e.g. "New 3DS XL" for a "3DS XL") and has been
 * removed. No match means no sold data, which is the honest answer.
 *
 * @param {string} title - Item title to match against
 * @returns {Promise<object|null>} - Matched sold data or null
 */
export function getStoredSoldData(title) {
  return new Promise((resolve) => {
    const key = soldQueryKey(title);
    if (!key) {
      resolve(null);
      return;
    }

    const storageKey = `flipchecker_sold_${key}`;
    chrome.storage.local.get([storageKey], (result) => {
      const entry = result[storageKey];
      resolve(entry && isDataFresh(entry.timestamp, CACHE_TTL_MS) ? entry : null);
    });
  });
}
