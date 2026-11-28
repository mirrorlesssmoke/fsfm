import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAlbumPlayer } from '../src/render/album-player.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const css = read('src/styles/v13.css');
const layoutCss = css.slice(css.indexOf('/* ---------- DOTFUL POSTER LAYOUT')).replace(/\r\n/g, '\n');
const client = read('src/client/dotful-pass.js');
const playerClient = read('src/client/album-player.js');
const page = readJson('content/v13/albums/dotful.json');
const scope = 'body[data-chrome-paint="dotful-block"][data-page-slug="dotful"]';

function ruleBody(selector) {
  const marker = `${selector} {`;
  const at = layoutCss.indexOf(marker);
  assert.notEqual(at, -1, `missing rule: ${selector}`);
  const open = layoutCss.indexOf('{', at);
  const close = layoutCss.indexOf('}', open);
  assert.notEqual(close, -1, `unterminated rule: ${selector}`);
  return layoutCss.slice(open + 1, close);
}

test('the poster layout stays a Dotful-only two-column rail and stage', () => {
  const shell = ruleBody(`${scope} .site-shell`);
  assert.match(shell, /grid-template-columns:\s*minmax\(0,\s*\d+px\)\s+minmax\(\d+px,\s*1fr\)/);
  assert.match(shell, /grid-template-rows:\s*120px 2px 172px 46px auto auto auto/);
  assert.match(shell, /column-gap:\s*\d+px/);
  assert.match(shell, /row-gap:\s*20px/);
  assert.match(shell, /padding:\s*74\.4px 0 32px/);

  assert.match(ruleBody(`${scope} .page-main,\n${scope} .page-content`), /display:\s*contents/);
  assert.match(ruleBody(`${scope} .brand-link`), /white-space:\s*nowrap/);
  assert.match(ruleBody(`${scope} .brand-link`), /text-transform:\s*uppercase/);
  assert.match(ruleBody(`${scope} .brand-link`), /font-family:\s*var\(--fsfm-font-heading\)/);
  assert.match(ruleBody(`${scope} .variant-dotful-ad[data-component="album-header"] .album-hero h1`), /line-height:\s*1\.06/);

  const hero = ruleBody(`${scope} .variant-dotful-ad[data-component="album-header"]`);
  const quote = ruleBody(`${scope} .variant-dotful-ad[data-component="quote"]`);
  const divider = ruleBody(`${scope} .variant-dotful-ad[data-component="divider"]`);
  const spotify = ruleBody(`${scope} .variant-dotful-ad[data-component="spotify-embed"]`);
  const deal = ruleBody(`${scope} .variant-dotful-ad[data-component="link-button"]`);
  const footer = ruleBody(`${scope} .global-footer`);
  const player = ruleBody(`${scope} .variant-dotful-player[data-component="album-player"]`);

  for (const railBlock of [quote, divider, spotify, deal, footer]) assert.match(railBlock, /grid-column:\s*2/);
  assert.match(hero, /grid-column:\s*1/);
  assert.match(quote, /grid-row:\s*1/);
  assert.match(divider, /grid-row:\s*2/);
  assert.match(spotify, /grid-row:\s*3/);
  assert.match(deal, /grid-row:\s*4/);
  assert.match(footer, /grid-row:\s*5/);
  assert.match(player, /grid-column:\s*1\s*\/\s*-1/);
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
  assert.match(ruleBody(`${scope} .variant-dotful-ad .component-button.button-text`), /height:\s*44px/);
  assert.ok(layoutCss.includes('@media (max-width: 820px)'));
});

test('the Pages control and copyright share the small receipt voice and edge', () => {
  const sharedFont = ruleBody(`${scope} .site-menu > summary,\n${scope} .global-footer`);
  assert.match(sharedFont, /font:\s*800 9px\/1 var\(--fsfm-font-utility\)/);
  assert.match(sharedFont, /letter-spacing:\s*\.1em/);
  assert.match(sharedFont, /text-transform:\s*uppercase/);
  assert.match(ruleBody(`${scope} .site-menu`), /margin-right:\s*20px/);
  assert.match(ruleBody(`${scope} .global-footer`), /align-items:\s*flex-end/);
  assert.match(ruleBody(`${scope} .global-footer`), /text-align:\s*right/);
});

