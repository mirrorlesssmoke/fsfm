import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEADER_PAINTS, PRESENTATION_VARIANTS } from '../src/core/parts.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const css = read('src/styles/v13.css');
const dotfulCss = css.slice(css.indexOf('/* Dotful: a coupon-poster descendant'), css.indexOf('/* ---------- DOTFUL LOCAL-TIME'));
const pageRenderer = read('src/render/page.mjs');
const shellRenderer = read('src/render/shell.mjs');
const eggClient = read('src/client/dotful-pass.js');
const studio = read('studio/index.html');
const dotful = readJson('content/v13/albums/dotful.json');
const earlyBird = readJson('content/v13/albums/the-early-bird.json');

test('the duplicate outer window is gone and artwork still leads', () => {
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.variant-dotful-ad,\s*body\[data-chrome-paint="dotful-block"\] \.variant-dotful-player \{[^}]*border: 0;[^}]*background: none;[^}]*box-shadow: none;[^}]*backdrop-filter: none/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.variant-dotful-ad \.component-titlebar,\s*body\[data-chrome-paint="dotful-block"\] \.variant-dotful-player \.component-titlebar \{ display: none; \}/);
  assert.match(dotfulCss, /album-hero-art \.album-hero-sharp \{ opacity: \.96; filter: contrast\(1\.2\)/);
  assert.match(dotfulCss, /album-hero-shade \{[^}]*rgba\(23,19,15,\.10\), rgba\(23,19,15,\.48\) 48%, rgba\(23,19,15,\.94\)/);
  assert.match(dotfulCss, /album-hero-window::after \{[^}]*height: 6px;[^}]*border-radius: 0;[^}]*repeating-linear-gradient\(90deg, var\(--dotful-yellow\) 0 24px, var\(--dotful-red\) 24px 48px\)[^}]*box-shadow: none/);
  assert.doesNotMatch(dotfulCss, /box-shadow: inset 6px 0 var\(--dotful-yellow\)/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.page-content \{ gap: clamp\(24px, 3\.6vw, 44px\); \}/);
  assert.doesNotMatch(dotfulCss, /box-shadow:[^;]*\d+px \d+px 0 var\(--dotful-/);
  assert.doesNotMatch(dotfulCss, /album-hero-shade \{[^}]*rgba\(255,247,214,\.72\)/);
  assert.doesNotMatch(dotfulCss, /(border|box-shadow)[^;]*var\(--dotful-ink\)/);
  assert.doesNotMatch(dotfulCss, /--dotful-(orange|berry|lavender|paper|tomato|banana|lime|cooler)/);
  assert.doesNotMatch(dotfulCss, /content: "★ FRESH DEAL ★ "/);
  assert.doesNotMatch(css, /body\[data-page-slug="dotful"\] \.album-hero-window/);
  assert.doesNotMatch(css, /body\[data-page-slug="dotful"\] \.component-button/);
});

test('header and scrollbar are blocky and opaque cream', () => {
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.global-header \{[^}]*border-top: 4px solid var\(--dotful-yellow\);[^}]*border-bottom: 4px solid var\(--dotful-red\);[^}]*background: var\(--dotful-cream\);[^}]*box-shadow: none;[^}]*backdrop-filter: none/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.site-menu > summary \{[^}]*border: 2px solid var\(--dotful-red\);[^}]*border-radius: 0;[^}]*color: var\(--dotful-ink\);[^}]*background: var\(--dotful-cream\)/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.site-menu-panel \{[^}]*border: 2px solid var\(--dotful-blue\);[^}]*border-radius: 0;[^}]*background: var\(--dotful-cream\)/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \*::-webkit-scrollbar-track \{[^}]*border-radius: 0;[^}]*background: #fff4cf;[^}]*backdrop-filter: none/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \*::-webkit-scrollbar-thumb \{[^}]*border: 0;[^}]*border-radius: 0;[^}]*background: #00a9e0;[^}]*backdrop-filter: none/);
  assert.match(dotfulCss, /\.dotful-wallpaper-toggle \{[^}]*border: 2px solid var\(--dotful-red\);[^}]*border-radius: 0;[^}]*background: var\(--dotful-yellow\);/);
  assert.match(dotfulCss, /\.dotful-wallpaper-toggle\[aria-pressed="true"\] \{[^}]*border-color: var\(--dotful-cream\);[^}]*background: var\(--dotful-blue\);/);
  assert.doesNotMatch(dotfulCss, /\.global-header \{[^}]*backdrop-filter: blur/);
  assert.doesNotMatch(dotfulCss, /::-webkit-scrollbar-thumb \{[^}]*backdrop-filter: blur/);
});

