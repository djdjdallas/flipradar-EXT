// End-to-end smoke test for the extension. Run with: npm run test:e2e
//
// What it does:
//   1. Builds a throwaway copy of the extension whose API base URL points at a
//      local mock server (the real build is not touched).
//   2. Loads it in Chromium with fake facebook.com / ebay.com pages.
//   3. Exercises the security-relevant behaviour end to end.
//
// Needs Playwright with Chromium available (not a dependency of this repo):
//   npm i -D playwright && npx playwright install chromium

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass || !detail ? '' : `  -> ${detail}`}`);
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Default run tests the extension exactly as shipped (automatic screenshots OFF).
// E2E_VISION=1 turns the vision flag on in the throwaway test build only, to keep
// regression coverage of the tab-binding logic that a future consented flow will reuse.
const VISION_MODE = process.env.E2E_VISION === '1';
console.log(`Mode: ${VISION_MODE ? 'vision flag ON (test build only)' : 'as shipped (vision flag OFF)'}\n`);

// ── Mock API ─────────────────────────────────────────────────────────────
const mock = {
  requests: [],          // { method, path, auth, body }
  refreshCalls: 0,
  dealsStatus: 200,
  redirectMatch: false,  // when true, /api/alerts/match answers with a redirect
  vision: { title: 'Nintendo Switch OLED', price: 120 },
  extract: { title: 'Nintendo Switch OLED', price: 120 },
  count(p) { return this.requests.filter(r => r.path === p).length; }
};

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', c => { raw += c; });
  req.on('end', async () => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, content-type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
    };
    const send = (status, body) => {
      res.writeHead(status, { ...cors, 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }

    let body = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { /* ignore */ }
    const auth = req.headers.authorization || null;
    mock.requests.push({ method: req.method, path: req.url, auth, body });

    // Sign-in pages (plain HTML, no auth)
    if (req.method === 'GET' && req.url.startsWith('/auth/')) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<!doctype html><title>auth</title>ok');
    }

    if (req.url === '/api/auth/refresh') {
      mock.refreshCalls++;
      await sleep(250); // long enough for concurrent callers to overlap
      // Single-use refresh token, like Supabase: only "r1" works
      if (body?.refresh_token === 'r1') return send(200, { access_token: 'fresh-token', refresh_token: 'r2' });
      return send(400, { error: 'invalid refresh token' });
    }

    if (auth !== 'Bearer fresh-token') return send(401, { error: 'Unauthorized' });

    switch (req.url) {
      case '/api/usage': return send(200, { tier: 'free' });
      case '/api/alerts': return send(200, { alerts: [] });
      case '/api/alerts/match':
        if (mock.redirectMatch) {
          res.writeHead(307, { ...cors, Location: `http://127.0.0.1:${server.address().port}/api/alerts` });
          return res.end();
        }
        return send(200, { match: {} });
      case '/api/vision-extract': return send(200, mock.vision);
      case '/api/extract': return send(200, mock.extract);
      case '/api/price-lookup':
        return send(200, {
          source: 'ebay_active',
          prices: { low: 200, high: 260, avg: 230, median: 228, sample_count: 12 },
          samples: [],
          ebay_search_url: 'https://www.ebay.com/sch/i.html?_nkw=nintendo+switch+oled&LH_Sold=1',
          usage: { used: 1, limit: 10 }
        });
      case '/api/deals':
        return mock.dealsStatus === 200
          ? send(200, { deal: { id: 'd1' } })
          : send(mock.dealsStatus, { error: mock.dealsStatus === 403 ? 'Deal limit reached (25)' : 'Server error' });
      default: return send(404, { error: 'not found' });
    }
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const API = `http://127.0.0.1:${server.address().port}`;

// ── Build a test copy of the extension pointed at the mock ───────────────
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'flipchecker-e2e-'));
const ext = path.join(work, 'ext');
fs.mkdirSync(ext);
for (const f of ['src', 'icons', 'manifest.json', 'popup.html', 'popup.css', 'styles.css', 'esbuild.config.js']) {
  fs.cpSync(path.join(ROOT, f), path.join(ext, f), { recursive: true });
}
fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(ext, 'node_modules'), 'dir');

