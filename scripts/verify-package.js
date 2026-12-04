// Release hygiene check. Run with: npm run verify
//
//   1. Every file the manifest and popup.html reference is in the package list.
//   2. Every file in the package list exists.
//   3. The build is reproducible: two builds produce byte-identical bundles.
//   4. The committed dist/ matches a fresh build (no stale or hand-edited bundle).
//   5. Every bundle esbuild produces is shipped, and nothing else from dist/ is.
//
// Exits non-zero on any failure, so CI can gate on it.

const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILES = require('./package-files');
const failures = [];
const ok = (msg) => console.log(`ok    ${msg}`);
const fail = (msg) => { failures.push(msg); console.log(`FAIL  ${msg}`); };

// 1. Files referenced by the manifest and popup
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const referenced = new Set(['manifest.json']);
if (manifest.background?.service_worker) referenced.add(manifest.background.service_worker);
if (manifest.action?.default_popup) referenced.add(manifest.action.default_popup);
for (const icon of Object.values({ ...manifest.icons, ...manifest.action?.default_icon })) referenced.add(icon);
for (const cs of manifest.content_scripts || []) {
  for (const f of [...(cs.js || []), ...(cs.css || [])]) referenced.add(f);
}
const popupHtml = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
for (const m of popupHtml.matchAll(/(?:src|href)="([^"#?]+)"/g)) {
  if (!/^(https?:)?\/\//.test(m[1])) referenced.add(m[1]);
}

const missingFromPackage = [...referenced].filter(f => !FILES.includes(f));
missingFromPackage.length
  ? fail(`referenced but not packaged: ${missingFromPackage.join(', ')}`)
  : ok(`all ${referenced.size} files referenced by manifest/popup are in the package list`);

const unreferenced = FILES.filter(f => !referenced.has(f));
unreferenced.length
  ? fail(`packaged but referenced by nothing: ${unreferenced.join(', ')}`)
  : ok('package list contains nothing unreferenced');

// 2 + 3. Build twice and compare
const hashDist = () => {
  const out = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'dist')).sort()) {
    out[`dist/${f}`] = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'dist', f))).digest('hex');
  }
  return out;
};
const committed = hashDist();
execSync('npm run build', { cwd: ROOT, stdio: 'pipe' });
const first = hashDist();
execSync('npm run build', { cwd: ROOT, stdio: 'pipe' });
const second = hashDist();

JSON.stringify(first) === JSON.stringify(second)
  ? ok('build is reproducible (two builds are byte-identical)')
  : fail('build is NOT reproducible: two consecutive builds differ');

// 4. Committed bundles match the source
const stale = Object.keys(first).filter(f => committed[f] !== first[f]);
stale.length
  ? fail(`dist/ was out of date with src/ (rebuilt now, commit it): ${stale.join(', ')}`)
  : ok('dist/ on disk matched a fresh build of src/');

// 5. dist/ contents vs package list
const built = Object.keys(first);
const notShipped = built.filter(f => !FILES.includes(f));
notShipped.length
  ? fail(`built but not packaged: ${notShipped.join(', ')}`)
  : ok(`all ${built.length} built bundles are packaged`);

const missing = FILES.filter(f => !fs.existsSync(path.join(ROOT, f)));
missing.length ? fail(`package list entries missing on disk: ${missing.join(', ')}`) : ok(`all ${FILES.length} packaged files exist`);

// No legacy copies of bundled scripts at the repo root (they were once loaded by mistake)
const legacy = ['background.js', 'content.js', 'popup.js', 'ebay-reader.js'].filter(f => fs.existsSync(path.join(ROOT, f)));
legacy.length ? fail(`legacy root scripts present: ${legacy.join(', ')}`) : ok('no legacy root-level scripts');

console.log(`\nversion ${manifest.version}`);
for (const f of FILES.filter(x => x.startsWith('dist/'))) console.log(`  ${first[f].slice(0, 16)}  ${f}`);

if (failures.length) {
  console.error(`\n${failures.length} problem(s)`);
  process.exit(1);
}
console.log('\nPackage verified.');