test('cream returns as flashy coupon surfaces, not a full repaint', () => {
  assert.match(dotfulCss, /\[data-component="quote"\] \.editorial-quote \{[^}]*position: relative;[^}]*color: var\(--dotful-ink\);[^}]*background: var\(--dotful-cream\);[^}]*box-shadow: none/);
  assert.doesNotMatch(dotfulCss, /repeating-linear-gradient\(135deg, rgba\(255,212,0,\.22\)/);
  assert.match(dotfulCss, /\[data-component="quote"\] \.editorial-quote::before \{[^}]*content: "FRESH DEAL";[^}]*position: absolute;/);
  assert.match(dotfulCss, /\[data-component="quote"\] \.editorial-quote::after \{[^}]*content: "LIMITED TIME";[^}]*position: absolute;/);
  assert.match(dotfulCss, /album-eyebrow \{[^}]*color: var\(--dotful-ink\);[^}]*background: var\(--dotful-cream\);/);
  assert.match(dotfulCss, /\.component-button\.button-text \{[^}]*border: 3px solid var\(--dotful-red\);[^}]*border-radius: 0;[^}]*background: var\(--dotful-yellow\);/);
});

test('the player keeps dark screens but gains opaque cream coupon controls', () => {
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.variant-dotful-player \.player-window \{[^}]*background: linear-gradient\(145deg, #0b2a33, #17130f\)[^}]*backdrop-filter: none/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.variant-dotful-player \.player-artwork \{ opacity: \.58; filter: none; \}/);
  assert.match(dotfulCss, /content: "STAFF PICK"/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.variant-dotful-player \.player-visual \{[^}]*background: linear-gradient\(180deg, #0b2a33, #17130f\)/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.variant-dotful-player \.lyrics-screen \{[^}]*background: radial-gradient\(ellipse at 50% 42%, #0b3a49, #17130f 58%, #0a0806\)/);
  assert.match(dotfulCss, /\.lyrics-screen::before \{[^}]*border-top: 3px solid var\(--dotful-yellow\);[^}]*border-left: 3px solid var\(--dotful-yellow\)/);
  assert.match(dotfulCss, /\.lyrics-screen::after \{[^}]*border-bottom: 3px solid var\(--dotful-red\)/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.variant-dotful-player \.player-transport \{[^}]*border: 3px solid var\(--dotful-red\);[^}]*color: var\(--dotful-ink\);[^}]*background: var\(--dotful-cream\);[^}]*box-shadow: none/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.player-listen \{[^}]*border: 3px solid var\(--dotful-blue\);[^}]*color: var\(--dotful-ink\);[^}]*background: var\(--dotful-cream\)/);
  assert.match(dotfulCss, /body\[data-chrome-paint="dotful-block"\] \.variant-dotful-player \.lyrics-line\.current \{[^}]*color: var\(--dotful-yellow\)[^}]*text-shadow: none/);
  assert.doesNotMatch(dotfulCss, /\.player-window \{[^}]*background: var\(--dotful-cream\)/);
  assert.doesNotMatch(dotfulCss, /\.lyrics-screen \{[^}]*background: var\(--dotful-cream\)/);
  assert.doesNotMatch(dotfulCss, /box-shadow:[^;]*\d+px \d+px 0 var\(--dotful-/);
});

test('new Dotful and Early Bird variants are declared without repainting Early Bird', () => {
  for (const variant of ['early-bird-orbit', 'early-bird-player', 'dotful-ad', 'dotful-player']) {
    assert.ok(PRESENTATION_VARIANTS.includes(variant), `${variant} is a renderer variant`);
  }
  assert.deepEqual([...HEADER_PAINTS], ['default', 'early-bird-glow', 'dotful-block']);
  assert.equal(dotful.appearance.parts.siteHeader.content.paint, 'dotful-block');
  assert.equal(earlyBird.appearance.wallpaper.preset, 'album-amber');
  assert.equal(earlyBird.appearance.parts.siteHeader.content.paint, undefined);
  for (const section of earlyBird.sections) {
    assert.match(section.presentation?.variant || '', /^amber-(editorial|player)$/);
  }
});

