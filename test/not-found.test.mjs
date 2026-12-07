import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderNotFound, NOT_FOUND_ROUTE, SPLASH_ROUTE } from '../src/render/not-found.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const site = read('content/site/site.json');

test('The 404 page is raw HTML with no site styling or shell', () => {
  const html = renderNotFound({ site });
  assert.equal(NOT_FOUND_ROUTE, '/404.html');
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<h1>404 Not Found<\/h1>/);
  assert.match(html, /<title>404 \| Fake Space Fog Machine<\/title>/);
  assert.doesNotMatch(html, /rel="stylesheet"/);
  assert.doesNotMatch(html, /\/assets\//);
  assert.doesNotMatch(html, /class="/);
  assert.doesNotMatch(html, /data-template|site-shell|site-wallpaper/);
});

test('The 404 page points search engines home but lets them follow its links', () => {
  const html = renderNotFound({ site });
  assert.match(html, /<meta name="robots" content="noindex, follow">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/fsfm\.port82\.net\/404\.html">/);
  assert.match(html, /<meta property="og:title" content="404 \| Fake Space Fog Machine">/);
  assert.match(html, /href="\/">Go home<\/a>/);
  assert.match(html, /href="\/albums\/the-early-bird\/">listen to The Early Bird\.\.\.\.<\/a>/);
});

test('The 404 page loads a random line from the splash text file', () => {
  const html = renderNotFound({ site });
  assert.equal(SPLASH_ROUTE, '/404-splash.txt');
  assert.match(html, /fetch\('\/404-splash\.txt'\)/);
  assert.match(html, /Math\.random\(\)/);
  const splash = fs.readFileSync(path.join(root, 'content/404-splash.txt'), 'utf8');
  const lines = splash.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  assert.ok(lines.length >= 10, 'the splash file should hold a healthy pool of lines');
  assert.ok(lines.every((line) => line.length > 0), 'splash lines should be non-empty');
});

test('The production build writes 404.html and 404-splash.txt at the output root', () => {
  const builder = fs.readFileSync(path.join(root, 'scripts/build.mjs'), 'utf8');
  assert.match(builder, /renderNotFound/);
  assert.match(builder, /path\.join\(outputRoot, '404\.html'\)/);
  assert.match(builder, /path\.join\(outputRoot, '404-splash\.txt'\)/);
});
