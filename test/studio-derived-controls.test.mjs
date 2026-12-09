import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHROME_PART_NAMES, COMPONENTS, PAGE_PARTS, SHELL_PART_NAMES, allowedComponentsFor } from '../src/core/parts.mjs';
import { partCatalogue } from '../src/core/studio-controls.mjs';
import { toTinaField, unionContentFields } from '../tina/fields.mjs';
import tinaConfig from '../tina/config.js';
import { createLocalContentAdapter } from '../scripts/tina-local-adapter.mjs';
import { buildPageRecord } from '../scripts/create-page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const collection = (name) => tinaConfig.schema.collections.find((item) => item.name === name);
const albumsCollection = collection('albums');
const field = (fields, name) => fields.find((item) => item.name === name);
const appearance = field(albumsCollection.fields, 'appearance');
const adapterStoreNames = createLocalContentAdapter({
  projectRoot: root,
  contentRoot: path.join(root, 'content/site'),
  publisher: { recordSavedFile() {} },
  scheduleRebuild() {},
}).collections.map((item) => item.name);

test('the Studio catalogue is a complete plain-JSON projection of every part', () => {
  const catalogue = partCatalogue();
  assert.equal(catalogue.total, 38);
  assert.equal(catalogue.parts.length, 38);
  assert.deepEqual(catalogue.categories, ['component', 'effect', 'chrome', 'shell']);
  assert.deepEqual(Object.keys(catalogue.chromeParts), [...CHROME_PART_NAMES]);
  assert.deepEqual(Object.keys(catalogue.shellParts), [...SHELL_PART_NAMES]);
  assert.equal(Object.keys(catalogue.pageParts).length, 16);
  assert.deepEqual(Object.keys(catalogue.effects), ['backgroundEffects', 'pageTransition', 'respectReducedMotion', 'albumAtmosphere']);
  assert.equal(catalogue.effects.albumAtmosphere.modes.join(','), 'full,lite,off');
  for (const name of ['backgroundEffects', 'pageTransition', 'respectReducedMotion']) {
    assert.equal(catalogue.effects[name].valueType, 'boolean');
    assert.equal(catalogue.effects[name].default, true);
  }
  assert.deepEqual(catalogue.vocabularies.groupLayouts, ['grid', 'stack', 'columns']);
  assert.deepEqual(catalogue.templates.album.allowedComponentTypes, allowedComponentsFor('album'));
  assert.doesNotMatch(JSON.stringify(catalogue), /function\s*\(/, 'catalogue must be serialisable to a browser');
});

test('Tina covers every local adapter store', () => {
  assert.deepEqual(tinaConfig.schema.collections.map((item) => item.name), adapterStoreNames);
  assert.deepEqual(adapterStoreNames, ['homepage', 'site', 'wallpapers', 'albums', 'vistaPages', 'editorialPages']);
  for (const item of tinaConfig.schema.collections) {
    assert.equal(item.format, 'json', `${item.name} should be JSON`);
    assert.ok(item.path.startsWith('content/site'), `${item.name} should edit canonical content`);
    assert.ok(item.fields.length, `${item.name} should expose editable fields`);
  }
});

test('Tina homepage uses part content instead of template data', () => {
  const homepage = collection('homepage');
  assert.equal(field(homepage.fields, 'templateData'), undefined);
  const parts = field(field(homepage.fields, 'appearance').fields, 'parts');
  const gadgets = field(parts.fields, 'desktopGadgets');
  const gadgetContent = field(gadgets.fields, 'content');
  for (const name of ['photos', 'dates', 'stickyNote', 'funWidgets', 'visibility', 'featuredRelease', 'labels']) {
    assert.ok(field(gadgetContent.fields, name), `homepage gadget content is missing ${name}`);
  }
  const heroContent = field(field(parts.fields, 'desktopHero').fields, 'content');
  assert.deepEqual(heroContent.fields.map((item) => item.name), ['windowTitle', 'badge', 'title', 'subtitle', 'handle']);
});

test('the header sound controls and conditional visibility are editable from the shared Studio part catalogue', () => {
  const catalogue = partCatalogue();
  const taskbar = catalogue.pageParts.desktopTaskbar;
  const icon = taskbar.fields.find((item) => item.name === 'icon');
  assert.equal(icon.label, 'Header icon');
  assert.match(icon.description, /empty/i);
  const sound = taskbar.fields.find((item) => item.name === 'soundPlayer');
  assert.equal(sound.label, 'Header sound player');
  assert.deepEqual(sound.fields.map((item) => item.name), ['enabled', 'mode', 'musicUrl', 'musicLoop', 'bpm', 'effectUrls', 'shuffle', 'repeatBehavior']);
  assert.equal(catalogue.pageParts.desktopGadgets.fields.some((item) => item.name === 'soundPlayer'), false);

  const mode = field(sound.fields, 'mode');
  assert.deepEqual(mode.options, ['music', 'sound-effect']);
  const bpm = field(sound.fields, 'bpm');
  assert.equal(bpm.label, 'Music BPM');
  assert.equal(bpm.type, 'number');
  assert.equal(bpm.min, 40);
  assert.equal(bpm.max, 240);
  assert.match(bpm.description, /beats 2 and 4/);
  assert.deepEqual(bpm.visibleWhen, { key: 'mode', equals: 'music' });
  for (const name of ['musicUrl', 'musicLoop']) {
    assert.deepEqual(field(sound.fields, name).visibleWhen, { key: 'mode', equals: 'music' });
  }
  for (const name of ['effectUrls', 'shuffle', 'repeatBehavior']) {
    assert.deepEqual(field(sound.fields, name).visibleWhen, { key: 'mode', equals: 'sound-effect' });
  }
  assert.deepEqual(field(sound.fields, 'repeatBehavior').options, ['cut', 'overlap', 'do-nothing']);

  const homepage = collection('homepage');
  const homepageParts = field(field(homepage.fields, 'appearance').fields, 'parts');
  const taskbarContent = field(field(homepageParts.fields, 'desktopTaskbar').fields, 'content');
  const homepageSound = field(taskbarContent.fields, 'soundPlayer');
  assert.equal(field(homepageSound.fields, 'bpm').label, 'Music BPM');
  assert.deepEqual(field(homepageSound.fields, 'musicUrl').type, 'string');
  assert.deepEqual(field(homepageSound.fields, 'effectUrls').list, true);
  assert.equal(field(taskbarContent.fields, 'icon').type, 'string');

  const albumParts = field(field(appearance.fields, 'parts').fields, 'siteHeader');
  const albumContent = field(albumParts.fields, 'content');
  assert.equal(field(albumContent.fields, 'soundPlayer').label, 'Header sound player');
  assert.equal(field(albumContent.fields, 'icon').label, 'Header icon');
  assert.ok(field(collection('site').fields, 'creatorName'), 'the creator name should be editable in Studio site settings');
});

test('every new page starts with its own centred header icon and sound settings', () => {
  for (const template of ['album', 'vista-window', 'editorial']) {
    const page = buildPageRecord({ root, template, name: `Header Test ${template}`, slug: `header-test-${template}` });
    const header = page.appearance.parts.siteHeader;
    assert.equal(header.enabled, true);
    assert.equal(header.content.icon, '🎵');
    assert.deepEqual(header.content.soundPlayer, {
      enabled: true,
      mode: 'music',
      musicUrl: 'https://github.com/mirrorlesssmoke/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3',
      musicLoop: true,
      bpm: 82,
      effectUrls: [],
      shuffle: false,
      repeatBehavior: 'cut'
    });
  }
});

test('Studio hides conditional appearance fields such as BPM in sound-effect mode', () => {
  const studio = read('studio/index.html');
  assert.ok(studio.includes("function fieldVisible(key,object,visibility={}){"));
  assert.ok(studio.includes("if(rule.equals!==undefined&&object?.[rule.key]!==rule.equals)return false;"));
  assert.ok(studio.includes("if(!fieldVisible(k,value,options.visibility))return '';"));
  assert.ok(studio.includes('const descriptions={fontSet:'));
  assert.ok(studio.includes('...meta.descriptions},visibility=meta.visibility;'));
  assert.ok(studio.includes('if(item.visibleWhen)visibility[item.name]=item.visibleWhen;'));
  assert.ok(studio.includes("valueEditor(r.appearance||{},'appearance','Appearance',0,{labels,descriptions,visibility})"));
  assert.ok(studio.includes('appearance\\.wallpaper\\.mode$'));
  assert.ok(studio.includes('appearance\\.wallpaper\\.(preset|presets\\.\\d+|initialSelection)$'));
});

test('the header sound quick panel reuses the shared catalogue vocabulary', () => {
  const studio = read('studio/index.html');
  assert.ok(studio.includes('function headerSoundQuickPanel(){'));
  assert.ok(studio.includes('fieldMetadata(partMeta(headerPartName()).fields)'));
  assert.ok(studio.includes('soundPlayer\\.(mode|repeatBehavior)$'));
  assert.ok(studio.includes("element.tagName==='SELECT'&&/\\.mode$/.test(path)"));
  assert.ok(studio.includes('if(!fieldVisible(k,value,options.visibility))return \'\';'));
});

test('Tina page collections derive their block lists from each template', () => {
  for (const [name, template] of [['albums', 'album'], ['vistaPages', 'vista-window'], ['editorialPages', 'editorial']]) {
    const sections = field(collection(name).fields, 'sections');
    assert.deepEqual(field(sections.fields, 'type').options, allowedComponentsFor(template), `${name} should use ${template} parts`);
  }
  assert.ok(field(collection('site').fields, 'siteName'));
  assert.ok(field(collection('site').fields, 'socialProfiles'));
  assert.ok(field(collection('wallpapers').fields, 'presets'));
  assert.ok(field(collection('wallpapers').fields, 'customImage'));
});

test('Tina block types and content fields come from the album part allowances', () => {
  const sections = field(albumsCollection.fields, 'sections');
  const types = field(sections.fields, 'type');
  assert.deepEqual(types.options, allowedComponentsFor('album'));
  assert.equal(types.label, 'Part type');
  const contentNames = field(sections.fields, 'content').fields.map((item) => item.name);
  const expected = new Set();
  for (const type of allowedComponentsFor('album')) {
    for (const partField of COMPONENTS[type].fields) expected.add(partField.name);
  }
  for (const name of expected) assert.ok(contentNames.includes(name), `Tina is missing the ${name} field`);
  assert.deepEqual(unionContentFields('album').map((item) => item.name), contentNames);
});

test('Tina presentation and layout choices come from the shared vocabularies', () => {
  const sections = field(albumsCollection.fields, 'sections');
  const presentation = field(sections.fields, 'presentation');
  assert.deepEqual(field(presentation.fields, 'variant').options, partCatalogue().vocabularies.presentationVariants.filter(Boolean));
  const group = field(sections.fields, 'group');
  assert.deepEqual(field(group.fields, 'layout').options, ['grid', 'stack', 'columns']);
});

test('Tina exposes the atmosphere mode and every switchable part as editable fields', () => {
  const effects = field(appearance.fields, 'effects');
  for (const [name, label] of [
    ['backgroundEffects', 'Background effects'],
    ['pageTransition', 'Page transition'],
    ['respectReducedMotion', 'Respect reduced motion']
  ]) {
    const toggle = field(effects.fields, name);
    assert.equal(toggle.type, 'boolean', `${name} should be a flat boolean Tina field`);
    assert.equal(toggle.label, label);
  }
  const atmosphere = field(effects.fields, 'albumAtmosphere');
  assert.equal(atmosphere.label, 'Album atmosphere');
  assert.deepEqual(field(atmosphere.fields, 'mode').options, ['full', 'lite', 'off']);
  const parts = field(appearance.fields, 'parts');
  assert.deepEqual(parts.fields.map((item) => item.name), Object.keys(PAGE_PARTS).filter((name) => PAGE_PARTS[name].templates.includes('album')));
  assert.equal(field(parts.fields, 'siteHeader').label, PAGE_PARTS.siteHeader.label);
  assert.equal(field(field(parts.fields, 'siteHeader').fields, 'enabled').type, 'boolean');
});

test('field type conversion handles the metadata used by the 18 parts', () => {
  assert.equal(toTinaField({ name: 'body', label: 'Body', type: 'textarea' }).ui.component, 'textarea');
  assert.deepEqual(toTinaField({ name: 'style', label: 'Style', type: 'select', options: ['primary', 'secondary'] }).options, ['primary', 'secondary']);
  const links = toTinaField({ name: 'links', label: 'Links', type: 'array', itemType: 'object', itemFields: [{ name: 'url', label: 'URL', type: 'url' }] });
  assert.equal(links.list, true);
  assert.equal(links.fields[0].type, 'string');
  assert.equal(toTinaField({ name: 'images', label: 'Images', type: 'array', itemType: 'image' }).type, 'image');
});

test('Studio reads the catalogue instead of keeping its own part labels', () => {
  const studio = read('studio/index.html');
  const server = read('scripts/dev-tina-preview.mjs');
  assert.ok(studio.includes("if(type==='album-header')return 'Hero / album header';"));
  assert.ok(studio.includes('return S.catalog?.components?.[type]?.label||human(type);'));
  assert.match(studio, /S\.catalog\?\.pageParts/);
  assert.match(studio, /effectMeta\(name\)\.modes/);
  assert.doesNotMatch(studio, /const COMPONENT_LABELS=/);
  assert.match(server, /partCatalogue\(\)/);
  assert.match(server, /\/__fsfm\/api\/catalog/);
});
