import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePage } from '../src/core/page-validator.mjs';
import { renderAlbumPlayer } from '../src/render/album-player.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const css = read('src/styles/v13.css');
const skinCss = css.slice(css.indexOf('/* ---------- DOTFUL DAY/NIGHT BLOCK SKINS'), css.indexOf('/* ---------- DOTFUL LOCAL-TIME WALLPAPERS'));
const flashCss = css.slice(css.indexOf('/* Beat-synced night lighting'), css.indexOf('/* ---------- TEMP DEBUG BUTTONS'));
const overlayCss = css.slice(css.indexOf('/* ---------- DOTFUL VISIBLE LIGHTNING OVERLAY'), css.indexOf('/* ---------- DOTFUL POSTER LAYOUT'));
const client = read('src/client/dotful-pass.js');
const playerRenderer = read('src/render/album-player.mjs');
const sharedPlayer = read('src/client/album-player.js');
const validator = read('src/core/page-validator.mjs');
const studio = read('studio/index.html');
const tina = read('tina/config.js');
const dotful = readJson('content/v13/albums/dotful.json');
const earlyBird = readJson('content/v13/albums/the-early-bird.json');

test('cream A is the single Dotful cream token with no legacy tint left', () => {
  assert.match(css, /--dotful-cream: #fff4cf;/);
  assert.doesNotMatch(css, /#fff7d6|255,247,214|255,\s*247,\s*214/);
  assert.doesNotMatch(read('src/render/wallpaper.mjs'), /#fff7d6/);
  assert.equal(readJson('content/v13/wallpapers.json').presets.find((preset) => preset.id === 'dotful-produce').palette.cream, '#fff4cf');
  assert.match(skinCss, /--dotful-panel-muted: rgba\(255,244,207,\.66\)/);
});

test('every non-hero block has a paired day and night skin', () => {
  const blocks = [
    '.global-header',
    '.site-menu > summary',
    '.site-menu-panel',
    '.global-footer',
    '.brand-link',
    '[data-component="quote"] .editorial-quote',
    '[data-component="spotify-embed"] .player-listen',
    '[data-component="divider"] .content-divider',
    '.component-button.button-text',
    '.variant-dotful-player .player-window',
    '.variant-dotful-player .player-transport'
  ];
  for (const block of blocks) {
    assert.match(skinCss, new RegExp(`data-dotful-time="day"\\][^{]*${block.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `day skin for ${block}`);
    assert.match(skinCss, new RegExp(`data-dotful-time="night"\\][^{]*${block.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `night skin for ${block}`);
  }
  assert.match(skinCss, /body\[data-page-slug="dotful"\]\[data-dotful-time="day"\] \{[\s\S]*?--dotful-panel: var\(--dotful-cream\)/);
  assert.match(skinCss, /body\[data-page-slug="dotful"\]\[data-dotful-time="night"\] \{[\s\S]*?--dotful-panel: #0b1e27/);
  assert.doesNotMatch(skinCss, /album-hero|album-hero-art|album-header/);
});

test('the root and nested scrollbars recolor with the skins and stay fully rectangular', () => {
  assert.match(skinCss, /html:has\(body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]\[data-dotful-time="day"\]\) \{[\s\S]*?scrollbar-color: #00a9e0 #fff4cf/);
  assert.match(skinCss, /html:has\(body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]\[data-dotful-time="night"\]\) \{[\s\S]*?scrollbar-color: #00a9e0 #04161d/);
  assert.match(skinCss, /data-dotful-time="night"\]\)::-webkit-scrollbar-track \{ background: #04161d; \}/);
  assert.match(skinCss, /scrollbar-width: auto/);
  assert.match(skinCss, /data-dotful-time="day"\] ::-webkit-scrollbar-thumb,[\s\S]*?border: 0;[\s\S]*?border-radius: 0;/);
  assert.match(skinCss, /scrollbar-color: var\(--dotful-scroll-thumb\) var\(--dotful-scroll-rail\)/);
  assert.match(skinCss, /body\[data-page-slug="dotful"\]\[data-dotful-time="day"\] \{[\s\S]*?--dotful-scroll-rail: var\(--dotful-cream\)/);
  assert.match(skinCss, /body\[data-page-slug="dotful"\]\[data-dotful-time="night"\] \{[\s\S]*?--dotful-scroll-rail: #04161d/);
  assert.doesNotMatch(skinCss, /scrollbar-width: thin/);
  assert.doesNotMatch(skinCss, /::-webkit-scrollbar-thumb \{[^}]*border-radius: \d+px/);
});

test('a skin swap never pauses, reloads or replaces the album audio', () => {
  assert.match(client, /function withPlaybackSafety\(change\)/);
  assert.match(client, /var before = albumAudio \? \{ src: albumAudio\.currentSrc \|\| albumAudio\.src, time: albumAudio\.currentTime, paused: albumAudio\.paused \}/);
  assert.match(client, /albumAudio\.addEventListener\('loadedmetadata', restore\)/);
  assert.match(client, /albumAudio\.addEventListener\('canplay', restore\)/);
  assert.match(client, /albumAudio\.currentTime = before\.time/);
  assert.match(client, /albumAudio\.play\(\)/);
  assert.match(client, /withPlaybackSafety\(function \(\) \{ paintWallpaper\(night \? 'night' : 'day', false\); \}\)/);
  assert.match(client, /withPlaybackSafety\(function \(\) \{ paintWallpaper\(manualMode, true\); \}\)/);
  assert.doesNotMatch(client, /albumAudio\.load\(\)/);
  assert.doesNotMatch(client, /albumAudio\.pause\(\)/);
  assert.doesNotMatch(client, /albumAudio\.src\s*=/);
});

test('the Dotful beat client reads the same per-track fields the renderer emits', () => {
  assert.match(client, /var bpm = Number\(track\.bpm\)/);
  assert.match(client, /Array\.isArray\(track\.flashBeats\) \? track\.flashBeats : \[\]/);
  assert.match(playerRenderer, /bpm: beat\.bpm, flashBeats: beat\.beats/);
  assert.doesNotMatch(playerRenderer, /\.\.\.\(beat \? \{ beat \} : \{\}\)/);
});

test('Dotful beat lighting is album-player-only and read-only', () => {
  assert.match(client, /getAttribute\('data-page-slug'\) !== 'dotful'/);
  assert.match(client, /querySelector\('#albumAudio'\)/);
  assert.match(client, /querySelector\('#albumPlayerData'\)/);
  assert.match(client, /albumAudio\.addEventListener\('play', syncBeatLighting\)/);
  assert.match(client, /albumAudio\.addEventListener\('pause', stopBeatLighting\)/);
  assert.match(client, /albumAudio\.addEventListener\('ended', stopBeatLighting\)/);
  assert.match(client, /albumAudio\.addEventListener\('loadedmetadata', syncBeatLighting\)/);
  assert.match(client, /window\.requestAnimationFrame\(paintBeat\)/);
  assert.match(client, /window\.cancelAnimationFrame\(beatRaf\)/);
  assert.match(client, /Math\.floor\(albumAudio\.currentTime \/ \(60 \/ settings\.bpm\)\)/);
  assert.match(client, /var beat = \(index % 4\) \+ 1/);
  assert.match(client, /settings\.beats\.indexOf\(beat\) !== -1/);
  assert.match(client, /body\.classList\.add\('dotful-beat-sync'\)/);
  assert.match(client, /body\.setAttribute\('data-dotful-beat', String\(beat\)\)/);
  assert.match(client, /body\.classList\.add\('dotful-beat-on'\)/);
  assert.match(client, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(sharedPlayer, /requestAnimationFrame|dotful-beat|flashBeats|data-dotful-beat/);
});

test('beat flashes reuse the lightning layer and paint above the foreground', () => {
  assert.match(flashCss, /data-dotful-time="night"\]\.dotful-beat-sync \.site-wallpaper::after \{[\s\S]*?animation: none/);
  assert.match(flashCss, /data-dotful-time="night"\]\.dotful-beat-on \.site-wallpaper::after \{[\s\S]*?animation: dotful-beat-lightning \.62s linear both/);
  assert.match(flashCss, /@keyframes dotful-beat-lightning \{[\s\S]*?8%, 22% \{ opacity: 1; \}[\s\S]*?36% \{ opacity: \.3; \}[\s\S]*?48% \{ opacity: \.55; \}/);
  assert.match(css, /body\[data-page-slug="dotful"\] \.site-wallpaper::after \{[^}]*clip-path: polygon[^}]*transition: opacity 2s ease/);
  assert.match(css, /@keyframes dotful-lightning/);
  assert.match(css, /@keyframes dotful-night-flow/);
  assert.match(overlayCss, /body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]::after \{[^}]*position: fixed;[^}]*z-index: 2147483647;[^}]*pointer-events: none;[^}]*opacity: 0;/);
  assert.match(overlayCss, /body\[data-chrome-paint="dotful-block"\]\[data-page-slug="dotful"\]\[data-dotful-time="night"\]\.dotful-beat-on::after \{[^}]*animation: dotful-beat-lightning \.62s linear both/);
  assert.match(overlayCss, /clip-path: polygon/);
  assert.match(client, /\}, 640\);/);
  assert.doesNotMatch(flashCss, /(box-shadow|filter):|data-dotful-beat="[234]"/);
  assert.doesNotMatch(flashCss, /background[^;]*(255,59,36|47,209,92)/);
  assert.doesNotMatch(overlayCss, /(box-shadow|filter):|background[^;]*(255,59,36|47,209,92)/);
});

test('beat settings validate as a paired 40-240 BPM and beats 1-4', () => {
  const draft = structuredClone(dotful);
  assert.deepEqual(validatePage(draft, { root }), []);

  const badBeat = structuredClone(dotful);
  badBeat.templateData.player.tracks[0].flashBeats = [5];
  assert.ok(validatePage(badBeat, { root }).some((issue) => /beats 1, 2, 3 or 4/.test(issue)));

  const badBpm = structuredClone(dotful);
  badBpm.templateData.player.tracks[0].bpm = 2400;
  assert.ok(validatePage(badBpm, { root }).some((issue) => /40 to 240/.test(issue)));

  const unpaired = structuredClone(dotful);
  delete unpaired.templateData.player.tracks[0].flashBeats;
  assert.ok(validatePage(unpaired, { root }).some((issue) => /set together/.test(issue)));

  assert.deepEqual(validatePage(structuredClone(earlyBird), { root }), []);
  assert.match(validator, /bpm must be a whole number from 40 to 240/);
});

test('the renderer emits sanitized beat settings and omits invalid ones', () => {
  const html = renderAlbumPlayer(structuredClone(dotful));
  assert.match(html, /"bpm":82/);
  assert.match(html, /"bpm":77/);
  assert.match(html, /"flashBeats":\[1,3\]/);

  const invalid = structuredClone(dotful);
  for (const track of invalid.templateData.player.tracks) {
    track.bpm = 5;
    track.flashBeats = [1, 9, 1];
  }
  const invalidHtml = renderAlbumPlayer(invalid);
  assert.doesNotMatch(invalidHtml, /"bpm":5/);
  assert.doesNotMatch(invalidHtml, /"flashBeats":\[/);

  assert.doesNotMatch(renderAlbumPlayer(structuredClone(earlyBird)), /"bpm"|"flashBeats"/);
});

test('Studio and Tina expose per-song beat controls, never an on-page picker', () => {
  assert.match(studio, /function toggleTrackBeat\(index,beat,checked\)/);
  assert.match(studio, /data-beat-toggle="'\+index\+'"/);
  assert.match(studio, /data-path="'\+path\+'\.bpm"/);
  assert.match(studio, /if\(event\.target\.closest\('\[data-beat-toggle\]'\)\)return;/);
  assert.match(studio, /instrumental:false,bpm:82,flashBeats:\['1','3'\]/);
  assert.match(tina, /name: 'bpm'/);
  assert.match(tina, /name: 'flashBeats'/);
  assert.match(tina, /list: true/);
  assert.doesNotMatch(read('src/render/album-player.mjs'), /beat-picker|data-beat-picker/);
  assert.doesNotMatch(css, /beat-picker|beat-toggle/);
});

test('the JETSET rebrand is reverted and Dotful reads as a receipt', () => {
  assert.equal(dotful.templateData.player.windowTitle, 'DOTFUL RECEIPT');
  assert.equal(earlyBird.templateData.player.windowTitle, 'FSFM Media Player');
  assert.doesNotMatch(read('src/render/album-player.mjs'), /JETSET RADIO/);
  assert.doesNotMatch(client, /JETSET RADIO/);
  assert.match(read('src/render/album-player.mjs'), /<small>FAKE SPACE FOG MACHINE<\/small>/);
  assert.equal(earlyBird.templateData.player.tracks.every((track) => track.bpm === undefined && track.flashBeats === undefined), true);
  assert.doesNotMatch(skinCss, /the-early-bird/);
  assert.doesNotMatch(flashCss, /the-early-bird/);
});