test('the Dotful easter-egg script is only loaded for the Dotful slug', () => {
  assert.match(pageRenderer, /page\.identity\?\.slug === 'dotful'\) scriptsToLoad\.add\('dotful-pass\.js'\)/);
  assert.match(pageRenderer, /!homepageMode && page\.identity\?\.slug === 'dotful'/);
  assert.doesNotMatch(pageRenderer, /scriptsToLoad\.add\('dotful-pass\.js'\);\s*\/\/.*every/);
});

test('the quiet wallpaper toggle is rendered only on Dotful', () => {
  assert.match(shellRenderer, /page\?\.identity\?\.slug !== 'dotful'\) return ''/);
  assert.match(shellRenderer, /class="dotful-wallpaper-toggle" type="button" data-dotful-toggle aria-pressed="false"/);
  assert.match(shellRenderer, /\$\{dotfulWallpaperToggle\(page\)\}/);
});

test('the 🍎 click or keyboard press drops stickers and peels rail coupons', () => {
  assert.match(eggClient, /getAttribute\('data-page-slug'\) !== 'dotful'/);
  assert.match(eggClient, /getAttribute\('data-chrome-paint'\) !== 'dotful-block'/);
  assert.match(eggClient, /querySelector\('\[data-header-sound\]\.brand-mark'\)/);
  assert.match(eggClient, /orb\.addEventListener\('click', launch\)/);
  assert.match(eggClient, /orb\.addEventListener\('keydown', function \(event\)/);
  assert.match(eggClient, /event\.key !== 'Enter' && event\.key !== ' ' && event\.key !== 'Spacebar'/);
  assert.match(eggClient, /event\.preventDefault\(\);\s*launch\(\);/);
  assert.match(eggClient, /className = 'dotful-egg'/);
  assert.match(eggClient, /className = 'dotful-price'/);
  assert.match(eggClient, /textContent = 'Intertwined carrots\.jpg'/);
  assert.match(eggClient, /textContent = "I'LL NEVER LOVE AGAIN"/);
  assert.match(eggClient, /textContent = 'I LOVED AGAIN'/);
  assert.match(eggClient, /animationName !== 'dotful-sign-drop'/);
  assert.match(eggClient, /animationName === 'dotful-egg-out'\) egg\.remove\(\)/);

  assert.match(eggClient, /var couponText = \['FREE', 'NO REFUNDS', 'LOVED AGAIN', '50¢ OFF', 'HOT DEAL'\]/);
  assert.match(eggClient, /selector: '\[data-component="quote"\]'/);
  assert.match(eggClient, /selector: '\.global-footer'/);
  assert.match(eggClient, /querySelector\('\.site-shell ' \+ site\.selector\)/);
  assert.match(eggClient, /coupon\.type = 'button'/);
  assert.match(eggClient, /className = 'dotful-coupon'/);
  assert.match(eggClient, /setAttribute\('aria-label', 'Peel off '/);
  assert.match(eggClient, /classList\.add\('is-peeled'\)/);
  assert.match(css, /\.dotful-coupon \{[^}]*pointer-events: auto;\s*cursor: pointer/);
  assert.match(css, /\.dotful-coupon\.is-peeled \{[^}]*opacity: 0/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[\s\S]*?\.dotful-coupon \{ animation: none/);

  assert.doesNotMatch(eggClient, /textContent = 'DOTFUL!'/);
  assert.doesNotMatch(studio, /dotful-egg|dotful-shelf-sign/);
});

test('the Dotful route and visible page copy stay intact', () => {
  assert.equal(dotful.identity.slug, 'dotful');
  assert.equal(dotful.identity.route, '/albums/dotful/');
  assert.equal(dotful.seo.canonical, 'https://fsfm.port82.net/albums/dotful/');
  assert.equal(dotful.identity.name, 'Deals On The Food Ü Love');
  assert.equal(dotful.publishing.navigationLabel, 'Deals On The Food Ü Love');
  assert.equal(dotful.seo.title, 'Deals On The Food Ü Love | Fake Space Fog Machine');
  assert.equal(dotful.templateData.album.heroSize, 'default');
  assert.equal(dotful.templateData.footerText, readJson('content/v13/site.json').footerText);
  assert.equal(dotful.appearance.fontSet, 'dotful');
  assert.equal(dotful.appearance.wallpaper.preset, 'dotful-produce');
});
