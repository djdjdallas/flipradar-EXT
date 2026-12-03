// FlipChecker Vision Extraction
// Uses screenshot + Gemini Vision to extract listing data
// DOM-agnostic — resilient to Facebook layout changes

import { isAuthenticated } from './state.js';
import { apiRequest } from './apiClient.js';
import { parsePrice } from './utils/pricing.js';

/**
 * Capture a screenshot of the visible tab via the service worker
 * @returns {Promise<string|null>} - Base64 JPEG data (no prefix) or null on failure
 */
function captureScreenshot() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'captureScreenshot' }, (response) => {
      if (chrome.runtime.lastError) {
        console.log('[FlipChecker] Screenshot capture error:', chrome.runtime.lastError);
        resolve(null);
        return;
      }

      if (!response || !response.success) {
        console.log('[FlipChecker] Screenshot capture failed:', response?.error);
        resolve(null);
        return;
      }

      resolve(response.screenshot);
    });
  });
}

/**
 * Extract listing data using screenshot + Gemini Vision
 * Captures the visible tab and sends to the vision-extract API.
 * The service worker refuses the capture unless this tab is still the visible
 * one, so an unrelated tab can never be uploaded.
 *
 * @returns {Promise<object|null>} - Extracted data or null if failed
 */
export async function extractWithVision() {
  if (!isAuthenticated()) {
    console.log('[FlipChecker] Vision extraction skipped - not logged in');
    return null;
  }

  const pageUrl = window.location.href;

  const screenshot = await captureScreenshot();
  if (!screenshot) {
    console.log('[FlipChecker] Vision extraction skipped - screenshot capture failed');
    return null;
  }

  // The SPA may have navigated while capturing: the image would not match pageUrl
  if (window.location.href !== pageUrl) {
    console.log('[FlipChecker] Vision extraction skipped - navigated during capture');
    return null;
  }

  const response = await apiRequest('/api/vision-extract', 'POST', {
    screenshot,
    url: pageUrl
  });

  if (!response.ok || !response.data || response.data.error) {
    console.log('[FlipChecker] Vision extraction failed:', response.status, response.error || response.data?.error);
    return null;
  }

  return response.data;
}

/**
 * Transform vision extraction result to standard data format
 * Normalizes the vision response to match our internal data structure
 *
 * @param {object} visionData - Raw vision extraction result
 * @param {string} itemId - Current item ID
 * @returns {object} - Normalized listing data
 */
export function transformVisionData(visionData, itemId) {
  return {
    title: visionData.title || null,
    price: typeof visionData.price === 'number' ? visionData.price : parsePrice(visionData.price),
    location: visionData.location || null,
    seller: visionData.seller || null,
    daysListed: visionData.daysListed || null,
    imageUrl: null, // Resolved later in createOverlay() with correct priority
    itemId: itemId,
    source: 'vision'
  };
}
