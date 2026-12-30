import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage } from '../src/render/page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const site = readJson('content/site/site.json');
const wallpapers = readJson('content/site/wallpapers.json');
const album = readJson('content/site/albums/the-early-bird.json');
const client = fs.readFileSync(path.join(root, 'src/client/album-atmosphere.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/styles/site.css'), 'utf8');

function otherAlbum() {
  const copy = JSON.parse(JSON.stringify(album));
  copy.identity.name = "The Kebab Tape";
  copy.identity.slug = 'tkt';
  copy.identity.route = '/albums/tkt/';
  return copy;
}

test('the retired dawn flash no longer hijacks the Early Bird header orb', () => {
  const earlyHtml = renderPage(album, { site, pages: [album], wallpapers });
  const otherHtml = renderPage(otherAlbum(), { site, pages: [otherAlbum()], wallpapers });
  assert.match(earlyHtml, /data-page-slug="teb"/);
  assert.match(otherHtml, /data-page-slug="tkt"/);
  assert.doesNotMatch(client, /dawn-flash|flashDawn|Reveal the early bird dawn/);
  assert.doesNotMatch(css, /dawn-flash/);
  assert.match(client, /album:playbackstate/);
  assert.match(css, /\.template-album \.site-shell \{ position: relative; z-index: 10/);
  const studio = fs.readFileSync(path.join(root, 'studio/index.html'), 'utf8');
  assert.doesNotMatch(studio, /dawn-flash/);
});

test('new album pages start with the site copyright footer', () => {
  const starter = readJson('content/site/page-starters/album.json');
  assert.equal(starter.templateData.footerText, site.footerText);
});

test('an album hero can use its own artwork without changing the window icon or cover', () => {
  const heroUrl = 'https://raw.githubusercontent.com/mirrorlesssmoke/fsfm/refs/heads/main/media/images/tkt-cover.webp';
  const custom = JSON.parse(JSON.stringify(album));
  custom.identity.slug = 'custom-album';
  custom.templateData.album.heroArtwork = heroUrl;
  const html = renderPage(custom, { site, pages: [custom], wallpapers });
  assert.ok(html.includes(`<img class="album-hero-blur" src="${heroUrl}" alt="" decoding="async">`));
  assert.ok(html.includes(`<img class="album-hero-sharp" src="${heroUrl}" alt="" decoding="async" fetchpriority="high">`));
  assert.ok(html.includes(`<img class="album-window-symbol album-window-symbol-art" src="${custom.templateData.album.artwork}"`));
  assert.ok(html.includes(`<img class="player-artwork" src="${custom.templateData.album.artwork}"`));

  const fallback = renderPage(album, { site, pages: [album], wallpapers });
  assert.ok(fallback.includes(`<img class="album-hero-blur" src="${album.templateData.album.artwork}" alt="" decoding="async">`));
  assert.doesNotMatch(fallback, /class="album-window-titlebar"/);
  assert.doesNotMatch(fallback, /class="player-titlebar"/);
});

test('the album Spotify facade is a frozen screenshot until clicked', () => {
  const html = renderPage(album, { site, pages: [album], wallpapers });
  assert.match(html, /class="embed-facade embed-facade-spotify embed-facade-has-poster[^"]*"/);
  assert.match(html, /<img class="embed-facade-poster" src="\/media\/images\/embed-previews\/spotify-album\.png" alt="" decoding="async"/);
  assert.match(html, /data-embed-src="https:\/\/open\.spotify\.com\/embed\/album\//);
  assert.doesNotMatch(html, /<iframe[^>]+open\.spotify\.com/);
});

test('The Early Bird renders as square blocks without window titlebars', () => {
  // Scoped by page slug so The Kebab Tape and future albums keep their own chrome.
  assert.match(css, /body\[data-page-slug="teb"\] \.album-window-titlebar,\s*body\[data-page-slug="teb"\] \.player-titlebar \{ display: none; \}/);
  assert.match(css, /body\[data-page-slug="teb"\] \.album-hero,[\s\S]*?body\[data-page-slug="teb"\] \.embed-facade \{ border-radius: 0; \}/);
  assert.match(css, /body\[data-page-slug="teb"\] \.player-window,/);
  assert.match(css, /body\[data-page-slug="teb"\] \.player-transport,/);
  // The amber borders and shadows stay: this is a re-skin, not a flattening.
  assert.match(css, /body\[data-page-slug="teb"\] \.lyrics-screen,/);
  assert.match(css, /body\[data-page-slug="teb"\] \.player-window,[\s\S]*?box-shadow: 0 24px 70px/);
});

test('album hero size defaults to the rectangle and can resize to the full artwork', () => {
  const defaultHtml = renderPage(album, { site, pages: [album], wallpapers });
  const resized = JSON.parse(JSON.stringify(album));
  resized.templateData.album.heroSize = 'resize';
  const resizeHtml = renderPage(resized, { site, pages: [resized], wallpapers });
  assert.match(defaultHtml, /class="album-hero-window" data-hero-size="default"/);
  assert.match(resizeHtml, /class="album-hero-window" data-hero-size="resize"/);
  assert.match(css, /\.album-hero-window\[data-hero-size="resize"\] \.album-hero \{ min-height: 0; display: block/);
  assert.match(css, /\[data-hero-size="resize"\] \.album-hero-art img \{[^}]*height: auto; object-fit: contain/);
});
