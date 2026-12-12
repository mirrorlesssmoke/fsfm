import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ATMOSPHERE_MODES, EFFECTS, resolveEffectMode } from '../src/core/parts.mjs';
import { renderAtmosphere, resolveAtmosphere } from '../src/render/effects.mjs';
import { renderPage, renderSiteShell } from '../src/render/page.mjs';
import { validatePage } from '../src/core/page-validator.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const site = readJson('content/site/site.json');
const wallpapers = readJson('content/site/wallpapers.json');
const album = readJson('content/site/albums/the-early-bird.json');
const homepage = readJson('content/site/homepage.json');

const withMode = (page, mode, template = page.template) => ({
  ...page,
  template,
  appearance: { ...page.appearance, effects: { ...page.appearance.effects, albumAtmosphere: { mode } } }
});

test('atmosphere modes come from one shared definition', () => {
  assert.deepEqual(Object.keys(ATMOSPHERE_MODES), ['full', 'lite', 'off']);
  assert.deepEqual(EFFECTS.albumAtmosphere.modes, ['full', 'lite', 'off']);
  assert.equal(EFFECTS.albumAtmosphere.script, 'album-atmosphere.js');
});

test('historical behaviour is the default: albums on, every other template off', () => {
  assert.equal(resolveEffectMode('albumAtmosphere', { template: 'album' }), 'full');
  assert.equal(resolveEffectMode('albumAtmosphere', { template: 'editorial' }), 'off');
  assert.equal(resolveEffectMode('albumAtmosphere', { template: 'vista-window' }), 'off');
  assert.match(renderAtmosphere({ template: 'album' }).html, /id="nebulaCanvas"/);
  assert.match(renderAtmosphere({ template: 'album' }).html, /id="starCanvas" class="album-starfield"/);
  assert.equal(renderAtmosphere({ template: 'editorial' }).html, '');
});

test('the atmosphere is portable: any template can opt in or out', () => {
  for (const template of ['homepage', 'album', 'vista-window', 'editorial']) {
    assert.equal(resolveEffectMode('albumAtmosphere', withMode(album, 'lite', template)), 'lite');
    assert.match(renderAtmosphere(withMode(album, 'lite', template)).html, /data-atmosphere-mode="lite"/);
    assert.equal(resolveEffectMode('albumAtmosphere', withMode(album, 'off', template)), 'off');
    const off = renderAtmosphere(withMode(album, 'off', template));
    assert.doesNotMatch(off.html, /nebulaCanvas/);
    assert.match(off.html, /bloom-vignette/);
  }
});

test('lite and off stay truthful about their scripts', () => {
  const lite = renderAtmosphere(withMode(album, 'lite'));
  const off = renderAtmosphere(withMode(album, 'off'));
  assert.deepEqual(lite.scripts, ['album-atmosphere.js']);
  assert.deepEqual(off.scripts, []);
  assert.equal(resolveAtmosphere(withMode(album, 'full')).label, 'Full');
});

test('turning the canvas off leaves the amber vignette intact', () => {
  const html = renderPage(withMode(album, 'off'), { site, wallpapers });
  assert.doesNotMatch(html, /id="nebulaCanvas"/);
  assert.doesNotMatch(html, /album-atmosphere\.js/);
  assert.match(html, /class="bloom-vignette"/);
  assert.doesNotMatch(html, /class="album-grain"/);
  assert.match(html, /template-album/);
});

test('the configured mode reaches the page shell', () => {
  const html = renderPage(withMode(album, 'lite'), { site, wallpapers });
  assert.match(html, /id="nebulaCanvas" class="album-atmosphere" data-atmosphere-mode="lite"/);
  assert.match(html, /data-template="album"[^>]*data-atmosphere-mode="lite"/);
  assert.match(html, /album-atmosphere\.js/);
});

test('the content-driven atmosphere mode never changes the homepage body', () => {
  const html = renderSiteShell({ page: homepage, site, wallpapers, bodyHtml: '', homepageMode: true });
  assert.match(html, /<body class="template-homepage" data-template="homepage"/);
  assert.doesNotMatch(html, /data-atmosphere-mode=/);
  assert.match(renderPage(withMode(album, 'off'), { site, wallpapers }), /data-atmosphere-mode="off"/);
});

