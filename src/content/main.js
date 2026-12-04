// FlipChecker Content Script - Main Entry Point
// Orchestrates all modules for Facebook Marketplace scraping

import { DOM_SETTLE_DELAY_MS, VISION_EXTRACTION_ENABLED } from './config.js';
import {
  setLastExtractedData,
  getLastExtractedData,
  startNewJob,
  isJobCurrent,
  endJob
} from './state.js';
import { initNavigation, cleanupNavigation, onNavigation, isMarketplaceItemUrl } from './navigation.js';
import { setupNetworkInterception, getInterceptedData } from './networkInterceptor.js';
import {
  getItemId,
  isMarketplaceItemPage,
  waitForNewContent,
  extractAllData,
  extractImageUrl
} from './scraper.js';
import { extractWithAI, transformAIData } from './aiExtractor.js';
import { extractWithVision, transformVisionData } from './visionExtractor.js';
import { fetchPriceData } from './api.js';
import { initAuth, onAuthSuccess, onSoldDataReceived, isLoggedIn } from './auth.js';
import { createOverlay, createLoadingOverlay, createConfirmOverlay, showTriggerButton } from './overlay.js';
import { checkAlerts } from './alertChecker.js';
import { isSearchResultsPage } from './searchScraper.js';
import { isCompleteListing } from '../shared/listing.js';
import { initWatchlistScanner, cleanupWatchlistScanner } from './watchlistScanner.js';

/**
 * Data extraction cascade:
 * 1. GraphQL (intercepted) - fastest when available (sanitised, untrusted source)
 * 2. Vision (screenshot + Gemini) - DOM-agnostic, resilient to layout changes
 * 3. AI text extraction (Claude) - resilient to DOM changes, uses backend AI
 * 4. DOM scraping - fallback using tiered selectors
 *
 * A tier's result is only accepted when it has BOTH a title and a price
 * (isCompleteListing). A title without a price cannot be valued, and a price
 * without a title would be valued against the wrong product. If no tier
 * produces a complete listing, the best partial result is returned with
 * complete=false and the user is asked to confirm/fill the details instead of
 * the extension guessing.
 *
 * @param {string} jobId - Current job ID for race condition checking
 * @param {string} itemId - Facebook item ID
 * @returns {Promise<{data: object, method: string, complete: boolean}|null>}
 */
