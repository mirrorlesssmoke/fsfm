import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_FONT_SET, FONT_SETS, fontSetForPage } from '../src/core/font-sets.mjs';
import { partCatalogue } from '../src/core/studio-controls.mjs';
import { validatePage } from '../src/core/page-validator.mjs';
import { renderPage } from '../src/render/page.mjs';
import { renderHomepage } from '../src/render/homepage.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));
const site = readJson('content/site/site.json');
const wallpapers = readJson('content/site/wallpapers.json');
const album = readJson('content/site/albums/the-early-bird.json');

test('the three font sets keep their distinct families', () => {
  assert.deepEqual(Object.keys(FONT_SETS), ['vista', 'early-bird', 'tuhu']);
  assert.equal(DEFAULT_FONT_SET, 'vista');
  assert.match(FONT_SETS.vista.heading, /Segoe UI/);
  assert.match(FONT_SETS.vista.utility, /Roboto Mono/);
  for (const role of ['heading', 'subheading', 'body', 'quote', 'utility']) assert.match(FONT_SETS['early-bird'][role], /Roboto Mono/);
  assert.equal(FONT_SETS['early-bird'].quote, FONT_SETS['early-bird'].body);
  for (const role of ['heading', 'quote']) assert.match(FONT_SETS.tuhu[role], /Bodoni MT/);
  for (const role of ['subheading', 'body']) assert.match(FONT_SETS.tuhu[role], /Iowan Old Style/);
  assert.match(FONT_SETS.tuhu.utility, /Consolas/);
  assert.equal(fontSetForPage(album), 'early-bird');
  assert.equal(fontSetForPage({ appearance: {} }), 'vista');
});

test('font sets are exposed to Studio and Tina as plain choices', () => {
  const catalogue = partCatalogue();
  assert.deepEqual(Object.keys(catalogue.fontSets), ['vista', 'early-bird', 'tuhu']);
  assert.equal(catalogue.defaultFontSet, 'vista');
  assert.equal(catalogue.fontSets['early-bird'].label, 'Early Bird');
  assert.doesNotMatch(JSON.stringify(catalogue.fontSets), /function\s*\(/);
  assert.match(read('tina/config.js'), /name: 'fontSet'[\s\S]*?options: \[\.\.\.FONT_SET_IDS\]/);
});

test('the renderer marks inner pages but leaves the homepage body unchanged', () => {
  const html = renderPage(album, { site, wallpapers });
  assert.match(html, /data-font-set="early-bird"/);
  assert.match(html, /rel="preload" href="\/media\/fonts\/roboto-mono-latin\.woff2" as="font" type="font\/woff2" crossorigin/);
  assert.doesNotMatch(html, /fonts\.(googleapis|gstatic)\.com/);
  assert.doesNotMatch(html, /Roboto\+Serif/);
  const homepage = renderHomepage(readJson('content/site/homepage.json'), { site, pages: [], wallpapers });
  assert.match(homepage, /<body class="template-homepage" data-template="homepage"/);
  assert.doesNotMatch(homepage, /data-font-set=/);
  assert.doesNotMatch(homepage, /Roboto\+Serif/);
});

test('Roboto Mono is self-hosted with local variable font files', () => {
  const css = read('src/styles/site.css');
  assert.match(css, /@font-face[\s\S]*?font-family: 'Roboto Mono'[\s\S]*?font-weight: 100 700/);
  assert.match(css, /url\('\/media\/fonts\/roboto-mono-latin\.woff2'\)/);
  assert.match(css, /url\('\/media\/fonts\/roboto-mono-latin-ext\.woff2'\)/);
  for (const file of ['media/fonts/roboto-mono-latin.woff2', 'media/fonts/roboto-mono-latin-ext.woff2']) {
    assert.ok(fs.existsSync(path.join(root, file)), `${file} should exist`);
  }
});

test('the stylesheet maps each font set to heading, subheading, body, quote and utility roles', () => {
  const css = read('src/styles/site.css');
  assert.match(css, /body\[data-font-set="early-bird"\] \{[\s\S]*?"Roboto Mono", Consolas, monospace/);
  assert.match(css, /body\[data-font-set="early-bird"\] \{[\s\S]*?--fsfm-font-quote: "Roboto Mono", Consolas, monospace/);
  assert.match(css, /\.template-album \.editorial-quote \{[^}]*font-family: var\(--fsfm-font-quote\)/);
  assert.match(css, /\.template-album \.editorial-quote \{[^}]*font-size: clamp\(1rem,1\.7vw,1\.16rem\);[^}]*letter-spacing: \.012em/);
  assert.match(css, /\.bio-text \{[^}]*font-size: clamp\(1rem,1\.7vw,1\.16rem\);[^}]*letter-spacing: \.012em/);
  assert.match(css, /body\[data-font-set="tuhu"\] \{[\s\S]*?"Bodoni MT", Didot, "Times New Roman", serif/);
  assert.match(css, /body\[data-font-set="tuhu"\] \{[\s\S]*?"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif/);
  assert.match(css, /body\[data-font-set="tuhu"\] \{[\s\S]*?"Roboto Mono", Consolas, monospace/);
  assert.match(css, /\.album-hero h1 \{[^}]*font-family: var\(--fsfm-font-heading\)/);
  assert.match(css, /\.album-artist-line \{[^}]*font-family: var\(--fsfm-font-subheading\)/);
  assert.match(css, /\.lyrics-line \{[^}]*font-family: var\(--fsfm-font-body\)/);
  assert.match(css, /\.bio-text \{[^}]*font-family: var\(--fsfm-font-quote\)/);
  assert.match(css, /\.album-eyebrow \{[^}]*font-family: var\(--fsfm-font-utility\)/);
});

test('the homepage bio window uses the Vista body font, not the quote serif', () => {
  const homepageCss = read('src/styles/homepage-vista.css');
  assert.match(homepageCss, /\.bio-text \{[^}]*font-family: var\(--fsfm-font-body\)/);
  assert.match(homepageCss, /\.bio-window-body \.bio-text \{/);
});

test('unknown font-set IDs are rejected instead of silently changing typography', () => {
  const broken = JSON.parse(JSON.stringify(album));
  broken.appearance.fontSet = 'not-a-font-set';
  assert.match(validatePage(broken, { root }).join(' '), /unknown font set "not-a-font-set"/);
});

test('Studio offers the font set beside wallpaper and stores it on this page only', () => {
  const studio = read('studio/index.html');
  assert.ok(studio.includes('data-quick-font-set='));
  assert.ok(studio.includes('function applyQuickFontSet('));
  assert.ok(studio.includes("set(S.record,'appearance.fontSet',id);"));
  assert.ok(studio.includes("clean==='appearance.fontSet'"));
  assert.ok(studio.includes('fontSet:\'Font set\''));
  assert.ok(studio.includes('Wallpaper & font set'));
});
