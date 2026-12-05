import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CSS_WALLPAPER_BACKGROUNDS, renderWallpaperLayer } from '../src/render/wallpaper.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const css = read('src/styles/v13.css').replace(/\r\n/g, '\n');
const blackCss = css.slice(css.indexOf('/* ---------- TUHU BLACK SKIN'));
const client = read('src/client/tuhu-pass.js');
const catalogue = readJson('content/v13/wallpapers.json');
const tuhu = readJson('content/v13/albums/tuhu.json');

function ruleBody(source, selector) {
  const marker = `${selector} {`;
  const at = source.indexOf(marker);
  assert.notEqual(at, -1, `missing rule: ${selector}`);
  const open = source.indexOf('{', at);
  const close = source.indexOf('}', open);
  assert.notEqual(close, -1, `unterminated rule: ${selector}`);
  return source.slice(open + 1, close);
}

test('Tuhu Black is a declared CSS wallpaper preset', () => {
  const preset = catalogue.presets.find((item) => item.id === 'tuhu-black');
  assert.ok(preset, 'Tuhu Black must be in the wallpaper catalogue');
  assert.equal(preset.kind, 'css-preset');
  assert.match(CSS_WALLPAPER_BACKGROUNDS['tuhu-black'], /linear-gradient\(0deg, #000, #000\)/);
  assert.match(read('src/core/page-validator.mjs'), /PRESET_IDS[^;]*'tuhu-black'/);
  assert.match(read('tina/config.js'), /'tuhu-produce',\s*'tuhu-black'/);
  assert.equal(tuhu.appearance.wallpaper.preset, 'tuhu-black');
  assert.equal(tuhu.appearance.wallpaper.choice, 'tuhu-black');
});

test('the wallpaper renderer paints black and mounts one canvas field only on Tuhu', () => {
  const tuhuPage = {
    template: 'album',
    identity: { slug: 'tuhu' },
    appearance: { wallpaper: { mode: 'preset', preset: 'tuhu-black' } }
  };
  const otherPage = {
    template: 'album',
    identity: { slug: 'the-early-bird' },
    appearance: { wallpaper: { mode: 'preset', preset: 'album-amber' } }
  };
  const tuhuHtml = renderWallpaperLayer(tuhuPage, catalogue);
  assert.match(tuhuHtml, /data-active-preset="tuhu-black"/);
  assert.match(tuhuHtml, /background-image:linear-gradient\(0deg, #000, #000\)/);
  assert.doesNotMatch(tuhuHtml, /background-image:url/);
  assert.match(tuhuHtml, /<canvas class="tuhu-field" data-tuhu-field aria-hidden="true"><\/canvas>/);
  assert.doesNotMatch(tuhuHtml, /tuhu-fx-/);
  assert.doesNotMatch(renderWallpaperLayer(otherPage, catalogue), /tuhu-field/);
});

test('the black skin forces a pure black wallpaper and kills the old skins', () => {
  const wallpaper = ruleBody(blackCss, 'body[data-chrome-paint="tuhu-block"][data-page-slug="tuhu"] .site-wallpaper');
  assert.match(wallpaper, /inset:\s*0\s*!important/);
  assert.match(wallpaper, /background-color:\s*#000\s*!important/);
  assert.match(wallpaper, /background-image:\s*none\s*!important/);
  assert.match(wallpaper, /opacity:\s*1\s*!important/);
  assert.match(wallpaper, /animation:\s*none\s*!important/);

  /* The wallpaper is fixed at z-index:-2. An opaque body would paint over it,
     so the body must stay transparent and let the black wallpaper be the field. */
  const body = ruleBody(blackCss, 'body[data-chrome-paint="tuhu-block"][data-page-slug="tuhu"]');
  assert.match(body, /background:\s*transparent/);

  const pseudo = ruleBody(blackCss, 'body[data-chrome-paint="tuhu-block"][data-page-slug="tuhu"] .site-wallpaper::before,\nbody[data-chrome-paint="tuhu-block"][data-page-slug="tuhu"] .site-wallpaper::after');
  assert.match(pseudo, /content:\s*none\s*!important/);
  assert.match(pseudo, /display:\s*none\s*!important/);
  assert.doesNotMatch(blackCss, /data-tuhu-time/);
});

test('Electric Superposition is a canvas field, not CSS gradient stand-ins', () => {
  const shell = ruleBody(blackCss, 'body[data-chrome-paint="tuhu-block"][data-page-slug="tuhu"] .tuhu-field');
  assert.match(shell, /position:\s*absolute/);
  assert.match(shell, /inset:\s*0/);
  assert.match(shell, /display:\s*block/);
  assert.match(shell, /width:\s*100%/);
  assert.match(shell, /height:\s*100%/);
  assert.match(shell, /pointer-events:\s*none/);

  /* The old gradient/DOM stand-ins are gone; the canvas is the only shell. */
  assert.doesNotMatch(blackCss, /\.tuhu-fx-/);
  assert.doesNotMatch(blackCss, /@keyframes tuhu-fx-/);

  /* The renderer itself is the mockup's engine, not a simplified redraw. */
  assert.match(client, /function initField\(\)/);
  assert.match(client, /getContext\('2d', \{ alpha: false \}\)/);
  assert.match(client, /for \(i = 0; i < FX\.starCount; i \+= 1\)/);
  assert.match(client, /for \(i = 0; i < 72; i \+= 1\)/);
  assert.match(client, /var rings = FX\.ringCount/);
  assert.match(client, /var nodes = 22/);
  assert.match(client, /function spawnFlares/);
  assert.match(client, /function drawCornerFlashes/);
  assert.match(client, /function drawPageFlashes/);
  assert.match(client, /function drawImpulse/);
  assert.match(client, /function drawCursorSun/);
  assert.match(client, /function metronomeClick/);
  assert.match(client, /osc\.type = 'triangle'/);
});

test('the canvas bootstrap runs after its optimisation caches are initialised', () => {
  const afterMetronome = client.indexOf('function metronomeClick');
  const bootstrap = client.indexOf('applyEffects();', afterMetronome);
  assert.ok(bootstrap > afterMetronome, 'the field must bootstrap at the end of the module');
  for (const decl of [
    'var rgbCache = Object.create(null);',
    'var styleCache = Object.create(null);',
    'var glowCache = Object.create(null);',
    'var reduceMotionQuery'
  ]) {
    const at = client.indexOf(decl);
    assert.ok(at > -1 && at < bootstrap, `${decl} must initialise before the first field paint`);
  }
});

test('party effects stay inert until playback starts', () => {
  assert.match(client, /function drawFieldRest\(\)/);
  assert.match(client, /applyTrack\(trackForSource\(sourceNow\(\)\)\);\s*initField\(\);/);
  assert.match(client, /var active = !!playing && !!albumAudio && !albumAudio\.paused/);
  assert.match(client, /if \(active\) drawGrid\(now, energy, reduce\)/);
  assert.match(client, /if \(active\) drawBeatSegments\(state\)/);
  assert.match(client, /if \(active\) \{[\s\S]*?drawCursorSun\(now, energy\);[\s\S]*?if \(effectOn\('cornerLights'\)\) \{[\s\S]*?drawFlares\(\);[\s\S]*?drawCornerFlashes\(now\);[\s\S]*?drawPageFlashes\(\);[\s\S]*?\}[\s\S]*?drawImpulse\(state\);/);
  assert.match(client, /ensureFieldLoop\(\);\s*if \(beatRaf === null\)/);
  assert.match(client, /if \(!playing \|\| !albumAudio \|\| albumAudio\.paused\) drawFieldRest\(\)/);
  assert.match(client, /field\.flares\.length = 0;\s*field\.cornerFlashes\.length = 0;\s*field\.pageFlashes\.length = 0;/);
  assert.match(client, /if \(effectOn\('cornerLights'\)\) \{[\s\S]*?drawFlares\(\);[\s\S]*?drawCornerFlashes\(now\);[\s\S]*?drawPageFlashes\(\);/);
});

test('beat stabs keep longer trails and quiet playback dims the foreground', () => {
  /* One trail multiplier slows every fading light, and Studio can tune it. */
  assert.match(client, /trailLength: effectNumber\('trailLength', 1\.8, \.4, 3\)/);
  assert.match(client, /function trailFactor\(\)[\s\S]*?return 1 \/ Math\.max\(\.4, FX\.trailLength\)/);
  assert.match(client, /decay: \(\.008 \+ Math\.random\(\) \* \.006\) \* trailFactor\(\)/);
  assert.match(client, /decay: \(\.032 \+ Math\.random\(\) \* \.012\) \* trailFactor\(\)/);
  assert.match(client, /decay: \.055 \* trailFactor\(\)/);
  assert.match(client, /Math\.exp\(-state\.phase \* 3 \* trailFactor\(\)\)/);
  assert.match(client, /Math\.exp\(-state\.phase \* 4\.6 \* trailFactor\(\)\) \* \.3/);
  assert.match(client, /Math\.exp\(-state\.phase \* 1\.35 \* trailFactor\(\)\)/);
  assert.match(client, /Math\.exp\(-state\.phase \* 4\.8 \* trailFactor\(\)\)/);
  assert.match(client, /Math\.exp\(-state\.phase \* 6\.2 \* trailFactor\(\)\)/);

  /* Five seconds of playback without pointer movement dims the foreground. */
  assert.match(client, /var IDLE_DIM_DELAY = 5000/);
  assert.match(client, /function scheduleIdleDim\(\)[\s\S]*?window\.setTimeout[\s\S]*?IDLE_DIM_DELAY/);
  assert.match(client, /if \(playing\) scheduleIdleDim\(\);\s*else clearIdleDim\(\)/);
  assert.match(client, /document\.addEventListener\('pointermove'[\s\S]*?if \(playing\) scheduleIdleDim\(\)/);
  assert.match(blackCss, /\.tuhu-idle-dim[^{]*\.global-header[^{]*\{[\s\S]*?opacity: \.25/);
  assert.match(blackCss, /\.tuhu-idle-dim[^{]*\.content-section:not\(\[data-component="album-player"\]\)[^{]*\{[\s\S]*?opacity: \.25/);
  assert.match(blackCss, /\.tuhu-idle-dim[^{]*\.player-titlebar[^{]*\{[\s\S]*?opacity: \.25/);
  assert.match(blackCss, /\.tuhu-idle-dim[^{]*\.track-link(?!:)[^{]*\{[\s\S]*?opacity: \.25/);
  assert.match(blackCss, /\.tuhu-idle-dim[^{]*\.track-total[^{]*\{[\s\S]*?opacity: \.25/);
  assert.match(blackCss, /\.tuhu-idle-dim[^{]*\.player-window[^{]*\{[\s\S]*?background-color: transparent/);
  assert.match(blackCss, /\.tuhu-idle-dim[^{]*\.player-inner[^{]*\{[\s\S]*?background-color: transparent/);
  assert.match(blackCss, /transition: opacity 8s ease/);
  assert.match(blackCss, /transition: opacity \.45s ease/);
  assert.match(blackCss, /transition: background-color 8s ease/);
  /* The transport buttons stay crisp: the idle pass dims rows, not the list. */
  assert.doesNotMatch(blackCss, /\.tuhu-idle-dim[^{]*\.track-list(?!:)[^{]*\{[^}]*opacity/);
  assert.doesNotMatch(blackCss, /\.tuhu-idle-dim[^{]*\.player-transport[^{]*\{[^}]*opacity/);
  assert.doesNotMatch(blackCss, /\.tuhu-idle-dim[^{]*\.lyrics-screen[^{]*\{[^}]*opacity/);
});

test('the site accent is white at rest and only the playing track recolours it', () => {
  assert.match(blackCss, /--tuhu-c1: #ffffff;/);
  assert.match(blackCss, /--tuhu-c2: #ffffff;/);
  assert.match(client, /var AT_REST_COLOR = '#ffffff'/);
  assert.match(client, /if \(!playing \|\| !currentTrack\) \{\s*setPalette\(AT_REST_COLOR, AT_REST_COLOR\)/);
  assert.match(client, /safeColor\(currentTrack\.color1, AT_REST_COLOR\)/);
});

test('the canvas seeds the playing palette and fades the galaxy out slowly', () => {
  assert.match(client, /function snapFieldPalette\(track\)/);
  assert.match(client, /if \(playing\) snapFieldPalette\(currentTrack \|\| trackForSource\(sourceNow\(\)\)\)/);
  assert.match(client, /var seedTrack = currentTrack \|\| trackForSource\(sourceNow\(\)\)/);
  assert.match(client, /var fading = !active && field\.reveal > \.01/);
  assert.match(client, /\(active \|\| fading\) && track \? safeColor/);
  assert.match(client, /Math\.pow\(active \? \.07 : \.4, dt\)/);
});

test('the client mounts effects from the player config and never touches other pages', () => {
  assert.match(client, /getAttribute\('data-page-slug'\) !== 'tuhu'\) return/);
  assert.match(client, /querySelector\('#albumPlayerData'\)/);
  assert.match(client, /albumConfig\.effects/);
  assert.match(client, /return name === 'cornerLights' \|\| name === 'impulse'/);
  assert.match(client, /body\.classList\.toggle\(EFFECT_CLASSES\[name\], effectOn\(name\)\)/);
  assert.match(client, /tuhu-beat-on/);
  assert.match(client, /tuhu-pair-a/);
  assert.match(client, /tuhu-pair-b/);
  for (const key of ['stars', 'galaxy', 'rectangles', 'cornerLights', 'impulse', 'cursorSun', 'metronome']) {
    assert.match(client, new RegExp(`${key}: 'tuhu-fx-`), `missing effect key ${key}`);
  }
  assert.doesNotMatch(client, /data-tuhu-time/);
  assert.doesNotMatch(client, /tuhu-wallpaper-toggle/);
  assert.doesNotMatch(client, /getHours|nextBoundary|localStorage|sessionStorage/);
});

test('Early Bird keeps amber art and receives no Tuhu fx layers', () => {
  const album = readJson('content/v13/albums/the-early-bird.json');
  assert.equal(album.appearance.wallpaper.preset, 'album-amber');
  assert.match(css, /\.site-wallpaper\[data-active-preset="early-bird-satellite"\] \{/);
  assert.match(css, /body\[data-chrome-paint="early-bird-glow"\] \.global-header \{/);
  assert.equal(catalogue.presets.some((item) => item.id === 'early-bird-satellite'), true);
  assert.doesNotMatch(renderWallpaperLayer(album, catalogue), /tuhu-field/);
});
