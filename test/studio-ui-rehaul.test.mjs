import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const studio = fs.readFileSync(path.join(root, 'studio/index.html'), 'utf8');

test('the simple/advanced toggle is wired and persisted', () => {
  assert.ok(studio.includes("$('#viewModeButton').addEventListener('click',()=>setViewMode(S.viewMode==='advanced'?'simple':'advanced'));"));
  assert.ok(studio.includes("try{localStorage.setItem('fsfm_studio_view_mode',S.viewMode);}catch(error){}"));
  assert.ok(studio.includes('if(S.record)renderEditor();'));
  assert.ok(studio.includes('applyViewMode();'));
});

test('every menu renders its workflow in order and a bottom advanced drawer', () => {
  assert.ok(studio.includes('body.innerHTML=pageFields()+'));
  assert.ok(studio.includes('headerSoundQuickPanel()+heroQuickPanel()+albumPlayerQuickPanel()+pageQuickPanel()+'));
  assert.ok(studio.includes("renderSections()+renderSectionContent()+advancedDrawer('page settings',pageAdvancedFields());"));
  assert.ok(studio.includes("body.innerHTML=siteQuickPanel()+advancedDrawer('site settings',"));
  assert.ok(studio.includes("body.innerHTML=wallpaperQuickPanel()+advancedDrawer('wallpaper catalogue',"));
});

test('page management lives in its own sticky bar and keeps its delegated actions', () => {
  assert.ok(studio.includes('<div class="management-bar"><div class="page-management" id="pageManagement" aria-label="Page management"></div></div>'));
  assert.ok(studio.includes('.management-bar{position:sticky;top:0;z-index:4'));
  assert.ok(studio.includes("if(typeof content.icon!=='string'){content.icon='';changed=true;}"));
  assert.ok(studio.includes('function pageManagementMarkup(){'));
  assert.ok(studio.includes('data-page-tool="rename"'));
  assert.ok(studio.includes('data-page-tool="duplicate"'));
  assert.ok(studio.includes('data-page-tool="retire"'));
  assert.ok(studio.includes("data-page-action=\"'+state.action+'\""));
  assert.ok(studio.includes("$('.editor').addEventListener('click',event=>{"));
});

test('quick wallpaper chips write the same fields as the full wallpaper editor', () => {
  assert.ok(studio.includes("event.target.closest('[data-quick-wallpaper]')"));
  assert.ok(studio.includes('applyQuickWallpaper(wallpaper.dataset.quickWallpaper);'));
  assert.ok(studio.includes("set(S.record,'appearance.wallpaper.mode','preset');"));
  assert.ok(studio.includes("set(S.record,'appearance.wallpaper.preset',id);"));
  assert.match(studio, /dirty\(\);\s*renderEditor\(\);/);
});

test('section cards use arrow buttons and expose no drag indicator', () => {
  assert.match(studio, /class="section-card"\x27\+\(index===0\?\x27 open\x27:\x27\x27\)/);
  assert.ok(studio.includes("data-move-section=\"'+index+'\" data-dir=\"-1\""));
  assert.ok(studio.includes("data-move-section=\"'+index+'\" data-dir=\"1\""));
  assert.match(studio, /function moveSection\(/);
  assert.doesNotMatch(studio, /⠿/);
  assert.doesNotMatch(studio, /data-section-grip|sectionDropTarget|moveDraggedSection|clearSectionDrag|dragstart|dragover|dragleave|dragend/);
  assert.doesNotMatch(studio, /\.section-card\.drop-before|\.section-card\.dragging|\.section-grip/);
});
