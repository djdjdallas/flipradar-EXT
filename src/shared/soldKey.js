// FlipChecker sold-data key
//
// eBay sold prices captured by the page reader are only reused for a listing
// when the eBay search query and the listing title normalise to the SAME key.
// No fuzzy / word-overlap matching: "Nintendo 3DS XL" must not pick up prices
// captured for "New Nintendo 3DS XL".

/**
 * Normalise a search query or listing title into a comparison key.
 * @param {string} text
 * @returns {string} - '' when there is nothing usable
 */
export function soldQueryKey(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')   // punctuation (incl. hyphens) to spaces
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 60)           // short cap so long titles still match their (truncated) eBay search
    .trim()
    .replace(/ /g, '_');
}
