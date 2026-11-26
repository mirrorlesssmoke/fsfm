import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CSS_WALLPAPER_BACKGROUNDS, renderWallpaperLayer } from '../src/render/wallpaper.mjs';
import { validatePage } from '../src/core/page-validator.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

test('Dotful Newsprint is a declared CSS wallpaper preset', () => {
  const catalogue = readJson('content/v13/wallpapers.json');
  const preset = catalogue.presets.find((item) => item.id === 'dotful-newsprint');
  assert.ok(preset, 'Dotful Newsprint must be in the wallpaper catalogue');
  assert.equal(preset.kind, 'css-preset');
  assert.match(CSS_WALLPAPER_BACKGROUNDS['dotful-newsprint'], /linear-gradient/);
  assert.match(read('src/core/page-validator.mjs'), /PRESET_IDS[^;]*'dotful-newsprint'/);
  assert.match(read('tina/config.js'), /'album-amber',\s*'dotful-newsprint'/);
});

test('the wallpaper renderer paints Dotful Newsprint without needing an image', () => {
  const page = {
    template: 'album',
    identity: { slug: 'deals-on-the-food-u-love' },
    appearance: { wallpaper: { mode: 'preset', preset: 'dotful-newsprint' } }
  };
  const html = renderWallpaperLayer(page, { presets: [{ id: 'dotful-newsprint', kind: 'css-preset', imageUrl: '' }] });
  assert.match(html, /data-active-preset="dotful-newsprint"/);
  assert.match(html, /background-image:radial-gradient/);
  assert.doesNotMatch(html, /background-image:url/);
});

test('the halftone dots and full-strength wallpaper stay scoped to the Dotful page', () => {
  const css = read('src/styles/v13.css');
  assert.match(css, /\.site-wallpaper\[data-active-preset="dotful-newsprint"\]::before \{[^}]*radial-gradient\(circle/);
  assert.match(css, /\.site-wallpaper\[data-active-preset="dotful-newsprint"\]::before \{[^}]*background-size: 13px 13px/);
  assert.match(css, /body\[data-page-slug="deals-on-the-food-u-love"\] \.site-wallpaper \{ opacity: 1; \}/);
  assert.doesNotMatch(css, /body\[data-page-slug="the-early-bird"\] \.site-wallpaper \{ opacity: 1; \}/);
});

test('a canonical album can select Dotful Newsprint and still validate', () => {
  const album = readJson('content/v13/albums/the-early-bird.json');
  album.appearance.wallpaper.preset = 'dotful-newsprint';
  assert.deepEqual(validatePage(album, { root }), []);
});
