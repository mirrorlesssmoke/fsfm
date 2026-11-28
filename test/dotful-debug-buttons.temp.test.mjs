/**
 * TEMPORARY DEBUG TESTS — delete this entire file when the Dotful wallpaper
 * debug buttons are removed. It deliberately keeps every debug assertion in
 * one place so removal is a single-file delete plus the two marked source blocks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

const shellRenderer = read('src/render/shell.mjs');
const dotfulClient = read('src/client/dotful-pass.js');
const css = read('src/styles/v13.css');

test('temporary debug buttons are Dotful-only plain HTML buttons', () => {
  assert.match(shellRenderer, /TEMP DEBUG ONLY/);
  assert.match(shellRenderer, /function dotfulDebugButtons\(page\)[\s\S]*?page\?\.identity\?\.slug !== 'dotful'\) return ''/);
  assert.match(shellRenderer, /data-dotful-debug-hide aria-pressed="false">Hide foreground</);
  assert.match(shellRenderer, /data-dotful-debug-flash>Flash lightning</);
  assert.match(shellRenderer, /\$\{nav\}\$\{dotfulDebugButtons\(page\)\}/);
});

test('temporary hide button leaves only the wallpaper and its own controls visible', () => {
  assert.match(css, /TEMP DEBUG BUTTONS: REMOVE THIS WHOLE BLOCK/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.dotful-debug-controls \{[^}]*position: absolute; top: 50%; left: 50%; transform: translate\(-50%, -50%\)/);
  assert.match(css, /body\[data-page-slug="dotful"\]\.dotful-debug-hide-foreground \.site-shell > :not\(\.global-header\)/);
  assert.match(css, /body\[data-page-slug="dotful"\]\.dotful-debug-hide-foreground \.bloom-vignette/);
  assert.match(css, /body\[data-page-slug="dotful"\]\.dotful-debug-hide-foreground \.album-grain/);
  assert.match(css, /body\[data-page-slug="dotful"\]\.dotful-debug-hide-foreground \.global-header > :not\(\.dotful-debug-controls\)/);
  assert.match(css, /body\[data-page-slug="dotful"\]\.dotful-debug-hide-foreground \.global-header \{[^}]*background: transparent !important;[^}]*transition: none !important;/);
  assert.match(css, /body\[data-page-slug="dotful"\]\.dotful-debug-hide-foreground \.global-header::before,[\s\S]*?content: none !important/);
  assert.match(dotfulClient, /classList\.toggle\('dotful-debug-hide-foreground'\)/);
  assert.match(dotfulClient, /hidden \? 'Show foreground' : 'Hide foreground'/);
});

test('temporary lightning button retriggers the existing white wallpaper flash', () => {
  assert.match(dotfulClient, /querySelector\('\[data-dotful-debug-flash\]'\)/);
  assert.match(dotfulClient, /classList\.add\('dotful-debug-lightning'\)/);
  assert.match(dotfulClient, /dotful-debug-lightning'\);[\s\S]*?\}, 640\)/);
  assert.match(css, /body\[data-page-slug="dotful"\]\.dotful-debug-lightning \.site-wallpaper::after \{[^}]*animation: dotful-general-flash \.62s linear both !important/);
  const flashStart = css.indexOf('body[data-page-slug="dotful"].dotful-debug-lightning .site-wallpaper::after {');
  const flashCss = css.slice(flashStart, css.indexOf('@media (prefers-reduced-motion: reduce) {', flashStart));
  assert.doesNotMatch(flashCss, /opacity/);
  assert.doesNotMatch(css, /body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]\.dotful-debug-lightning::after/);
  assert.doesNotMatch(css, /FULL-SKY FLASH OVERLAY/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::after \{[^}]*rgba\(255,255,255,\.95\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?dotful-debug-lightning[\s\S]*?opacity: \.7 !important/);
});