async function extractData(jobId, itemId) {
  // Check job is still current before starting
  if (!isJobCurrent(jobId)) {
    console.log('[FlipChecker] Job cancelled before extraction, aborting');
    return null;
  }

  // Best incomplete result seen so far (used to prefill the confirm form)
  let partial = null;
  const consider = (candidate) => {
    if (isCompleteListing(candidate)) return true;
    if (candidate && (candidate.title || candidate.price != null) && (!partial || (!partial.title && candidate.title))) {
      partial = candidate;
    }
    return false;
  };

  // Tier 1: Check for intercepted GraphQL data (fastest)
  const graphQLData = getInterceptedData(itemId);
  if (consider(graphQLData)) {
    console.log('[FlipChecker] Using intercepted GraphQL data');
    return { data: graphQLData, method: 'graphql', complete: true };
  }

  if (isLoggedIn()) {
    // Tier 2: Vision extraction (screenshot + Gemini). Disabled by default:
    // no screenshot is taken or uploaded without a consented, user-initiated flow.
    const visionRaw = VISION_EXTRACTION_ENABLED ? await extractWithVision() : null;
    if (!isJobCurrent(jobId)) {
      console.log('[FlipChecker] Job cancelled during vision extraction');
      return null;
    }
    const visionData = visionRaw ? transformVisionData(visionRaw, itemId) : null;
    if (consider(visionData)) {
      return { data: visionData, method: 'vision', complete: true };
    }

    // Tier 3: AI text extraction
    console.log('[FlipChecker] Attempting AI extraction...');
    const aiRaw = await extractWithAI();
    if (!isJobCurrent(jobId)) {
      console.log('[FlipChecker] Job cancelled during AI extraction');
      return null;
    }
    const aiData = aiRaw ? transformAIData(aiRaw, itemId) : null;
    if (consider(aiData)) {
      return { data: aiData, method: 'ai', complete: true };
    }
  }

  // Tier 4: DOM extraction fallback
  console.log('[FlipChecker] Using DOM extraction (fallback)...');

  // Wait for content to be ready (pass jobId for self-cancellation)
  const previousTitle = getLastExtractedData()?.title || null;
  const waitResult = await waitForNewContent(previousTitle, itemId, undefined, jobId);

  // Check job still current after waiting
  if (!isJobCurrent(jobId)) {
    console.log('[FlipChecker] Job cancelled during DOM wait');
    return null;
  }

  let domData;
  let method;
  if (waitResult === 'timeout') {
    // DOM never settled — use document.title for title and try to parse price from it.
    // Don't scrape stale DOM elements for price/image.
    const title = document.title
      .replace(/\s*[\|\-]\s*(Facebook|Marketplace).*$/i, '')
      .replace(/\s*[-–]\s*\$[\d,]+.*$/, '')
      .trim();
    const priceMatch = document.title.match(/\$[\d,]+/);
    domData = {
      title: title || null,
      price: priceMatch ? parseFloat(priceMatch[0].replace(/[$,]/g, '')) : null,
      location: null,
      seller: null,
      daysListed: null,
      imageUrl: null, // Don't use stale DOM image
      itemId: itemId,
      source: 'document_title'
    };
    method = 'document_title';
  } else {
    domData = extractAllData(itemId);
    method = 'dom';
  }

  if (consider(domData)) {
    return { data: domData, method, complete: true };
  }

  // Nothing complete: hand back the best partial for the user to confirm
  const fallback = partial || { title: null, price: null, itemId, source: method };
  console.log('[FlipChecker] Extraction incomplete, asking user to confirm');
  return { data: { ...fallback, itemId }, method: fallback.source || method, complete: false };
}

/**
 * Initialize overlay - main workflow
 * Called when user clicks "Check Flip" button
 */
async function initOverlay() {
  // Start new job for race condition handling
  const jobId = startNewJob();
  const currentPageUrl = window.location.href;
  const itemId = getItemId();
  setLastExtractedData(null);

  console.log('[FlipChecker] initOverlay started, job:', jobId, 'item:', itemId);

  // Show loading overlay immediately
  createLoadingOverlay({ title: 'Loading...', itemId });

  // Brief wait for Facebook DOM to settle after SPA navigation
  await new Promise(resolve => setTimeout(resolve, DOM_SETTLE_DELAY_MS));

  // Verify URL hasn't changed during wait
  if (!isJobCurrent(jobId) || window.location.href !== currentPageUrl) {
    console.log('[FlipChecker] Navigation during init wait, aborting job:', jobId);
    endJob(jobId);
    return;
  }

  // Initialize auth state
  await initAuth();

  // Extract data using cascade
  const result = await extractData(jobId, itemId);

  if (!result || !isJobCurrent(jobId)) {
    console.log('[FlipChecker] Extraction failed or job cancelled');
    endJob(jobId);
    return;
  }

  const { data, complete } = result;

  if (!complete) {
    // Could not read both title and price with confidence. Ask instead of guessing.
    createConfirmOverlay(data, (confirmed) => {
      const confirmJobId = startNewJob();
      createLoadingOverlay({ title: confirmed.title, itemId });
      valueListing({ ...data, ...confirmed }, confirmJobId);
    });
    endJob(jobId);
    return;
  }

  await valueListing(data, jobId);
}

/**
 * Look up market value for a complete listing and render the overlay
 * @param {object} data - Listing with title and price
 * @param {string} jobId - Job ID for race condition checking
 */
