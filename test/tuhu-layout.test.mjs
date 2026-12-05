import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAlbumPlayer } from '../src/render/album-player.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const css = read('src/styles/v13.css').replace(/\r\n/g, '\n');
const layoutCss = css.slice(css.indexOf('/* ---------- TUHU POSTER LAYOUT'));
const blackCss = css.slice(css.indexOf('/* ---------- TUHU BLACK SKIN'));
const client = read('src/client/tuhu-pass.js');
const playerClient = read('src/client/album-player.js');
const studio = read('studio/index.html');
const page = readJson('content/v13/albums/tuhu.json');
const scope = 'body[data-chrome-paint="tuhu-block"][data-page-slug="tuhu"]';

function ruleBody(source, selector) {
  const marker = `${selector} {`;
  const at = source.indexOf(marker);
  assert.notEqual(at, -1, `missing rule: ${selector}`);
  const open = source.indexOf('{', at);
  const close = source.indexOf('}', open);
  assert.notEqual(close, -1, `unterminated rule: ${selector}`);
  return source.slice(open + 1, close);
}

test('the poster layout stays a Tuhu-only two-column rail and stage', () => {
  const shell = ruleBody(layoutCss, `${scope} .site-shell`);
  assert.match(shell, /grid-template-columns:\s*minmax\(0,\s*640px\)\s+minmax\(160px,\s*1fr\)/);
  assert.match(shell, /grid-template-rows:\s*120px 2px 172px 46px auto auto auto/);
  assert.match(shell, /column-gap:\s*24px/);
  assert.match(shell, /row-gap:\s*20px/);
  assert.match(shell, /padding:\s*74\.4px 0 32px/);

  assert.match(ruleBody(layoutCss, `${scope} .page-main,\n${scope} .page-content`), /display:\s*contents/);
  assert.match(ruleBody(layoutCss, `${scope} .brand-link`), /white-space:\s*nowrap/);
  assert.match(ruleBody(layoutCss, `${scope} .brand-link`), /text-transform:\s*uppercase/);
  assert.match(ruleBody(layoutCss, `${scope} .brand-link`), /font-family:\s*var\(--fsfm-font-heading\)/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="album-header"] .album-hero h1`), /line-height:\s*1\.06/);

  const hero = ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="album-header"]`);
  const quote = ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="quote"]`);
  const divider = ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="divider"]`);
  const spotify = ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="spotify-embed"]`);
  const deal = ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="link-button"]`);
  const footer = ruleBody(layoutCss, `${scope} .global-footer`);
  const player = ruleBody(layoutCss, `${scope} .variant-tuhu-player[data-component="album-player"]`);

  for (const railBlock of [quote, divider, spotify, deal, footer]) assert.match(railBlock, /grid-column:\s*2/);
  assert.match(hero, /grid-column:\s*1/);
  assert.match(hero, /grid-row:\s*1 \/ span 5/);
  assert.match(quote, /grid-row:\s*1/);
  assert.match(divider, /grid-row:\s*2/);
  assert.match(spotify, /grid-row:\s*3/);
  assert.match(deal, /grid-row:\s*4/);
  assert.match(footer, /grid-row:\s*5/);
  assert.match(player, /grid-column:\s*1 \/ -1/);
  assert.match(player, /grid-row:\s*6/);

  for (const block of [quote, spotify, deal]) assert.match(block, /width:\s*100%/);
  assert.match(quote, /height:\s*120px/);
  assert.match(quote, /padding-top:\s*0/);
  assert.match(divider, /height:\s*2px/);
  assert.match(divider, /margin:\s*0/);
  assert.match(spotify, /height:\s*150px/);
  assert.match(spotify, /padding-top:\s*0/);
  assert.match(deal, /height:\s*46px/);
  assert.match(deal, /padding-top:\s*2px/);
  assert.match(player, /margin-top:\s*11px/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-ad .component-button.button-text`), /height:\s*44px/);
  assert.ok(layoutCss.includes('@media (max-width: 820px)'));
});

test('the Pages control and copyright share the small receipt voice and edge', () => {
  const sharedFont = ruleBody(layoutCss, `${scope} .site-menu > summary,\n${scope} .global-footer`);
  assert.match(sharedFont, /font:\s*800 9px\/1 var\(--fsfm-font-utility\)/);
  assert.match(sharedFont, /letter-spacing:\s*\.1em/);
  assert.match(sharedFont, /text-transform:\s*uppercase/);
  assert.match(ruleBody(layoutCss, `${scope} .site-menu`), /margin-right:\s*20px/);
  assert.match(ruleBody(layoutCss, `${scope} .global-footer`), /align-items:\s*flex-end/);
  assert.match(ruleBody(layoutCss, `${scope} .global-footer`), /text-align:\s*right/);
});

test('the Pages menu interior speaks in the mono body voice', () => {
  const menuFont = ruleBody(layoutCss, `${scope} .site-menu-panel,\n${scope} .site-menu-panel a,\n${scope} .site-menu-panel a small,\n${scope} .site-menu-empty`);
  assert.match(menuFont, /font-family:\s*var\(--fsfm-font-utility\)/);
});

test('a full square cover and an equal-height receipt share the top row', () => {
  const inner = ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-inner`);
  assert.match(inner, /grid-template-columns:\s*320px minmax\(0,\s*1fr\)/);
  assert.match(inner, /grid-template-rows:\s*320px 312px/);
  assert.match(inner, /column-gap:\s*28px/);
  assert.match(inner, /row-gap:\s*24px/);
  assert.match(inner, /padding:\s*24px 24px 20px/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-main-grid`), /display:\s*contents/);

  const visual = ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-visual`);
  assert.match(visual, /grid-column:\s*1/);
  assert.match(visual, /grid-row:\s*1/);
  assert.match(visual, /aspect-ratio:\s*1/);
  assert.match(visual, /width:\s*100%/);
  assert.match(visual, /height:\s*100%/);

  const receipt = ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-list`);
  assert.match(receipt, /grid-column:\s*2/);
  assert.match(receipt, /grid-row:\s*1/);
  assert.match(receipt, /display:\s*flex/);
  assert.match(receipt, /height:\s*100%/);
  assert.match(receipt, /align-self:\s*stretch/);

  const row = ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-link`);
  assert.match(row, /flex:\s*0 0 30px/);
  assert.match(row, /grid-template-columns:\s*22px minmax\(0,\s*1fr\) 48px/);
  assert.match(row, /border-bottom:\s*2px dashed var\(--tuhu-blue\)/);
  assert.match(row, /transition:\s*color \.12s linear, background-color \.12s linear, border-color \.12s linear, box-shadow \.12s linear/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-link:last-of-type`), /border-bottom:\s*2px dashed var\(--tuhu-blue\)/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-duration`), /justify-self:\s*end/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-duration`), /font-variant-numeric:\s*tabular-nums/);
  /* Two extra spaces after # nudge ITEM ~12px right in total; the long run
     still puts TIME flush with the right edge of the receipt column. */
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-list::before`), /content:\s*"#\s{4}ITEM\s{70,}TIME"/);

  const total = ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-total`);
  assert.doesNotMatch(layoutCss, /content:\s*"Total ·/);
  assert.match(total, /display:\s*grid/);
  assert.match(total, /grid-template-columns:\s*22px minmax\(0,\s*1fr\) 48px/);
  assert.match(total, /margin-top:\s*auto/);
  assert.match(total, /border-top:\s*2px dashed var\(--tuhu-blue\)/);
  assert.match(total, /box-sizing:\s*border-box/);
  assert.match(total, /max-width:\s*100%/);
  assert.match(total, /white-space:\s*nowrap/);
  assert.doesNotMatch(total, /background-image|background-size|var\(--tuhu-progress/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-total-label`), /grid-column:\s*1/);
  const totalValue = ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-total-value`);
  assert.match(totalValue, /grid-column:\s*3/);
  assert.match(totalValue, /justify-self:\s*end/);
  assert.match(totalValue, /text-align:\s*right/);

  const transportRule = ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-transport`);
  assert.match(transportRule, /align-self:\s*center/);
  assert.match(transportRule, /min-height:\s*64px/);
  assert.match(transportRule, /border:\s*0/);
  assert.doesNotMatch(transportRule, /border-top:\s*2px dashed/);
  assert.doesNotMatch(transportRule, /border-bottom:\s*2px dashed/);
});