test('the Pages menu interior speaks in the mono body voice', () => {
  const menuFont = ruleBody(`${scope} .site-menu-panel,\n${scope} .site-menu-panel a,\n${scope} .site-menu-panel a small,\n${scope} .site-menu-empty`);
  assert.match(menuFont, /font-family:\s*var\(--fsfm-font-utility\)/);
});

test('the wallpaper toggle star is nudged into the optical centre of its square', () => {
  const glyph = ruleBody(`${scope} .dotful-wallpaper-toggle span`);
  assert.match(glyph, /display:\s*block/);
  assert.match(glyph, /width:\s*1em/);
  assert.match(glyph, /height:\s*1em/);
  assert.match(glyph, /line-height:\s*1/);
  assert.match(glyph, /text-align:\s*center/);
  assert.match(glyph, /text-indent:\s*0/);
  assert.match(glyph, /transform:\s*translate\(\.5px,\s*\.5px\)/);

  const apple = ruleBody(`${scope} .header-sound-orb .header-sound-icon`);
  assert.match(apple, /font-size:\s*12px/);
  assert.match(apple, /transform:\s*translate\(-\.5px,\s*\.5px\)/);
});

test('the receipt player is opaque and each skin is finished day or night', () => {
  const windowRule = ruleBody(`${scope} .variant-dotful-player .player-window`);
  assert.doesNotMatch(windowRule, /--dotful-progress/);
  assert.match(windowRule, /border:\s*0/);
  assert.match(windowRule, /box-shadow:\s*none/);

  const flatSkin = ruleBody(`${scope}[data-dotful-time] .variant-dotful-player .player-window`);
  assert.match(flatSkin, /background-color:\s*var\(--dotful-panel\)/);
  assert.match(flatSkin, /background-image:\s*none/);
  assert.match(flatSkin, /box-shadow:\s*none/);
  assert.doesNotMatch(flatSkin, /background-color:\s*var\(--dotful-cream\)/);
  assert.match(ruleBody(`${scope}[data-dotful-time] .variant-dotful-player .player-window::before`), /background:\s*transparent/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .player-window`), /border-top:\s*3px solid var\(--dotful-blue\)/);
});

test('a full square cover and an equal-height receipt share the top row', () => {
  const inner = ruleBody(`${scope} .variant-dotful-player .player-inner`);
  assert.match(inner, /grid-template-columns:\s*320px minmax\(0,\s*1fr\)/);
  assert.match(inner, /grid-template-rows:\s*320px 312px/);
  assert.match(inner, /column-gap:\s*28px/);
  assert.match(inner, /row-gap:\s*24px/);
  assert.match(inner, /padding:\s*24px 24px 20px/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .player-main-grid`), /display:\s*contents/);

  const visual = ruleBody(`${scope} .variant-dotful-player .player-visual`);
  assert.match(visual, /grid-column:\s*1/);
  assert.match(visual, /grid-row:\s*1/);
  assert.match(visual, /aspect-ratio:\s*1/);
  assert.match(visual, /width:\s*100%/);
  assert.match(visual, /height:\s*100%/);

  const receipt = ruleBody(`${scope} .variant-dotful-player .track-list`);
  assert.match(receipt, /grid-column:\s*2/);
  assert.match(receipt, /grid-row:\s*1/);
  assert.match(receipt, /display:\s*flex/);
  assert.match(receipt, /height:\s*100%/);
  assert.match(receipt, /align-self:\s*stretch/);

  const row = ruleBody(`${scope} .variant-dotful-player .track-link`);
  assert.match(row, /flex:\s*0 0 30px/);
  assert.match(row, /grid-template-columns:\s*22px minmax\(0,\s*1fr\) 48px/);
  assert.match(row, /border-bottom:\s*2px dashed var\(--dotful-blue\)/);
  assert.match(row, /transition:\s*color \.12s linear, background-color \.12s linear, border-color \.12s linear, box-shadow \.12s linear/);
  const skinStart = layoutCss.indexOf(`${scope} :is(`);
  const skinSelectors = layoutCss.slice(skinStart, layoutCss.indexOf(') {', skinStart));
  assert.doesNotMatch(skinSelectors, /\.variant-dotful-player \.track-link/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .track-link:last-of-type`), /border-bottom:\s*2px dashed var\(--dotful-blue\)/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .track-duration`), /justify-self:\s*end/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .track-duration`), /font-variant-numeric:\s*tabular-nums/);
  /* Two extra spaces after # nudge ITEM ~12px right in total; the long run
     still puts TIME flush with the right edge of the 524px receipt column. */
  assert.match(ruleBody(`${scope} .variant-dotful-player .track-list::before`), /content:\s*"#\s{4}ITEM\s{70,}TIME"/);

  const total = ruleBody(`${scope} .variant-dotful-player .track-total`);
  assert.doesNotMatch(layoutCss, /content:\s*"Total ·/);
  assert.match(total, /display:\s*grid/);
  assert.match(total, /grid-template-columns:\s*22px minmax\(0,\s*1fr\) 48px/);
  assert.match(total, /margin-top:\s*auto/);
  assert.match(total, /border-top:\s*2px dashed var\(--dotful-blue\)/);
  assert.match(total, /box-sizing:\s*border-box/);
  assert.match(total, /max-width:\s*100%/);
  assert.match(total, /white-space:\s*nowrap/);
  assert.doesNotMatch(total, /background-image|background-size|var\(--dotful-progress/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .track-total-label`), /grid-column:\s*1/);
  const totalValue = ruleBody(`${scope} .variant-dotful-player .track-total-value`);
  assert.match(totalValue, /grid-column:\s*3/);
  assert.match(totalValue, /justify-self:\s*end/);
  assert.match(totalValue, /text-align:\s*right/);

  const transportRule = ruleBody(`${scope} .variant-dotful-player .player-transport`);
  assert.match(transportRule, /align-self:\s*center/);
  assert.match(transportRule, /border:\s*0/);
  assert.doesNotMatch(transportRule, /border-top:\s*2px dashed/);
  assert.doesNotMatch(transportRule, /border-bottom:\s*2px dashed/);

  /* The day/night skin plate and halo are overridden in a late,
     equally-specific appended rule so the playback strip is seamless. */
  const seamless = ruleBody(`${scope}[data-dotful-time] .variant-dotful-player .player-transport`);
  assert.match(seamless, /border:\s*0/);
  assert.match(seamless, /background:\s*transparent/);
  assert.match(seamless, /box-shadow:\s*none/);
  const seamlessLayers = ruleBody(`${scope}[data-dotful-time] .variant-dotful-player .player-transport::before,\n${scope}[data-dotful-time] .variant-dotful-player .player-transport::after`);
  assert.match(seamlessLayers, /content:\s*none/);
  assert.match(seamlessLayers, /background:\s*none/);
  assert.match(seamlessLayers, /box-shadow:\s*none/);

  /* A tight flat plate replaces the halo: 10px bezel around the buttons,
     yellow by day and red by night, with no radius or glow. */
  const plateStart = layoutCss.lastIndexOf(`${scope}[data-dotful-time] .variant-dotful-player .player-transport {`);
  const plate = layoutCss.slice(plateStart);
  assert.match(plate, /align-self:\s*center/);
  assert.match(plate, /justify-self:\s*center/);
  assert.match(plate, /width:\s*max-content/);
  assert.match(plate, /padding:\s*10px/);
  assert.match(ruleBody(`${scope}[data-dotful-time] .variant-dotful-player .transport-row`), /width:\s*auto/);
  assert.match(ruleBody(`${scope}[data-dotful-time="day"] .variant-dotful-player .player-transport`), /background:\s*var\(--dotful-yellow\)/);
  assert.match(ruleBody(`${scope}[data-dotful-time="night"] .variant-dotful-player .player-transport`), /background:\s*var\(--dotful-red\)/);
});

