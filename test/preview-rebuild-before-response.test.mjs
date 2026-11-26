import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const devServer = read('scripts/dev-tina-preview.mjs');
const studio = read('studio/index.html');

test('Studio saves wait for a fresh preview build before responding', () => {
  assert.match(devServer, /async function rebuildPreviewForSave\(\) \{[\s\S]*?clearTimeout\(buildTimer\);[\s\S]*?rebuildPending = true;[\s\S]*?await runRebuild\(\);/);
  assert.doesNotMatch(devServer, /if \(rebuildInFlight\) await rebuildInFlight;/);
  assert.ok(
    (devServer.match(/await rebuildPreviewForSave\(\);/g) || []).length >= 7,
    'Every Studio content mutation must await the preview rebuild before its JSON response.'
  );
});

test('content, page tools, lyrics and legacy album saves all rebuild before responding', () => {
  assert.match(devServer, /const saved = await writeContentFile\(resource, currentRaw, record\);\s*await rebuildPreviewForSave\(\);\s*sendJson\(response, 200, \{ \.\.\.saved, record \}\);/);
  assert.match(devServer, /const created = await contentAdapter\.createPage\(\{[\s\S]*?\}\);\s*await rebuildPreviewForSave\(\);\s*sendJson\(response, 201, created\);/);
  assert.match(devServer, /const retired = await contentAdapter\.retirePage\([\s\S]*?\);\s*await rebuildPreviewForSave\(\);\s*sendJson\(response, 200,/);
  assert.match(devServer, /const renamed = await contentAdapter\.renamePage\([\s\S]*?\);\s*await rebuildPreviewForSave\(\);\s*sendJson\(response, 200,/);
  assert.match(devServer, /const duplicated = await contentAdapter\.duplicatePage\([\s\S]*?\);\s*await rebuildPreviewForSave\(\);\s*sendJson\(response, 201,/);
  assert.match(devServer, /await rebuildPreviewForSave\(\);\s*sendJson\(response, 200, \{\s*ok: true,\s*file: 'lyrics\/'/);
  assert.doesNotMatch(devServer, /scheduleRebuild\(\);\s*sendJson\(response, 200, \{\s*ok: true,\s*file: 'lyrics\/'/);
  assert.match(devServer, /await rebuildPreviewForSave\(\);\s*sendJson\(response, 200, \{\s*ok: true,\s*revision: hashContent\(nextRaw\),/);
});

test('watcher and adapter rebuild scheduling stays in place', () => {
  assert.match(devServer, /scheduleRebuild: \(\.\.\.args\) => scheduleRebuild\(\.\.\.args\)/);
  assert.match(devServer, /function scheduleRebuild\(\) \{[\s\S]*?setTimeout\([\s\S]*?\}, 300\);/);
  assert.match(devServer, /fs\.watch\(directory, \{ persistent: true \}, scheduleRebuild\)/);
});

test('Studio keeps the save-locally-to-refresh preview behavior', () => {
  assert.match(studio, /if\(!quiet\)toast\('Saved locally\. Rebuilding the FSFM preview…'\);\s*loadPreview\(\);/);
  assert.match(studio, /function loadPreview\(\)\{[\s\S]*?frame\.src=path\+\(path\.includes\('\?'\)\?'&':'\?'\)\+'studioPreview='\+Date\.now\(\);/);
});
