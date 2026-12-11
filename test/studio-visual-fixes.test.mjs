import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const gadgets = read('src/client/homepage-gadgets.js');
const css = read('src/styles/homepage-vista.css');
const windows = read('src/client/vista-windows.js');
const server = read('scripts/dev-tina-preview.mjs');

test('a dragged top widget pushes widgets it collides with', () => {
  assert.match(gadgets, /function pushOverlappingWidgets\(held, dx, dy\)/);
  assert.match(gadgets, /var COLLISION_GAP = 12;/);
  assert.match(gadgets, /var gap = COLLISION_GAP;/);
  assert.match(gadgets, /function settleWidgets\(anchor\)/);
  assert.match(gadgets, /boxesOverlap\(heldBox, box, gap\)/);
  assert.match(gadgets, /pushOverlappingWidgets\(widget, dx, dy\)/);
  assert.match(gadgets, /pushOverlappingWidgets\(widget, x - beforeX, y - beforeY\)/);
  assert.match(gadgets, /var clearX = dx > 0 \? heldBox\.x \+ heldBox\.width \+ gap - box\.x/);
  assert.match(gadgets, /nx \+= dx > 0 \? clearX : -clearX/);
  assert.doesNotMatch(gadgets, /customPositions\[other\.id\] = true/);
  assert.match(css, /\.fsfm-gadget\.is-dragging/);
  assert.match(css, /\.fsfm-gadget\.gadget-pushed/);
});

test('bottom widgets are not shown as draggable and their slider is readable', () => {
  assert.match(css, /\.fsfm-gadgets-extras \.gadget-grip\{display:none;\}/);
  assert.match(css, /\.fsfm-gadgets-extras \.gadget-range-body input\[type="range"\]::-webkit-slider-thumb/);
  assert.match(css, /\.fsfm-gadgets-extras \.gadget-range-body input\[type="range"\]::-moz-range-thumb/);
  assert.doesNotMatch(css, /\.gadget-range-output/);
});

test('bottom widgets sit flush in their frames and narrow pages avoid phantom scroll', () => {
  assert.match(css, /\.fsfm-gadgets-extras \.fsfm-gadget\{[^}]*padding:0;/);
  assert.match(css, /body\.template-homepage \.wrap \{ padding-top: 52px; \}/);
  assert.match(css, /body\.template-homepage \.aero-window \{ margin-top: 0; \}/);
  assert.match(css, /body\.template-homepage \.wrap \{ padding-top: 50px; \}/);
});

test('the Spotify window returns to the original vanilla window rules', () => {
  assert.doesNotMatch(css, /\.spotify-window \{ background:#101012/);
  assert.doesNotMatch(css, /\.spotify-window\.content-window/);
  assert.match(css, /\.spotify-window-body \{ padding:0; background:linear-gradient\(#1F1F1F 0 50%,#121212 50% 100%\); \}/);
  assert.match(css, /\.spotify-window-body iframe \{[^}]*border-radius:0; box-shadow:none; background:#121212; \}/);
  assert.doesNotMatch(css, /\.spotify-window-body::after/);
  assert.doesNotMatch(css, /\.spotify-window::after/);
  assert.doesNotMatch(css, /clip-path:inset\(0 round/);
  assert.doesNotMatch(css, /inset 0 -8px 0 #121212/);
  assert.doesNotMatch(css, /radial-gradient\(circle at 0 0, #121212 0 8px, transparent 9px\)/);
  assert.doesNotMatch(css, /radial-gradient\(circle at 0 100%, rgba\(8,14,18,\.95\)/);
  assert.doesNotMatch(css, /spotify-window-body iframe \{[^}]*filter:brightness/);
});

test('the Vista close button closes a window; minimize still minimizes it', () => {
  assert.match(windows, /if\(action==='minimize'\)\{toggleMinimize\(win\);return;\}/);
  assert.match(windows, /if\(action==='close'\)\{win\.classList\.remove\('window-minimized'\);hideWindow\(win,'closed'\);\}/);
  assert.match(windows, /'Reopen · '/);
});

test('Studio accepts localhost and 127.0.0.1 while still blocking other origins', () => {
  assert.match(server, /http:\/\/127\.0\.0\.1:' \+ port, 'http:\/\/localhost:' \+ port/);
  assert.match(server, /studioOrigins\(\)\.includes\(request\.headers\.origin\)/);
  assert.ok(server.includes('Authentication requests must come from this local FSFM Studio origin.'));
});
