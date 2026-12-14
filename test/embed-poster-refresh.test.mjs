import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const capture = read('scripts/capture-embed-previews.mjs');
const workflow = read('.github/workflows/refresh-embeds.yml');
const pkg = JSON.parse(read('package.json'));

test('the poster refresh is available as a script and a manual workflow (schedule paused)', () => {
  assert.match(pkg.scripts['capture:embeds'], /capture-embed-previews\.mjs/);
  // Schedule paused to avoid surprise deploys; cron kept commented for easy re-enable.
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /cron: '41 3 \* \* \*'/);
  assert.match(workflow, /npm run capture:embeds/);
  // A token push does not trigger the deploy workflow, so this job deploys too.
  assert.match(workflow, /npm run predeploy-check/);
  assert.match(workflow, /actions\/deploy-pages@v4/);
});

test('the capture script measures the real facades and targets every provider', () => {
  assert.match(capture, /const BANDSINTOWN_SRC = 'https:\/\/widgetv3\.bandsintown\.com\/main\.min\.js'/);
  assert.match(capture, /document\.querySelectorAll\('\[data-embed-provider\]'\)/);
  assert.match(capture, /key: 'desktop'/);
  assert.match(capture, /key: 'tablet'/);
  assert.match(capture, /key: 'wide-mobile'/);
  assert.match(capture, /key: 'mobile'/);
  assert.match(capture, /suffix: '-tablet'/);
  assert.match(capture, /suffix: '-wide-mobile'/);
  assert.match(capture, /suffix: '-mobile'/);
  // Posters are captured at device-pixel density so they stay sharp.
  assert.match(capture, /key: 'desktop',[^\n]*dpr: 2/);
  assert.match(capture, /key: 'tablet',[^\n]*dpr: 2/);
  assert.match(capture, /key: 'wide-mobile',[^\n]*dpr: 2/);
  assert.match(capture, /key: 'mobile',[^\n]*dpr: 3/);
  assert.match(capture, /deviceScaleFactor: dpr/);
  assert.match(capture, /width: size\.width \* dpr, height: size\.height \* dpr/);
  // Bandsintown is captured on the same flat backdrop the live widget uses, so
  // loading it cannot reveal a darker two-tone background.
  assert.match(capture, /const BANDSINTOWN_BACKDROP = '#fafcfe'/);
  assert.match(capture, /background:\$\{BANDSINTOWN_BACKDROP\}/);
  assert.match(capture, /\.bit-container,\.bit-widget-container,\.bit-widget\{background:transparent !important\}/);
  // Targets come from content so URLs and filenames cannot drift.
  assert.match(capture, /readJson\('content\/site\/homepage\.json'\)/);
  assert.match(capture, /album\.templateData\?\.spotify/);
  assert.match(capture, /previewBase\(content\.previewImage\)/);
});

test('captures are validated before they can replace a poster', () => {
  assert.match(capture, /function decodePng\(buffer\)/);
  assert.match(capture, /function analyzePng\(buffer, expected\)/);
  assert.match(capture, /Image is suspiciously small/);
  assert.match(capture, /Image looks blank/);
  assert.match(capture, /if \(info\.width !== expected\.width \|\| info\.height !== expected\.height\)/);
  // A failed capture keeps the previous image; the write is atomic.
  assert.match(capture, /const existing = fs\.existsSync\(file\);/);
  assert.match(capture, /function writeAtomic\(file, buffer\)/);
  assert.match(capture, /fs\.renameSync\(temp, file\)/);
  assert.match(capture, /endsWith\('\.tmp'\)/);
});

test('the daily job only commits validated PNGs and skips deploying when nothing changed', () => {
  assert.match(workflow, /git add -- 'media\/images\/embed-previews\/\*\.png'/);
  assert.match(workflow, /git diff --cached --quiet/);
  assert.match(workflow, /if: steps\.commit\.outputs\.changed == 'true'/);
});
