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

const css = read('src/styles/v13.css').replace(/\r\n/g, '\n');
const client = read('src/client/dotful-pass.js');
const catalogue = readJson('content/v13/wallpapers.json');

function ruleFor(selector) {
  const marker = `${selector} {`;
  const at = css.indexOf(marker);
  assert.notEqual(at, -1, `missing rule: ${selector}`);
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

function ruleForWith(selector, token) {
  const marker = `${selector} {`;
  let at = css.indexOf(marker);
  while (at !== -1) {
    const open = css.indexOf('{', at);
    const close = css.indexOf('}', open);
    const body = css.slice(open + 1, close);
    if (body.includes(token)) return body;
    at = css.indexOf(marker, at + 1);
  }
  assert.fail(`missing rule with ${token}: ${selector}`);
}

test('Dotful Produce is a declared CSS wallpaper preset', () => {
  const preset = catalogue.presets.find((item) => item.id === 'dotful-produce');
  assert.ok(preset, 'Dotful Produce must be in the wallpaper catalogue');
  assert.equal(preset.kind, 'css-preset');
  assert.equal(preset.palette.cream, '#fff4cf');
  assert.equal(preset.palette.red, '#ff3b24');
  assert.equal(preset.palette.blue, '#00a9e0');
  assert.equal(preset.palette.green, '#2fd15c');
  assert.equal(preset.palette.yellow, '#ffd400');
  assert.match(CSS_WALLPAPER_BACKGROUNDS['dotful-produce'], /linear-gradient\(140deg, #fff4cf, #00a9e0 55%, #ff3b24\)/);
  assert.doesNotMatch(CSS_WALLPAPER_BACKGROUNDS['dotful-produce'], /229,0,125|255,122,0|a78bfa/);
  assert.match(read('src/core/page-validator.mjs'), /PRESET_IDS[^;]*'dotful-produce'/);
  assert.match(read('tina/config.js'), /'dotful-newsprint',\s*'dotful-produce'/);
});

test('the wallpaper renderer paints Dotful Produce without needing an image', () => {
  const page = {
    template: 'album',
    identity: { slug: 'dotful' },
    appearance: { wallpaper: { mode: 'preset', preset: 'dotful-produce' } }
  };
  const html = renderWallpaperLayer(page, { presets: [{ id: 'dotful-produce', kind: 'css-preset', imageUrl: '' }] });
  assert.match(html, /data-active-preset="dotful-produce"/);
  assert.match(html, /background-image:radial-gradient/);
  assert.doesNotMatch(html, /background-image:url/);
});

test('the wallpaper depth stack is Dotful-only and crossfades with the skin', () => {
  const dotfulPage = {
    template: 'album',
    identity: { slug: 'dotful' },
    appearance: { wallpaper: { mode: 'preset', preset: 'dotful-produce' } }
  };
  const otherPage = {
    template: 'album',
    identity: { slug: 'the-early-bird' },
    appearance: { wallpaper: { mode: 'preset', preset: 'album-amber' } }
  };
  const dotfulHtml = renderWallpaperLayer(dotfulPage, catalogue);
  assert.match(dotfulHtml, /<span class="dotful-wallpaper-beams" aria-hidden="true"><\/span><span class="dotful-wallpaper-dots" aria-hidden="true"><\/span><span class="dotful-wallpaper-stars" aria-hidden="true"><\/span><span class="dotful-wallpaper-depth" aria-hidden="true"><\/span><\/div>/);
  assert.doesNotMatch(renderWallpaperLayer(otherPage, catalogue), /dotful-wallpaper-(beams|dots|stars|depth)/);

  const scope = 'body[data-chrome-paint="dotful-block"][data-page-slug="dotful"]';
  const beamRule = ruleFor(`${scope} .dotful-wallpaper-beams`);
  assert.match(beamRule, /repeating-conic-gradient\(from -7deg at 78% 16%, rgba\(255,244,207,\.72\) 0deg 7deg, transparent 7deg 26deg\)/);
  assert.match(beamRule, /mix-blend-mode: screen/);
  assert.match(beamRule, /animation: dotful-beam-breathe 70s/);

  const dotRule = ruleFor(`${scope} .dotful-wallpaper-dots`);
  assert.match(dotRule, /position:\s*absolute;\s*inset:\s*-1%;\s*opacity:\s*\.86;/);
  assert.match(dotRule, /radial-gradient\(circle at center, rgba\(23,19,15,\.24\) 0 1\.2px, transparent 1\.7px\)/);
  assert.match(dotRule, /radial-gradient\(circle at center, rgba\(0,169,224,\.22\) 0 2\.2px, transparent 2\.8px\)/);
  assert.match(dotRule, /radial-gradient\(circle at center, rgba\(255,59,36,\.18\) 0 3\.4px, transparent 4px\)/);
  assert.match(dotRule, /background-size: 13px 13px, 37px 37px, 79px 79px/);
  assert.match(dotRule, /mask-image: radial-gradient\(ellipse at 78% 16%, transparent 0 14%/);
  assert.match(dotRule, /mix-blend-mode: multiply/);
  assert.match(dotRule, /animation: dotful-halftone-shift 88s/);

  const starRule = ruleFor(`${scope} .dotful-wallpaper-stars`);
  assert.match(starRule, /radial-gradient\(circle at center, rgba\(255,244,207,\.42\) 0 1px, transparent 1\.5px\)/);
  assert.match(starRule, /radial-gradient\(circle at center, rgba\(47,209,92,\.20\) 0 2\.4px, transparent 3px\)/);
  assert.match(starRule, /mix-blend-mode: screen/);
  assert.match(starRule, /animation: dotful-star-drift 80s/);

  const depthDay = ruleForWith(`${scope} .dotful-wallpaper-depth::before`, 'background-image');
  const depthNight = ruleForWith(`${scope} .dotful-wallpaper-depth::after`, 'background-image');
  assert.match(depthDay, /radial-gradient\(ellipse at 78% 16%, rgba\(255,244,207,\.34\), transparent 34%\)/);
  assert.match(depthNight, /radial-gradient\(ellipse at 76% 22%, rgba\(255,244,207,\.16\), transparent 28%\)/);
  assert.match(depthNight, /linear-gradient\(180deg, rgba\(4,22,29,\.06\) 0 44%, rgba\(4,22,29,\.60\) 100%\)/);
  assert.doesNotMatch(depthNight, /255,212,0|189,139,78|bd8b4e/);

  assert.match(ruleFor(`${scope}[data-dotful-time="night"] .dotful-wallpaper-beams`), /opacity:\s*0/);
  assert.match(ruleFor(`${scope}[data-dotful-time="night"] .dotful-wallpaper-dots`), /opacity:\s*0/);
  assert.match(ruleFor(`${scope}[data-dotful-time="night"] .dotful-wallpaper-stars`), /opacity:\s*\.74/);
  assert.match(ruleFor(`${scope}[data-dotful-time="night"] .dotful-wallpaper-depth::before`), /opacity:\s*0/);
  assert.match(ruleFor(`${scope}[data-dotful-time="night"] .dotful-wallpaper-depth::after`), /opacity:\s*1/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.dotful-wallpaper-beams,[\s\S]*?\.dotful-wallpaper-dots,[\s\S]*?\.dotful-wallpaper-stars,[\s\S]*?animation: none;\s*transition: none/);
});

test('the day and night wallpapers are Dotful-only CSS variants with a two-second crossfade', () => {
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*inset: -2%;/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*radial-gradient\(circle at center, rgba\(255,244,207,\.96\) 0 8%, rgba\(255,59,36,\.95\) 8\.4% 10%, rgba\(255,212,0,\.62\) 10\.4% 15%, transparent 15\.4%\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*radial-gradient\(circle at center, #ffd400 0 12%, transparent 12\.4%\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*repeating-conic-gradient\(from -7deg at center, rgba\(255,244,207,\.86\) 0deg 8deg, rgba\(255,212,0,\.72\) 8deg 12deg, transparent 12deg 26deg\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*radial-gradient\(circle at 8% 78%, rgba\(47,209,92,\.52\) 0 5\.2%, transparent 5\.6%\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*radial-gradient\(circle at 19% 86%, rgba\(47,209,92,\.38\) 0 6%, transparent 6\.4%\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*linear-gradient\(145deg, #fff4cf 0 22%, #ffd400 22% 58%, #00a9e0 58%\) !important/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*background-size: 900px 900px, 900px 900px, 1040px 1040px, auto, auto, auto, auto, auto !important/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*background-position: calc\(78% - 450px\) calc\(16% - 450px\), calc\(78% - 450px\) calc\(16% - 450px\), calc\(78% - 520px\) calc\(16% - 520px\)/);
  assert.match(css, /body\[data-page-slug="dotful"\]\[data-dotful-time="day"\] \.site-wallpaper \{[^}]*animation: dotful-day-drift 48s ease-in-out infinite alternate/);
  assert.match(css, /@keyframes dotful-day-drift \{[\s\S]*?translate3d\(-?\.35%, -?\.25%, 0\) scale\(1\.01\)[\s\S]*?translate3d\(\.35%, \.25%, 0\) scale\(1\.025\)/);
  const dayWallpaper = css.match(/body\[data-page-slug="dotful"\] \.site-wallpaper \{[^}]*\}/)?.[0] || '';
  assert.doesNotMatch(dayWallpaper, /720px 720px|840px 840px|#ffd400 0 13%|rgba\(255,244,207,\.92\) 0 9%/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::before \{[^}]*opacity: 0;[^}]*transition: opacity 2s ease/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::before \{[^}]*radial-gradient\(circle at center, rgba\(255,244,207,\.96\) 0 6\.5%, transparent 6\.9%\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::before \{[^}]*radial-gradient\(ellipse at 76% 22%, rgba\(255,244,207,\.30\) 0 9%, rgba\(0,169,224,\.14\) 18%, transparent 27%\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::before \{[^}]*radial-gradient\(circle at 16% 26%, rgba\(255,244,207,\.80\) 0 1\.4px, transparent 2px\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::before \{[^}]*linear-gradient\(180deg, #04161d 0 14%, #072733 56%, #0a1c22\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::before \{[^}]*rgba\(47,209,92,\.10\) 34% 35%/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::before \{[^}]*background-size: 420px 420px, auto, auto, auto, auto, auto, auto, auto, auto, auto, auto, auto/);
  assert.match(css, /body\[data-page-slug="dotful"\]\[data-dotful-time="night"\] \.site-wallpaper::before \{[^}]*opacity: 1;[^}]*dotful-night-flow 30s/);
  assert.match(css, /@keyframes dotful-night-flow \{[\s\S]*?to \{ background-position: calc\(76% - 210px\) calc\(22% - 206px\)/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::after \{[^}]*inset: 0;[^}]*opacity: 0;[^}]*radial-gradient\(circle at 50% 16%, rgba\(255,255,255,\.95\) 0 10%, rgba\(255,255,255,\.52\) 24%, rgba\(255,255,255,\.26\) 52%, transparent 82%\)[^}]*clip-path: none;[^}]*transition: opacity 2s ease/);
  assert.doesNotMatch(css, /clip-path: polygon\(58% 0, 68% 0/);
  const flashRule = css.match(/body\[data-page-slug="dotful"\] \.site-wallpaper::after \{[^}]*\}/)?.[0] || '';
  assert.doesNotMatch(flashRule, /255,244,207|255,212,0|0,169,224/);
  assert.match(css, /body\[data-page-slug="dotful"\]\[data-dotful-time="night"\] \.site-wallpaper::after \{[^}]*opacity: \.06;[^}]*dotful-night-flash 22s linear 2s infinite/);
  assert.match(css, /@keyframes dotful-night-flash \{[\s\S]*?61% \{ opacity: \.5; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.site-wallpaper,[\s\S]*?transition: none; animation: none/);
  assert.match(css, /body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\] \{[^}]*--dotful-skin-transition: color 2s ease, background-color 2s ease, border-color 2s ease, box-shadow 2s ease/);
  assert.match(css, /:is\([\s\S]*?\.global-header,[\s\S]*?\.variant-dotful-player \.player-listen-label[\s\S]*?\) \{[^}]*transition: var\(--dotful-skin-transition\)/);
  assert.match(css, /html:has\(body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]\[data-dotful-time="day"\]\) \{[^}]*scrollbar-color: #00a9e0 #fff4cf;[^}]*transition: scrollbar-color 2s ease/);
  assert.match(css, /html:has\(body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]\[data-dotful-time="night"\]\) \{[^}]*scrollbar-color: #00a9e0 #04161d;[^}]*transition: scrollbar-color 2s ease/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?html:has\(body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]\) \{[^}]*transition: none/);
  const dotfulWallpapers = css.slice(css.indexOf('/* ---------- DOTFUL LOCAL-TIME'));
  assert.doesNotMatch(dotfulWallpapers, /#020104|#0b060a|#17130f|a78bfa|ff7a00|e5007d/);
  assert.doesNotMatch(css, /body\[data-page-slug="the-early-bird"\]\[data-dotful-time/);
  assert.doesNotMatch(css, /body\[data-page-slug="home"\]\[data-dotful-time/);
  assert.equal(CSS_WALLPAPER_BACKGROUNDS['dotful-sunny-poster'], undefined);
  assert.equal(CSS_WALLPAPER_BACKGROUNDS['dotful-night-window'], undefined);
  assert.equal(catalogue.presets.some((item) => item.id === 'dotful-night-window'), false);
});

test('the Dotful UI skin fades dark in and out on compositor-friendly opacity layers', () => {
  const ruleFor = (pattern) => {
    const match = css.match(pattern);
    assert.ok(match, `missing CSS rule for ${pattern}`);
    return match[0];
  };
  const rootRule = ruleFor(/body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\] \{[^}]*\}/);
  for (const token of [
    '--dotful-skin-transition: color 2s ease, background-color 2s ease, border-color 2s ease, box-shadow 2s ease',
    '--dotful-skin-surface-transition: color 2s ease, border-color 2s ease',
    '--dotful-skin-fade: opacity 2s ease',
    '--dotful-night-chrome: #0b1e27',
    '--dotful-night-surface: #0b2a33',
    '--dotful-player-sheen: linear-gradient(145deg, rgba(255,255,255,.24), rgba(255,212,0,.16) 62%, rgba(0,169,224,.20))'
  ]) {
    assert.ok(rootRule.includes(token), `missing skin token: ${token}`);
  }

  const overlayCss = css.slice(css.indexOf('/* Large skin surfaces'), css.indexOf('/* Day chrome'));
  assert.match(overlayCss, /content: "";[\s\S]*?position: absolute;[\s\S]*?inset: 0;[\s\S]*?z-index: -1;[\s\S]*?opacity: 0;/);
  assert.match(overlayCss, /background: var\(--dotful-night-chrome\);[\s\S]*?box-shadow: inset 0 1px 0 rgba\(255,244,207,\.08\), 0 0 24px rgba\(0,169,224,\.14\);/);
  assert.match(overlayCss, /transition: var\(--dotful-skin-fade\);[\s\S]*?will-change: opacity;/);
  assert.match(overlayCss, /pointer-events: none;/);
  assert.match(overlayCss, /editorial-quote > p::before \{[^}]*background: var\(--dotful-night-surface\);[^}]*box-shadow: inset 0 1px 0 rgba\(255,244,207,\.08\), 0 0 28px rgba\(0,169,224,\.16\);/);
  assert.match(overlayCss, /spotify-embed"\] \.player-listen::before \{[^}]*background: var\(--dotful-night-surface\);[^}]*box-shadow: inset 0 1px 0 rgba\(255,244,207,\.08\), 0 0 22px rgba\(0,169,224,\.14\);/);
  assert.match(overlayCss, /player-window::before \{[^}]*background-color: var\(--dotful-night-surface\);[^}]*background-image: var\(--dotful-player-sheen\);/);
  assert.match(overlayCss, /player-transport::before,[\s\S]*?\.variant-dotful-player \.player-listen::before \{[^}]*background: var\(--dotful-night-surface\);/);
  assert.match(overlayCss, /dotful-wallpaper-toggle\[aria-pressed="true"\]::before \{[^}]*background: transparent;/);
  assert.match(overlayCss, /data-dotful-time="night"\] :is\([\s\S]*?\)::before,[\s\S]*?editorial-quote > p::before \{[^}]*opacity: 1;/);
  assert.match(overlayCss, /transition: var\(--dotful-skin-surface-transition\);/);
  const positionGroup = overlayCss.match(/body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\] :is\(([\s\S]*?)\),\s*body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\] \.variant-dotful-ad\[data-component="quote"\] \.editorial-quote \{\s*position: relative;/)?.[1] || '';
  assert.doesNotMatch(positionGroup, /\.global-header|\.site-menu-panel|\.global-footer/);
  assert.match(overlayCss, /body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\] \.global-header,\s*body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\] \.site-menu-panel \{\s*isolation: isolate;\s*\}/);
  const pseudoGroup = overlayCss.match(/body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\] :is\([\s\S]*?\)::before,/)?.[0] || '';
  assert.doesNotMatch(pseudoGroup, /\.global-footer/);
  const reducedMotion = ruleFor(/@media \(prefers-reduced-motion: reduce\) \{\s*html:has\(body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]\) \{[^}]*\}\s*body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\] \{[^}]*\}/);
  for (const token of ['--dotful-skin-transition: none', '--dotful-skin-surface-transition: none', '--dotful-skin-fade: none']) {
    assert.ok(reducedMotion.includes(token), `missing reduced-motion override: ${token}`);
  }

  const nightSkin = css.slice(css.indexOf('/* Night chrome'), css.indexOf('/* The scrollbar rail'));
  assert.doesNotMatch(nightSkin, /background:\s*linear-gradient/);
  assert.doesNotMatch(nightSkin, /data-dotful-time="night"\] \.global-header,[\s\S]*?\.global-footer \{[^}]*background:\s*#0b2a33/);
  assert.doesNotMatch(nightSkin, /\[data-component="quote"\] \.editorial-quote \{[^}]*background:\s*#0b2a33/);
  assert.doesNotMatch(nightSkin, /\[data-component="spotify-embed"\] \.player-listen \{[^}]*background:\s*#0b2a33/);
  assert.doesNotMatch(nightSkin, /data-dotful-time="night"\] \.variant-dotful-player \.player-window \{[^}]*background-color:\s*#0b2a33/);
  assert.doesNotMatch(nightSkin, /data-dotful-time="night"\] \.variant-dotful-player \.player-transport,[\s\S]*?\.variant-dotful-player \.player-listen \{[^}]*background:\s*#0b2a33/);
  assert.doesNotMatch(nightSkin, /box-shadow:[^;]*0 0 (24|28|22|36)px rgba\(0,169,224/);
  assert.match(nightSkin, /data-dotful-time="night"\] \.global-header,[\s\S]*?\.site-menu-panel \{[^}]*background: var\(--dotful-cream\);/);
  assert.match(nightSkin, /data-dotful-time="night"\] \.global-footer \{[^}]*background: transparent;[^}]*box-shadow: none;/);
  assert.match(nightSkin, /\[data-component="quote"\] \.editorial-quote \{[^}]*background: var\(--dotful-cream\);/);
  assert.match(nightSkin, /\[data-component="spotify-embed"\] \.player-listen \{[^}]*background: var\(--dotful-cream\);/);
  assert.match(nightSkin, /\[data-dotful-time="night"\] \.variant-dotful-player \.player-transport,[\s\S]*?\.variant-dotful-player \.player-listen \{[^}]*background: var\(--dotful-cream\);/);

  const dayPlayer = ruleFor(/data-dotful-time="day"\] \.variant-dotful-player \.player-window \{[^}]*\}/);
  const nightPlayer = ruleFor(/data-dotful-time="night"\] \.variant-dotful-player \.player-window \{[^}]*\}/);
  for (const rule of [dayPlayer, nightPlayer]) {
    assert.match(rule, /background-color: var\(--dotful-cream\)/);
    assert.match(rule, /background-image: var\(--dotful-player-sheen\)/);
    assert.doesNotMatch(rule, /background:\s*linear-gradient/);
  }
});