test('the receipt title, duration column and row timing match the real tracks', () => {
  assert.equal(page.templateData.player.windowTitle, 'DOTFUL RECEIPT');
  const tracks = page.templateData.player.tracks;
  assert.ok(tracks.filter((track, index) => index !== 3).every((track) => track.duration === '2:43'));
  assert.equal(tracks[3].duration, '4:40');

  const html = renderAlbumPlayer(structuredClone(page));
  assert.match(html, /DOTFUL RECEIPT/);
  assert.match(html, /"duration":"2:43"/);
  assert.match(html, /"duration":"4:40"/);
  assert.match(playerClient, /className = 'track-duration'/);
  assert.match(playerClient, /duration\.textContent = track\.duration \|\| '--:--'/);
  assert.match(playerClient, /loadedmetadata[\s\S]*?updateDurationCell\(\)/);
});

test('the receipt total sums authored durations instead of counting tracks', () => {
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
  assert.match(html, /<span class="track-total-label">Total<\/span>\s*<span class="track-total-value">15:32<\/span>/);
  assert.doesNotMatch(html, /Total ·/);
  assert.equal(html.indexOf('class="player-transport"') < html.indexOf('class="track-total"'), true);

  const earlyBird = renderAlbumPlayer(structuredClone(readJson('content/v13/albums/the-early-bird.json')));
  assert.match(earlyBird, /class="player-transport"[\s\S]*class="track-list"/);
  assert.doesNotMatch(earlyBird, /class="track-total"/);

  assert.match(playerClient, /receiptExtras[\s\S]*?child\.className !== 'track-link'/);
  assert.match(playerClient, /replaceChildren\(\.\.\.buttons, \.\.\.receiptExtras\)/);
  assert.doesNotMatch(playerClient, /trackList\.replaceChildren\(\);/);
});

