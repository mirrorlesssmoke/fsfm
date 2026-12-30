import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const site = readJson('test/fixtures/legacy/site-content.json');
const gadgets = readJson('test/fixtures/legacy/homepage-gadgets.json');
const home = readJson('content/site/homepage.json');
const album = readJson('content/site/albums/the-early-bird.json');
const canonicalSite = readJson('content/site/site.json');
const wallpapers = readJson('content/site/wallpapers.json');

function legacyTracks() {
  return readJson('test/fixtures/legacy/album-tracks.json');
}

const homepageHero = home.appearance.parts.desktopHero.content;
const homepageGadgets = home.appearance.parts.desktopGadgets.content;

test('Homepage visible copy is migrated without text changes', () => {
  assert.equal(home.identity.name, site.siteName);
  assert.equal(home.templateData, undefined);
  assert.deepEqual(homepageHero, {
    windowTitle: site.home.heroWindowTitle,
    badge: site.home.heroBadge,
    title: site.home.heroTitle,
    subtitle: site.home.heroSubtitle,
    handle: site.home.heroHandle
  });
  assert.deepEqual(home.sections.find(section => section.type === 'marquee').content.messages, site.home.marqueeMessages);
  assert.equal(home.sections.find(section => section.type === 'artist-statement').content.body, site.home.bio);
  assert.equal(home.sections.find(section => section.id === 'home-about').presentation.windowTitle, site.home.bioWindowTitle);
  assert.equal(home.sections.find(section => section.id === 'home-spotify').presentation.windowTitle, site.home.spotifyWindowTitle);
  assert.equal(home.sections.find(section => section.id === 'home-events').presentation.windowTitle, site.home.eventsWindowTitle);
  assert.equal(home.sections.find(section => section.id === 'home-social-links').presentation.windowTitle, site.home.socialWindowTitle);
});

test('Homepage gadget defaults and featured release are preserved', () => {
  for (const key of ['photos','dates','stickyNote']) assert.deepEqual(homepageGadgets[key], gadgets[key]);
  // Radio and Purble were intentionally enabled in canonical content after the legacy fixture was captured. [OpenCode, 2026-11-24]
  assert.deepEqual(homepageGadgets.funWidgets, {
    showBarrelRoll: false,
    showBubbleSlider: true,
    showMusicPlayer: true,
    showPurblePlace: false
  });
  const featured = homepageGadgets.featuredRelease;
  assert.equal(featured.title, site.home.featuredAlbumTitle);
  assert.equal(featured.description, site.home.featuredAlbumMeta);
  assert.equal(featured.artwork, '/media/images/teb-cover.webp');
  assert.ok(fs.existsSync(path.join(root, featured.artwork.replace(/^\//, ''))));
  assert.equal(featured.linkText, site.home.featuredLinkText);
  assert.equal(featured.url, site.home.featuredLinkUrl);
  assert.equal(homepageGadgets.shutdownRedirectUrl, site.home.shutdownRedirectUrl);
});

test('Site identity, favicon and footer are retained', () => {
  assert.equal(canonicalSite.siteName, site.siteName);
  assert.equal(canonicalSite.favicon, site.favicon);
  assert.equal(home.templateData, undefined);
  assert.equal(canonicalSite.footerText, site.footerText);
  assert.equal(album.templateData.footerText, site.footerText);
});

test('Album text, palette and public URL are preserved', () => {
  assert.equal(album.identity.route, '/albums/teb/');
  assert.equal(album.templateData.album.title, site.album.title);
  assert.equal(album.templateData.album.windowTitle, site.album.windowTitle);
  assert.equal(album.templateData.album.artistLine, site.album.artistLine);
  // Canonical album eyebrow includes the year; the legacy fixture was intentionally updated. [OpenCode, 2026-11-24]
  assert.equal(album.templateData.album.eyebrow, '08/21/2026');
  const albumQuote = album.sections.find(section => section.id === 'album-statement');
  assert.equal(albumQuote.type, 'quote');
  assert.equal(albumQuote.content.text, site.album.bio);
  assert.deepEqual(wallpapers.presets.find(preset => preset.id === 'album-amber').palette, {
    ink: '#0a0806', dark: '#22160d', earth: '#634123', caramel: '#bd8b4e', cream: '#fef5de'
  });
});

test('All seven Album audio filenames and LRC file links match the canonical release', () => {
  const original = legacyTracks();
  const player = album.templateData.player;
  const migrated = player.tracks;
  assert.equal(migrated.length, original.length);
  assert.equal(player.audioBase, 'https://github.com/mirrorlesssmoke/fsfm/releases/download/teb');
  assert.equal(player.behaviour.preload, 'none');
  for (let index = 0; index < original.length; index += 1) {
    assert.equal(migrated[index].title, original[index].title);
    const number = String(index + 1).padStart(2, '0');
    assert.match(migrated[index].audioUrl, new RegExp(`^teb-${number}-[a-z0-9-]+\\.mp3$`));
    const slug = migrated[index].audioUrl.replace(/\.mp3$/, '');
    const expectedLrc = original[index].title === 'CLEVELAND Z'
      ? 'lyrics/instrumental.lrc'
      : `lyrics/${slug}.lrc`;
    assert.equal(migrated[index].lyricsFile, expectedLrc);
    assert.equal(migrated[index].instrumental, original[index].instrumental);
    assert.equal(fs.existsSync(path.join(root, expectedLrc)), true);
  }
});

test('Original Homepage wallpaper names are retained and images are self-hosted', () => {
  const legacy = readJson('test/fixtures/legacy/wallpapers.json');
  for (const item of legacy) {
    const preset = wallpapers.presets.find(entry => entry.name === item.name);
    assert.ok(preset, `legacy theme ${item.name} should exist`);
    assert.match(preset.imageUrl, /^\/media\/images\/wallpaper-[a-z0-9-]+\.(?:webp|png|jpg)$/, `wallpaper ${item.name} should use a local image`);
    assert.ok(fs.existsSync(path.join(root, preset.imageUrl.replace(/^\//, ''))), `local wallpaper for ${item.name} should exist`);
  }
  assert.doesNotMatch(JSON.stringify(wallpapers), /ibb\.co|imgbb/i);
});