test('the Dotful clock selects local day and night and rechecks at boundaries', () => {
  assert.match(client, /getAttribute\('data-page-slug'\) !== 'dotful'/);
  assert.match(client, /var hour = now\.getHours\(\)/);
  assert.match(client, /var night = hour < 8 \|\| hour >= 20/);
  assert.match(client, /setAttribute\('data-dotful-time', night \? 'night' : 'day'\)/);
  assert.match(client, /dotful-sunny-poster/);
  assert.match(client, /dotful-night-window/);
  assert.match(client, /function nextBoundary\(now\)/);
  assert.match(client, /new Date\(y, m, d, 8, 0, 0, 0\)/);
  assert.match(client, /new Date\(y, m, d, 20, 0, 0, 0\)/);
  assert.match(client, /visibilitychange/);
  assert.doesNotMatch(client, /getUTCHours|Intl\.DateTimeFormat|geolocation/);
});

test('the quiet wallpaper control takes manual control away from the clock', () => {
  assert.match(client, /querySelector\('\[data-dotful-toggle\]'\)/);
  assert.match(client, /if \(manualMode\) return;/);
  assert.match(client, /toggle\.addEventListener\('click', applyManualWallpaper\)/);
  assert.match(client, /body\.setAttribute\('data-dotful-manual', 'true'\)/);
  assert.match(client, /document\.documentElement\.dataset\.dotfulWallpaperChoice = 'true'/);
  assert.match(client, /setAttribute\('aria-pressed', night \? 'true' : 'false'\)/);
  assert.match(client, /glyph\.textContent = night \? '✧' : '✦'/);
  assert.match(css, /\.dotful-wallpaper-toggle\[aria-pressed="true"\] \{[^}]*background: var\(--dotful-blue\)/);
  assert.doesNotMatch(client, /localStorage|sessionStorage/);
});

test('Early Bird keeps amber art and only gains unused futureproofed variants', () => {
  const album = readJson('content/v13/albums/the-early-bird.json');
  assert.equal(album.appearance.wallpaper.preset, 'album-amber');
  assert.equal(album.appearance.parts.siteHeader.content.paint, undefined);
  assert.match(css, /\.site-wallpaper\[data-active-preset="early-bird-satellite"\] \{/);
  assert.match(css, /body\[data-chrome-paint="early-bird-glow"\] \.global-header \{/);
  assert.match(CSS_WALLPAPER_BACKGROUNDS['early-bird-satellite'], /linear-gradient/);
  const preset = catalogue.presets.find((item) => item.id === 'early-bird-satellite');
  assert.ok(preset, 'Early Bird Satellite must be declared for future use');
  assert.equal(preset.kind, 'css-preset');
});

test('a canonical album can still select a declared album preset and validate', () => {
  const album = readJson('content/v13/albums/the-early-bird.json');
  album.appearance.wallpaper.preset = 'early-bird-satellite';
  assert.deepEqual(validatePage(album, { root }), []);
});
