import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS } from '../src/components/registry.mjs';
import { TEMPLATES } from '../src/templates/registry.mjs';
import { RENDERED_COMPONENT_TYPES } from '../src/render/components.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const studio = fs.readFileSync(path.join(root, 'studio/index.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'scripts/dev-tina-preview.mjs'), 'utf8');

test('every registered building block has a renderer and Studio editing surface', () => {
  assert.deepEqual(new Set(RENDERED_COMPONENT_TYPES), new Set(Object.keys(COMPONENTS)));
  for (const type of Object.keys(COMPONENTS)) {
    assert.ok(studio.includes(type), `Studio should expose ${type}`);
  }
  assert.match(studio, /function renderSections\(/);
  assert.match(studio, /function defaultComponent\(/);
  assert.match(studio, /data-add-array/);
});

test('each page template exposes only blocks registered for that template', () => {
  assert.deepEqual(Object.keys(TEMPLATES).sort(), ['album', 'editorial', 'homepage', 'noticeboard', 'vista-window']);
  for (const [templateName, template] of Object.entries(TEMPLATES)) {
    for (const type of template.allowedComponentTypes) {
      assert.ok(COMPONENTS[type], `${templateName} references registered ${type}`);
      assert.ok(COMPONENTS[type].templates.includes(templateName), `${type} must allow ${templateName}`);
      assert.ok(RENDERED_COMPONENT_TYPES.includes(type), `${type} must have a renderer`);
    }
  }
});

test('Studio exposes homepage, global settings, wallpaper, and all page template workflows', () => {
  for (const phrase of ['Every visible desktop part owns its own settings', 'Site settings', 'Wallpaper catalogue', 'Create a page', 'Album &amp; player settings', 'Vista', 'Editorial pages']) {
    assert.ok(studio.includes(phrase), `Missing Studio workflow: ${phrase}`);
  }
  assert.doesNotMatch(studio, /Homepage desktop &amp; gadgets/);
  assert.match(server, /__fsfm\/api\/content\/create/);
  assert.match(server, /contentAdapter\.createPage\(|createNewPage\(/);
  assert.match(server, /validateSite\(/);
});

test('local media uploads are exposed in Studio and restricted to approved media folders', () => {
  assert.match(studio, /async function uploadAsset/);
  assert.match(studio, /data-asset-kind/);
  assert.match(server, /__fsfm\/api\/assets/);
  assert.match(server, /media\/images/);
  assert.match(server, /media\/audio/);
  assert.match(server, /contentBase64/);
  assert.match(server, /maximum file size|30 \* 1024 \* 1024/i);
});

test('nested lists can be reordered and new block IDs remain unique after deletion', () => {
  assert.match(studio, /data-move-array/);
  assert.match(studio, /function moveArrayItem\(/);
  assert.match(studio, /while\(used\.has\(prefix\+index\)\)/);
});

test('synced lyrics have a separate protected local editing route', () => {
  assert.match(studio, /Edit synced lyrics/);
  assert.match(studio, /async function openLyricsEditor/);
  assert.match(server, /const lyricsMatch = pathname\.match/);
  assert.match(server, /publisher\.recordSavedFile\('lyrics\//);
});

test('all global and page content resources are exposed by the authenticated API', () => {
  for (const phrase of ["'/__fsfm/api/content/homepage'", "'/__fsfm/api/content/site'", "'/__fsfm/api/content/wallpapers'", '/__fsfm/api/catalog']) {
    assert.ok(server.includes(phrase), `Missing content resource: ${phrase}`);
  }
  assert.match(server, /normalizePageRecord\(/);
  assert.match(server, /validateWallpaperCatalogue\(/);
  assert.match(server, /validateSiteSettings\(/);
});

test('simple view puts the header orb and hero controls in front', () => {
  for (const phrase of ['Header orb sound', 'MUSIC / EFFECT', 'function headerSoundQuickPanel()', 'function heroQuickPanel()', 'albumPlayerQuickPanel()+pageQuickPanel()', 'function ensureHeaderSoundDefaults()']) {
    assert.ok(studio.includes(phrase), `Missing simple-view control: ${phrase}`);
  }
  assert.match(studio, /openDepth:1/);
  assert.match(studio, /appearance\.parts\.desktopHero\.content/);
  assert.match(studio, /templateData\.album/);
});

test('media player settings expose a per-track instrumental switch and shared LRC', () => {
  for (const phrase of [
    'function albumPlayerQuickPanel()',
    'function useInstrumentalLrc(index)',
    'Media player',
    'TRACKS · PALETTE · BEAT LIGHT',
    'Instrumental track',
    'Use instrumental LRC',
    'data-use-instrumental-lrc',
    "'.instrumental\" '+(instrumental?'checked ':''",
    "'lyrics/instrumental.lrc'"
  ]) {
    assert.ok(studio.includes(phrase), `Missing instrumental control: ${phrase}`);
  }
  assert.equal(fs.existsSync(path.join(root, 'lyrics/instrumental.lrc')), true);
});

test('simple view follows page identity, config, blocks, content, advanced and preview', () => {
  assert.ok(studio.includes("'<div class=\"workflow-heading\"><span>PAGE CONFIG</span><span>HEADER ORB → HERO → FONT SET → WALLPAPER</span></div>'+"));
  assert.ok(studio.includes("'<div class=\"workflow-heading\"><span>PAGE BUILDING</span><span>BLOCKS → BLOCK CONTENT → ADVANCED → LOCAL PREVIEW</span></div>'+"));
  const order = [
    'body.innerHTML=pageFields()+',
    'headerSoundQuickPanel()+heroQuickPanel()+albumPlayerQuickPanel()+pageQuickPanel()+',
    'renderSections()+renderSectionContent()+advancedDrawer(\'page settings\',pageAdvancedFields());'
  ];
  let cursor = 0;
  for (const phrase of order) {
    const index = studio.indexOf(phrase, cursor);
    assert.ok(index >= 0, `Missing or out-of-order Studio workflow step: ${phrase}`);
    cursor = index + phrase.length;
  }
  assert.ok(studio.includes('function renderSectionContent(){'));
  assert.ok(studio.includes('Block content'));
  assert.ok(studio.includes('Album &amp; player settings'));
  assert.ok(studio.indexOf('<section class="preview" aria-label="Local preview">') > studio.indexOf('<div class="editor-body" id="editorBody">'));
});

test('the album hero block edits the template data the renderer shows', () => {
  assert.match(studio, /function sectionBinding\(section,index\)\{/);
  assert.match(studio, /if\(meta\.source\)\{/);
  assert.ok(studio.includes('ALBUM_HERO_FIELDS'));
  assert.ok(studio.includes('Hero / album header'));
  assert.ok(studio.includes('data-add-hero'));
  assert.match(studio, /'album-header':\{source:'templateData\.album'\}/);
  assert.ok(studio.includes("{name:'heroSize',label:'Hero size',type:'string'}"));
  assert.ok(studio.includes("clean==='templateData.album.heroSize'"));
  for (const file of ['the-early-bird', 'tkt']) {
    const album = JSON.parse(fs.readFileSync(path.join(root, `content/site/albums/${file}.json`), 'utf8'));
    assert.equal(album.templateData.album.heroSize, 'default', `${file} needs the seeded hero-size toggle`);
  }
});

test('hero stays out of the addable building-block dropdown', () => {
  assert.match(studio, /\.filter\(type=>type!=='hero'&&componentCount\(type\)<maxComponents\(type\)\)/);
  assert.ok(studio.includes('<option value="">Choose a building block'));
  assert.ok(studio.includes('data-add-hero'));
});

test('homepage shows its hero page part as an active building block', () => {
  assert.match(studio, /const homeHeroCard=S\.record\?\.template==='homepage'\?/);
  assert.match(studio, /data-hero-part-card/);
  assert.ok(studio.includes('componentGlyph(\'hero\')'));
  assert.ok(studio.includes('desktopHero'));
});

test('the editor scrolls from the wheel and keyboard and keeps duplicate fields in sync', () => {
  assert.match(studio, /<main class="editor" tabindex="0"/);
  assert.match(studio, /function forwardWheelScroll\(/);
  assert.match(studio, /window\.addEventListener\('wheel',forwardWheelScroll,\{passive:false\}\)/);
  assert.match(studio, /function forwardKeyScroll\(/);
  assert.match(studio, /window\.addEventListener\('keydown',forwardKeyScroll\)/);
  assert.match(studio, /function syncPathInputs\(/);
});
