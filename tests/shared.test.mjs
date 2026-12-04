// Unit tests for the pure shared modules. Run with: npm test
// Uses Node's built-in test runner, so there are no extra dependencies.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { validateApiRequest, buildApiUrl, ALLOWED_API_ROUTES } from '../src/shared/apiPolicy.js';
import { toApiExtractionMethod } from '../src/shared/extractionMethod.js';
import { API_BASE_URL, VISION_EXTRACTION_ENABLED, WATCHLIST_SCANNER_ENABLED } from '../src/shared/constants.js';
import { classifySaveResponse } from '../src/shared/saveStates.js';
import { soldQueryKey } from '../src/shared/soldKey.js';
import { isCompleteListing, sanitizeInterceptedListing } from '../src/shared/listing.js';

test('proxy: allows listed path + method', () => {
  assert.deepEqual(validateApiRequest('/api/deals', 'post'), { ok: true, path: '/api/deals', method: 'POST' });
  assert.equal(validateApiRequest('/api/alerts').ok, true); // defaults to GET
});

test('proxy: rejects everything not exactly on the allowlist', () => {
  const bad = [
    'https://www.flipchecker.io.evil.com/api/deals', // the old startsWith() bypass
    'https://www.flipchecker.io/api/deals',          // full URLs are never accepted
    '//evil.com/api/deals',
    '/api/deals?x=1',
    '/api/deals/../auth/refresh',
    '/api/auth/refresh',                             // refresh is worker-only
    '/api/api-key',
    '__proto__', 'constructor', '', null, undefined, 42, {}
  ];
  for (const path of bad) {
    assert.equal(validateApiRequest(path, 'POST').ok, false, `should block ${String(path)}`);
  }
});

test('proxy: routes for disabled features are not reachable', () => {
  assert.equal(VISION_EXTRACTION_ENABLED, false);
  assert.equal(WATCHLIST_SCANNER_ENABLED, false);
  assert.equal(validateApiRequest('/api/vision-extract', 'POST').ok, false);
  assert.equal(validateApiRequest('/api/watchlist/alerts', 'POST').ok, false);
  assert.deepEqual(Object.keys(ALLOWED_API_ROUTES).sort(),
    ['/api/alerts', '/api/alerts/match', '/api/deals', '/api/extract', '/api/price-lookup']);
});

test('proxy: URL is built on the exact API origin', () => {
  assert.equal(buildApiUrl('/api/deals'), `${API_BASE_URL}/api/deals`);
  // Inputs that URL resolution would send to another host or change the path
  for (const path of ['//evil.com/api/deals', 'https://evil.com/api/deals', '/\\evil.com', '/api/deals?x=1', '/api/deals#x', '/api/../admin', 'api/deals']) {
    assert.equal(buildApiUrl(path), null, `should refuse ${path}`);
  }
});

test('extraction method: only backend-documented values are sent', () => {
  assert.equal(toApiExtractionMethod('graphql'), 'graphql');
  assert.equal(toApiExtractionMethod('ai'), 'ai');
  assert.equal(toApiExtractionMethod('dom'), 'dom');
  assert.equal(toApiExtractionMethod('vision'), 'ai');
  assert.equal(toApiExtractionMethod('document_title'), 'meta');
  for (const bad of ['manual', '', null, undefined, 'constructor', '__proto__']) {
    assert.equal(toApiExtractionMethod(bad), null, String(bad));
  }
});

test('proxy: rejects wrong method on an allowed path', () => {
  assert.equal(validateApiRequest('/api/deals', 'DELETE').ok, false);
  assert.equal(validateApiRequest('/api/alerts', 'POST').ok, false);
});

test('save: only a 2xx is a cloud save', () => {
  assert.equal(classifySaveResponse({ ok: true, status: 200 }).action, 'cloud');
});