test('the Spotify and deals rail sections have a real divider in their gap', () => {
  const spotify = ruleBody(`${scope} .variant-dotful-ad[data-component="spotify-embed"]`);
  assert.match(spotify, /position:\s*relative/);
  const divider = ruleBody(`${scope} .variant-dotful-ad[data-component="spotify-embed"]::after`);
  assert.match(divider, /content:\s*""/);
  assert.match(divider, /position:\s*absolute/);
  /* The card sits 150px into the row and the deal button starts 194px in.
     A 2px rule at -23px leaves 21px on each side. */
  assert.match(divider, /bottom:\s*-23px/);
  assert.match(divider, /box-sizing:\s*border-box/);
  assert.match(divider, /height:\s*2px/);
  assert.match(divider, /background-color:\s*var\(--dotful-blue\)/);
  assert.doesNotMatch(divider, /border-top/);
  assert.match(ruleBody(`${scope}[data-dotful-time="night"] .variant-dotful-ad[data-component="spotify-embed"]::after`), /background-color:\s*var\(--dotful-yellow\)/);
  assert.doesNotMatch(layoutCss, /link-button"\]\s*::before/);

  const spotifyContainment = layoutCss.slice(layoutCss.indexOf(`${scope} .variant-dotful-ad[data-component="spotify-embed"] .player-listen,`), layoutCss.indexOf(`${scope} .variant-dotful-ad[data-component="divider"] .content-divider`));
  assert.match(spotifyContainment, /box-sizing:\s*border-box/);
  assert.match(spotifyContainment, /max-width:\s*100%/);
  assert.match(spotifyContainment, /overflow:\s*hidden/);
  const spotifyFrame = ruleBody(`${scope} .variant-dotful-ad[data-component="spotify-embed"] .fsfm-spotify-frame iframe`);
  assert.match(spotifyFrame, /min-height:\s*0/);
  assert.match(spotifyFrame, /max-height:\s*104px/);
});

test('the lower lyrics screen is full width and the dead playback indicators are gone', () => {
  const lyrics = ruleBody(`${scope} .variant-dotful-player .lyrics-screen`);
  assert.match(lyrics, /grid-column:\s*1\s*\/\s*-1/);
  assert.match(lyrics, /grid-row:\s*2/);
  assert.match(lyrics, /grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(0,\s*2fr\) minmax\(0,\s*1fr\)/);
  assert.match(lyrics, /row-gap:\s*14px/);
  assert.match(lyrics, /min-height:\s*224px/);
  assert.match(lyrics, /padding:\s*24px 34px/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .player-transport`), /min-height:\s*64px/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .lyrics-line.current`), /color:\s*var\(--dotful-yellow\)/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .lyrics-line.current`), /text-shadow:\s*none/);
  assert.doesNotMatch(layoutCss, /lyrics-screen-heading,[\s\S]*?lyrics-note \{[^}]*display:\s*none/);

  const paper = ruleBody(`${scope} .variant-dotful-player .lyrics-screen`);
  assert.match(paper, /isolation:\s*isolate/);
  assert.match(paper, /border:\s*0/);
  assert.match(paper, /overflow:\s*visible/);
  assert.match(paper, /box-shadow:[^;]*inset 0 2px 0 rgba\(255,255,255,\.85\)/);
  assert.match(paper, /background:\s*[\s\S]*repeating-linear-gradient/);
  assert.match(paper, /transition:\s*background-color 2s ease, border-color 2s ease, color 2s ease/);

  const tornEdge = ruleBody(`${scope} .variant-dotful-player .lyrics-screen::before`);
  assert.match(tornEdge, /clip-path:\s*polygon\(/);
  assert.match(tornEdge, /filter:\s*drop-shadow\(/);
  const tape = ruleBody(`${scope} .variant-dotful-player .lyrics-screen::after`);
  assert.match(tape, /transform:\s*rotate\(3deg\)/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .lyrics-screen-heading::after`), /content:\s*" · SCRAPBOOK"/);

  const currentLyric = ruleBody(`${scope} .variant-dotful-player .lyrics-line.current`);
  assert.match(currentLyric, /background:\s*var\(--dotful-red\)/);
  assert.match(currentLyric, /box-shadow:\s*3px 5px 0 rgba\(0,169,224,\.42\)/);
  assert.match(ruleBody(`${scope} .variant-dotful-player .lyrics-line.current.line-enter`), /animation:\s*dotful-lyric-scrapbook \.42s cubic-bezier\(\.2,\.8,\.2,1\) both/);
  assert.match(layoutCss, /@keyframes dotful-lyric-scrapbook \{[\s\S]*?clip-path: inset\(0 0 100% 0\)/);
  assert.match(ruleBody(`${scope}[data-dotful-time="night"] .variant-dotful-player .lyrics-screen`), /background:\s*[\s\S]*var\(--dotful-night-surface\)/);
  assert.match(ruleBody(`${scope}[data-dotful-time="night"] .variant-dotful-player .lyrics-line.current`), /background:\s*rgba\(0,169,224,\.28\)/);
  assert.match(layoutCss, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?lyrics-line\.current\.line-enter \{ animation: none; \}/);

  const deadControls = ruleBody(`${scope} .variant-dotful-player .timeline,\n${scope} .variant-dotful-player .player-status`);
  assert.match(deadControls, /display:\s*none\s*!important/);

  const glyph = ruleBody(`${scope} .variant-dotful-player .transport-glyph`);
  assert.match(glyph, /display:\s*inline-flex/);
  assert.match(glyph, /align-items:\s*center/);
  assert.match(glyph, /justify-content:\s*center/);
  const bar = ruleBody(`${scope} .variant-dotful-player .transport-bar`);
  assert.match(bar, /width:\s*2px/);
  assert.match(bar, /height:\s*13px/);
  assert.match(bar, /background:\s*currentColor/);
  assert.doesNotMatch(layoutCss, /beats 1|beat-picker|data-beat-picker/);
});