test('invalid modes fall back safely and fail validation from the same definition', () => {
  const broken = withMode(album, 'ultra');
  assert.equal(resolveAtmosphere(broken).mode, 'full');
  const problems = validatePage(broken);
  assert.ok(problems.some((problem) => problem.includes('albumAtmosphere.mode must be one of full, lite, off')));
});

test('the lite client path is a real reduction, not a cosmetic flag', () => {
  const js = fs.readFileSync(path.join(root, 'src/client/album-atmosphere.js'), 'utf8');
  assert.match(js, /getAttribute\('data-atmosphere-mode'\)/);
  assert.match(js, /var GOLD = \['#ffffff', '#fef5de', '#fff3cf', '#ffe6b8', '#ffd9a0', '#bd8b4e'\]/);
  assert.match(js, /var count = lite \? 420 : 900/);
  assert.match(js, /dpr = Math\.min\(window\.devicePixelRatio \|\| 1, lite \? 0\.75 : 1\)/);
  assert.match(js, /function paintSky\(g, width, height\)/);
  assert.match(js, /function paintGrain\(g, width, height\)/);
  assert.match(js, /paintGrain\(g, width, height\)/);
  assert.match(js, /function paint\(\)/);
  assert.match(js, /var CLUSTERS = \[/);
  assert.match(js, /var clustered = random\(0, 1\) < 0\.46/);
  assert.match(js, /var voids = \[/);
  assert.match(js, /rgba\(2,1,4,0\.88\)/);
  assert.match(js, /var haloRadius = radius \* random\(8, 16\)/);
  assert.match(js, /function starAlpha\(big\)/);
  assert.match(js, /if \(roll < 0\.18\) return random\(0\.08, 0\.20\)/);
  assert.match(js, /if \(roll < 0\.72\) return random\(0\.22, 0\.52\)/);
  assert.match(js, /if \(roll < 0\.95\) return random\(0\.56, 0\.86\)/);
  assert.match(js, /return random\(0\.90, 1\)/);
  assert.match(js, /g\.globalAlpha = starAlpha\(big\)/);
  assert.doesNotMatch(js, /g\.globalAlpha = big \? random\(0\.82, 1\) : random\(0\.30, 0\.86\)/);
  assert.doesNotMatch(js, /glitter-streak|glitter-shoot|addStreaks/);
  assert.match(js, /canvas\.clientWidth \|\| window\.innerWidth/);
  assert.match(js, /window\.addEventListener\('resize', paint, \{ passive: true \}\)/);
  assert.doesNotMatch(js, /requestAnimationFrame|FRAME_MS|drawScene|makeLayer|drawLayer|smokeLayer|coreLayer|starLayer|cathedral/);
  const paint = js.slice(js.indexOf('function paintSky'), js.indexOf('function paint()'));
  assert.match(paint, /createLinearGradient/);
  assert.match(paint, /createRadialGradient/);
  assert.match(paint, /g\.arc\(/);
  assert.match(paint, /g\.moveTo\(/);
});

test('the album bloom is album-scoped, golden, and static', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles/site.css'), 'utf8');
  assert.match(css, /\.template-album \.bloom-vignette::before/);
  assert.match(css, /\.template-album \.bloom-vignette::after/);
  assert.doesNotMatch(css, /@keyframes golden-(sky-drift|sky-twinkle|bloom-breathe|sparkle)/);
  assert.doesNotMatch(css, /animation:\s*golden-/);
  assert.match(css, /\.template-album \.album-atmosphere \{[^}]*opacity: \.92; mix-blend-mode: normal; \}/);
  assert.doesNotMatch(css, /\.template-album \.album-atmosphere \{[^}]*will-change/);
  assert.match(css, /rgba\(2,1,4,\.68\) 100%/);
  assert.match(css, /radial-gradient\(ellipse 20% 18% at 8% 74%, rgba\(2,1,4,\.80\)/);
  assert.doesNotMatch(css, /glitter-streak|glitter-shoot/);
  assert.doesNotMatch(css, /\.template-album \.album-grain/);
  // The fixed header blur and per-section paint promotion keep scrolling off
  // the main thread's layout pass. [Jesse + OpenCode, 2026-12-11]
  assert.doesNotMatch(css, /\.template-album \.global-header \{[^}]*backdrop-filter/);
  assert.match(css, /\.template-album \.content-section \{[^}]*will-change: transform/);
  // The 50px hero backdrop blur is cached on its own layer so scrolling does
  // not re-run the filter. [Jesse + OpenCode, 2026-12-11]
  assert.match(css, /\.album-hero-art \{ will-change: transform; transform: translateZ\(0\); \}/);
  assert.match(css, /\.template-album \.album-atmosphere \{[^}]*mix-blend-mode: normal/);
  const vignette = css.slice(css.indexOf('.template-album .bloom-vignette {'), css.indexOf('/* Early Bird easter egg'));
  assert.doesNotMatch(vignette, /filter:\s*blur/);
  assert.doesNotMatch(vignette, /mix-blend-mode:\s*screen/);
  assert.doesNotMatch(vignette, /124,77,230|218,183,255|106,43,217|cathedral|nebula/);
  assert.match(css, /body\.template-album\[data-atmosphere-mode="lite"\]/);
  assert.match(css, /body\.template-album\[data-atmosphere-mode="off"\] \.bloom-vignette \{ opacity: \.68; \}/);
});

test('the album sky is painted once and needs no scroll listener', () => {
  const js = fs.readFileSync(path.join(root, 'src/client/album-atmosphere.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'src/styles/site.css'), 'utf8');
  assert.match(js, /function paint\(\)/);
  assert.match(js, /paint\(\);/);
  assert.match(js, /window\.addEventListener\('resize', paint, \{ passive: true \}\)/);
  assert.doesNotMatch(js, /requestAnimationFrame|FRAME_MS|drawScene|makeLayer|drawLayer|glitter-streak/);
  assert.doesNotMatch(js, /album-scroll-calm|setScrollCalm|addEventListener\('scroll'|setTimeout/);
  const atmosphere = css.slice(css.indexOf('.template-album .album-atmosphere {'), css.indexOf('/* Early Bird easter egg'));
  assert.doesNotMatch(atmosphere, /album-scroll-calm|animation-play-state|golden-sky-drift|golden-bloom-breathe|golden-sparkle|will-change:\s*transform/);
  assert.match(css, /\.template-album \.album-atmosphere \{[^}]*width: 108%; height: 108%/);
  assert.match(css, /\.template-album \.bloom-vignette \{[^}]*inset: -4%/);
  assert.match(css, /\.template-album \.bloom-vignette::before,\s*\.template-album \.bloom-vignette::after \{[^}]*inset: -6%/);
});

test('the Early Bird sky stays static while the star layer breathes opacity', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles/site.css'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'src/client/album-atmosphere.js'), 'utf8');
  // Only one cached texture fades: no repaint, no transform, no filter.
  assert.doesNotMatch(css, /star-dust-breathe|star-canvas-breathe/);
  assert.match(css, /@keyframes star-breathe \{ 0%, 100% \{ opacity: \.52; \} 50% \{ opacity: 1; \} \}/);
  assert.match(css, /\.template-album \.album-starfield \{[^}]*will-change: opacity/);
  assert.match(css, /body\.template-album \.album-starfield \{ animation: star-breathe 18s ease-in-out infinite; \}/);
  assert.match(css, /body\.template-album \.album-atmosphere \{ opacity: \.92; \}/);
  assert.match(css, /\.template-album \.bloom-vignette::before \{ opacity: \.7; \}/);
  // The sky canvas itself is never animated.
  const skyRule = css.slice(css.indexOf('.template-album .album-atmosphere {'), css.indexOf('body.template-album .album-atmosphere {'));
  assert.doesNotMatch(skyRule, /animation:/);
  const keyframes = css.slice(css.indexOf('@keyframes star-breathe'), css.indexOf('/* Warm bloom wash'));
  assert.doesNotMatch(keyframes, /transform|filter|background/);
  assert.doesNotMatch(js, /requestAnimationFrame|setInterval|addEventListener\('scroll'/);
});

test('the instrumental badge pulses opacity only, never letter-spacing layout', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles/site.css'), 'utf8');
  const keyframes = css.slice(css.indexOf('@keyframes instrumental-breathe'), css.indexOf('.player-transport'));
  assert.match(keyframes, /@keyframes instrumental-breathe \{ from \{ opacity: \.68; \} to \{ opacity: 1; \} \}/);
  assert.doesNotMatch(keyframes, /letter-spacing/);
});

test('the Early Bird dawn flash is a one-shot, reduced-motion-safe easter egg', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles/site.css'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'src/client/album-atmosphere.js'), 'utf8');
  assert.match(css, /@keyframes dawn-flash \{[\s\S]*?opacity: 0;[\s\S]*?opacity: \.82;[\s\S]*?opacity: 0;/);
  assert.match(css, /body\[data-page-slug="the-early-bird"\] \.dawn-flash \{[^}]*z-index: 5; pointer-events: none;[^}]*animation: dawn-flash 3\.0375s ease-out forwards/);
  assert.match(css, /\.template-album \.site-shell \{[^}]*z-index: 10;/);
  assert.match(css, /prefers-reduced-motion[\s\S]*?\.dawn-flash \{ animation: none; opacity: 0; \}/);
  assert.match(js, /document\.body\.getAttribute\('data-page-slug'\) === 'the-early-bird'/);
  assert.match(js, /document\.querySelector\('\.brand-mark'\)/);
  assert.match(js, /window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)/);
  assert.match(js, /mark\.setAttribute\('role', 'button'\)/);
  assert.match(js, /mark\.addEventListener\('click', flashDawn\)/);
  assert.match(js, /wash\.addEventListener\('animationend'/);
  assert.doesNotMatch(js, /setTimeout|setInterval|requestAnimationFrame/);
});

test('the atmosphere client does not duplicate the canonical album player', () => {
  const js = fs.readFileSync(path.join(root, 'src/client/album-atmosphere.js'), 'utf8');
  assert.match(js, /getElementById\('nebulaCanvas'\)/);
  assert.doesNotMatch(js, /var TRACKS/);
  assert.doesNotMatch(js, /getElementById\('albumAudio'\)/);
  assert.doesNotMatch(js, /function selectTrack/);
});

test('the three page-behaviour effects are declared as real boolean parts', () => {
  assert.deepEqual(['backgroundEffects', 'pageTransition', 'respectReducedMotion'].map((name) => EFFECTS[name].valueType), ['boolean', 'boolean', 'boolean']);
  for (const name of ['backgroundEffects', 'pageTransition', 'respectReducedMotion']) {
    assert.equal(EFFECTS[name].default, true);
    assert.equal(EFFECTS[name].category, 'effect');
    assert.equal(EFFECTS[name].path, `appearance.effects.${name}`);
    assert.deepEqual([...EFFECTS[name].templates], ['homepage', 'album', 'vista-window', 'editorial']);
  }
});

test('page effects validate as booleans and reach the rendered body', () => {
  const disabled = {
    ...album,
    appearance: {
      ...album.appearance,
      effects: { ...album.appearance.effects, backgroundEffects: false, pageTransition: false, respectReducedMotion: false }
    }
  };
  assert.deepEqual(validatePage(disabled), []);
  const html = renderPage(disabled, { site, wallpapers });
  assert.match(html, /data-background-effects="false"/);
  assert.match(html, /data-page-transition="false"/);
  assert.match(html, /data-respect-reduced-motion="false"/);

  const broken = {
    ...album,
    appearance: { ...album.appearance, effects: { ...album.appearance.effects, pageTransition: 'yes' } }
  };
  const problems = validatePage(broken);
  assert.ok(problems.some((problem) => problem.includes('appearance.effects.pageTransition must be true or false')));
});

test('reduced-motion CSS and the desktop canvas honour the declared effect', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles/site.css'), 'utf8');
  const homepageCss = fs.readFileSync(path.join(root, 'src/styles/homepage-vista.css'), 'utf8');
  const desktopJs = fs.readFileSync(path.join(root, 'src/client/homepage-desktop.js'), 'utf8');
  assert.match(css, /body\[data-respect-reduced-motion="true"\]\[data-page-transition="true"\] \.site-shell \{ animation: none/);
  assert.match(homepageCss, /body\[data-respect-reduced-motion="true"\] \.reveal/);
  assert.match(desktopJs, /runtimeConfig\.effects\?\.respectReducedMotion === false \|\| !window\.matchMedia/);
});
