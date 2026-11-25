import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderHomepage } from '../src/render/homepage.mjs';
import { renderPage } from '../src/render/page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const homepage = readJson('content/v13/homepage.json');
const site = readJson('content/v13/site.json');
const wallpapers = readJson('content/v13/wallpapers.json');
const pages = [homepage, readJson('content/v13/albums/the-early-bird.json')];
const html = renderHomepage(homepage, { site, pages, wallpapers });
const previewHtml = renderHomepage(homepage, { site, pages, wallpapers, preview: true });

const gadgets = [
  'gadget-clock', 'gadget-calendar', 'gadget-now-playing', 'gadget-photos',
  'gadget-dates', 'gadget-note', 'gadget-barrel-roll', 'gadget-bubbles',
  'gadget-radio', 'gadget-purble'
];

test('Homepage renders through the dedicated V13 Vista desktop shell', () => {
  assert.match(html, /<body class="template-homepage" data-template="homepage"/);
  assert.match(html, /class="taskbar"/);
  assert.match(html, /class="[^"]*\baero-window hero-window\b[^"]*"/);
  assert.doesNotMatch(html, /id="fsfmBootScreen"|class="fsfm-boot-overlay"/);
  assert.match(html, /id="wallA"/);
  assert.match(html, /id="wallB"/);
  assert.match(html, /id="bgCanvas"/);
  assert.doesNotMatch(html, /class="site-shell"/);
});