test('the bottom strip is a duration fill and the receipt notch is instrumental-only', () => {
  assert.match(ruleBody(`${scope} .variant-dotful-player .player-inner`), /--dotful-duration-fill:\s*var\(--dotful-yellow\)/);
  assert.match(ruleBody(`${scope}[data-dotful-time="night"] .variant-dotful-player .player-inner`), /--dotful-duration-fill:\s*var\(--dotful-blue\)/);

  const stripBox = ruleBody(`${scope} .variant-dotful-player .player-inner::after`);
  assert.match(stripBox, /height:\s*8px/);
  assert.match(stripBox, /margin:\s*24px -24px -20px/);
  assert.doesNotMatch(stripBox, /pointer-events|cursor:\s*pointer/);

  const stripStart = layoutCss.lastIndexOf(`${scope} .variant-dotful-player .player-inner::after {`);
  assert.notEqual(stripStart, -1);
  const stripFill = layoutCss.slice(stripStart);
  assert.match(stripFill, /background:\s*linear-gradient\(90deg, var\(--dotful-duration-fill\) 0 var\(--dotful-duration-progress, 0%\), transparent var\(--dotful-duration-progress, 0%\) 100%\)/);
  assert.doesNotMatch(stripFill, /pointer-events|cursor:\s*pointer/);

  assert.match(ruleBody(`${scope} .variant-dotful-player .lyrics-note:not(.instrumental)`), /display:\s*none/);
  assert.doesNotMatch(ruleBody(`${scope} .variant-dotful-player .lyrics-note.instrumental`), /display:\s*none/);
});

