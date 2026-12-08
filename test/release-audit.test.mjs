import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const homepage = readJson('content/site/homepage.json');
const liveGadgets = readJson('test/fixtures/legacy/homepage-gadgets.json');

test('Current live Homepage gadget data is merged into the canonical record', () => {
  const migrated = homepage.appearance.parts.desktopGadgets.content;
  for (const key of ['photos', 'dates', 'stickyNote']) {
    assert.deepEqual(migrated[key], liveGadgets[key], `${key} should match the live repository record`);
  }
  // The retired radio gadget stays enabled in content for compatibility; the
  // Barrel Roll and Purble Place widgets are intentionally deactivated.
  assert.deepEqual(migrated.funWidgets, {
    showBarrelRoll: false,
    showBubbleSlider: true,
    showMusicPlayer: true,
    showPurblePlace: false
  });
  assert.deepEqual(liveGadgets.photos, ['/media/images/earlybirdcd.jpg']);
  assert.equal(liveGadgets.dates[0].date, '2026-11-16');
  assert.equal(liveGadgets.stickyNote.text, 'typa shit that make you wanna grab a penguin');
});

test('The default build emits a clean dist directory', () => {
  const pkg = readJson('package.json');
  assert.equal(pkg.scripts.build, 'node scripts/build.mjs');
  assert.equal(pkg.scripts['check:all'], 'npm test && npm run validate && npm run check');
  assert.equal(pkg.scripts['preview:templates'], undefined);
  for (const [name, value] of Object.entries(pkg.scripts)) {
    assert.doesNotMatch(name, /stage[3-6]|legacy/i, `${name} should not be exposed as an npm script`);
    assert.doesNotMatch(value, /template-previews\.mjs/i, `${name} should not expose the stage-era template preview builder`);
  }
  const builder = fs.readFileSync(path.join(root, 'scripts/build.mjs'), 'utf8');
  assert.match(builder, /isPreview \? 'preview-site' : 'dist'/);
  assert.match(pkg.scripts['predeploy-check'], /--require-media/);
  assert.equal(pkg.version, '16.0.0');
  assert.match(builder, /\/albums\/the-early-bird\//);
  assert.match(builder, /legacyRedirect/);
  assert.match(builder, /'CNAME'/);
  assert.match(builder, /'humans\.txt'/);
  assert.match(builder, /'security\.txt'/);
  assert.match(builder, /\.well-known/);
});

test('humans.txt and security.txt expose the human and reporting contact', () => {
  const humans = fs.readFileSync(path.join(root, 'humans.txt'), 'utf8');
  assert.match(humans, /mirrorlesssmoke@gmail\.com/);
  const security = fs.readFileSync(path.join(root, 'security.txt'), 'utf8');
  assert.match(security, /^Contact: mailto:mirrorlesssmoke@gmail\.com$/m);
  assert.match(security, /^Expires: \d{4}-\d{2}-\d{2}T/m);
  assert.match(security, /^Canonical: https:\/\/fsfm\.port82\.net\/\.well-known\/security\.txt$/m);
});

test('Release audit distinguishes missing restored media from structural release failures', () => {
  const audit = fs.readFileSync(path.join(root, 'scripts/audit-release.mjs'), 'utf8');
  for (const file of ['media/images/cover.png', 'media/images/asadadasdges-removebg-preview.png', 'media/images/earlybirdcd.jpg']) {
    assert.ok(audit.includes(file), `The release audit should check ${file}`);
  }
  assert.match(audit, /if \(requireMedia\) fail\(message\)/);
  assert.match(audit, /local reference does not resolve/);
  assert.match(audit, /sitemap\.xml/);
  assert.match(audit, /robots\.txt/);
});

test('Pages CMS media sources preserve image, audio and LRC folders', () => {
  const config = fs.readFileSync(path.join(root, '.pages.yml'), 'utf8');
  assert.match(config, /name: images[\s\S]*?input: media\/images[\s\S]*?output: \/media\/images/);
  assert.match(config, /name: audio[\s\S]*?input: media\/audio[\s\S]*?output: \/media\/audio/);
  assert.match(config, /name: lyrics[\s\S]*?input: lyrics[\s\S]*?output: lyrics/);
});
