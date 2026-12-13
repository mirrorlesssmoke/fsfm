import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'src/client/wallpaper-engine.js'), 'utf8');

function runWallpaperEngine(config) {
  const layer = {
    dataset: { activePreset: config.preset || '' },
    style: {
      values: {},
      setProperty(key, value) { this.values[key] = value; },
      removeProperty(key) { delete this.values[key]; },
    },
    getAttribute() { return JSON.stringify(config); },
    querySelectorAll: () => [],
  };
  const rootStyle = {
    values: {},
    setProperty(key, value) { this.values[key] = value; },
    removeProperty(key) { delete this.values[key]; },
  };
  const document = {
    baseURI: 'http://localhost/albums/the-early-bird/',
    querySelector: (selector) => selector === '[data-wallpaper-layer]' ? layer : null,
    querySelectorAll: () => [],
    addEventListener() {},
    documentElement: { style: rootStyle },
  };
  const window = {
    matchMedia: () => ({ matches: false }),
    setInterval: () => 1,
    clearInterval() {},
  };
  const context = {
    document,
    window,
    location: { origin: 'http://localhost' },
    URL,
    JSON,
    Math,
    Number,
    Object,
    Array,
    Boolean,
    String,
  };
  vm.runInNewContext(source, context);
  return { layer, rootStyle };
}

test('a template-preset wallpaper with no image does not request a null URL', () => {
  const { layer } = runWallpaperEngine({
    mode: 'preset',
    preset: 'album-amber',
    presets: [],
    catalog: [{ id: 'album-amber', imageUrl: null, kind: 'template-preset', palette: {}, background: '' }],
    fit: 'cover',
    position: 'center',
  });
  assert.equal(layer.style.backgroundImage, '');
  assert.equal(layer.dataset.wallpaperKind, 'template-preset');
});

test('a valid HTTPS wallpaper is still applied', () => {
  const { layer } = runWallpaperEngine({
    mode: 'preset',
    preset: 'vista-aqua-glass',
    presets: [],
    catalog: [{ id: 'vista-aqua-glass', imageUrl: 'https://example.test/desktop.png', kind: 'image', palette: {}, background: '' }],
    fit: 'cover',
    position: 'center',
  });
  assert.equal(layer.style.backgroundImage, 'url("https://example.test/desktop.png")');
});

test('the active palette is mirrored to the document root for themed chrome', () => {
  const { layer, rootStyle } = runWallpaperEngine({
    mode: 'preset',
    preset: 'vista-violet-haze',
    presets: [],
    catalog: [{
      id: 'vista-violet-haze',
      imageUrl: '/media/images/wallpaper-violet-haze.webp',
      kind: 'image',
      palette: {
        accent: '#6a2bd9',
        bright: '184, 115, 255',
        deep: '29, 15, 94',
      },
    }],
    fit: 'cover',
    position: 'center',
  });
  assert.equal(layer.style.values['--wallpaper-accent'], '#6a2bd9');
  assert.equal(layer.style.values['--wallpaper-bright'], 'rgb(184, 115, 255)');
  assert.equal(rootStyle.values['--wallpaper-accent'], '#6a2bd9');
  assert.equal(rootStyle.values['--wallpaper-bright'], 'rgb(184, 115, 255)');
  assert.equal(rootStyle.values['--wallpaper-deep'], 'rgb(29, 15, 94)');
});

test('switching presets clears stale palette keys from both layers', () => {
  const { layer, rootStyle } = runWallpaperEngine({
    mode: 'preset',
    preset: 'album-amber',
    presets: [],
    catalog: [{
      id: 'album-amber',
      imageUrl: null,
      kind: 'template-preset',
      palette: { accent: '#b7813e' },
      background: '',
    }],
    fit: 'cover',
    position: 'center',
  });
  // Mirrored values exist...
  assert.equal(rootStyle.values['--wallpaper-accent'], '#b7813e');
  // ...but unrelated keys are absent rather than inherited from a previous preset.
  assert.equal(rootStyle.values['--wallpaper-bright'], undefined);
  assert.equal(layer.style.values['--wallpaper-green'], undefined);
});