const constantsPath = path.join(ext, 'src/shared/constants.js');
fs.writeFileSync(constantsPath, fs.readFileSync(constantsPath, 'utf8').replace('https://www.flipchecker.io', API));
const manifestPath = path.join(ext, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.host_permissions.push('http://127.0.0.1/*');
if (VISION_MODE) {
  // TEST BUILD ONLY. captureVisibleTab needs activeTab (granted when the user
  // clicks the toolbar icon) or <all_urls>. Playwright cannot click the toolbar
  // icon, so this mode adds <all_urls> and flips the feature flag in the copy.
  manifest.host_permissions.push('<all_urls>');
  fs.writeFileSync(constantsPath, fs.readFileSync(constantsPath, 'utf8')
    .replace('export const VISION_EXTRACTION_ENABLED = false;', 'export const VISION_EXTRACTION_ENABLED = true;'));
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
execFileSync('node', ['esbuild.config.js'], { cwd: ext, stdio: 'pipe' });

// ── Browser ──────────────────────────────────────────────────────────────
const context = await chromium.launchPersistentContext(path.join(work, 'profile'), {
  channel: 'chromium', // new headless mode, which supports extensions
  headless: true,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`]
});

const FB_HTML = '<!doctype html><html><head><title>Marketplace | Facebook</title></head><body><div>fake listing page</div></body></html>';
const EBAY_HTML = `<!doctype html><html><head><title>eBay</title></head><body>
  <div class="s-item"><span class="s-item__title">Shop on eBay</span><span class="s-item__price">$20.00</span></div>
  <div class="s-item"><span class="s-item__title">Item A</span><span class="s-item__price">$200.00</span></div>
  <div class="s-item"><span class="s-item__title">Item B</span><span class="s-item__price">$240.00</span></div>
</body></html>`;
await context.route('https://www.facebook.com/**', r => r.fulfill({ contentType: 'text/html', body: FB_HTML }));
await context.route('https://www.ebay.com/**', r => r.fulfill({ contentType: 'text/html', body: EBAY_HTML }));

const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
const extId = new URL(sw.url()).host;
const storage = (keys) => sw.evaluate(k => chrome.storage.local.get(k), keys);

const popup = await context.newPage();
await popup.goto(`chrome-extension://${extId}/popup.html`);
const send = (msg) => popup.evaluate(m => chrome.runtime.sendMessage(m).catch(e => ({ thrown: String(e) })), msg);

// Read text / state out of the overlay's shadow root on a Marketplace page
const overlayText = (page) => page.evaluate(() => document.getElementById('flipchecker-overlay')?.shadowRoot?.textContent.replace(/\s+/g, ' ') || '');
const waitForOverlay = (page, selector) => page.waitForFunction(
  s => !!document.getElementById('flipchecker-overlay')?.shadowRoot?.querySelector(s), selector, { timeout: 30000 });
// Close any open overlay (which restores the trigger button), then click it.
// Waits first, because a sign-in event may be refreshing the overlay.
const clickCheckFlip = async (page) => {
  await page.waitForFunction(() =>
    document.getElementById('flipchecker-trigger') ||
    document.getElementById('flipchecker-overlay')?.shadowRoot?.getElementById('close-overlay'), null, { timeout: 30000 });
  await page.evaluate(() => {
    document.getElementById('flipchecker-overlay')?.shadowRoot?.getElementById('close-overlay')?.click();
    document.getElementById('flipchecker-trigger').click();
  });
};

try {
  // 1. Signed out
  check('popup shows SIGN IN when signed out', (await popup.textContent('#link-auth')) === 'SIGN IN');
  const blockedSignedOut = await send({ type: 'apiRequest', path: '/api/alerts', method: 'GET' });
  check('proxy returns 401 without calling the API when signed out',
    blockedSignedOut.status === 401 && mock.requests.length === 0);

  // 2. Seed an EXPIRED session
  await sw.evaluate(() => chrome.storage.local.set({
    authToken: 'expired-token', refreshToken: 'r1', user: { email: 'test@example.com' }
  }));

  const status = await send({ type: 'getAuthStatus' });
  check('getAuthStatus reports signed in without exposing a token',
    status.loggedIn === true && !JSON.stringify(status).includes('expired-token'), JSON.stringify(status));
  const legacy = await send({ type: 'getAuthToken' });
  check('old getAuthToken message no longer returns a token', !JSON.stringify(legacy ?? null).includes('expired-token'));

  // 3. Proxy destination validation (EXT-004)
  const before = mock.requests.length;
  const attempts = [
    { type: 'apiRequest', url: `${API}.evil.com/api/deals`, method: 'POST' },          // old message shape
    { type: 'apiRequest', path: `${API}.evil.com/api/deals`, method: 'POST' },
    { type: 'apiRequest', path: '/api/auth/refresh', method: 'POST', body: { refresh_token: 'r1' } },
    { type: 'apiRequest', path: '/api/deals', method: 'DELETE' },
    { type: 'apiRequest', path: '/api/usage', method: 'GET' },                          // worker-internal only
    { type: 'apiRequest', path: '//evil.example/api/deals', method: 'POST' },
    { type: 'apiRequest', path: '/api/alerts?x=1', method: 'GET' }
  ];
  const blocked = [];
  for (const a of attempts) blocked.push(await send(a));
  check('proxy blocks non-allowlisted paths, URLs and methods',
    blocked.every(r => r && r.ok === false && r.status === 0) && mock.requests.length === before, JSON.stringify(blocked));

  // 4. Concurrent 401s trigger exactly one refresh (rotation-safe)
  const concurrent = await popup.evaluate(() => Promise.all([1, 2, 3].map(() =>
    chrome.runtime.sendMessage({ type: 'apiRequest', path: '/api/alerts', method: 'GET' }))));
  const afterRefresh = await storage(['authToken', 'refreshToken']);
  check('3 concurrent expired requests all succeed after refresh', concurrent.every(r => r.ok && r.status === 200), JSON.stringify(concurrent));
  check('exactly one refresh call was made', mock.refreshCalls === 1, `refreshCalls=${mock.refreshCalls}`);
  check('rotated tokens are stored', afterRefresh.authToken === 'fresh-token' && afterRefresh.refreshToken === 'r2');
  check('service worker attaches the bearer token itself',
    mock.requests.filter(r => r.path === '/api/alerts').at(-1).auth === 'Bearer fresh-token');

  // 4b. Redirects are refused, not followed (EXT-004)
  mock.redirectMatch = true;
  const alertsBefore = mock.count('/api/alerts');
  const redirected = await send({ type: 'apiRequest', path: '/api/alerts/match', method: 'POST', body: { alert_id: 'x' } });
  check('proxy refuses an API redirect instead of following it with the token',
    redirected.ok === false && redirected.status === 0 && mock.count('/api/alerts') === alertsBefore, JSON.stringify(redirected));
  mock.redirectMatch = false;

  // 5. Check Flip on a visible listing tab
  const fb = await context.newPage();
  await fb.goto('https://www.facebook.com/marketplace/item/1234567890/');
  await fb.bringToFront();
  await fb.waitForSelector('#flipchecker-trigger');
  await clickCheckFlip(fb);
  await waitForOverlay(fb, '#save-deal');
  let text = await overlayText(fb);
  if (VISION_MODE) {
    const visionReq = mock.requests.find(r => r.path === '/api/vision-extract');
    check('[vision build] visible tab: screenshot captured and sent for vision extraction',
      !!visionReq && typeof visionReq.body?.screenshot === 'string' && visionReq.body.screenshot.length > 1000);
  } else {
    check('as shipped: Check Flip takes no screenshot and never calls /api/vision-extract',
      mock.count('/api/vision-extract') === 0 && mock.count('/api/extract') === 1,
      `vision=${mock.count('/api/vision-extract')} extract=${mock.count('/api/extract')}`);
    const shot = await send({ type: 'captureScreenshot' });
    check('as shipped: service worker refuses screenshot requests', shot?.success === false && !shot.screenshot, JSON.stringify(shot)?.slice(0, 120));
    const visionProxy = await send({ type: 'apiRequest', path: '/api/vision-extract', method: 'POST', body: { screenshot: 'x' } });
    check('as shipped: /api/vision-extract is not reachable through the proxy',
      visionProxy.ok === false && visionProxy.status === 0 && mock.count('/api/vision-extract') === 0);
  }
  check('overlay shows backend eBay range', text.includes('$200 - $260'), text);
  // 200*0.87-120 = 54, 260*0.87-120 = 106.2 -> 106
  check('profit uses the shared 0.87 multiplier', text.includes('+$54 to +$106'), text);

  // 6. Save outcomes (EXT-006)
  const saveAndRead = async () => {
    await fb.evaluate(() => document.getElementById('flipchecker-overlay').shadowRoot.getElementById('save-deal').click());
    await fb.waitForFunction(() => {
      const m = document.getElementById('flipchecker-overlay').shadowRoot.getElementById('saved-msg');
      return m.style.display === 'block' && m.textContent;
    });
    const out = await fb.evaluate(() => {
      const m = document.getElementById('flipchecker-overlay').shadowRoot.getElementById('saved-msg');
      const r = { text: m.textContent, cls: m.className };
      m.style.display = 'none'; m.textContent = '';
      return r;
    });
    return out;
  };

  mock.dealsStatus = 403;
  let saved = await saveAndRead();
  let local = (await storage(['savedDeals'])).savedDeals || [];
  check('403 deal limit: shown as an error, NOT saved locally',
    saved.cls.includes('error') && /limit/i.test(saved.text) && local.length === 0, JSON.stringify({ saved, local: local.length }));

  check('saved deal sends a backend-documented extraction method',
    ['graphql', 'ai', 'dom', 'meta'].includes(mock.requests.filter(r => r.path === '/api/deals').at(-1).body.extractionMethod),
    String(mock.requests.filter(r => r.path === '/api/deals').at(-1).body.extractionMethod));

  mock.dealsStatus = 429;
  saved = await saveAndRead();
  local = (await storage(['savedDeals'])).savedDeals || [];
  check('429 limit: shown as an error, NOT saved locally', saved.cls.includes('error') && local.length === 0, JSON.stringify(saved));

  mock.dealsStatus = 500;
  saved = await saveAndRead();
  local = (await storage(['savedDeals'])).savedDeals || [];
  check('server error: saved on device and labelled as not synced',
    saved.cls.includes('local') && /not synced/.test(saved.text) && local.length === 1, JSON.stringify(saved));

  mock.dealsStatus = 200;
  saved = await saveAndRead();
  check('success: reported as a dashboard save', saved.cls.includes('success') && /dashboard/.test(saved.text), JSON.stringify(saved));

  if (VISION_MODE) {
    // 7. Screenshot is refused when the listing tab is not the visible tab (EXT-002)
    const visionBefore = mock.count('/api/vision-extract');
    const extractBefore = mock.count('/api/extract');
    const other = await context.newPage();
    await other.goto('about:blank');
    await other.bringToFront();
    await clickCheckFlip(fb);           // listing tab is now in the background
    await waitForOverlay(fb, '#save-deal');
    check('[vision build] background tab: no screenshot uploaded, text extraction used instead',
      mock.count('/api/vision-extract') === visionBefore && mock.count('/api/extract') === extractBefore + 1,
      `vision ${visionBefore}->${mock.count('/api/vision-extract')}, extract ${extractBefore}->${mock.count('/api/extract')}`);
    await other.close();
    await fb.bringToFront();
  }

  // 8. Partial extraction asks the user instead of guessing (EXT-010)
  mock.vision = { title: 'Mystery console' };   // no price
  mock.extract = { title: 'Mystery console' };  // no price
  const lookupsBefore = mock.count('/api/price-lookup');
  await clickCheckFlip(fb);
  await waitForOverlay(fb, '#confirm-form');
  const prefill = await fb.evaluate(() => document.getElementById('flipchecker-overlay').shadowRoot.getElementById('confirm-title').value);
  check('incomplete extraction shows the confirm form, prefilled, with no lookup spent',
    prefill === 'Mystery console' && mock.count('/api/price-lookup') === lookupsBefore, prefill);
  await fb.evaluate(() => {
    const root = document.getElementById('flipchecker-overlay').shadowRoot;
    root.getElementById('confirm-price').value = '150';
    root.getElementById('confirm-form').requestSubmit();
  });
  await waitForOverlay(fb, '#save-deal');
  text = await overlayText(fb);
  // 200*0.87-150 = 24, 260*0.87-150 = 76.2 -> 76
  check('confirmed details are valued', text.includes('Mystery console') && text.includes('+$24 to +$76'), text);

  // 9. Sign out clears every credential (EXT-003)
  await popup.bringToFront();
  await popup.reload();
  check('popup shows SIGN OUT when signed in', (await popup.textContent('#link-auth')) === 'SIGN OUT');
  await popup.click('#link-auth');
  await popup.waitForFunction(() => document.getElementById('link-auth').textContent === 'SIGN IN');
  const afterLogout = await storage(['authToken', 'refreshToken', 'user']);
  check('sign out removes access token, refresh token and user', Object.keys(afterLogout).length === 0, JSON.stringify(afterLogout));
  const usageBefore = mock.requests.length;
  const postLogout = await send({ type: 'apiRequest', path: '/api/alerts', method: 'GET' });
  check('after sign out the session cannot be restored', postLogout.status === 401 && mock.requests.length === usageBefore);

  // 9b. Sign-in hand-off
  const loginPagePromise = context.waitForEvent('page');
  await send({ type: 'openLogin' });
  const loginPage = await loginPagePromise;
  await loginPage.waitForLoadState();
  check('sign-in opens the v2 hand-off page (tokens come back in the URL fragment)', loginPage.url() === `${API}/auth/extension?v=2`, loginPage.url());
  await loginPage.close();

  const authKeys = ['authToken', 'refreshToken', 'user'];
  const userParam = encodeURIComponent(JSON.stringify({ id: 'u1', email: 'test@example.com' }));
  /** Open a URL in a new tab and report what ended up in credential storage. */
  const openCallback = async (url) => {
    await sw.evaluate(k => chrome.storage.local.remove(k), authKeys);
    const page = await context.newPage();
    await page.goto(url).catch(() => {});            // the worker may close the tab mid-navigation
    await sleep(800);
    const stored = await storage(authKeys);
    const closed = page.isClosed();
    if (!closed) await page.close();
    return { stored, closed };
  };

  await context.route('https://evil.example/**', r => r.fulfill({ contentType: 'text/html', body: 'x' }));
  let cb = await openCallback(`https://evil.example/auth/extension/callback#token=stolen&refresh_token=stolen`);
  check('callback on another origin is ignored', Object.keys(cb.stored).length === 0, JSON.stringify(cb.stored));
  cb = await openCallback(`https://evil.example/?next=${encodeURIComponent(API + '/auth/extension/callback')}#token=stolen`);
  check('callback path inside another site\'s URL is ignored', Object.keys(cb.stored).length === 0);
  cb = await openCallback(`${API}/auth/extension/callback/extra#token=stolen`);
  check('near-miss callback path on the API origin is ignored', Object.keys(cb.stored).length === 0);

  cb = await openCallback(`${API}/auth/extension/callback?token=legacy-token&refresh_token=legacy-r&user=${userParam}`);
  check('legacy query-string hand-off still signs in (web app not yet updated)',
    cb.stored.authToken === 'legacy-token' && cb.stored.refreshToken === 'legacy-r' && cb.closed, JSON.stringify(Object.keys(cb.stored)));
  cb = await openCallback(`${API}/auth/extension/callback#token=frag-token&refresh_token=frag-r&user=${userParam}`);
  check('fragment hand-off signs in, stores all three keys and closes the tab',
    cb.stored.authToken === 'frag-token' && cb.stored.refreshToken === 'frag-r' && cb.stored.user?.email === 'test@example.com' && cb.closed,
    JSON.stringify(Object.keys(cb.stored)));
  check('fragment tokens never reached the server', !mock.requests.some(r => r.path.includes('frag-token')) );
  await sw.evaluate(k => chrome.storage.local.remove(k), authKeys);

  // 10. Signed out: no invented valuation (EXT-009)
  await fb.bringToFront();
  await clickCheckFlip(fb);
  await waitForOverlay(fb, '#confirm-form'); // signed out + bare page = nothing extractable
  await fb.evaluate(() => {
    const root = document.getElementById('flipchecker-overlay').shadowRoot;
    root.getElementById('confirm-title').value = 'Dyson V8';
    root.getElementById('confirm-price').value = '100';
    root.getElementById('confirm-form').requestSubmit();
  });
  await waitForOverlay(fb, '#save-deal');
  text = await overlayText(fb);
  check('signed out: sign-in prompt, and no price range derived from the asking price',
    /Sign in/i.test(text) && !text.includes('$70') && !text.includes('$150') && !/rough/i.test(text), text);

  // 11. eBay reader: URL query cannot inject markup
  const ebay = await context.newPage();
  await ebay.goto('https://www.ebay.com/sch/i.html?LH_Sold=1&_nkw=' + encodeURIComponent('switch"><img id="pwn" src=x onerror="window.__pwned=1">'));
  await ebay.waitForSelector('#flipchecker-ebay-badge', { timeout: 10000 });
  const inj = await ebay.evaluate(() => ({
    img: !!document.querySelector('#flipchecker-ebay-badge img'),
    pwned: !!window.__pwned,
    text: document.querySelector('#flipchecker-badge-query').textContent
  }));
  check('eBay badge renders the URL query as text, not HTML', !inj.img && !inj.pwned && inj.text.includes('<img'), JSON.stringify(inj));
} catch (err) {
  check('test run completed without an exception', false, err.stack || String(err));
} finally {
  await context.close();
  server.close();
  fs.rmSync(work, { recursive: true, force: true });
}

const failed = results.filter(r => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