test('the black skin keeps the geometry but finishes the receipt in bone on black', () => {
  const windowRule = ruleBody(blackCss, `${scope} .variant-tuhu-player .player-window`);
  assert.match(windowRule, /border: 1px solid var\(--tuhu-hair\)/);
  assert.match(windowRule, /border-top: 1px solid var\(--tuhu-c1\)/);
  assert.match(windowRule, /background: #000/);
  assert.match(windowRule, /box-shadow: none/);

  const row = ruleBody(blackCss, `${scope} .variant-tuhu-player .track-link`);
  assert.match(row, /border-bottom: 1px solid var\(--tuhu-hair\)/);
  assert.match(row, /color: var\(--tuhu-bone\)/);

  const total = ruleBody(blackCss, `${scope} .variant-tuhu-player .track-total`);
  assert.match(total, /border-top: 1px solid var\(--tuhu-hair-strong\)/);
  assert.match(total, /color: var\(--tuhu-bone\)/);

  const transport = ruleBody(blackCss, `${scope} .variant-tuhu-player .player-transport`);
  assert.match(transport, /border: 0/);
  assert.match(transport, /background: transparent/);
  assert.match(transport, /box-shadow: none/);
  assert.match(transport, /padding: 10px/);
});

test('the receipt total sums the authored durations instead of counting tracks', () => {
  assert.equal(page.templateData.player.windowTitle, 'FSFM.FM');

  const draft = structuredClone(page);
  draft.templateData.player.tracks = [
    { id: 'a', title: 'A', audioUrl: 'https://example.com/a.mp3', duration: '0:59' },
    { id: 'b', title: 'B', audioUrl: 'https://example.com/b.mp3', duration: '1:01' },
    { id: 'c', title: 'C', audioUrl: 'https://example.com/c.mp3', duration: '2:03' }
  ];
  const html = renderAlbumPlayer(draft);
  assert.match(html, /data-track-total="4:03"/);
  assert.doesNotMatch(html, /data-track-total="3"/);
});

test('the transport sits in the receipt just above a dotless right-aligned total', () => {
  const html = renderAlbumPlayer(structuredClone(page));
  assert.match(html, /class="track-list"[\s\S]*class="player-transport"[\s\S]*class="track-total"/);
  assert.match(html, /<span class="track-total-label">Total<\/span>\s*<span class="track-total-value">26:37<\/span>/);
  assert.doesNotMatch(html, /Total ·/);
  assert.equal(html.indexOf('class="player-transport"') < html.indexOf('class="track-total"'), true);

  const earlyBird = renderAlbumPlayer(structuredClone(readJson('content/v13/albums/the-early-bird.json')));
  assert.match(earlyBird, /class="player-transport"[\s\S]*class="track-list"/);
  assert.doesNotMatch(earlyBird, /class="track-total"/);

  assert.match(playerClient, /receiptExtras[\s\S]*?child\.className !== 'track-link'/);
  assert.match(playerClient, /replaceChildren\(\.\.\.buttons, \.\.\.receiptExtras\)/);
  assert.doesNotMatch(playerClient, /trackList\.replaceChildren\(\);/);
});

test('the Spotify and link rail sections have a real divider in their gap', () => {
  const spotify = ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="spotify-embed"]`);
  assert.match(spotify, /position:\s*relative/);
  const divider = ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="spotify-embed"]::after`);
  assert.match(divider, /content:\s*""/);
  assert.match(divider, /position:\s*absolute/);
  /* The card sits 150px into the row and the link button starts 194px in.
     A 2px rule at -23px leaves 21px on each side. */
  assert.match(divider, /bottom:\s*-23px/);
  assert.match(divider, /box-sizing:\s*border-box/);
  assert.match(divider, /height:\s*2px/);
  assert.match(divider, /background-color:\s*var\(--tuhu-blue\)/);
  assert.doesNotMatch(divider, /border-top/);
  assert.doesNotMatch(layoutCss, /link-button"\]\s*::before/);

  const spotifyContainment = layoutCss.slice(layoutCss.indexOf(`${scope} .variant-tuhu-ad[data-component="spotify-embed"] .player-listen,`), layoutCss.indexOf(`${scope} .variant-tuhu-ad[data-component="divider"] .content-divider`));
  assert.match(spotifyContainment, /box-sizing:\s*border-box/);
  assert.match(spotifyContainment, /max-width:\s*100%/);
  assert.match(spotifyContainment, /overflow:\s*hidden/);
  const spotifyFrame = ruleBody(layoutCss, `${scope} .variant-tuhu-ad[data-component="spotify-embed"] .fsfm-spotify-frame iframe`);
  assert.match(spotifyFrame, /min-height:\s*0/);
  assert.match(spotifyFrame, /max-height:\s*104px/);
});

