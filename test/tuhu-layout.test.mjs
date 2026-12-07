import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAlbumPlayer } from '../src/render/album-player.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const css = read('src/styles/site.css').replace(/\r\n/g, '\n');
const layoutCss = css.slice(css.indexOf('/* ---------- TUHU POSTER LAYOUT'));
const blackCss = css.slice(css.indexOf('/* ---------- TUHU BLACK SKIN'));
const client = read('src/client/tuhu-pass.js');
const playerClient = read('src/client/album-player.js');
const studio = read('studio/index.html');
const page = readJson('content/site/albums/tuhu.json');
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
  assert.match(player, /margin-bottom:\s*56px/);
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
  assert.match(inner, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(inner, /grid-template-rows:\s*320px 312px/);
  assert.doesNotMatch(inner, /grid-template-areas/);
  assert.match(inner, /row-gap:\s*24px/);
  assert.match(inner, /padding:\s*24px 24px 20px/);

  const topRow = ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-top-row`);
  assert.match(topRow, /display:\s*grid/);
  assert.match(topRow, /grid-template-columns:\s*320px minmax\(0,\s*1fr\)/);
  assert.match(topRow, /column-gap:\s*28px/);

  const bottomRow = ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-bottom-row`);
  assert.match(bottomRow, /display:\s*grid/);
  assert.match(bottomRow, /grid-template-columns:\s*minmax\(0,\s*9fr\) minmax\(0,\s*1fr\)/);
  assert.match(bottomRow, /column-gap:\s*24px/);

  const visual = ruleBody(layoutCss, `${scope} .variant-tuhu-player .player-visual`);
  assert.doesNotMatch(visual, /grid-area|grid-column|grid-row/);
  assert.match(visual, /aspect-ratio:\s*1/);
  assert.match(visual, /width:\s*100%/);
  assert.match(visual, /height:\s*100%/);

  const receipt = ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-list`);
  assert.doesNotMatch(receipt, /grid-area|grid-column|grid-row/);
  assert.match(receipt, /display:\s*flex/);
  assert.match(receipt, /gap:\s*0/);
  assert.match(receipt, /height:\s*100%/);
  assert.match(receipt, /align-self:\s*stretch/);
  assert.match(receipt, /padding-bottom:\s*8px/);

  const row = ruleBody(layoutCss, `${scope} .variant-tuhu-player .track-link`);
  assert.match(row, /flex:\s*1 1 30px/);
  assert.match(row, /height:\s*auto/);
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
  assert.doesNotMatch(transportRule, /grid-area|grid-row/);
  assert.match(transportRule, /flex-direction:\s*column/);
  assert.match(transportRule, /align-self:\s*stretch/);
  assert.match(transportRule, /height:\s*100%/);
  assert.match(transportRule, /min-height:\s*0/);
  assert.match(transportRule, /border:\s*0/);
  assert.doesNotMatch(transportRule, /border-top:\s*2px dashed/);
  assert.doesNotMatch(transportRule, /border-bottom:\s*2px dashed/);

  const buttons = ruleBody(layoutCss, `${scope} .variant-tuhu-player .transport-buttons`);
  assert.match(buttons, /flex-direction:\s*column/);
  assert.match(buttons, /justify-content:\s*space-between/);
  assert.match(buttons, /height:\s*100%/);
  const stackedStart = layoutCss.indexOf(`${scope} .variant-tuhu-player .transport-button,`);
  const stackedEnd = layoutCss.indexOf(`${scope} .variant-tuhu-player .transport-glyph`);
  const stacked = layoutCss.slice(stackedStart, stackedEnd);
  assert.match(stacked, /flex:\s*1 1 0/);
  assert.match(stacked, /width:\s*100%/);
  assert.match(stacked, /min-height:\s*44px/);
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
  assert.match(transport, /align-self:\s*stretch/);
  assert.match(transport, /height:\s*100%/);
  assert.match(transport, /padding: 0/);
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

test('the total closes the receipt and the transport sits beside the lyric window', () => {
  const html = renderAlbumPlayer(structuredClone(page));
  const trackListAt = html.indexOf('class="track-list"');
  const totalAt = html.indexOf('class="track-total"');
  const transportAt = html.indexOf('class="player-transport"');
  assert.ok(trackListAt !== -1 && totalAt !== -1 && transportAt !== -1);
  assert.ok(trackListAt < totalAt, 'total stays inside the receipt');
  assert.ok(totalAt < transportAt, 'transport is rendered after the receipt');
  assert.match(html, /class="track-total"[\s\S]*class="player-transport"/);
  assert.match(html, /<span class="track-total-label">Total<\/span>\s*<span class="track-total-value">35:49<\/span>/);
  assert.doesNotMatch(html, /Total ·/);

  /* Tuh'u lays out two explicit rows: cover + receipt on top, lyric window and
     transport as equal halves below. */
  assert.match(html, /class="player-top-row"[\s\S]*class="track-list"[\s\S]*class="player-bottom-row"/);
  const bottomRow = html.slice(html.indexOf('class="player-bottom-row"'));
  assert.ok(bottomRow.indexOf('class="lyrics-screen"') < bottomRow.indexOf('class="player-transport"'));
  assert.doesNotMatch(html, /class="player-main-grid"/);

  const earlyBird = renderAlbumPlayer(structuredClone(readJson('content/site/albums/the-early-bird.json')));
  assert.match(earlyBird, /class="player-transport"[\s\S]*class="track-list"/);
  assert.doesNotMatch(earlyBird, /class="track-total"/);
  assert.doesNotMatch(earlyBird, /class="player-top-row"|class="player-bottom-row"/);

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

test('the lyric window fills the lower row beside a narrow transport strip', () => {
  const lyrics = ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-screen`);
  assert.doesNotMatch(lyrics, /grid-area/);
  assert.match(lyrics, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(lyrics, /grid-template-rows:\s*auto auto minmax\(0,\s*1fr\) auto auto/);
  assert.match(lyrics, /row-gap:\s*10px/);
  assert.match(lyrics, /min-height:\s*0/);
  assert.match(lyrics, /height:\s*100%/);
  assert.match(lyrics, /padding:\s*20px/);
  assert.match(lyrics, /overflow:\s*hidden/);

  const blackLyrics = ruleBody(blackCss, `${scope} .variant-tuhu-player .lyrics-screen`);
  assert.match(blackLyrics, /border: 1px solid var\(--tuhu-hair\)/);
  assert.match(blackLyrics, /background: #000/);
  assert.match(ruleBody(blackCss, `${scope} .variant-tuhu-player .lyrics-screen::before,\n${scope} .variant-tuhu-player .lyrics-screen::after`), /content:\s*none/);
  assert.doesNotMatch(blackCss, /content:\s*"[^"]*(BLACK FIELD|SCRAPBOOK|STAFF PICK)/);
  assert.match(ruleBody(blackCss, `${scope} .variant-tuhu-player .lyrics-line.current`), /font: italic 400 clamp\(18px, 2\.2vw, 28px\)\/1\.12 var\(--fsfm-font-quote\)/);

  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-line.previous`), /grid-column:\s*1/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-line.previous`), /grid-row:\s*2/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-line.current`), /grid-row:\s*3/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-line.next`), /grid-row:\s*4/);
  assert.match(ruleBody(layoutCss, `${scope} .variant-tuhu-player .lyrics-note`), /grid-row:\s*5/);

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

