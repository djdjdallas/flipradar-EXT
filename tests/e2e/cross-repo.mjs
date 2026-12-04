// Cross-repository integration test. Run with: npm run test:integration
//
// Loads THIS extension in Chromium and runs it against the REAL web app route
// handlers (the flipradar repo under `next dev`), backed by a local PostgreSQL
// with the web app's migrations and RLS. Only Supabase's hosted services are
// replaced, by the web repo's own test stand-in.
//
//   WEB_REPO=/path/to/flipradar npm run test:integration
//
// Needs: the web repo checked out with dependencies installed, PostgreSQL
// server binaries, and Playwright with Chromium. Nothing touches production.

import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const EXT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB_ROOT = path.resolve(process.env.WEB_REPO || path.join(EXT_ROOT, '../flipradar'));
const { createSupabaseStub, signJwt } = await import(pathToFileURL(path.join(WEB_ROOT, 'tests/auth-compat/supabase-stub.mjs')));

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass || !detail ? '' : `\n        -> ${detail}`}`);
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise((resolve) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

// ── PostgreSQL (same bootstrap as the web repo's auth tests) ─────────────
const IS_ROOT = process.getuid && process.getuid() === 0;
const RUN_AS = IS_ROOT ? (process.env.PG_OS_USER || 'postgres') : null;
function findPgBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  try { return execFileSync('pg_config', ['--bindir']).toString().trim(); } catch { /* fall through */ }
  const base = '/usr/lib/postgresql';
  const v = fs.existsSync(base) && fs.readdirSync(base).sort((a, b) => Number(b) - Number(a))[0];
  if (v) return path.join(base, v, 'bin');
  throw new Error('PostgreSQL binaries not found. Set PG_BIN.');
}
const PG_BIN = findPgBin();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'flipchecker-x-'));
fs.chmodSync(work, 0o755);
const pgData = path.join(work, 'pgdata');
const pgPort = await freePort();
const asPg = (bin, args, opts = {}) => RUN_AS
  ? execFileSync('runuser', ['-u', RUN_AS, '--', path.join(PG_BIN, bin), ...args], opts)
  : execFileSync(path.join(PG_BIN, bin), args, opts);
if (RUN_AS) { fs.mkdirSync(pgData); execFileSync('chown', ['-R', RUN_AS, pgData]); }
asPg('initdb', ['-D', pgData, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8'], { stdio: 'pipe' });
asPg('pg_ctl', ['-D', pgData, '-w', '-l', path.join(pgData, 'log.txt'), '-o', `-p ${pgPort} -c listen_addresses='' -k ${pgData}`, 'start'], { stdio: 'pipe' });
const db = (sql) => asPg('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-h', pgData, '-p', String(pgPort), '-U', 'postgres', '-d', 'postgres'],
  { input: sql, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();

let next, stub, context;
const cleanup = async () => {
  try { await context?.close(); } catch { /* ignore */ }
  try { next?.kill('SIGTERM'); } catch { /* ignore */ }
  try { stub?.server.close(); } catch { /* ignore */ }
  try { asPg('pg_ctl', ['-D', pgData, '-m', 'immediate', 'stop'], { stdio: 'pipe' }); } catch { /* ignore */ }
  try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* ignore */ }
};

try {
  // ── Database ───────────────────────────────────────────────────────────
  db(fs.readFileSync(path.join(WEB_ROOT, 'tests/auth-compat/schema.sql'), 'utf8'));
  const migrations = fs.readdirSync(path.join(WEB_ROOT, 'supabase/migrations')).sort();
  for (const m of migrations) db(fs.readFileSync(path.join(WEB_ROOT, 'supabase/migrations', m), 'utf8'));
  console.log(`Web repo: ${WEB_ROOT}\nMigrations applied: ${migrations.join(', ')}\n`);

  const USER = { id: crypto.randomUUID(), email: 'flipper@test.local' };
  db(`INSERT INTO profiles (id, email, tier) VALUES ('${USER.id}', '${USER.email}', 'free');`);
  // 24 existing deals: the first save in this test is the 25th (the free limit)
  db(`INSERT INTO deals (user_id, source_url, user_title, fb_listing_id)
      SELECT '${USER.id}', 'https://example.test/seed/' || g, 'Seed ' || g, 'seed-' || g FROM generate_series(1, 24) g;`);
  db(`UPDATE profiles SET deals_saved_count = 24 WHERE id = '${USER.id}';`);
  db(`INSERT INTO price_cache (search_query, source, sample_count, price_low, price_high, price_avg, price_median, raw_data, expires_at)
      VALUES ('test widget', 'estimate', 12, 200, 260, 230, 228, '[]', now() + interval '1 day');`);

  // ── Supabase stand-in and web app ──────────────────────────────────────
  const JWT_SECRET = crypto.randomBytes(32).toString('hex');
  stub = createSupabaseStub({ jwtSecret: JWT_SECRET, psqlBin: path.join(PG_BIN, 'psql'), pgHost: pgData, pgPort, pgUser: 'postgres', runAs: RUN_AS });
  const stubPort = await freePort();
  await new Promise(r => stub.server.listen(stubPort, '127.0.0.1', r));
  const SUPABASE_URL = `http://127.0.0.1:${stubPort}`;
  const now = Math.floor(Date.now() / 1000);
  const jwtFor = (exp) => signJwt({ sub: USER.id, email: USER.email, role: 'authenticated', aud: 'authenticated', iat: now - 10, exp }, JWT_SECRET);
  const ACCESS = jwtFor(now + 3600);
  const REFRESH = 'integration-refresh-token';

  const appPort = await freePort();
  const APP = `http://127.0.0.1:${appPort}`;
  let webLog = '';
  next = spawn(process.execPath, [path.join(WEB_ROOT, 'node_modules/next/dist/bin/next'), 'dev', '-p', String(appPort), '-H', '127.0.0.1'], {
    cwd: WEB_ROOT,
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: signJwt({ role: 'anon' }, JWT_SECRET),
      SUPABASE_SERVICE_ROLE_KEY: signJwt({ role: 'service_role' }, JWT_SECRET),
      NEXT_PUBLIC_APP_URL: APP,
      NEXT_PUBLIC_POSTHOG_KEY: 'phc_test',
      NEXT_PUBLIC_POSTHOG_HOST: SUPABASE_URL,
      ANTHROPIC_API_KEY: 'test',
      ANTHROPIC_BASE_URL: SUPABASE_URL, // AI extraction gets an empty reply, so it returns "nothing extracted"
      STRIPE_SECRET_KEY: 'sk_test_dummy',
      RESEND_API_KEY: 're_test_dummy',
      APIFY_API_TOKEN: '',
      NEXT_TELEMETRY_DISABLED: '1'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  next.stdout.on('data', d => { webLog += d; });
  next.stderr.on('data', d => { webLog += d; });
  for (let i = 0; i < 120; i++) {
    try { await fetch(`${APP}/api/usage`); break; } catch { await sleep(500); }
    if (i === 119) throw new Error('next dev did not start:\n' + webLog.slice(-1500));
  }

  // ── Extension build pointed at the local web app ───────────────────────
  const ext = path.join(work, 'ext');
  fs.mkdirSync(ext);
  for (const f of ['src', 'icons', 'manifest.json', 'popup.html', 'popup.css', 'styles.css', 'esbuild.config.js']) {
    fs.cpSync(path.join(EXT_ROOT, f), path.join(ext, f), { recursive: true });
  }
  fs.symlinkSync(path.join(EXT_ROOT, 'node_modules'), path.join(ext, 'node_modules'), 'dir');
  const constantsPath = path.join(ext, 'src/shared/constants.js');
  fs.writeFileSync(constantsPath, fs.readFileSync(constantsPath, 'utf8').replace('https://www.flipchecker.io', APP));
  const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  manifest.host_permissions.push('http://127.0.0.1/*');
  fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(manifest, null, 2));
  execFileSync('node', ['esbuild.config.js'], { cwd: ext, stdio: 'pipe' });

  context = await chromium.launchPersistentContext(path.join(work, 'profile'), {
    channel: 'chromium', headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-blink-features=AutomationControlled']
  });
  const FB_HTML = '<!doctype html><html><head><title>Marketplace | Facebook</title></head><body><div>fake listing page</div></body></html>';
  await context.route('https://www.facebook.com/**', r => r.fulfill({ contentType: 'text/html', body: FB_HTML }));
  // Record anything the web app's pages try to send to analytics
  const analyticsBodies = [];
  await context.route('**/ingest/**', r => { analyticsBodies.push(r.request().url() + ' ' + (r.request().postData() || '')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });

  const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  const storage = (keys) => sw.evaluate(k => chrome.storage.local.get(k), keys);
  const AUTH_KEYS = ['authToken', 'refreshToken', 'user'];

  // The user is signed in to the WEBSITE (cookie session), as in real use
  const session = { access_token: ACCESS, refresh_token: REFRESH, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user: { id: USER.id, email: USER.email, user_metadata: {} } };
  const cookie = { name: 'sb-127-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'), url: APP };
  await context.addCookies([cookie]);
  const cookieHeader = `${cookie.name}=${cookie.value}`;

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);

  // Overlay helpers (shadow DOM on the fake Marketplace page)
  const overlayText = (page) => page.evaluate(() => document.getElementById('flipchecker-overlay')?.shadowRoot?.textContent.replace(/\s+/g, ' ') || '');
  const waitOverlay = (page, sel) => page.waitForFunction(s => !!document.getElementById('flipchecker-overlay')?.shadowRoot?.querySelector(s), sel, { timeout: 60000 });
  /** Click Check Flip, fill the confirm form (the fake page has nothing to extract), wait for the result. */
  const checkFlip = async (page, title, price) => {
    await page.waitForFunction(() => document.getElementById('flipchecker-trigger') ||
      document.getElementById('flipchecker-overlay')?.shadowRoot?.getElementById('close-overlay'), null, { timeout: 30000 });
    await page.evaluate(() => {
      document.getElementById('flipchecker-overlay')?.shadowRoot?.getElementById('close-overlay')?.click();
      document.getElementById('flipchecker-trigger').click();
    });
    await waitOverlay(page, '#confirm-form');
    await page.evaluate(([t, p]) => {
      const root = document.getElementById('flipchecker-overlay').shadowRoot;
      root.getElementById('confirm-title').value = t;
      root.getElementById('confirm-price').value = String(p);
      root.getElementById('confirm-form').requestSubmit();
    }, [title, price]);
    await waitOverlay(page, '#save-deal');
    return overlayText(page);
  };
  const saveDeal = async (page) => {
    await page.evaluate(() => document.getElementById('flipchecker-overlay').shadowRoot.getElementById('save-deal').click());
    await page.waitForFunction(() => {
      const m = document.getElementById('flipchecker-overlay').shadowRoot.getElementById('saved-msg');
      return m.style.display === 'block' && m.textContent;
    }, null, { timeout: 30000 });
    return page.evaluate(() => {
      const m = document.getElementById('flipchecker-overlay').shadowRoot.getElementById('saved-msg');
      return { text: m.textContent, cls: m.className };
    });
  };

  // ═══ 1. Sign in through the real web page ═════════════════════════════
  check('extension starts signed out', (await popup.textContent('#link-auth')) === 'SIGN IN');
  const logMark = webLog.length;
  const loginPagePromise = context.waitForEvent('page');
  await popup.click('#link-auth');
  const loginPage = await loginPagePromise;
  const loginUrls = [];
  loginPage.on('framenavigated', f => { if (f === loginPage.mainFrame()) loginUrls.push(f.url()); });
  await loginPage.waitForEvent('close', { timeout: 60000 });   // the worker closes the tab after the hand-off
  const stored = await storage(AUTH_KEYS);
  check('sign-in: web page hands the session to the extension and the tab closes',
    stored.authToken === ACCESS && stored.refreshToken === REFRESH && stored.user?.email === USER.email, JSON.stringify(Object.keys(stored)));
  const cbUrl = loginUrls.find(u => u.includes('/auth/extension/callback')) || '';
  check('sign-in: session travelled in the URL fragment, not the query string',
    cbUrl.includes('#') && !new URL(cbUrl || APP).search, cbUrl.replace(ACCESS, '<access>').slice(0, 120));
  check('sign-in: the token never appeared in the web server log', !webLog.slice(logMark).includes(ACCESS));
  check('sign-in: the token was not sent to analytics', !analyticsBodies.some(b => b.includes(ACCESS) || b.includes(REFRESH)));
  await popup.reload();
  check('popup shows signed in', (await popup.textContent('#link-auth')) === 'SIGN OUT');

  // ═══ 2. Check Flip -> real /api/extract and /api/price-lookup ══════════
  stub.log.length = 0;
  const fb = await context.newPage();
  await fb.goto('https://www.facebook.com/marketplace/item/1234567890/');
  await fb.waitForSelector('#flipchecker-trigger');
  let text = await checkFlip(fb, 'Test Widget', 120);
  check('valuation comes from the web app (cached eBay range $200 - $260)', text.includes('$200 - $260'), text.slice(0, 300));
  check('profit shown matches the backend formula (+$54 to +$106)', text.includes('+$54 to +$106'), text.slice(0, 300));
  check('API calls ran as the signed-in user (Bearer JWT, RLS role authenticated)',
    stub.log.some(e => e.role === 'authenticated' && e.sub === USER.id) && !stub.log.some(e => e.role === 'anon'), JSON.stringify(stub.log.slice(0, 6)));
  check('lookup and extraction were counted against the user',
    Number(db(`SELECT lookups_used_today FROM profiles WHERE id='${USER.id}'`)) === 2, db(`SELECT lookups_used_today FROM profiles WHERE id='${USER.id}'`));

  // ═══ 3. Save deal -> real /api/deals ═══════════════════════════════════
  let saved = await saveDeal(fb);
  const row = db(`SELECT user_title || '|' || user_asking_price || '|' || coalesce(extraction_method,'null') || '|' || estimated_profit_low || '|' || estimated_profit_high FROM deals WHERE user_id='${USER.id}' AND fb_listing_id='1234567890'`);
  check('save: reported as saved to the dashboard', saved.cls.includes('success'), JSON.stringify(saved));
  check('save: row stored for this user with server-computed profit (54 / 106.2)',
    /^Test Widget\|120(\.0+)?\|(graphql|ai|dom|meta|null)\|54(\.0+)?\|106\.2/.test(row), row);
  check('save: counter equals real row count (25)',
    db(`SELECT deals_saved_count || '/' || (SELECT count(*) FROM deals WHERE user_id='${USER.id}') FROM profiles WHERE id='${USER.id}'`) === '25/25');

  // The website session still works, and the dashboard API sees the extension's deal
  const dash = await fetch(`${APP}/api/deals?limit=100`, { headers: { Cookie: cookieHeader } });
  const dashJson = await dash.json();
  check('website cookie session still works and lists the deal saved by the extension',
    dash.status === 200 && dashJson.deals.some(d => d.fb_listing_id === '1234567890'), `status ${dash.status}`);

  // Saving the same listing again is an update, even at the limit
  saved = await saveDeal(fb);
  check('re-saving the same listing at the limit succeeds as an update (still 25 rows)',
    saved.cls.includes('success') && db(`SELECT count(*) FROM deals WHERE user_id='${USER.id}'`) === '25', JSON.stringify(saved));

  // ═══ 4. Plan limit -> 403 surfaced honestly ════════════════════════════
  const fb2 = await context.newPage();
  await fb2.goto('https://www.facebook.com/marketplace/item/9876543210/');
  await fb2.waitForSelector('#flipchecker-trigger');
  await checkFlip(fb2, 'Test Widget', 90);
  saved = await saveDeal(fb2);
  const localDeals = (await storage(['savedDeals'])).savedDeals || [];
  check('26th deal: web app refuses, extension shows the limit and does NOT claim a save',
    saved.cls.includes('error') && /limit/i.test(saved.text) && localDeals.length === 0 &&
    db(`SELECT count(*) FROM deals WHERE user_id='${USER.id}'`) === '25', JSON.stringify({ saved, local: localDeals.length }));
  await fb2.close();

  // ═══ 5. Daily lookup limit -> 429 surfaced ═════════════════════════════
  db(`UPDATE profiles SET lookups_used_today = 10, lookups_reset_at = now() WHERE id='${USER.id}';`);
  text = await checkFlip(fb, 'Test Widget', 120);
  check('daily limit: overlay shows the limit prompt and no price range',
    /limit reached/i.test(text) && !text.includes('$200 - $260'), text.slice(0, 300));
  check('daily limit: counter was not raised past the limit', db(`SELECT lookups_used_today FROM profiles WHERE id='${USER.id}'`) === '10');

  // ═══ 6. Expired token with a dead refresh token -> clean sign-out ══════
  db(`UPDATE profiles SET lookups_used_today = 0 WHERE id='${USER.id}';`);
  await sw.evaluate(t => chrome.storage.local.set({ authToken: t }), jwtFor(now - 60));
  const expired = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'apiRequest', path: '/api/alerts', method: 'GET' }));
  const afterExpiry = await storage(AUTH_KEYS);
  check('expired token + rejected refresh: request ends 401 and all credentials are cleared',
    expired.status === 401 && Object.keys(afterExpiry).length === 0, JSON.stringify({ status: expired.status, keys: Object.keys(afterExpiry) }));
  await popup.reload();
  check('popup returns to signed out', (await popup.textContent('#link-auth')) === 'SIGN IN');
  const dash2 = await fetch(`${APP}/api/usage`, { headers: { Cookie: cookieHeader } });
  check('website session is unaffected by the extension signing out', dash2.status === 200, `status ${dash2.status}`);
} catch (err) {
  check('run completed without an exception', false, err.stack || String(err));
} finally {
  await cleanup();
}

const failed = results.filter(r => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
