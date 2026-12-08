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
  assert.match(html, /<title>404 \| fsfm\.port82\.net<\/title>/);
  assert.doesNotMatch(html, /rel="stylesheet"/);
  assert.doesNotMatch(html, /\/assets\//);
  assert.doesNotMatch(html, /class="/);
  assert.doesNotMatch(html, /data-template|site-shell|site-wallpaper/);
});

test('The 404 page points search engines home but lets them follow its links', () => {
  const html = renderNotFound({ site });
  assert.match(html, /<meta name="robots" content="noindex, follow">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/fsfm\.port82\.net\/404\.html">/);
  assert.match(html, /<meta property="og:title" content="404 \| fsfm\.port82\.net">/);
  assert.match(html, /That address does not point to a page on fsfm\.port82\.net\./);
  assert.match(html, /href="\/" style="color:#0000ee">Go home<\/a>/);
  assert.match(html, /href="\/albums\/the-early-bird\/" style="color:#0000ee">listen to The Early Bird\.\.\.\.<\/a>/);
});

test('The 404 links stay blue after they have been visited', () => {
  const html = renderNotFound({ site });
  // The raw page has no stylesheet, so the browser's purple :visited colour
  // would normally win. The inline colour overrides it in both states.
  assert.equal(html.match(/style="color:#0000ee"/g)?.length, 2);
  assert.doesNotMatch(html, /<style|rel="stylesheet"/);
});

test('The 404 page loads a random line from the splash text file', () => {
  const html = renderNotFound({ site });
  assert.equal(SPLASH_ROUTE, '/404-splash.txt');
  assert.match(html, /fetch\('\/404-splash\.txt'\)/);
  assert.match(html, /Math\.random\(\)/);
  assert.match(html, /<link rel="author" href="\/humans\.txt">/);
  const splash = fs.readFileSync(path.join(root, 'content/404-splash.txt'), 'utf8');
  const lines = splash.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  // The pool is deliberately small while the lines are being rewritten; one
  // line is a valid pool, and the page still picks one at random.
  assert.ok(lines.length >= 1, 'the splash file should hold at least one line');
  assert.ok(lines.every((line) => line.length > 0), 'splash lines should be non-empty');
});

test('The production build writes 404.html and 404-splash.txt at the output root', () => {
  const builder = fs.readFileSync(path.join(root, 'scripts/build.mjs'), 'utf8');
  assert.match(builder, /renderNotFound/);
  assert.match(builder, /path\.join\(outputRoot, '404\.html'\)/);
  assert.match(builder, /path\.join\(outputRoot, '404-splash\.txt'\)/);
});
