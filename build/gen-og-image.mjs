#!/usr/bin/env node
// Render the share image web/src/assets/og-image.svg to web/public/og-image.png
// (1200×630, the size Open Graph and Twitter cards expect).
//
// Social networks don't accept SVG for og:image, so the PNG is committed and this
// script only needs re-running after the SVG changes. It drives a local headless
// Chrome/Chromium; set CHROME=/path/to/chrome if none is on PATH.
//
//   node build/gen-og-image.mjs

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'web/src/assets/og-image.svg');
const out = resolve(root, 'web/public/og-image.png');

const candidates = [process.env.CHROME, 'google-chrome', 'chromium', 'chromium-browser'].filter(Boolean);
const chrome = candidates.find(bin => {
  try { execFileSync('which', [bin], { stdio: 'ignore' }); return true; } catch { return existsSync(bin); }
});
if (!chrome) {
  console.error('No Chrome/Chromium found. Set CHROME=/path/to/chrome.');
  process.exit(1);
}

execFileSync(chrome, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--window-size=1200,630',
  `--screenshot=${out}`,
  pathToFileURL(src).href,
], { stdio: 'inherit' });

// Optional: shrink the screenshot (~420 KB → ~100 KB) to a dithered 256-colour PNG.
// Needs python3 with Pillow; without it the full-colour PNG is kept.
try {
  execFileSync('python3', ['-I', '-c',
    'import sys; from PIL import Image; p=sys.argv[1]; '
    + 'Image.open(p).convert("RGB").quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(p, optimize=True)',
    out], { stdio: 'inherit' });
} catch {
  console.warn('Pillow not available — kept the unoptimised PNG.');
}

console.log(`Wrote ${out}`);
