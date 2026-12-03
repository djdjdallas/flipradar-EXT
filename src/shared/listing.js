// FlipChecker listing validation helpers (pure, no DOM or chrome APIs)

const TITLE_MAX = 300;
const PRICE_MAX = 10000000;

/**
 * A listing is only good enough to value when it has BOTH a title and a price.
 * A title with no price (or the reverse) cannot produce a profit figure.
 * @param {object|null} d
 * @returns {boolean}
 */
export function isCompleteListing(d) {
  return !!d &&
    typeof d.title === 'string' && d.title.trim().length > 0 &&
    typeof d.price === 'number' && Number.isFinite(d.price) && d.price >= 0;
}

function cleanString(v, max) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s.substring(0, max) : null;
}

function cleanPrice(v) {
  const n = typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(v.replace(/[^0-9.]/g, '')) : NaN);
  return Number.isFinite(n) && n >= 0 && n <= PRICE_MAX ? n : null;
}

/**
 * Sanitise listing data that arrived from the PAGE world via window.postMessage.
 * Any script on the page can post that message, so nothing in it is trusted:
 * the ID must be numeric, strings are type-checked and length-capped, the price
 * must be a sane number and image URLs must be https.
 * @param {object} raw
 * @returns {object|null} - Clean listing, or null if it has no valid item ID
 */
export function sanitizeInterceptedListing(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const itemId = typeof raw.itemId === 'string' || typeof raw.itemId === 'number' ? String(raw.itemId) : '';
  if (!/^\d{5,25}$/.test(itemId)) return null;

  const images = Array.isArray(raw.images)
    ? raw.images.filter(u => typeof u === 'string' && /^https:\/\//i.test(u)).slice(0, 10)
    : [];

  return {
    itemId,
    title: cleanString(raw.title, TITLE_MAX),
    price: cleanPrice(raw.price),
    location: cleanString(raw.location, 120),
    seller: cleanString(raw.seller, 120),
    images,
    source: 'graphql'
  };
}
