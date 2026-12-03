# FlipChecker Chrome Extension

Chrome extension (Manifest V3) that shows eBay pricing on Facebook Marketplace item pages for resellers.

## Develop

```bash
npm ci
npm run build      # bundles src/ into dist/ (committed, used by manifest.json)
npm run watch      # rebuild on change, with console logging and sourcemaps
npm test           # unit tests, no extra dependencies
npm run test:e2e   # loads the extension in Chromium against a mock API (needs Playwright)
npm run package    # build + zip for the Chrome Web Store
```

Load unpacked from this folder in `chrome://extensions` (Developer mode).

See `CLAUDE.md` for architecture, security rules and the API contract.
