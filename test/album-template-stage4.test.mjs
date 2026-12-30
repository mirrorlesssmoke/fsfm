import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage } from '../src/render/page.mjs';
import { renderAlbumPlayer } from '../src/render/album-player.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const site = read('content/site/site.json');
const wallpapers = read('content/site/wallpapers.json');
const homepage = read('content/site/homepage.json');
const album = read('content/site/albums/the-early-bird.json');
const html = renderPage(album, { site, pages: [homepage, album], wallpapers, preview: true, previewEmbeds: false });

test('Album template renders the actual FSFM Media Player, not the Stage 3 placeholder', () => {
  assert.match(html, /data-album-player/);
  assert.match(html, /"autoAdvance":true/);
  assert.doesNotMatch(html, /stage-placeholder/);
});

test('Album page preserves the seven track names in their original order', () => {
  const names = ['I MADE YOU CRY','CARPE DIEM','DO WHAT YOU WISH','BISCUIT','GOODNIGHT','SANDISK CRUZER BLADE','CLEVELAND Z'];
  assert.equal(album.templateData.player.tracks.length, names.length);
  assert.deepEqual(album.templateData.player.tracks.map((track) => track.title), names);
  for (const name of names) assert.ok(html.includes(name));
});

test('Album page embeds exact audio URLs and all seven existing LRC references', () => {
  for (const track of album.templateData.player.tracks) {
    assert.ok(html.includes(track.audioUrl), `Missing audio URL for ${track.title}`);
    assert.ok(fs.existsSync(path.join(root, track.lyricsFile)), `Missing lyric file for ${track.title}`);
  }
});

test('Goodnight and Cleveland Z retain their special lyric handling metadata', () => {
  const goodnight = album.templateData.player.tracks.find((track) => track.title === 'GOODNIGHT');
  const cleveland = album.templateData.player.tracks.find((track) => track.title === 'CLEVELAND Z');
  assert.equal(goodnight.instrumental, false);
  assert.equal(cleveland.instrumental, true);
  assert.doesNotMatch(html, /lineWideLyricHighlight/);
  assert.ok(html.includes('"lyrics":"../../lyrics/instrumental.lrc","instrumental":true'));
});

test('Player exposes accessible transport, track selection and lyric controls', () => {
  for (const id of ['previousTrack','playPause','nextTrack','seekBar','trackList','lyricCurrent','playerStatus']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /aria-label="Choose a track"/);
  assert.match(html, /aria-live="polite"/);
});

test('Player script includes synchronised LRC parsing, line glow and auto progression', () => {
  const script = fs.readFileSync(path.join(root, 'src/client/album-player.js'), 'utf8');
  assert.match(script, /parseLrc/);
  /* The only frame loop is the Tkt duration readout, not karaoke fill. */
  assert.match(script, /function startDurationLoop/);
  assert.doesNotMatch(script, /--fill|karaokeFrame|lyricFrame|requestAnimationFrame\(paintBeat\)/);
  assert.match(script, /animateLyricLine\(\)/);
  assert.match(script, /autoAdvance/);
});

test('The Early Bird player omits the synchronised-lyrics caption', () => {
  assert.doesNotMatch(html, /lyrics-screen-heading|SYNCHRONISED LYRICS/);
});

test('Album page preserves the amber hero, quote, Spotify embed and canonical URL', () => {
  assert.match(html, /album-hero-window/);
  assert.match(html, /editorial-quote/);
  assert.match(html, /Goodnight/);
  assert.match(html, /open\.spotify\.com\/embed\/album/);
  assert.match(html, /https:\/\/fsfm\.port82\.net\/albums\/teb\//);
  assert.match(html, /\"image\":\"https:\/\/fsfm\.port82\.net\/media\/images\/teb-cover\.webp\"/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
});

test('Bare audio filenames resolve against the configured audioBase', () => {
  const draft = structuredClone(album);
  draft.templateData.player.audioBase = 'https://audio.fsfm.port82.net/kebab';
  draft.templateData.player.tracks = [{ id: 'a', title: 'A', audioUrl: '01-loved.flac' }];
  const out = renderAlbumPlayer(draft);
  assert.match(out, /"src":"https:\/\/audio\.fsfm\.port82\.net\/kebab\/01-loved\.flac"/);
});

test('Album navigation contains one page menu with Home and the saved album label', () => {
  assert.match(html, /<details class="site-menu">/);
  assert.match(html, /<span>Home<\/span>/);
  assert.ok(html.includes('<span>' + album.publishing.navigationLabel + '</span>'));
});