async function valueListing(data, jobId) {
  // Store for next comparison on navigation
  setLastExtractedData(data);

  // Fetch eBay price data if logged in
  let priceData = null;
  let alertMatches = [];
  if (isLoggedIn()) {
    priceData = await fetchPriceData(data.title);

    // Check job still current after price lookup
    if (!isJobCurrent(jobId)) {
      console.log('[FlipChecker] Job cancelled during price lookup');
      endJob(jobId);
      return;
    }

    // Check alerts (fire-and-forget match saves, but pass matches to overlay)
    alertMatches = await checkAlerts(data);
    if (!isJobCurrent(jobId)) {
      endJob(jobId);
      return;
    }
  }

  // Create the full overlay
  await createOverlay(data, priceData, alertMatches);
  endJob(jobId);
}

/**
 * Handle navigation to marketplace item page
 * Shows the trigger button for the new item
 */
function handleMarketplaceNavigation(url, itemId) {
  console.log('[FlipChecker] Handling marketplace navigation:', url);
  showTriggerButton(() => {
    initOverlay();
  });
}

// Track init state and cleanup functions
let initialized = false;
let cleanupAuthListener = null;
let cleanupSoldDataListener = null;

/**
 * Main initialization
 */
async function init() {
  if (initialized) {
    console.log('[FlipChecker] Already initialized, skipping');
    return;
  }
  initialized = true;

  console.log('[FlipChecker] Content script loaded on:', window.location.href);
  console.log('[FlipChecker] Is marketplace item page:', isMarketplaceItemPage());

  // Setup network interception early (before navigation to capture initial data)
  setupNetworkInterception();

  // Pre-initialize auth state so it's ready before user clicks "Check Flip"
  await initAuth();

  // Listen for messages from popup (e.g. requesting listing image)
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'getListingImage') {
      const imageUrl = extractImageUrl();
      sendResponse({ imageUrl });
    }
    return false; // synchronous response
  });

  // Setup navigation detection
  initNavigation();

  // Register navigation handler
  onNavigation((url, itemId) => {
    if (isMarketplaceItemUrl(url)) {
      cleanupWatchlistScanner();
      handleMarketplaceNavigation(url, itemId);
    } else if (isSearchResultsPage(url)) {
      cleanupWatchlistScanner();
      initWatchlistScanner();
    } else {
      cleanupWatchlistScanner();
    }
  });

  // Clean up previous listeners if they exist (defensive)
  if (cleanupAuthListener) {
    cleanupAuthListener();
  }
  if (cleanupSoldDataListener) {
    cleanupSoldDataListener();
  }

  // Listen for auth success - refresh overlay if on marketplace page
  cleanupAuthListener = onAuthSuccess(() => {
    // Only refresh a result the user already asked for. Signing in must not
    // start lookups (which count against the daily limit) on every open tab.
    const overlayOpen = !!document.getElementById('flipchecker-overlay');
    if (overlayOpen && isMarketplaceItemPage()) {
      initOverlay();
    }
  });

  // Listen for sold data from eBay reader - refresh overlay if visible
  cleanupSoldDataListener = onSoldDataReceived((soldData) => {
    console.log('[FlipChecker] Received sold data, checking if should refresh overlay');
    const overlay = document.getElementById('flipchecker-overlay');
    if (overlay && isMarketplaceItemPage()) {
      // Re-initialize overlay to pick up new sold data
      initOverlay();
    }
  });

  // Check initial page - show button if on marketplace item
  if (isMarketplaceItemPage()) {
    console.log('[FlipChecker] Initial page is marketplace item, showing trigger button');
    showTriggerButton(() => {
      initOverlay();
    });
  } else if (isSearchResultsPage(window.location.href)) {
    console.log('[FlipChecker] Initial page is marketplace search, initializing watchlist scanner');
    initWatchlistScanner();
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  console.log('[FlipChecker] Waiting for DOMContentLoaded...');
  document.addEventListener('DOMContentLoaded', init);
} else {
  console.log('[FlipChecker] Document ready, initializing...');
  init();
}
