// The exact list of files that ship in the Chrome Web Store zip.
// Shared by package.js (builds the zip) and verify-package.js (checks it).
module.exports = [
  'manifest.json',
  'popup.html',
  'popup.css',
  'styles.css',
  'icons/icon16.png',
  'icons/icon48.png',
  'icons/icon128.png',
  'dist/background.js',
  'dist/content.js',
  'dist/popup.js',
  'dist/ebay-reader.js',
  'dist/network-interceptor-page.js',
];