test('save: 403 and 429 are rejections, never a silent local save', () => {
  for (const status of [403, 429]) {
    const r = classifySaveResponse({ ok: false, status, data: { error: 'Deal limit reached (25)' } });
    assert.equal(r.action, 'reject');
    assert.equal(r.message, 'Deal limit reached (25)');
  }
  assert.match(classifySaveResponse({ ok: false, status: 403, data: null }).message, /limit/i);
});

test('save: 401, 5xx, network errors and missing responses fall back to device-only', () => {
  for (const response of [{ ok: false, status: 401 }, { ok: false, status: 500 }, { ok: false, status: 0 }, null, undefined]) {
    const r = classifySaveResponse(response);
    assert.equal(r.action, 'fallback_local');
    assert.match(r.message, /this device only/);
  }
});

test('sold key: same item normalises to the same key', () => {
  assert.equal(soldQueryKey('Nintendo Switch OLED - 64GB (White)'), soldQueryKey('nintendo switch oled 64gb white'));
  assert.equal(soldQueryKey(''), '');
  assert.equal(soldQueryKey(null), '');
});

test('sold key: product variants never share a key', () => {
  const pairs = [
    ['Nintendo 3DS XL', 'New Nintendo 3DS XL'],
    ['PS5 Disc Edition', 'PS5 Digital Edition'],
    ['Xbox Series X', 'Xbox Series S'],
    ['Nintendo Switch OLED', 'Nintendo Switch Lite'],
    ['Xbox Series X console', 'Xbox Series X console for parts']
  ];
  for (const [a, b] of pairs) {
    assert.notEqual(soldQueryKey(a), soldQueryKey(b), `${a} vs ${b}`);
  }
});

test('listing: complete means title AND numeric price', () => {
  assert.equal(isCompleteListing({ title: 'PS5', price: 300 }), true);
  assert.equal(isCompleteListing({ title: 'Free couch', price: 0 }), true);
  assert.equal(isCompleteListing({ title: 'PS5', price: null }), false);
  assert.equal(isCompleteListing({ title: null, price: 300 }), false);
  assert.equal(isCompleteListing({ title: '   ', price: 300 }), false);
  assert.equal(isCompleteListing({ title: 'PS5', price: '300' }), false);
  assert.equal(isCompleteListing({ title: 'PS5', price: NaN }), false);
  assert.equal(isCompleteListing(null), false);
});

test('intercepted data: valid payload is cleaned and typed', () => {
  const out = sanitizeInterceptedListing({
    itemId: '1234567890', title: '  PS5 Disc  ', price: '300.00',
    seller: 'Sam', location: 'Las Vegas', images: ['https://scontent.xx.fbcdn.net/a.jpg']
  });
  assert.deepEqual(out, {
    itemId: '1234567890', title: 'PS5 Disc', price: 300, location: 'Las Vegas', seller: 'Sam',
    images: ['https://scontent.xx.fbcdn.net/a.jpg'], source: 'graphql'
  });
});

test('intercepted data: hostile payloads are rejected or neutralised', () => {
  assert.equal(sanitizeInterceptedListing(null), null);
  assert.equal(sanitizeInterceptedListing({ itemId: '__proto__', title: 'x', price: 1 }), null);
  assert.equal(sanitizeInterceptedListing({ itemId: '12345"><script>', title: 'x', price: 1 }), null);

  const out = sanitizeInterceptedListing({
    itemId: 1234567890,
    title: { toString: () => 'evil' },           // non-string dropped
    price: -5,                                    // negative dropped
    seller: 'x'.repeat(5000),                     // capped
    images: ['javascript:alert(1)', 'http://insecure/a.jpg', 7, 'https://ok/a.jpg']
  });
  assert.equal(out.title, null);
  assert.equal(out.price, null);
  assert.equal(out.seller.length, 120);
  assert.deepEqual(out.images, ['https://ok/a.jpg']);
  assert.equal(isCompleteListing(out), false);    // so it can never be valued
});