test('the appended Dotful CSS avoids the retired literal palette colors', () => {
  for (const color of ['#17130f', '#020104', '#0b060a', 'a78bfa', 'ff7a00', 'e5007d']) {
    assert.ok(!layoutCss.includes(color), `appended layout CSS still contains ${color}`);
  }
});

test('the five authored tracks keep Jesse’s order with one temporary real-song slot', () => {
  const tracks = page.templateData.player.tracks;
  const expectedTitles = [
    'lemonade / bass after bass',
    'PENDULUM SUMMON!',
    'loved*',
    'DO WHAT YOU WISH',
    'Intertwined carrots.jpg'
  ];
  const groovy = 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3';
  const doWhatYouWish = 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/3.%20DO%20WHAT%20YOU%20WISH.ogg';

  assert.equal(tracks.length, 5);
  assert.deepEqual(tracks.map((track) => track.title), expectedTitles);
  assert.ok(tracks.every((track) => !/\[(writing|mastering|recording|✓)/.test(track.title)));
  assert.ok(tracks.filter((track, index) => index !== 3).every((track) => track.audioUrl === groovy));
  assert.ok(tracks.filter((track, index) => index !== 3).every((track) => track.bpm === 82));
  assert.ok(tracks.every((track) => JSON.stringify(track.flashBeats) === '["1","3"]'));
  assert.equal(tracks[3].audioUrl, doWhatYouWish);
  assert.equal(tracks[3].bpm, 77);
  assert.equal(tracks[3].lyricsFile, 'lyrics/03-do-what-you-wish.lrc');
  assert.equal(tracks[3].instrumental, false);
  assert.ok(tracks.filter((track, index) => index !== 3).every((track) => track.instrumental === true));
  assert.equal(page.templateData.spotify.embedUrl, '');
  assert.equal(page.publishing.navigationLabel, 'Deals On The Food Ü Love');

  const html = renderAlbumPlayer(structuredClone(page));
  assert.match(html, /data-track-total="15:32"/);
  assert.match(html, /class="transport-glyph"/);
  assert.match(html, /class="transport-bar"/);
  assert.doesNotMatch(html, /\|◀|▶\|/);
  assert.doesNotMatch(html, /beats 1|beat-picker/);
});

test('the Dotful client no longer paints a receipt progress line', () => {
  assert.doesNotMatch(client, /--dotful-progress/);
  assert.doesNotMatch(client, /updateReceiptProgress/);
  assert.doesNotMatch(client, /querySelector\('\.variant-dotful-player \.player-window'\)/);
  assert.doesNotMatch(client, /albumAudio\.(load|pause)\(/);
});