test('the seven authored tracks and the 35:49 receipt match the final album', () => {
  const tracks = page.templateData.player.tracks;
  const expectedTitles = [
    'loved*',
    'ODE TO BAKED',
    'PENDULUM SUMMON!',
    'BLOOD ON MY JEANS',
    'OIGB2K',
    'looking like friends',
    'Intertwined carrots.jpg'
  ];
  const expectedDurations = ['6:19', '5:24', '9:21', '4:50', '3:48', '3:10', '2:57'];
  const expectedColors = [
    ['#ff3b24', '#ff9d8a'],
    ['#ff9d8a', '#fff4cf'],
    ['#2fd15c', '#ff5cc8'],
    ['#ffd400', '#2fd15c'],
    ['#ff5cc8', '#2f7bff'],
    ['#2f7bff', '#4b2fbf'],
    ['#4b2fbf', '#fff4cf']
  ];
  const groovy = 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3';
  const lovedAudio = 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/loved-test.mp3';
  const loved = tracks.find((track) => track.title === 'loved*');
  const blood = tracks.find((track) => track.title === 'BLOOD ON MY JEANS');
  const ode = tracks.find((track) => track.title === 'ODE TO BAKED');
  const beatTracks = tracks.filter((track) => track.title !== 'ODE TO BAKED');
  const others = tracks.filter((track) => track.title !== 'loved*');

  assert.equal(tracks.length, 7);
  assert.deepEqual(tracks.map((track) => track.title), expectedTitles);
  assert.deepEqual(tracks.map((track) => track.duration), expectedDurations);
  assert.ok(tracks.every((track) => !/\[(writing|mastering|recording|✓)/.test(track.title)));
  assert.ok(others.every((track) => track.audioUrl === groovy));
  assert.equal(loved.audioUrl, lovedAudio);
  assert.equal(loved.bpm, 122.486);
  assert.equal(blood.bpm, 165);
  assert.ok(beatTracks.filter((track) => !['loved*', 'BLOOD ON MY JEANS'].includes(track.title)).every((track) => track.bpm === 82));
  assert.equal(ode.bpm, undefined);
  assert.equal(ode.flashBeats, undefined);
  assert.equal(ode.modulations, undefined);
  assert.ok(beatTracks.every((track) => JSON.stringify(track.flashBeats) === '["1","3"]'));
  assert.ok(tracks.every((track) => track.instrumental === true));
  assert.ok(beatTracks.every((track) => Array.isArray(track.modulations)));
  assert.deepEqual(loved.modulations, [{ at: '00:20', bpm: 122.486 }]);
  assert.ok(beatTracks.filter((track) => track.title !== 'loved*').every((track) => track.modulations.length === 0));
  assert.deepEqual(tracks.map((track) => [track.color1, track.color2]), expectedColors);
  assert.equal(page.templateData.spotify.embedUrl, '');
  assert.equal(page.publishing.navigationLabel, "Tuh'u");
  assert.equal(page.sections.find((section) => section.type === 'link-button').content.label, "tuh'u");

  const html = renderAlbumPlayer(structuredClone(page));
  assert.match(html, /data-track-total="35:49"/);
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