test('the lower lyrics screen is full width in the black print voice', () => {
  const lyrics = ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-screen`);
  assert.match(lyrics, /grid-column:\s*1 \/ -1/);
  assert.match(lyrics, /grid-row:\s*2/);
  assert.match(lyrics, /grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(0,\s*2fr\) minmax\(0,\s*1fr\)/);
  assert.match(lyrics, /row-gap:\s*14px/);
  assert.match(lyrics, /min-height:\s*224px/);
  assert.match(lyrics, /padding:\s*24px 34px/);

  const blackLyrics = ruleBody(blackCss, `${scope} .variant-tuhu-player .lyrics-screen`);
  assert.match(blackLyrics, /border: 1px solid var\(--tuhu-hair\)/);
  assert.match(blackLyrics, /background: #000/);
  assert.match(ruleBody(blackCss, `${scope} .variant-tuhu-player .lyrics-screen::before,\n${scope} .variant-tuhu-player .lyrics-screen::after`), /content:\s*none/);
  assert.doesNotMatch(blackCss, /content:\s*"[^"]*(BLACK FIELD|SCRAPBOOK|STAFF PICK)/);
  assert.match(ruleBody(blackCss, `${scope} .variant-tuhu-player .lyrics-line.current`), /font: italic 400 clamp\(24px, 3\.2vw, 40px\)\/1\.1 var\(--fsfm-font-quote\)/);

  const deadControls = ruleBody(layoutCss, `${scope} .variant-tuhu-player .timeline,\n${scope} .variant-tuhu-player .player-status`);
  assert.match(deadControls, /display:\s*none\s*!important/);

  const glyph = ruleBody(layoutCss, `${scope} .variant-tuhu-player .transport-glyph`);
  assert.match(glyph, /display:\s*inline-flex/);
  assert.match(glyph, /align-items:\s*center/);
  assert.match(glyph, /justify-content:\s*center/);
  const bar = ruleBody(layoutCss, `${scope} .variant-tuhu-player .transport-bar`);
  assert.match(bar, /width:\s*2px/);
  assert.match(bar, /height:\s*13px/);
  assert.match(bar, /background:\s*currentColor/);
  const arrow = ruleBody(layoutCss, `${scope} .variant-tuhu-player .transport-arrow`);
  assert.match(arrow, /width:\s*0/);
  assert.match(arrow, /height:\s*0/);
  assert.match(arrow, /font-size:\s*0/);
  assert.match(arrow, /border-top:\s*6px solid transparent/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .transport-prev .transport-arrow`), /border-right:\s*9px solid currentColor/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .transport-next .transport-arrow`), /border-left:\s*9px solid currentColor/);
  assert.doesNotMatch(layoutCss, /beats 1|beat-picker|data-beat-picker/);
});

test('the bottom strip is a duration fill and the receipt notch is instrumental-only', () => {
  assert.match(ruleBody(blackCss, `${scope} .variant-tuhu-player .player-inner`), /--tuhu-duration-fill:\s*var\(--tuhu-c1\)/);

  const baseStrip = ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-inner::after`);
  assert.match(baseStrip, /height:\s*8px/);
  assert.match(baseStrip, /margin:\s*24px -24px -20px/);

  const marker = `${scope} .variant-tuhu-player .player-inner::after {`;
  const stripStart = layoutCss.lastIndexOf(marker);
  assert.notEqual(stripStart, -1);
  const stripFill = layoutCss.slice(stripStart);
  assert.match(stripFill, /background:\s*linear-gradient\(90deg, var\(--tuhu-c1\) 0 var\(--tuhu-duration-progress, 0%\), transparent var\(--tuhu-duration-progress, 0%\) 100%\)/);
  assert.doesNotMatch(stripFill, /pointer-events|cursor:\s*pointer/);

  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-note:not(.instrumental)`), /display:\s*none/);
  assert.doesNotMatch(ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-note.instrumental`), /display:\s*none/);
});

