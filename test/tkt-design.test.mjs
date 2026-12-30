import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEADER_PAINTS, PRESENTATION_VARIANTS } from '../src/core/parts.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const css = read('src/styles/site.css').replace(/\r\n/g, '\n');
const blackCss = css.slice(css.indexOf('/* ---------- TKT BLACK SKIN'));
const fontSets = read('src/core/font-sets.mjs');
const pageRenderer = read('src/render/page.mjs');
const shellRenderer = read('src/render/shell.mjs');
const eggClient = read('src/client/tkt-pass.js');
const studio = read('studio/index.html');
const tkt = readJson('content/site/albums/tkt.json');
const earlyBird = readJson('content/site/albums/the-early-bird.json');
const site = readJson('content/site/site.json');

const scope = 'body[data-chrome-paint="tkt-block"][data-page-slug="tkt"]';

function ruleBody(source, selector) {
  const marker = `${selector} {`;
  const at = source.indexOf(marker);
  assert.notEqual(at, -1, `missing rule: ${selector}`);
  const open = source.indexOf('{', at);
  const close = source.indexOf('}', open);
  assert.notEqual(close, -1, `unterminated rule: ${selector}`);
  return source.slice(open + 1, close);
}

test('Tkt typography is serif-led with a mono utility voice', () => {
  assert.match(fontSets, /heading: '"Bodoni MT", Didot, "Times New Roman", serif'/);
  assert.match(fontSets, /subheading: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif'/);
  assert.match(fontSets, /quote: '"Bodoni MT", Didot, "Times New Roman", serif'/);
  assert.match(fontSets, /utility: '"Roboto Mono", Consolas, monospace'/);
  assert.match(css, /body\[data-font-set="tkt"\] \{[\s\S]*?--fsfm-font-heading: "Bodoni MT"/);
  assert.match(css, /body\[data-font-set="tkt"\] \{[\s\S]*?--fsfm-font-body: "Iowan Old Style"/);
  assert.equal(tkt.appearance.fontSet, 'tkt');
});

test('the black skin paints a pure black field with bone foreground', () => {
  const body = ruleBody(blackCss, scope);
  assert.match(body, /--tkt-bone: #f2ecdf;/);
  assert.match(body, /--tkt-bone-dim: rgba\(242, 236, 223, \.62\)/);
  assert.match(body, /--tkt-hair: rgba\(242, 236, 223, \.16\)/);
  assert.match(body, /--tkt-c1: #ffffff;/);
  assert.match(body, /--tkt-c2: #ffffff;/);
  assert.match(body, /background: transparent;/);
  assert.match(body, /color: var\(--tkt-bone\)/);

  const wallpaper = ruleBody(blackCss, `${scope} .site-wallpaper`);
  assert.match(wallpaper, /background-color: #000 !important/);
  assert.match(wallpaper, /background-image: none !important/);
  assert.match(wallpaper, /opacity: 1 !important/);
  assert.match(wallpaper, /filter: none !important/);
  assert.match(wallpaper, /animation: none !important/);

  assert.match(blackCss, /html:has\(body\[data-chrome-paint="tkt-block"\]\[data-page-slug="tkt"\]\) \{\s*background: #000;/);
});

test('one registered accent clock drives every Tkt surface', () => {
  for (const name of ['--tkt-c1', '--tkt-c2']) {
    assert.match(css, new RegExp(`@property ${name} \\{[\\s\\S]*?syntax: "<color>";[\\s\\S]*?inherits: true;`));
  }

  const body = ruleBody(blackCss, scope);
  assert.match(body, /transition: none;/);

  const staticAccent = ruleBody(
    blackCss,
    `${scope} .header-sound-orb,\nbody[data-chrome-paint="tkt-block"][data-page-slug="tkt"] .variant-tkt-ad[data-component="spotify-embed"] .player-listen-label,\nbody[data-chrome-paint="tkt-block"][data-page-slug="tkt"] .variant-tkt-player .lyrics-note,\nbody[data-chrome-paint="tkt-block"][data-page-slug="tkt"] .variant-tkt-player .transport-button.primary`
  );
  assert.match(staticAccent, /transition: none !important;/);

  /* The player sheets are the one exception: their background-color fades to
     transparent when idle, so they carry a real transition instead of none. */
  const playerSheets = ruleBody(
    blackCss,
    `${scope} .variant-tkt-player .player-window,\nbody[data-chrome-paint="tkt-block"][data-page-slug="tkt"] .variant-tkt-player .player-inner`
  );
  assert.match(playerSheets, /transition: background-color \.45s ease !important;/);

  assert.match(blackCss, /\.site-menu-panel a \{\s*transition: color 2s ease, background-color 2s ease, box-shadow 2s ease !important;/);

  const secondaryTransport = ruleBody(blackCss, `${scope} .variant-tkt-player .transport-button:not(.primary)`);
  assert.match(secondaryTransport, /transition: color \.16s ease, background-color \.16s ease, border-color \.16s ease !important;/);

  const currentMenu = ruleBody(blackCss, `${scope} .site-menu-panel a[aria-current="page"]`);
  assert.match(currentMenu, /border-left-color: var\(--tkt-c1\)/);
  assert.match(currentMenu, /background: var\(--tkt-c1\)/);
  assert.doesNotMatch(ruleBody(blackCss, `${scope} .site-menu-panel a:hover`), /aria-current/);

  const receiptRow = ruleBody(blackCss, `${scope} .variant-tkt-player .track-link`);
  assert.match(receiptRow, /transition: color \.12s linear, background-color \.12s linear, box-shadow \.12s linear;/);
  assert.doesNotMatch(receiptRow, /border-color/i);
});

test('chrome and player read as bone serifs on hairline black rules', () => {
  const header = ruleBody(blackCss, `${scope} .global-header`);
  assert.match(header, /border-top: 1px solid var\(--tkt-hair-strong\)/);
  assert.match(header, /border-bottom: 1px solid var\(--tkt-hair\)/);
  assert.match(header, /background: #000/);
  assert.match(header, /box-shadow: none/);

  const brand = ruleBody(blackCss, `${scope} .brand-link`);
  assert.match(brand, /font-family: var\(--fsfm-font-heading\)/);
  assert.match(brand, /text-transform: uppercase/);
  assert.match(brand, /color: var\(--tkt-bone\)/);

  const heroTitle = ruleBody(blackCss, `${scope} .variant-tkt-ad[data-component="album-header"] .album-hero h1`);
  assert.match(heroTitle, /font-family: var\(--fsfm-font-heading\)/);
  assert.match(heroTitle, /font-weight: 400/);
  assert.match(heroTitle, /text-transform: none/);
  assert.match(heroTitle, /color: var\(--tkt-bone\)/);

  const quote = ruleBody(blackCss, `${scope} .variant-tkt-ad[data-component="quote"] .editorial-quote > p`);
  assert.match(quote, /font: italic 400 18px\/1\.2 var\(--fsfm-font-quote\)/);

  const titlebar = ruleBody(blackCss, `${scope} .variant-tkt-player .player-titlebar`);
  assert.match(titlebar, /font: 500 13px\/1 var\(--fsfm-font-heading\)/);
  assert.match(titlebar, /text-transform: uppercase/);
  assert.match(titlebar, /background: #000/);

  const trackName = ruleBody(blackCss, `${scope} .variant-tkt-player .track-name`);
  assert.match(trackName, /font-family: var\(--fsfm-font-subheading\)/);

  const button = ruleBody(blackCss, `${scope} .variant-tkt-ad .component-button.button-text`);
  assert.match(button, /background: var\(--tkt-bone\)/);
  assert.match(button, /font: 500 15px\/1 var\(--fsfm-font-heading\)/);

  const playerWindow = ruleBody(blackCss, `${scope} .variant-tkt-player .player-window`);
  assert.match(playerWindow, /border: 1px solid var\(--tkt-hair\)/);
  assert.match(playerWindow, /border-top: 1px solid var\(--tkt-c1\)/);
  assert.match(playerWindow, /background: #000/);
});

test('day/night, the wallpaper toggle and temporary debug buttons are gone', () => {
  assert.doesNotMatch(shellRenderer, /data-tkt-time|nextBoundary|getHours|localStorage|sessionStorage/);
  assert.doesNotMatch(shellRenderer, /tktWallpaperToggle|tkt-wallpaper-toggle|data-tkt-toggle/);
  assert.doesNotMatch(shellRenderer, /TEMPD|tkt-debug/i);
  assert.doesNotMatch(pageRenderer, /data-tkt-time|nextBoundary|getHours|localStorage|sessionStorage/);
  assert.doesNotMatch(eggClient, /data-tkt-time|nextBoundary|getHours|localStorage|sessionStorage/);
  assert.doesNotMatch(eggClient, /tkt-wallpaper-toggle|data-tkt-toggle/);
  assert.doesNotMatch(blackCss, /data-tkt-time|tkt-wallpaper-toggle|data-tkt-toggle/);
  assert.deepEqual(tkt.appearance.effects.albumAtmosphere, { mode: 'off' });
});

test('new Tkt and Early Bird variants are declared without repainting Early Bird', () => {
  for (const variant of ['early-bird-orbit', 'early-bird-player', 'tkt-ad', 'tkt-player']) {
    assert.ok(PRESENTATION_VARIANTS.includes(variant), `${variant} is a renderer variant`);
  }
  assert.deepEqual([...HEADER_PAINTS], ['default', 'early-bird-glow', 'tkt-block']);
  assert.equal(tkt.appearance.parts.siteHeader.content.paint, 'tkt-block');
  assert.equal(tkt.appearance.wallpaper.preset, 'tkt-black');
  assert.equal(tkt.appearance.wallpaper.choice, 'tkt-black');

  assert.equal(earlyBird.appearance.wallpaper.preset, 'album-amber');
  assert.equal(earlyBird.appearance.fontSet, 'early-bird');
  assert.equal(earlyBird.appearance.parts.siteHeader.content.paint, undefined);
  for (const section of earlyBird.sections) {
    assert.match(section.presentation?.variant || '', /^amber-(editorial|player)$/);
  }
  assert.doesNotMatch(JSON.stringify(earlyBird), /tkt-block|tkt-black|tkt-pass|tkt-fx/);
});

test('the Tkt page script is only loaded for the Tkt slug', () => {
  assert.match(pageRenderer, /page\.identity\?\.slug === 'tkt'\) scriptsToLoad\.add\('tkt-pass\.js'\)/);
  assert.match(pageRenderer, /!homepageMode && page\.identity\?\.slug === 'tkt'/);
  assert.doesNotMatch(pageRenderer, /scriptsToLoad\.add\('tkt-pass\.js'\);\s*\/\/.*every/);
});

test('the Tkt orb is only a sound toggle with no price-sticker easter egg', () => {
  assert.match(eggClient, /getAttribute\('data-page-slug'\) !== 'tkt'/);
  assert.doesNotMatch(eggClient, /tkt-egg|tkt-price|tkt-coupon|tkt-shelf|function launch|launch\(\)/);
  assert.doesNotMatch(css, /\.tkt-(egg|price|coupon|shelf-sign)/);
  assert.doesNotMatch(studio, /tkt-egg|tkt-shelf-sign|tkt-coupon/);
});

test("The Kebab Tape identity, route and visible copy are consistent", () => {
  assert.equal(tkt.identity.slug, 'tkt');
  assert.equal(tkt.identity.route, '/albums/tkt/');
  assert.equal(tkt.seo.canonical, 'https://fsfm.port82.net/albums/tkt/');
  assert.equal(tkt.identity.name, "The Kebab Tape");
  assert.equal(tkt.templateData.album.title, "The Kebab Tape");
  assert.equal(tkt.templateData.player.windowTitle, 'FSFM.FM');
  assert.equal(tkt.publishing.navigationLabel, "The Kebab Tape");
  assert.equal(tkt.seo.title, "The Kebab Tape | Fake Space Fog Machine");
  assert.equal(tkt.templateData.album.heroSize, 'default');
  assert.equal(tkt.templateData.footerText, '© 2027 FAKE SPACE FOG MACHINE');
  assert.equal(tkt.sections.find((section) => section.type === 'link-button').content.label, 'jate button');
  assert.equal(tkt.sections.find((section) => section.type === 'link-button').content.url, 'https://www.sciencephoto.com/media/482137/view');
  // Unreleased draft: kept out of production builds until TKT is finished.
  assert.equal(tkt.publishing.published, false);
  assert.equal(tkt.sections.find((section) => section.type === 'quote').content.text, '...these lyrics are a little corny but I like them and they mean a lot to me.');
  assert.doesNotMatch(read('content/site/albums/tkt.json'), /dotful|deals on the/i);
});
