#!/usr/bin/env node
// Copy webview assets to out/ directory after TypeScript compilation
// This runs as part of the postcompile npm script

const fs = require('fs');
const path = require('path');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function copyFile(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  console.log(`Copied: ${src} → ${dest}`);
}

const root = path.join(__dirname, '..');

// Copy webview JavaScript (vanilla JS, not compiled by TypeScript)
copyFile(
  path.join(root, 'src', 'editor', 'webview', 'main.js'),
  path.join(root, 'out', 'webview', 'main.js')
);

console.log('✓ Webview assets copied successfully');