test('Homepage visible copy and section ordering are preserved', () => {
  const expected = [
    'Fake Space Fog Machine', 'jesse freaking scarsbrook', '@mirrorlesssmoke',
    "SEASON&#39;S GREETINGS", 'THE EARLY BIRD....', 'FAKE SPACE FOG MACHINE',
    'HOW GOES IT?', 'THANK YOU FOR LISTENING', 'HI GUY',
    'THE KINDA DEALS THAT MAKE Ü WANNA BOOGIE', 'ABOUT FSFM',
    'FSFM ON SPOTIFY', 'ON THE HORIZON', 'FIND FSFM',
    'Fake Space Fog Machine is a fully independent artist based in the United Kingdom who doesn&#39;t know how to write about himself in the third person.'
  ];
  for (const value of expected) assert.ok(html.includes(value), `Homepage output should include ${value}`);
  const order = ['id="home-marquee"', 'id="home-about"', 'id="home-spotify"', 'id="home-events"', 'id="home-social"'];
  const positions = order.map((token) => html.indexOf(token));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('All original Homepage desktop gadgets are included in the Homepage template only', () => {
  for (const id of gadgets) assert.ok(html.includes(`id="${id}"`), `Missing gadget ${id}`);
  const albumRecord = readJson('content/v13/albums/the-early-bird.json');
  const albumHtml = renderPage(albumRecord, { site, pages, wallpapers });
  assert.doesNotMatch(albumHtml, /id="fsfmGadgets"|id="gadget-clock"|id="gadget-radio"/);
  assert.match(fs.readFileSync(path.join(root, 'src/styles/homepage-vista.css'), 'utf8'), /@media \(min-width: 1180px\) and \(min-height: 600px\)/);
  assert.match(fs.readFileSync(path.join(root, 'src/styles/homepage-vista.css'), 'utf8'), /@media \(max-width: 1179px\), \(max-height: 599px\)/);
});

test('Radio remains user-initiated and Purble Place remains a deferred, dismissible overlay', () => {
  assert.match(html, /id="homeMusicAudio" preload="none" loop/);
  assert.doesNotMatch(html.match(/<audio[^>]*id="homeMusicAudio"[^>]*>/)?.[0] || '', /autoplay/i);
  assert.match(html, /id="purbleFrame" title="Purble Place game" src="about:blank" data-src="https:\/\/www\.play-games\.com\/iframe\/37376\.html"/);
  assert.match(html, /id="purbleCloseButton"/);
  assert.match(html, /Open Purble Place in a new tab/);
  assert.match(html, /id="barrelRollButton"/);
  assert.match(html, /id="bubbleRateSlider"[^>]*value="50"/);
  assert.match(html, /https:\/\/github\.com\/jesseiskewl01\/fsfm\/raw\/refs\/heads\/main\/audio\/groovy%20loopable\.mp3/);
});

test('Featured release and shutdown behaviour use the CMS-configured values', () => {
  assert.match(html, /The Early Bird\.\.\.\./);
  assert.match(html, /Debut album/);
  assert.match(html, /OUT NOW\.\.\.\./);
  assert.match(html, /https:\/\/open\.spotify\.com\/album\/0clOFZSG1MHTVtK9DAjUOe/);
  assert.match(html, /https:\/\/open\.spotify\.com\/track\/2CnrJj6Jz4vSe5E1hsWtpg/);
  assert.match(html, /id="featuredAlbumCover" src="\/media\/images\/cover\.png"/);
});

test('Wallpaper runtime includes the four original Vista identities and both cycle modes', () => {
  for (const name of ['Violet Haze', 'Aqua Glass', 'Solar Flare', 'Rose Bloom']) assert.ok(html.includes(name));
  for (const preset of wallpapers.presets.filter((item) => item.family === 'vista')) assert.ok(html.includes(preset.imageUrl));
  const desktopScript = fs.readFileSync(path.join(root, 'src/client/homepage-desktop.js'), 'utf8');
  assert.match(desktopScript, /cycle\.mode === 'random'/);
  assert.match(desktopScript, /applyTheme\(currentTheme \+ 1\)/);
  assert.match(desktopScript, /cycleSettings\.enabled/);
  assert.match(desktopScript, /configuredBubbleLevel/);
  assert.doesNotMatch(desktopScript, /Number\(runtimeConfig\.bubbleDefault\) \|\| 50/);
  assert.ok(desktopScript.indexOf('var incoming = wallBack;') < desktopScript.indexOf('incoming.style.backgroundSize'));
});

test('Wallpaper and ambient effects respect reduced motion and visibility', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles/homepage-vista.css'), 'utf8');
  const desktopScript = fs.readFileSync(path.join(root, 'src/client/homepage-desktop.js'), 'utf8');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(desktopScript, /prefers-reduced-motion: reduce/);
  assert.match(desktopScript, /document\.hidden/);
  assert.match(desktopScript, /runtimeConfig\.effects\?\.backgroundEffects !== false/);
});

test('Homepage metadata is crawlable, canonical and correctly identified as a MusicGroup', () => {
  assert.match(html, /<title>Fake Space Fog Machine<\/title>/);
  assert.match(html, /name="description" content="Land of the free"/);
  assert.match(html, /name="robots" content="index, follow"/);
  assert.match(html, /rel="canonical" href="https:\/\/fsfm\.port82\.net\/"/);
  assert.match(html, /property="og:title" content="Fake Space Fog Machine"/);
  assert.match(html, /"@type":"MusicGroup"/);
  assert.match(html, /<main class="wrap" id="main-content">/);
  assert.match(previewHtml, /name="robots" content="noindex, nofollow"/);
});

test('Preview keeps the Spotify embed but avoids loading the live Bandsintown script', () => {
  assert.match(previewHtml, /src="https:\/\/open\.spotify\.com\/embed\/artist\//);
  assert.match(previewHtml, /Bandsintown event widget preview/);
  assert.doesNotMatch(previewHtml, /<script src="\/assets\/bandsintown\.js"/);
  assert.match(html, /<script src="\/assets\/bandsintown\.js" defer><\/script>/);
});

test('Homepage CMS configuration exposes content, visibility and gadget controls', () => {
  const config = fs.readFileSync(path.join(root, '.pages.yml'), 'utf8');
  for (const field of [
    'component: homepageAppearance', 'name: desktopHero', 'name: desktopGadgets',
    'label: Desktop gadget content', 'name: photos', 'name: dates', 'name: stickyNote',
    'name: funWidgets', 'name: visibility', 'name: showClock', 'name: showCalendar',
    'name: showFeaturedRelease', 'name: showPhotos', 'name: showDates',
    'name: showStickyNote', 'name: radioAudioUrl', 'name: radioBpm', 'name: bubbleDefault',
    'name: purblePlaceUrl', 'name: featuredRelease'
  ]) assert.ok(config.includes(field), `CMS config is missing ${field}`);
});

test('Marquee copy is present in generated HTML before client enhancement', () => {
  const messages = homepage.sections.find((section) => section.type === 'marquee').content.messages;
  for (const message of messages) assert.ok(html.includes(message.replaceAll('&', '&amp;').replaceAll("'", '&#39;')), `Static HTML should contain ${message}`);
  assert.match(html, /id="marqueeTrack" role="group"/);
  assert.match(html, /aria-hidden="true"/);
});

test('Homepage event window keeps one padding container and preview mode avoids third-party events', () => {
  const eventWindow = previewHtml.slice(previewHtml.indexOf('id="home-events"'), previewHtml.indexOf('id="home-social"'));
  assert.match(eventWindow, /class="window-body bit-container"><div class="component-fallback">Bandsintown event widget preview/);
  assert.doesNotMatch(eventWindow, /window-body bit-container"><div class="bit-container"/);
});

test('Homepage custom wallpaper options reach the desktop runtime and Aurora has its own preset background', () => {
  const customPage = {
    ...homepage,
    appearance: {
      ...homepage.appearance,
      wallpaper: { mode: 'custom', customImage: '/media/images/custom.webp', customFit: 'contain', customPosition: 'top-left', presets: homepage.appearance.wallpaper.presets }
    }
  };
  const customHtml = renderHomepage(customPage, { site, pages, wallpapers });
  assert.match(customHtml, /"fit":"contain","position":"top left"/);
  const auroraPage = {
    ...homepage,
    appearance: { ...homepage.appearance, wallpaper: { mode: 'preset', preset: 'aurora' } }
  };
  const auroraHtml = renderHomepage(auroraPage, { site, pages, wallpapers });
  assert.match(auroraHtml, /radial-gradient\(ellipse at 18% 18%/);
});


test('Homepage interface labels are CMS-editable and render from the canonical record', () => {
  const configured = JSON.parse(JSON.stringify(homepage));
  const parts = configured.appearance.parts;
  // The default boot part is retired, but the part definition stays editable.
  parts.bootOverlay.enabled = true;
  Object.assign(parts.bootOverlay.content, {
    bootLoading: 'DESKTOP STARTING',
    bootCaption: 'WELCOME TO THE STRANGE INTERNET'
  });
  Object.assign(parts.shutdownOverlay.content, {
    shutdownTitle: 'See you later.',
    shutdownMessage: 'The desktop is powering down.'
  });
  parts.desktopTaskbar.content.homeNavigationLabel = 'Start';
  Object.assign(parts.desktopGadgets.content.labels, {
    clock: 'Local Time',
    pictureFrame: 'Photo Window',
    barrelRollButton: 'SPIN THE DESKTOP',
    bubbleFrequencyLabel: 'BUBBLE DENSITY',
    radioPlay: 'START RADIO',
    purblePlaceButton: 'LAUNCH GAME'
  });
  const customized = renderHomepage(configured, { site, pages: [configured, ...pages.slice(1)], wallpapers });
  for (const value of [
    'DESKTOP STARTING', 'WELCOME TO THE STRANGE INTERNET', 'See you later.',
    'The desktop is powering down.', 'Start', 'Local Time', 'Photo Window',
    'SPIN THE DESKTOP', 'BUBBLE DENSITY', 'START RADIO', 'LAUNCH GAME'
  ]) assert.ok(customized.includes(value), `Customized Homepage should render ${value}`);
  const config = fs.readFileSync(path.join(root, '.pages.yml'), 'utf8');
  for (const field of [
    'name: bootOverlay', 'label: Boot overlay content', 'name: bootLoading',
    'name: bootWelcome', 'name: bootReady', 'name: bootCaption',
    'name: shutdownOverlay', 'label: Shutdown content', 'name: shutdownTitle',
    'name: shutdownMessage', 'name: desktopTaskbar', 'label: Taskbar content',
    'name: homeNavigationLabel', 'name: labels', 'name: clock', 'name: calendar',
    'name: pictureFrame', 'name: importantDates', 'name: stickyNote',
    'name: barrelRollButton', 'name: bubbleFrequencyLabel', 'name: radioPlay',
    'name: radioPause', 'name: purblePlaceButton'
  ]) assert.ok(config.includes(field), `CMS config is missing ${field}`);
});

test('Package scripts expose only the canonical build and preview commands', () => {
  const pkg = readJson('package.json');
  assert.equal(pkg.scripts.build, 'node scripts/build-v13.mjs');
  assert.equal(pkg.scripts.preview, undefined);
  assert.equal(pkg.scripts['build:legacy'], undefined);
  assert.equal(pkg.scripts['preview:v13:templates'], undefined);
  for (const [name, value] of Object.entries(pkg.scripts)) {
    assert.doesNotMatch(name, /stage[3-6]|legacy/i, `${name} should not be exposed as an npm script`);
    assert.doesNotMatch(value, /build-v13-template-previews\.mjs/i, `${name} should not expose the stage-era template preview builder`);
  }
});

 
test('Homepage hero titlebar uses the site favicon and the taskbar uses one page menu', () => {
  assert.match(html, /class="hero-favicon" src="\/media\/images\/asadadasdges-removebg-preview\.png"/);
  assert.match(html, /<details class="task-menu">/);
  assert.match(html, /<span>Home<\/span>/);
  assert.match(html, /<span>Album<\/span>/);
  assert.doesNotMatch(html, /class="task-button/);
});


test('Homepage and reusable page templates share a pointer-revealed scrollbar system', () => {
  const homepageCss = fs.readFileSync(path.join(root, 'src/styles/homepage-vista.css'), 'utf8');
  const pageCss = fs.readFileSync(path.join(root, 'src/styles/v13.css'), 'utf8');
  for (const css of [homepageCss, pageCss]) {
    assert.match(css, /\*::-webkit-scrollbar \{ width: 10px; height: 10px; \}/);
    assert.match(css, /scrollbar-width: thin/);
    assert.match(css, /\*::-webkit-scrollbar-track,\s*\*::-webkit-scrollbar-thumb \{ background: transparent; border-color: transparent; box-shadow: none; \}/);
    assert.match(css, /html\.scrollbar-visible/);
  }
  assert.match(homepageCss, /html\.scrollbar-visible \*::-webkit-scrollbar-thumb \{[^}]*rgba\(var\(--glass-rgb\),\.42\)[^}]*rgba\(var\(--deep-rgb\),\.46\)/);
  assert.match(homepageCss, /backdrop-filter: blur\(5px\)/);
  assert.match(pageCss, /html:has\(body\.template-album\)::-webkit-scrollbar/);
  assert.match(pageCss, /html\.scrollbar-visible:has\(body\.template-album\) \*::-webkit-scrollbar-thumb \{[^}]*#bd8b4e 46%, #634123 54%/);
});

test('Homepage runtime carries a validated BPM for beat-synced orb flashes', () => {
  assert.match(html, /"radioBpm":82/);
  assert.match(html, /groovy%20loopable\.mp3/);
  const interactions = fs.readFileSync(path.join(root, 'src/client/homepage-interactions.js'), 'utf8');
  assert.match(interactions, /var bpm=Math\.max\(40,Math\.min\(240,Number\(homeRuntime\.radioBpm\)\|\|82\)\)/);
  assert.match(interactions, /var beatSeconds=60\/bpm/);
  assert.match(interactions, /index%4===1\|\|index%4===3/);
  assert.match(interactions, /phase<0\.28/);
});
