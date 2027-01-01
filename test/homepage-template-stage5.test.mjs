import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderHomepage } from '../src/render/homepage.mjs';
import { renderPage } from '../src/render/page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const homepage = readJson('content/site/homepage.json');
const site = readJson('content/site/site.json');
const wallpapers = readJson('content/site/wallpapers.json');
const pages = [homepage, readJson('content/site/albums/the-early-bird.json')];
const html = renderHomepage(homepage, { site, pages, wallpapers });
const previewHtml = renderHomepage(homepage, { site, pages, wallpapers, preview: true });

const gadgets = [
  'gadget-clock', 'gadget-calendar', 'gadget-now-playing', 'gadget-photos',
  'gadget-dates', 'gadget-note', 'gadget-barrel-roll', 'gadget-bubbles',
  'gadget-radio', 'gadget-purble'
];

test('Homepage renders through the dedicated Vista desktop shell', () => {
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
    'FSFM ON SPOTIFY', 'ON THE HORIZON', 'FSFM DISCORD', 'FIND FSFM',
    'Come on down to Lazytown.',
    'Fake Space Fog Machine is the solo music project of Jesse Scarsbrook',
    'a fully independent artist based in the United Kingdom who still doesn&#39;t know how to write about himself in the third person.'
  ];
  for (const value of expected) assert.ok(html.includes(value), `Homepage output should include ${value}`);
  const order = ['id="home-marquee"', 'id="home-about"', 'id="home-spotify"', 'id="home-discord"', 'id="home-events"', 'id="home-social"'];
  const positions = order.map((token) => html.indexOf(token));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  assert.match(html, /<link rel="author" href="\/humans\.txt">/);
});

test('Homepage social icons include Genius with its brand mark', () => {
  assert.match(html, /aria-label="Genius"/);
  assert.match(html, /https:\/\/genius\.com\/artists\/Fake-space-fog-machine/);
  assert.match(html, /M0 6\.827c0 2\.164/);
  // The X glyph was replaced by the original Twitter bird. [Jesse + OpenCode, 2026-12-12]
  assert.match(html, /M23\.953 4\.57/);
  assert.doesNotMatch(html, /M14\.234 10\.162/);
});