test('the appended Tuhu CSS avoids the retired literal palette colors', () => {
  for (const color of ['#17130f', '#020104', '#0b060a', 'a78bfa', 'ff7a00', 'e5007d']) {
    assert.ok(!layoutCss.includes(color), `appended layout CSS still contains ${color}`);
  }
});

test('NOW PLAYING sits opposite the cover title block', () => {
  const html = renderAlbumPlayer(structuredClone(page));
  const top = html.slice(html.indexOf('class="player-visual-top"'), html.indexOf('class="player-visual-bottom"'));
  const bottom = html.slice(html.indexOf('class="player-visual-bottom"'), html.indexOf('class="lyrics-screen"'));
  assert.doesNotMatch(top, /NOW PLAYING/);
  assert.match(bottom, /class="player-visual-caption"[\s\S]*id="currentTrackTitle"[\s\S]*class="player-screen-label player-now-playing">NOW PLAYING/);

  const bottomCss = ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-visual-bottom`);
  assert.match(bottomCss, /display:\s*flex/);
  assert.match(bottomCss, /align-items:\s*flex-end/);
  assert.match(bottomCss, /justify-content:\s*space-between/);
});

test('the five authored tracks and the 26:37 receipt match the final album', () => {
  const tracks = page.templateData.player.tracks;
  const expectedTitles = [
    'loved*',
    'PENDULUM SUMMON!',
    'BLOOD ON MY JEANS',
    'looking like friends',
    'Intertwined carrots.jpg'
  ];
  const expectedDurations = ['6:19', '9:21', '4:50', '3:10', '2:57'];
  const expectedColors = [
    ['#ff3b24', '#ff9d8a'],
    ['#2fd15c', '#ff5cc8'],
    ['#ffd400', '#2fd15c'],
    ['#2f7bff', '#4b2fbf'],
    ['#4b2fbf', '#fff4cf']
  ];
  const groovy = 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3';
  const lovedAudio = 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/loved-test.mp3';
  const loved = tracks.find((track) => track.title === 'loved*');
  const blood = tracks.find((track) => track.title === 'BLOOD ON MY JEANS');
  const others = tracks.filter((track) => track.title !== 'loved*');

  assert.equal(tracks.length, 5);
  assert.deepEqual(tracks.map((track) => track.title), expectedTitles);
  assert.deepEqual(tracks.map((track) => track.duration), expectedDurations);
  assert.ok(tracks.every((track) => !/\[(writing|mastering|recording|✓)/.test(track.title)));
  assert.ok(others.every((track) => track.audioUrl === groovy));
  assert.equal(loved.audioUrl, lovedAudio);
  assert.equal(loved.bpm, 122.486);
  assert.equal(blood.bpm, 165);
  assert.ok(others.filter((track) => track.title !== 'BLOOD ON MY JEANS').every((track) => track.bpm === 82));
  assert.ok(tracks.every((track) => JSON.stringify(track.flashBeats) === '["1","3"]'));
  assert.ok(tracks.every((track) => track.instrumental === true));
  assert.ok(tracks.every((track) => Array.isArray(track.modulations)));
  assert.deepEqual(loved.modulations, [{ at: '00:20', bpm: 122.486 }]);
  assert.ok(others.every((track) => track.modulations.length === 0));
  assert.deepEqual(tracks.map((track) => [track.color1, track.color2]), expectedColors);
  assert.equal(page.templateData.spotify.embedUrl, '');
  assert.equal(page.publishing.navigationLabel, "Tuh'u");
  assert.equal(page.sections.find((section) => section.type === 'link-button').content.label, "tuh'u");

  const html = renderAlbumPlayer(structuredClone(page));
  assert.match(html, /data-track-total="26:37"/);
  assert.match(html, /class="transport-glyph(?: transport-prev| transport-next)?"/);
  assert.match(html, /class="transport-bar"/);
  assert.doesNotMatch(html, /\|◀|▶\|/);
  assert.doesNotMatch(html, /beats 1|beat-picker/);
});

test('Studio exposes the palette, tempo change and electric-superposition switches', () => {
  assert.ok(studio.includes(`data-path="'+path+'.color1"`));
  assert.ok(studio.includes(`data-path="'+path+'.color2"`));
  assert.ok(studio.includes(`data-path="'+modPath+'.at"`));
  assert.ok(studio.includes(`data-path="'+modPath+'.bpm"`));
  assert.ok(studio.includes(`data-add-array="'+path+'.modulations"`));
  assert.ok(studio.includes(`data-remove-array="'+path+'.modulations"`));
  assert.ok(studio.includes(`data-path="'+path+'.audioUrl"`), 'Studio audio URL control');
  assert.ok(studio.includes(`data-path="'+fxPath+'.'+key+'"`));
  assert.match(studio, /class="player-track-audio"/);
  assert.match(studio, /class="player-track-colors"/);
  assert.match(studio, /class="player-track-mod"/);
  assert.match(studio, /class="player-fx-grid"/);
  for (const label of ['Stars', 'Galaxy field', 'Background rectangles', 'Corner lights', 'Page impulse', 'Cursor sun', 'Metronome']) {
    assert.ok(studio.includes(label), `missing Studio effect switch: ${label}`);
  }
});

test('the Tuhu client no longer paints a receipt progress line', () => {
  assert.doesNotMatch(client, /--tuhu-progress/);
  assert.doesNotMatch(client, /updateReceiptProgress/);
  assert.doesNotMatch(client, /querySelector\('\.variant-tuhu-player \.player-window'\)/);
  assert.doesNotMatch(client, /albumAudio\.(load|pause)\(/);
});
