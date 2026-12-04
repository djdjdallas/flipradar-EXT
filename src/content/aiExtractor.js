// FlipChecker AI Extraction
// Uses backend AI service to extract listing data from page text
// More resilient to DOM changes than direct scraping

import { PAGE_TEXT_MAX_LENGTH } from './config.js';
import { isAuthenticated } from './state.js';
import { apiRequest } from './apiClient.js';
import { getPageText } from './utils/dom.js';
import { parsePrice } from './utils/pricing.js';

/**
 * Extract listing data using the backend AI service
 * This is more reliable than DOM scraping as it understands context
 *
 * @returns {Promise<object|null>} - Extracted data or null if failed
 */
export async function extractWithAI() {
  if (!isAuthenticated()) {
    console.log('[FlipChecker] AI extraction skipped - not logged in');
    return null;
  }

  // Get page text content for AI analysis
  const pageText = getPageText(PAGE_TEXT_MAX_LENGTH);
  console.log('[FlipChecker] Sending page text to AI extraction (' + pageText.length + ' chars)');

  const response = await apiRequest('/api/extract', 'POST', {
    pageText,
    url: window.location.href
  });

  if (!response.ok || !response.data) {
    console.log('[FlipChecker] AI extraction failed:', response.status, response.error || response.data?.error);
    return null;
  }

  return response.data;
}

/**
 * Transform AI extraction result to standard data format
 * Normalizes the AI response to match our internal data structure
 *
 * @param {object} aiData - Raw AI extraction result
 * @param {string} itemId - Current item ID
 * @returns {object} - Normalized listing data
 */
export function transformAIData(aiData, itemId) {
  return {
    title: aiData.title || null,
    price: typeof aiData.price === 'number' ? aiData.price : parsePrice(aiData.price),
    location: aiData.location || null,
    seller: aiData.seller || null,
    daysListed: aiData.daysListed || null,
    imageUrl: null, // Resolved later in createOverlay() with correct priority
    itemId: itemId,
    source: 'ai'
  };
}