test('Homepage social links render in the curated order', () => {
  const start = html.indexOf('id="home-social"');
  const end = html.indexOf('</section>', start);
  const socialHtml = html.slice(start, end);
  const labels = [...socialHtml.matchAll(/<a class="icon-orb"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['Genius', 'Instagram', 'Bandcamp', 'YouTube', 'TikTok', 'Twitter']);
});

test('All original Homepage desktop gadgets are included in the Homepage template only', () => {
  for (const id of gadgets) assert.ok(html.includes(`id="${id}"`), `Missing gadget ${id}`);
  const albumRecord = readJson('content/site/albums/the-early-bird.json');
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
  assert.match(html, /id="bubbleRateSlider"[^>]*value="0"/);
  assert.doesNotMatch(html, /id="bubbleRateValue"|gadget-range-output|OFF · 0|DEFAULT · 1×/);
  assert.match(html, /https:\/\/github\.com\/mirrorlesssmoke\/fsfm\/releases\/download\/misc\/groovy-loopable\.mp3/);
});

test('Featured release and shutdown behaviour use the CMS-configured values', () => {
  assert.match(html, /The Early Bird\.\.\.\./);
  assert.match(html, /Debut album/);
  assert.match(html, /OUT NOW\.\.\.\./);
  assert.match(html, /https:\/\/open\.spotify\.com\/album\/0clOFZSG1MHTVtK9DAjUOe/);
  assert.match(html, /https:\/\/open\.spotify\.com\/track\/2CnrJj6Jz4vSe5E1hsWtpg/);
  assert.match(html, /id="featuredAlbumCover" src="\/media\/images\/teb-cover\.webp"/);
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
  assert.match(html, /<title>Fake Space Fog Machine \| Music by Jesse Scarsbrook<\/title>/);
  assert.match(html, /name="description" content="Official home of Fake Space Fog Machine/);
  assert.match(html, /name="robots" content="index, follow"/);
  assert.match(html, /rel="canonical" href="https:\/\/fsfm\.port82\.net\/"/);
  assert.match(html, /property="og:title" content="Fake Space Fog Machine \| Music by Jesse Scarsbrook"/);
  assert.match(html, /property="og:image" content="https:\/\/fsfm\.port82\.net\/media\/images\/favicon\.png"/);
  assert.doesNotMatch(html, /property="og:image:width"/);
  assert.doesNotMatch(html, /property="og:image:height"/);
  assert.match(html, /name="twitter:card" content="summary"/);
  assert.match(html, /"@type":"MusicGroup"/);
  assert.match(html, /<main class="wrap" id="main-content">/);
  assert.match(previewHtml, /name="robots" content="noindex, nofollow"/);
});

test('Preview shows local media placeholders and avoids loading third-party scripts', () => {
  assert.match(previewHtml, /Bandsintown event widget preview/);
  assert.match(previewHtml, /data-embed-facade/);
  assert.doesNotMatch(previewHtml, /<iframe[^>]+open\.spotify\.com/);
  assert.doesNotMatch(previewHtml, /<iframe[^>]+discord\.com\/widget/);
  assert.doesNotMatch(previewHtml, /<script src="\/assets\/bandsintown\.js"/);
  assert.doesNotMatch(previewHtml, /<script src="\/assets\/embed-facade\.js"/);
  assert.match(html, /<script src="\/assets\/embed-facade\.js" defer><\/script>/);
  assert.doesNotMatch(html, /<script src="\/assets\/bandsintown\.js"/);
});

test('Homepage embeds show frozen provider screenshots instead of live frames', () => {
  for (const image of ['spotify-artist.png', 'discord-server.png', 'bandsintown-events.png']) {
    assert.match(html, new RegExp(`<img class="embed-facade-poster" src="/media/images/embed-previews/${image.replace('.', '\\.')}"`));
  }
  assert.match(html, /embed-facade-has-poster/);
  assert.doesNotMatch(html, /<iframe[^>]+open\.spotify\.com/);
  assert.doesNotMatch(html, /<iframe[^>]+discord\.com\/widget/);
});

test('Homepage CMS configuration exposes content, visibility and gadget controls', () => {
  const config = fs.readFileSync(path.join(root, '.pages.yml'), 'utf8');
  for (const field of [
    'component: homepageAppearance', 'name: desktopHero', 'name: desktopGadgets',
    'label: Desktop gadget content', 'name: photos', 'name: dates', 'name: stickyNote',
    'name: funWidgets', 'name: visibility', 'name: showClock', 'name: showCalendar',
    'name: showFeaturedRelease', 'name: showPhotos', 'name: showDates',
    'name: showStickyNote', 'name: soundPlayer', 'name: musicUrl', 'name: musicLoop', 'name: bpm',
    'name: effectUrls', 'name: shuffle', 'name: repeatBehavior', 'name: bubbleDefault',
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
    radioPlay: 'START RADIO',
    purblePlaceButton: 'LAUNCH GAME'
  });
  const customized = renderHomepage(configured, { site, pages: [configured, ...pages.slice(1)], wallpapers });
  for (const value of [
    'DESKTOP STARTING', 'WELCOME TO THE STRANGE INTERNET', 'Start', 'Local Time',
    'Photo Window', 'SPIN THE DESKTOP', 'START RADIO', 'LAUNCH GAME'
  ]) assert.ok(customized.includes(value), `Customized Homepage should render ${value}`);
  // The shutdown overlay is retired by default, so none of its stale copy may
  // leak into crawler-visible HTML even when the part content is edited.
  assert.doesNotMatch(customized, /Goodnight\.|See you later\.|Closing the FSFM desktop/);
  const config = fs.readFileSync(path.join(root, '.pages.yml'), 'utf8');
  for (const field of [
    'name: bootOverlay', 'label: Boot overlay content', 'name: bootLoading',
    'name: bootWelcome', 'name: bootReady', 'name: bootCaption',
    'name: shutdownOverlay', 'label: Shutdown content', 'name: shutdownTitle',
    'name: shutdownMessage', 'name: desktopTaskbar', 'label: Taskbar content',
    'name: homeNavigationLabel', 'name: labels', 'name: clock', 'name: calendar',
    'name: pictureFrame', 'name: importantDates', 'name: stickyNote',
    'name: barrelRollButton', 'name: radioPlay',
    'name: radioPause', 'name: purblePlaceButton'
  ]) assert.ok(config.includes(field), `CMS config is missing ${field}`);
});

test('Package scripts expose only the canonical build and preview commands', () => {
  const pkg = readJson('package.json');
  assert.equal(pkg.scripts.build, 'node scripts/build.mjs');
  assert.equal(pkg.scripts.preview, 'node scripts/build.mjs --preview');
  assert.equal(pkg.scripts['preview:drafts'], 'node scripts/build.mjs --preview --include-drafts');
  assert.equal(pkg.scripts['build:legacy'], undefined);
  assert.equal(pkg.scripts['preview:templates'], undefined);
  for (const [name, value] of Object.entries(pkg.scripts)) {
    assert.doesNotMatch(name, /stage[3-6]|legacy/i, `${name} should not be exposed as an npm script`);
    assert.doesNotMatch(value, /template-previews\.mjs/i, `${name} should not expose the stage-era template preview builder`);
  }
});

 
test('Homepage hero titlebar uses the site favicon and the taskbar uses one page menu', () => {
  assert.match(html, /class="hero-favicon" src="\/media\/images\/favicon\.png"/);
  assert.match(html, /<details class="task-menu">/);
  assert.match(html, /<span>Home<\/span>/);
  assert.ok(html.includes('<span>' + pages[1].publishing.navigationLabel + '</span>'));
  assert.doesNotMatch(html, /class="task-button/);
});


test('Homepage and reusable page templates share an always-on frosted scrollbar', () => {
  const homepageCss = fs.readFileSync(path.join(root, 'src/styles/homepage-vista.css'), 'utf8');
  const pageCss = fs.readFileSync(path.join(root, 'src/styles/site.css'), 'utf8');
  const interactions = fs.readFileSync(path.join(root, 'src/client/homepage-interactions.js'), 'utf8');
  const runtime = fs.readFileSync(path.join(root, 'src/client/runtime.js'), 'utf8');
  for (const css of [homepageCss, pageCss]) {
    assert.match(css, /\*::-webkit-scrollbar \{ width: 12px; height: 12px; \}/);
    assert.match(css, /scrollbar-color: rgba\(/);
    assert.match(css, /\*::-webkit-scrollbar-thumb \{[^}]*backdrop-filter: blur\(8px\) saturate\(160%\)/);
    assert.doesNotMatch(css, /scrollbar-visible/);
  }
  assert.doesNotMatch(interactions, /scrollbar-visible|pointermove/);
  assert.doesNotMatch(runtime, /scrollbar-visible|pointermove/);
  assert.match(homepageCss, /\*::-webkit-scrollbar-thumb \{[^}]*rgba\(var\(--glass-rgb\),\.62\)[^}]*rgba\(var\(--deep-rgb\),\.56\)/);
  assert.match(pageCss, /html:has\(body\.template-album\)::-webkit-scrollbar/);
  assert.match(pageCss, /html:has\(body\.template-album\)::-webkit-scrollbar,[\s\S]*?width: 12px; height: 12px;/);
  assert.match(pageCss, /body\.template-album \*::-webkit-scrollbar-thumb \{[^}]*background: rgba\(244,239,230,\.28\)/);
  assert.doesNotMatch(pageCss, /body\.template-album \*::-webkit-scrollbar-thumb \{[^}]*#bd8b4e 42%, #634123 56%/);
});

test('Homepage header renders a centred emoji orb with a validated sound player', () => {
  const withIcon = JSON.parse(JSON.stringify(homepage));
  withIcon.appearance.parts.desktopTaskbar.content.icon = '🪩';
  const iconHtml = renderHomepage(withIcon, { site, pages, wallpapers });
  const blankIcon = JSON.parse(JSON.stringify(homepage));
  blankIcon.appearance.parts.desktopTaskbar.content.icon = '';
  const blankHtml = renderHomepage(blankIcon, { site, pages, wallpapers });
  assert.match(html, /data-header-sound aria-pressed="false"/);
  assert.match(iconHtml, /class="header-sound-icon" aria-hidden="true">🪩</);
  assert.doesNotMatch(blankHtml, /class="header-sound-icon"/);
  assert.match(blankHtml, /"icon":""/);
  assert.match(html, /id="fsfmHeaderSoundConfig">\{"enabled":true,"mode":"music"/);
  assert.match(html, /"soundPlayer":\{/);
  assert.match(html, /"bpm":82/);
  assert.match(html, /"mode":"music"/);
  assert.match(html, /"musicLoop":true/);
  assert.match(html, /groovy-loopable\.mp3/);
  assert.match(html, /<script src="\/assets\/header-sound-player\.js" defer><\/script>/);
  const soundPlayer = fs.readFileSync(path.join(root, 'src/client/header-sound-player.js'), 'utf8');
  assert.match(soundPlayer, /var bpm=Math\.max\(40,Math\.min\(240,Number\(sound\.bpm\)\|\|82\)\)/);
  assert.match(soundPlayer, /var beatSeconds=60\/bpm/);
  assert.match(soundPlayer, /index%4===1\|\|index%4===3/);
  assert.match(soundPlayer, /stabOrb\(\)/);
  assert.match(soundPlayer, /120\/bpm/);
});

test('Sound effect mode exposes shuffle and repeat behavior with sanitized URLs', () => {
  const configured = JSON.parse(JSON.stringify(homepage));
  const sound = configured.appearance.parts.desktopTaskbar.content.soundPlayer;
  Object.assign(sound, {
    mode: 'sound-effect',
    musicUrl: 'http://insecure.example/song.mp3',
    effectUrls: ['https://media.example/one.mp3', 'javascript:alert(1)', 'https://media.example/two.mp3'],
    shuffle: true,
    repeatBehavior: 'overlap'
  });
  const effectHtml = renderHomepage(configured, { site, pages: [configured, ...pages.slice(1)], wallpapers });
  assert.match(effectHtml, /"soundPlayer":\{/);
  assert.match(effectHtml, /"mode":"sound-effect"/);
  assert.match(effectHtml, /"shuffle":true/);
  assert.match(effectHtml, /"repeatBehavior":"overlap"/);
  assert.match(effectHtml, /"effectUrls":\["https:\/\/media\.example\/one\.mp3","https:\/\/media\.example\/two\.mp3"\]/);
  assert.doesNotMatch(effectHtml, /javascript:alert\(1\)/);
  assert.doesNotMatch(effectHtml, /http:\/\/insecure\.example/);
  const soundPlayer = fs.readFileSync(path.join(root, 'src/client/header-sound-player.js'), 'utf8');
  assert.match(soundPlayer, /repeat==='cut'\) stopEffects\(\)/);
  assert.match(soundPlayer, /repeat==='do-nothing'&&activeEffects\.length/);
  assert.match(soundPlayer, /shuffle\?effectUrls\[Math\.floor\(Math\.random\(\)\*effectUrls\.length\)\]/);
});

test('Album pages own their header icon and sound player instead of inheriting the homepage orb', () => {
  const album = readJson('content/site/albums/the-early-bird.json');
  const albumSound = album.appearance.parts.siteHeader.content.soundPlayer;
  const albumHtml = renderPage(album, { site, pages, wallpapers });
  assert.match(albumHtml, /class="global-header"/);
  assert.ok(albumHtml.includes(`class="header-sound-icon" aria-hidden="true">${album.appearance.parts.siteHeader.content.icon}</`), 'Album renders its own header icon.');
  assert.ok(albumHtml.includes(`id="fsfmHeaderSoundConfig">{"enabled":true,"mode":"${albumSound.mode}"`), 'Album renders its own sound mode.');
  assert.match(albumHtml, /<script src="\/assets\/header-sound-player\.js" defer><\/script>/);
  assert.doesNotMatch(albumHtml, /data-header-sound aria-pressed="false"[^>]*class="[^"]*start-orb/);

  const configured = JSON.parse(JSON.stringify(album));
  const sound = configured.appearance.parts.siteHeader.content.soundPlayer;
  Object.assign(sound, {
    mode: 'sound-effect',
    effectUrls: ['https://media.example/dawn.mp3'],
    shuffle: false,
    repeatBehavior: 'do-nothing',
    bpm: 120
  });
  configured.appearance.parts.siteHeader.content.icon = '🌄';
  const changedHtml = renderPage(configured, { site, pages: [homepage, configured], wallpapers });
  assert.match(changedHtml, /class="header-sound-icon" aria-hidden="true">🌄</);
  assert.match(changedHtml, /"mode":"sound-effect"/);
  assert.match(changedHtml, /"effectUrls":\["https:\/\/media\.example\/dawn\.mp3"\]/);
  assert.match(changedHtml, /"repeatBehavior":"do-nothing"/);
  assert.doesNotMatch(changedHtml, /🪩/);
});

test('homepage shows a one-time dismissible desktop note on mobile and tablet only', () => {
  const vistaCss = fs.readFileSync(path.join(root, 'src/styles/homepage-vista.css'), 'utf8');
  const client = fs.readFileSync(path.join(root, 'src/client/homepage-interactions.js'), 'utf8');
  assert.match(html, /<div class="desktop-popup" id="desktopPopup" role="dialog" aria-modal="true" aria-labelledby="desktopPopupTitle" hidden>/);
  assert.match(html, /<div class="desktop-popup-backdrop" id="desktopPopupBackdrop"><\/div>/);
  assert.match(html, /<button type="button" class="desktop-popup-close" id="desktopPopupClose" aria-label="Close note">×<\/button>/);
  assert.match(html, /<h2 id="desktopPopupTitle">hold your horses!<\/h2>/);
  assert.match(html, /hey!! welcome to my website/);
  assert.match(html, /<p class="desktop-popup-sign">- jesse<\/p>/);
  assert.doesNotMatch(html, /desktop-popup-kicker/);
  assert.match(vistaCss, /\.desktop-popup \{\s*display: none;/);
  assert.match(vistaCss, /background: #f6f3ea; color: #162a38;/);
  assert.match(vistaCss, /background: rgba\(3, 12, 18, \.72\);/);
  assert.match(vistaCss, /@media \(max-width: 1179px\), \(max-height: 599px\) \{[\s\S]*?\.desktop-popup:not\(\[hidden\]\) \{ display: flex; \}/);
  assert.match(client, /desktopPopupClose\.addEventListener\('click', dismissDesktopPopup\)/);
  assert.match(client, /desktopPopupBackdrop\.addEventListener\('click', dismissDesktopPopup\)/);
  assert.match(client, /fsfm_desktop_popup_seen_v2/);
  assert.match(client, /window\.localStorage\.setItem\(desktopPopupKey, '1'\)/);
});
