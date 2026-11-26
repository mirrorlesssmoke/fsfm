import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage } from '../src/render/page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const site = readJson('content/v13/site.json');
const wallpapers = readJson('content/v13/wallpapers.json');
const album = readJson('content/v13/albums/the-early-bird.json');
const client = fs.readFileSync(path.join(root, 'src/client/album-atmosphere.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/styles/v13.css'), 'utf8');

function otherAlbum() {
  const copy = JSON.parse(JSON.stringify(album));
  copy.identity.name = 'Deals On The Food Ü Love';
  copy.identity.slug = 'deals-on-the-food-u-love';
  copy.identity.route = '/albums/deals-on-the-food-u-love/';
  return copy;
}

test('the dawn flash is keyed to Early Bird identity, not the album template', () => {
  const earlyHtml = renderPage(album, { site, pages: [album], wallpapers });
  const otherHtml = renderPage(otherAlbum(), { site, pages: [otherAlbum()], wallpapers });
  assert.match(earlyHtml, /data-page-slug="the-early-bird"/);
  assert.match(otherHtml, /data-page-slug="deals-on-the-food-u-love"/);
  assert.match(client, /getAttribute\('data-page-slug'\) === 'the-early-bird'/);
  assert.doesNotMatch(client, /classList\.contains\('template-album'\)/);
  assert.match(css, /body\[data-page-slug="the-early-bird"\] \.dawn-flash/);
});

test('the dawn wash stays behind the album shell and never lives in Studio', () => {
  assert.match(css, /\.template-album \.site-shell \{ position: relative; z-index: 10/);
  const studio = fs.readFileSync(path.join(root, 'studio/index.html'), 'utf8');
  assert.doesNotMatch(studio, /dawn-flash/);
});

test('new album pages start with the site copyright footer', () => {
  const starter = readJson('content/v13/page-starters/album.json');
  assert.equal(starter.templateData.footerText, site.footerText);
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
