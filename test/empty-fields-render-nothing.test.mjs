import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { editableText } from '../src/render/html.mjs';
import { renderComponent } from '../src/render/components.mjs';
import { renderAlbumPlayer } from '../src/render/album-player.mjs';
import { renderInnerPageChrome } from '../src/render/shell.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('editable text keeps an explicit empty value and only falls back when missing', () => {
  assert.equal(editableText('', 'Fallback'), '');
  assert.equal(editableText('   ', 'Fallback'), '   ');
  assert.equal(editableText(undefined, 'Fallback'), 'Fallback');
  assert.equal(editableText(null, 'Fallback'), 'Fallback');
  assert.equal(editableText(0, 'Fallback'), '0');
});

test('a blank window title stays blank instead of using the type label', () => {
  const { html } = renderComponent({
    id: 'about', type: 'artist-statement', enabled: true,
    presentation: { windowTitle: '' }, content: { body: 'Body copy' }
  }, {
    page: { template: 'vista-window', identity: { name: 'Page' }, templateData: {} },
    site: { siteName: 'FSFM' }
  });
  assert.match(html, /data-vista-window-title=""/);
  assert.doesNotMatch(html, /ABOUT/);
  assert.match(html, /Body copy/);
});

test('blank featured-release link text and site-header name render nothing', () => {
  const featured = renderComponent({
    type: 'featured-release', enabled: true,
    content: { title: 'Release', url: 'https://example.com/release', linkText: '' }
  }, { page: { template: 'editorial', identity: { name: 'Page' } }, site: { siteName: 'FSFM' } });
  assert.match(featured.html, /<a class="component-button"[^>]*><\/a>/);
  assert.doesNotMatch(featured.html, />Listen</);

  const header = renderComponent({
    type: 'site-header', enabled: true, content: { name: '', handle: '' }
  }, { page: { template: 'editorial', identity: { name: 'Page' } }, site: { siteName: 'FSFM' } });
  assert.match(header.html, /<div><strong><\/strong><\/div>/);
  assert.doesNotMatch(header.html, /FSFM/);
});

test('blank album hero text stays blank instead of borrowing page or site names', () => {
  const { html } = renderComponent({
    type: 'album-header', enabled: true, content: {}
  }, {
    page: {
      template: 'album', identity: { name: 'Fallback Page' },
      templateData: { album: { windowTitle: '', title: '', artistLine: '' } }
    },
    site: { siteName: 'Fallback Site' }
  });
  assert.doesNotMatch(html, /Fallback Page|Fallback Site/);
  assert.match(html, /<div class="album-window-titlebar">[\s\S]*?<span><\/span>/);
  assert.match(html, /<h1><\/h1>/);
  assert.match(html, /<p class="album-artist-line"><\/p>/);
});

test('blank album player titles and artist render nothing', () => {
  const html = renderAlbumPlayer({
    identity: { route: '/album/' },
    templateData: {
      player: {
        windowTitle: '', artistName: '',
        tracks: [{ id: '1', title: '', audioUrl: 'https://example.com/track.mp3' }]
      },
      album: { artistLine: '' }
    }
  });
  assert.match(html, /<div class="player-titlebar"><span><\/span>/);
  assert.match(html, /<h2 id="currentTrackTitle"><\/h2>/);
  assert.match(html, /"title":""/);
  assert.doesNotMatch(html, /FSFM Media Player|Untitled track|Fake Space Fog Machine/);
});

test('blank inner-page navigation and footer fields render nothing', () => {
  const page = {
    template: 'editorial', identity: { route: '/blank/', name: 'Fallback Page' },
    publishing: { published: true, showInNavigation: true, navigationLabel: '' },
    templateData: { footerText: '' },
    appearance: { parts: {} }, sections: []
  };
  const chrome = renderInnerPageChrome(page, {
    site: { siteName: 'FSFM', footerText: 'Fallback footer' },
    pages: [page], wallpapers: { presets: [] }
  });
  assert.match(chrome.header, /<span><\/span><small>PAGE<\/small>/);
  assert.doesNotMatch(chrome.header, /Fallback Page/);
  assert.equal(chrome.footer, '<footer class="global-footer"><p></p></footer>');
});

test('gadget date titles without a value render no placeholder title', () => {
  const source = read('src/client/homepage-gadgets.js');
  assert.match(source, /String\(\(item && item\.title\) \?\? ''\)/);
  assert.doesNotMatch(source, /'Untitled event'/);
});
