import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const css = read('src/styles/homepage-vista.css');
const albumCss = read('src/styles/site.css');
const gadgets = read('src/client/homepage-gadgets.js');
const embedFacade = read('src/client/embed-facade.js');
const desktop = read('src/client/homepage-desktop.js');
const interactions = read('src/client/homepage-interactions.js');
const soundPlayer = read('src/client/header-sound-player.js');
const components = read('src/render/components.mjs');
const chrome = read('src/render/chrome.mjs');
const shellRender = read('src/render/shell.mjs');
const studio = read('studio/index.html');

test('third-party embed facades stay quiet: one small load control, no promo card', () => {
  assert.doesNotMatch(components, /facadeArtwork|embed-facade-card|embed-facade-eyebrow|embed-facade-title|embed-facade-subtitle|embed-facade-button|embed-facade-note/);
  assert.match(components, /class="embed-facade-load" data-embed-load aria-label="[^"]+"><span class="embed-facade-chip" aria-hidden="true"/);
  assert.match(components, /class="embed-facade-poster"/);
  assert.doesNotMatch(albumCss, /\.embed-facade-card|\.embed-facade-art|\.embed-facade-eyebrow|\.embed-facade-title|\.embed-facade-subtitle|\.embed-facade-button|\.embed-facade-note/);
  assert.match(albumCss, /\.embed-facade-chip \{[^}]*border-radius: 999px/);
  // Posters fit without cropping; Discord uses contain too so the full widget bottom stays visible.
  assert.match(albumCss, /\.embed-facade-poster \{[^}]*object-fit: contain/);
  assert.match(albumCss, /\.embed-facade-discord \.embed-facade-poster \{[^}]*object-fit: contain; object-position: top center/);
  assert.match(albumCss, /\.embed-facade \{ position: relative;[^}]*background: #121212/);
  // The chip stays invisible on the artwork and only appears for keyboard focus.
  assert.match(albumCss, /\.embed-facade-chip \{[^}]*opacity: 0/);
  assert.match(albumCss, /\.embed-facade-load:focus-visible \.embed-facade-chip \{[^}]*opacity: 1/);
  assert.doesNotMatch(albumCss, /\.embed-facade-load:hover \.embed-facade-chip/);
});

test('frozen posters offer layout-matched captures through a single picture', () => {
  assert.match(components, /function renderFacadePoster\(\{ previewImage = '', previewImageTablet = '', previewImageWideMobile = '', previewImageMobile = '' \} = \{\}\)/);
  assert.match(components, /media="\(max-width: 640px\)"/);
  assert.match(components, /media="\(max-width: 760px\)"/);
  assert.match(components, /media="\(max-width: 1024px\)"/);
  assert.match(components, /class="embed-facade-picture"/);
  // The desktop shot is the <img> fallback so every capture keeps one request.
  assert.match(components, /<img class="embed-facade-poster" src="\$\{escapeHtml\(fallback\)\}" alt="" decoding="async">/);
  // Providers and the album player all forward the variant fields.
  assert.match(components, /previewImageTablet: content\.previewImageTablet \|\| '',\s*previewImageWideMobile: content\.previewImageWideMobile \|\| '',\s*previewImageMobile: content\.previewImageMobile \|\| '',[\s\S]*?linkUrl: directEmbedUrl\(url\)/);
  assert.match(components, /previewImageTablet: spotify\.previewImageTablet \|\| '',\s*previewImageWideMobile: spotify\.previewImageWideMobile \|\| '',\s*previewImageMobile: spotify\.previewImageMobile \|\| ''/);
});

test('hover loads iframe facades and leaving restores the frozen poster', () => {
  assert.match(embedFacade, /matchMedia\('\(hover: hover\) and \(pointer: fine\)'\)/);
  assert.match(embedFacade, /var HOVER_LOAD_DELAY = 160;/);
  assert.match(embedFacade, /var HOVER_FREEZE_DELAY = 520;/);
  // Hover is bound on the frozen card for providers that can be frozen back.
  assert.match(embedFacade, /facade\.addEventListener\('pointerenter', function \(\) \{[\s\S]*?setTimeout\(function \(\) \{ loadFacade\(facade, 'hover'\); \}, HOVER_LOAD_DELAY\)/);
  // Bandsintown is included in the hover trial; it freezes back on leave.
  assert.match(embedFacade, /if \(!hoverCapable\) return;/);
  assert.match(embedFacade, /container\.setAttribute\('data-bandsintown-trigger', trigger \|\| 'click'\)/);
  assert.match(embedFacade, /function freezeBandsintown\(container\) \{[\s\S]*?getAttribute\('data-bandsintown-trigger'\) !== 'hover'\) return;/);
  assert.match(embedFacade, /container\.addEventListener\('pointerleave', function \(\) \{[\s\S]*?freezeBandsintown\(container\)/);
  // Leaving the launched frame restores the original facade after a grace period.
  assert.match(embedFacade, /frame\.addEventListener\('pointerleave', function \(\) \{[\s\S]*?freezeHoverFrame\(frame\)/);
  assert.match(embedFacade, /function freezeHoverFrame\(frame\) \{[\s\S]*?getAttribute\('data-embed-trigger'\) !== 'hover'\) return;/);
  // A focused (clicked) frame survives the pointer leaving.
  assert.match(embedFacade, /if \(document\.activeElement === frame\) return;/);
  assert.match(embedFacade, /frame\.setAttribute\('data-embed-trigger', trigger \|\| 'click'\)/);
  assert.match(embedFacade, /document\.querySelectorAll\('\[data-embed-facade\]'\)\.forEach\(bindFacade\)/);
});

test('native scrolling is left untouched so trackpads stay crisp', () => {
  assert.doesNotMatch(albumCss, /scroll-behavior:\s*smooth/);
  assert.doesNotMatch(css, /scroll-behavior:\s*smooth/);
  // Ambient bubbles yield during scroll and resume briefly after it settles.
  assert.match(desktop, /window\.addEventListener\('scroll', function\(\) \{[\s\S]*?lastScrollAt = Date\.now\(\)/);
  assert.match(desktop, /if \(Date\.now\(\) - lastScrollAt < 140\) \{ ambientFrame = 0; return; \}/);
  // The Kebab Tape field repaint is capped at 40 FPS (30 while scrolling).
  const tkt = read('src/client/tkt-pass.js');
  assert.match(tkt, /fieldLastScrollAt = Date\.now\(\)/);
  assert.match(tkt, /var minInterval = active \? \(Date\.now\(\) - fieldLastScrollAt < 140 \? 1000 \/ 30 : 1000 \/ 40\) : 1000 \/ 12/);
});

test('the Discord mark and mini-icon are lighter than the other glyphs', () => {
  assert.match(components, /item\.label === 'Discord' \? ' icon-orb-discord' : ''/);
  assert.match(css, /\.icon-orb-discord svg \{ width: 18px; height: 18px; opacity: \.88;/);
  assert.match(css, /\.discord-mark \{[^}]*font:600 19px\/1/);
  assert.match(css, /\.window-mini-icon\.discord \{[^}]*font:600 9px/);
});

test('the first wallpaper star click stops automatic cycling, and reset resumes it', () => {
  assert.match(desktop, /var cycleTimer = null;/);
  assert.match(desktop, /function stopAutomaticCycle\(\)/);
  assert.match(desktop, /function startAutomaticCycle\(\)/);
  assert.match(desktop, /cycleTimer = window\.setInterval/);
  assert.match(desktop, /star\.addEventListener\('click', function\(\)\{ stopAutomaticCycle\(\); cycleTheme\(\); \}\)/);
  assert.match(desktop, /sessionStorage\.removeItem\('fsfm_home_theme'\)/);
  assert.match(desktop, /delete document\.documentElement\.dataset\.wallpaperChoiceMade/);
  assert.match(desktop, /applyTheme\(defaultTheme\);[\s\S]*?startAutomaticCycle\(\)/);
});

test('widgets live in hero gutters and settle without overlap after a drag', () => {
  assert.doesNotMatch(gadgets, /HITBOX_PADDING|function boxAt|function liveBox/);
  assert.match(gadgets, /var COLLISION_GAP = 12;/);
  assert.match(gadgets, /document\.querySelector\('\.hero-window'\) \|\| document\.querySelector\('\.wrap'\)/);
  assert.match(gadgets, /document\.documentElement\.clientWidth \|\| window\.innerWidth/);
  assert.match(gadgets, /columnsFor\(leftRegion\)/);
  assert.match(gadgets, /columnsFor\(rightRegion\)/);
  assert.match(gadgets, /outside \/ inside \/ outside on each side/);
  assert.match(gadgets, /function settleWidgets\(anchor\)/);
  assert.match(gadgets, /settleWidgets\(widget\);[\s\S]*?savePositions\(\);/);
  assert.match(gadgets, /var clearX = dx > 0 \? heldBox\.x \+ heldBox\.width \+ gap - box\.x/);
  assert.match(gadgets, /A pushed widget is not a user-placed widget/);
  assert.match(gadgets, /Reflow is layout repair, not a user move/);
});

test('the homepage windows keep their order while the lower pair spans both columns', () => {
  assert.match(css, /@media \(min-width: 761px\) \{[\s\S]*?body\.template-homepage \.home-window-grid > \.bio-window \{[\s\S]*?grid-column:1; grid-row:3; align-self:start;/);
  assert.doesNotMatch(css, /body\.template-homepage \.home-window-grid > \.bio-window \{[^}]*position:sticky/);
  assert.match(css, /body\.template-homepage \.home-window-grid \{ display:contents; \}/);
  assert.match(css, /body\.template-homepage \.wrap > \.discord-window \{ grid-column:1 \/ -1; grid-row:4; \}/);
  assert.match(css, /body\.template-homepage \.wrap > \.events-window \{ grid-column:1 \/ -1; grid-row:5; \}/);
  assert.match(css, /body\.template-homepage \.wrap > \.social-window \{ grid-column:1 \/ -1; grid-row:6; \}/);
  assert.match(css, /body\.template-homepage \.wrap > \.site-footer \{ grid-row:7; \}/);
  assert.match(css, /body\.template-homepage:has\(\.home-window-grid > \.bio-window\[hidden\]\) \.wrap \{ grid-template-columns:minmax\(0,1fr\); \}/);
});

test('the first content windows keep a gap below the marquee', () => {
  assert.match(css, /@media \(min-width: 761px\) \{[\s\S]*?body\.template-homepage \.home-window-grid > \.bio-window,\s*body\.template-homepage \.home-window-grid > \.spotify-window \{ margin-top:20px; \}/);
});

test('the marquee auto-scrolls, can pin after 5s, and has an off switch', () => {
  assert.match(css, /\.marquee-track \{[^}]*animation-play-state: running;/);
  assert.match(css, /\.marquee\.is-marquee-stopped \.marquee-track \{ animation-play-state: paused !important; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.marquee-track \{ animation: none; \}/);
  assert.match(albumCss, /\.marquee-run \{[^}]*animation-play-state: paused;/);
  assert.match(albumCss, /\.marquee:hover \.marquee-run, \.marquee:has\(:focus-visible\) \.marquee-run \{ animation-play-state: running; \}/);
  assert.doesNotMatch(css, /\.marquee-track \{[^}]*will-change: transform/);
  // 5s hover pins; stop button / Escape turns it off.
  assert.match(components, /class="marquee-stop" data-marquee-stop/);
  assert.match(desktop, /setTimeout\(pin, 5000\)/);
  assert.match(desktop, /marquee\.classList\.add\('is-marquee-pinned'\)/);
  assert.match(desktop, /function unpin\(\)/);
  assert.match(desktop, /stopBtn\.addEventListener\('click'/);
  assert.match(desktop, /e\.key === 'Escape'/);
});

test('the Studio topbar and left page menu stay pinned while content scrolls', () => {
  assert.match(studio, /@media\(max-width:1020px\)\{[\s\S]*?\.topbar\{position:sticky;top:0;z-index:30\}/);
  assert.match(studio, /@media\(max-width:1020px\)\{[\s\S]*?\.sidebar\{grid-column:1;grid-row:1\/3;position:sticky;top:70px;height:calc\(100vh - 70px\);min-height:520px;z-index:20\}/);
});

test('saved gadget flags can deactivate the Barrel Roll and Purble Place widgets', () => {
  assert.match(gadgets, /if \(widget\) widget\.hidden = cmsData\.funWidgets\[key\] === false;/);
});

test('Purble Place uses a fixed Vista-style window and locks page scroll', () => {
  assert.match(interactions, /function lockPageForPurble\(\)/);
  assert.match(interactions, /document\.body\.classList\.add\('purble-open'\)/);
  assert.match(css, /body\.purble-open\{overflow:hidden/);
  assert.match(css, /\.purble-dialog\{width:min\(920px,100%\)/);
  assert.match(css, /\.purble-frame\{display:block;flex:1 1 auto/);
});

test('the Spotify window keeps its original vanilla chrome and body', () => {
  assert.match(css, /\.vista-window\.content-window, \.content-window \{[\s\S]*?padding:0 6px 6px/);
  assert.match(css, /\.spotify-window-body \{ padding:0; background:linear-gradient\(#1F1F1F 0 50%,#121212 50% 100%\); \}/);
  assert.match(css, /\.spotify-window-body iframe \{[^}]*border-radius:0; box-shadow:none; background:#121212; \}/);
  assert.doesNotMatch(css, /\.spotify-window\.content-window/);
  assert.doesNotMatch(css, /\.spotify-window-body::after/);
  assert.doesNotMatch(css, /\.spotify-window::after/);
  assert.doesNotMatch(css, /clip-path:inset\(0 round/);
  assert.doesNotMatch(css, /inset 0 -8px 0 #121212/);
  assert.doesNotMatch(css, /radial-gradient\(circle at 0 0, #121212 0 8px, transparent 9px\)/);
  assert.doesNotMatch(css, /radial-gradient\(circle at 0 100%, rgba\(8,14,18,\.95\)/);
  assert.doesNotMatch(css, /spotify-window-body iframe \{[^}]*filter:brightness/);
  assert.doesNotMatch(css, /\.spotify-window \{ background:#101012 !important/);
});

test('the homepage Spotify window click-loads with static two-tone corner squares', () => {
  assert.match(components, /data-embed-src="\$\{escapeHtml\(url\)\}"/);
  assert.match(components, /data-corner="tl"[\s\S]*data-corner="tr"[\s\S]*data-corner="bl"[\s\S]*data-corner="br"/);
  assert.match(components, /provider: String\(content\.provider \|\| \(options\.corners \? 'spotify' : 'media'\)\)\.toLowerCase\(\)/);
  assert.match(css, /\.spotify-window-body \.fsfm-spotify-corner \{[^}]*width:15px; height:15px;[^}]*pointer-events:none; z-index:2/);
  assert.match(css, /\[data-corner="tl"\] \{ left:0; top:0; background:#1F1F1F; \}/);
  assert.match(css, /\[data-corner="tr"\] \{ right:0; top:0; background:#1F1F1F; \}/);
  assert.match(css, /\[data-corner="bl"\] \{ left:0; bottom:0; background:#121212; \}/);
  assert.match(css, /\[data-corner="br"\] \{ right:0; bottom:0; background:#121212; \}/);
  // The facade keeps the provider out of the page until the visitor clicks.
  assert.doesNotMatch(gadgets, /EMBED_URL|installSpotifyCorners/);
  assert.doesNotMatch(gadgets, /#372828|#493A3A/);
});

test('the album Spotify embed uses the homepage two-tone corner mask without touching homepage output', () => {
  assert.match(components, /function renderEmbed\(content = \{\}, preview = false, options = \{\}\)/);
  assert.match(components, /const corners = options\.corners/);
  assert.match(components, /data-corner="tl"[\s\S]*data-corner="tr"[\s\S]*data-corner="bl"[\s\S]*data-corner="br"/);
  assert.match(components, /radius: options\.corners \? '12px' : ''/);
  assert.match(components, /renderEmbed\(\{ provider: 'spotify', url: spotify\.embedUrl[\s\S]*?\}, context\.preview, \{ corners: true \}\)/);
  assert.equal((components.match(/\{ corners: true \}/g) || []).length, 1);
  assert.match(albumCss, /\.player-listen \.fsfm-spotify-frame \{[^}]*border-radius: 0;[^}]*linear-gradient\(#1F1F1F 0 50%, #121212 50% 100%\)/);
  assert.match(albumCss, /\.player-listen \.fsfm-spotify-corner \{[^}]*width: 15px; height: 15px;[^}]*pointer-events: none; z-index: 2/);
  assert.match(albumCss, /\[data-corner="tl"\][^}]*background: #1F1F1F/);
  assert.match(albumCss, /\[data-corner="tr"\][^}]*background: #1F1F1F/);
  assert.match(albumCss, /\[data-corner="bl"\][^}]*background: #121212/);
  assert.match(albumCss, /\[data-corner="br"\][^}]*background: #121212/);
  assert.doesNotMatch(albumCss, /\.player-listen \.embed-frame \{[^}]*border-radius: 4px/);
});

test('the live album iframe is paint-contained without being hidden', () => {
  assert.match(albumCss, /\.player-listen \.fsfm-spotify-frame \{[^}]*contain: paint; isolation: isolate/);
  assert.match(albumCss, /\.player-listen \.fsfm-spotify-frame iframe \{[^}]*transform: translateZ\(0\); backface-visibility: hidden/);
  assert.doesNotMatch(albumCss, /\.player-listen \.fsfm-spotify-frame iframe \{[^\n]*[;\s]visibility: hidden/);
  assert.doesNotMatch(albumCss, /\.player-listen \.fsfm-spotify-frame \{[^\n]*content-visibility: hidden/);
});

test('the album header uses the same overhang and control geometry as the homepage taskbar', () => {
  assert.match(albumCss, /padding: 3px 24px/);
  assert.doesNotMatch(albumCss, /calc\(\(100% - 920px\) \/ 2\)/);
  assert.match(albumCss, /\.template-album \.header-sound-orb \{ width: 26px; height: 26px/);
  assert.match(albumCss, /\.template-album \.brand-link \{[^}]*font-size: 12px; font-weight: 700; letter-spacing: normal/);
  assert.match(albumCss, /\.site-menu > summary \{[^}]*min-height: 29px; padding: 3px 13px;[^}]*font-family: var\(--fsfm-font-utility\)/);
  assert.match(albumCss, /\.site-menu-panel a \{[^}]*min-height: 34px; padding: 9px 10px;[^}]*font-family: var\(--fsfm-font-body\); font-size: 11px; line-height: 14px/);
  assert.match(albumCss, /\.site-menu-panel a small \{[^}]*font-family: var\(--fsfm-font-utility\)/);
  assert.doesNotMatch(albumCss, /\.template-album \.site-menu > summary \{[^}]*min-height/);
});

test('both page menus read [ Pages = ] with the hamburger on the right', () => {
  assert.match(css, /\.task-menu > summary \{[^}]*flex-direction: row-reverse/);
  assert.match(albumCss, /\.site-menu > summary \{[^}]*flex-direction: row-reverse/);
  assert.match(chrome, /<span aria-hidden="true">☰<\/span><span>Pages<\/span>/);
  assert.match(shellRender, /<span class="menu-glyph" aria-hidden="true">☰<\/span><span>Pages<\/span>/);
});

test('a Vista-style reset icon performs a full desktop refresh without a reload', () => {
  assert.match(gadgets, /function clearFsFmLocalState\(\)/);
  assert.match(gadgets, /key\.indexOf\('fsfm_'\) === 0 \|\| key\.indexOf\('fsfm:'\) === 0/);
  assert.match(gadgets, /keys\.forEach\(function\(key\) \{ localStorage\.removeItem\(key\); \}\)/);
  assert.match(gadgets, /document\.querySelector\('\.fsfm-gadgets-extras'\)/);
  assert.match(gadgets, /id="fsfmGadgetReset" class="gadget-reset-button" aria-label="Reset desktop"/);
  assert.doesNotMatch(gadgets, /localStorage\.removeItem\(STORAGE_KEY\)/);
  assert.doesNotMatch(gadgets, /localStorage\.removeItem\(LEGACY_STORAGE_KEY\)/);
  assert.match(gadgets, /clearFsFmLocalState\(\);[\s\S]*?new CustomEvent\('fsfm:reset-gadgets'\)/);
  assert.match(gadgets, /window\.addEventListener\('fsfm:reset-gadgets'/);
  assert.match(gadgets, /customPositions = \{\};[\s\S]*?reflowDesktopWidgets\(\);/);
  assert.match(css, /\.fsfm-gadget-reset\{display:flex/);
  assert.match(css, /\.gadget-reset-button\{width:27px;height:20px/);
});

test('reset refreezes clicked embeds and restores the Bandsintown postcard', () => {
  // The live iframe keeps a copy of the frozen facade it replaced.
  assert.match(embedFacade, /var facadeHtml = facade\.outerHTML;/);
  assert.match(embedFacade, /frame\.setAttribute\('data-embed-live', 'true'\)/);
  assert.match(embedFacade, /frame\.setAttribute\('data-embed-facade-html', facadeHtml\)/);
  // Reset swaps the live iframe back for that pristine facade, so no provider
  // iframe survives the reset.
  assert.match(embedFacade, /document\.querySelectorAll\('iframe\[data-embed-live\]'\)/);
  assert.match(embedFacade, /template\.innerHTML = frame\.getAttribute\('data-embed-facade-html'\)/);
  assert.match(embedFacade, /if \(facade\) \{\s*frame\.replaceWith\(facade\);/);
  // Bandsintown loses its injected DOM, saved template, and script so the next
  // click can re-scan the restored initializer.
  assert.match(embedFacade, /container\.removeAttribute\('data-bandsintown-loaded'\)/);
  assert.match(embedFacade, /container\.removeAttribute\('data-bandsintown-original'\)/);
  assert.match(embedFacade, /script\.remove\(\)/);
  assert.match(embedFacade, /bandsintownRequested = false/);
  assert.match(embedFacade, /window\.addEventListener\('fsfm:reset-gadgets', resetAllEmbeds\)/);
});

test('window mini-icons and social tiles inherit the active wallpaper palette', () => {
  assert.match(css, /\.window-mini-icon \{[^}]*var\(--wallpaper-accent/);
  assert.match(css, /\.window-mini-icon \{[^}]*var\(--wallpaper-bright/);
  assert.match(css, /\.window-mini-icon \{[^}]*transition:background-color \.65s ease,border-color \.65s ease,color \.65s ease/);
  assert.match(css, /\.window-mini-icon\.discord \{[^}]*var\(--wallpaper-accent/);
  assert.match(albumCss, /\.social-link-icon \{[^}]*var\(--wallpaper-accent/);
  assert.match(albumCss, /\.social-link-icon \{[^}]*transition: background-color \.65s ease/);
  // Homepage social tiles use .icon-orb, which follows the same palette.
  assert.match(css, /\.icon-orb \{[^}]*var\(--wallpaper-bright/);
  assert.match(css, /\.icon-orb \{[^}]*var\(--wallpaper-accent/);
  assert.match(css, /\.icon-orb \{[^}]*transition: background-color \.65s ease/);
  // The homepage theme engine feeds the same palette variables to the root.
  assert.match(chrome, /r\.setProperty\('--wallpaper-accent',t\.accent/);
  assert.match(chrome, /r\.setProperty\('--wallpaper-bright','rgb\('\+\(t\.bright/);
  // The calendar/window icon is a clock face, not a grid.
  assert.match(components, /'bandsintown-events': '<span class="window-mini-icon calendar" aria-hidden="true"><svg class="mini-clock"[\s\S]*?<circle[\s\S]*?<path d="M8 4\.3V8l2\.6 1\.7"\/><\/svg><\/span>'/);
  assert.doesNotMatch(components, /'bandsintown-events': '<span class="window-mini-icon calendar" aria-hidden="true">◷<\/span>'/);
  assert.doesNotMatch(components, /'bandsintown-events': '[^']*▦/);
});

test('gadget layout wakes up when desktop space appears after load', () => {
  assert.doesNotMatch(gadgets, /if \(!layer \|\| !window\.matchMedia\([^\n]*\)\.matches\) return;/);
  assert.match(gadgets, /var desktopQuery = window\.matchMedia\('\(min-width: 1180px\) and \(min-height: 600px\)'\)/);
  assert.match(gadgets, /if \(desktopQuery\.matches\) \{[\s\S]*?settleWidgets\(null\);/);
  assert.match(gadgets, /function scheduleDesktopReflow\(\) \{[\s\S]*?desktopQuery\.matches[\s\S]*?reflowDesktopWidgets/);
  assert.match(gadgets, /desktopQuery\.addEventListener\('change', scheduleDesktopReflow\)/);
});

test('the small header details are centered and compact', () => {
  assert.match(css, /\.header-sound-orb \{[\s\S]*?width: 26px; height: 26px/);
  assert.match(css, /\.header-sound-icon \{[\s\S]*?display: grid; place-items: center;[\s\S]*?line-height: 1; text-align: center/);
  assert.match(css, /\.events-window > \.window-body\.bit-container \{[\s\S]*?display:flex; align-items:center; justify-content:center/);
  // Bandsintown's injected inner layers must stay transparent so the message
  // does not sit on a mismatched white square.
  assert.match(css, /\.events-window \.window-body \.bit-container,[\s\S]*?background:transparent !important/);
  // The frozen poster and the loaded widget share one flat backdrop.
  assert.match(albumCss, /\.bandsintown-widget \{[^}]*background: #fafcfe/);
  assert.match(albumCss, /\.embed-facade-bandsintown \{[^}]*min-height: 187px; background: #fafcfe/);
  assert.match(albumCss, /\.template-album \.header-sound-orb \{ width: 26px; height: 26px/);
  assert.doesNotMatch(albumCss, /\.template-album \.brand-mark::after/);
});

test('one shared header orb replaces the radio gadget on every template', () => {
  assert.match(soundPlayer, /var legacyRadio=document\.getElementById\('gadget-radio'\)/);
  assert.match(soundPlayer, /legacyRadio\.parentNode\.removeChild\(legacyRadio\)/);
  assert.match(soundPlayer, /var orb=document\.querySelector\('\.header-sound-orb'\)/);
  assert.match(soundPlayer, /var audio=document\.querySelector\('\.header-sound-audio'\)/);
  assert.match(soundPlayer, /sound=JSON\.parse\(configNode\.textContent\|\|'\{\}'\)\|\|\{\}/);
  assert.match(soundPlayer, /soundMode=sound\.mode==='sound-effect'\?'sound-effect':'music'/);
  assert.match(soundPlayer, /orb\.setAttribute\('role','button'\)/);
  assert.match(soundPlayer, /orb\.setAttribute\('tabindex','0'\)/);
  assert.match(soundPlayer, /orb\.addEventListener\('click',toggleOrbSound\)/);
  assert.match(soundPlayer, /audio\.currentTime=0/);
  assert.match(soundPlayer, /audio\.loop=soundMode==='music'&&musicLoop/);
  assert.match(soundPlayer, /new Audio\(url\)/);
  assert.match(soundPlayer, /repeat==='cut'\) stopEffects\(\)/);
  assert.match(soundPlayer, /repeat==='do-nothing'&&activeEffects\.length/);
  assert.match(soundPlayer, /shuffle\?effectUrls\[Math\.floor\(Math\.random\(\)\*effectUrls\.length\)\]/);
  assert.match(soundPlayer, /function preloadEffects\(\)/);
  assert.match(soundPlayer, /if\(soundMode==='sound-effect'\) preloadEffects\(\)/);
  assert.match(soundPlayer, /orb\.addEventListener\('click',toggleOrbSound\)/);
  assert.doesNotMatch(soundPlayer, /pointerdown|lastPointerEffectAt/);
  assert.doesNotMatch(interactions, /homeRuntime\.soundPlayer|gadget-radio/);
  assert.match(interactions, /fsfm:reset-gadgets/);
  assert.match(interactions, /data-fsfm-user-hidden/);
  assert.match(css, /\.header-sound-orb\.is-playing \{ box-shadow: 0 0 10px rgba\(var\(--hi-rgb\),\.32\)/);
  assert.match(css, /\.header-sound-orb\.on-beat \{[\s\S]*?animation: fsfm-orb-stab var\(--stab-seconds, 1\.4634s\) ease-out both;/);
  assert.match(css, /@keyframes fsfm-orb-stab \{[\s\S]*?100% \{ box-shadow: 0 0 10px rgba\(var\(--hi-rgb\),\.32\)/);
  assert.match(css, /prefers-reduced-motion[\s\S]*?\.header-sound-orb\.on-beat \{ animation: none; box-shadow: 0 0 12px rgba\(var\(--hi-rgb\),\.42\)/);
  assert.match(css, /\.header-sound-orb \{[^}]*radial-gradient\(circle at 35% 35%, rgb\(var\(--hi-rgb\)\)/);
  assert.match(albumCss, /@keyframes fsfm-album-orb-stab/);
  assert.doesNotMatch(css, /@keyframes fsfm-orb-pulse/);
  assert.doesNotMatch(css, /rgba\(129,254,250,\.85\)/);
});

test('scrollbars stay visible with a frosted-glass treatment on every page', () => {
  assert.doesNotMatch(interactions, /showScrollbars|scrollbar-visible|pointermove/);
  const runtime = read('src/client/runtime.js');
  assert.doesNotMatch(runtime, /showScrollbars|scrollbar-visible|pointermove/);
  for (const sheet of [css, albumCss]) {
    assert.match(sheet, /html, body, \* \{[\s\S]*?scrollbar-width: thin;[\s\S]*?scrollbar-color: rgba\(/);
    assert.match(sheet, /\*::-webkit-scrollbar \{ width: 12px; height: 12px; \}/);
    assert.match(sheet, /\*::-webkit-scrollbar-thumb \{[^}]*backdrop-filter: blur\(8px\) saturate\(160%\)/);
    assert.doesNotMatch(sheet, /scrollbar-visible/);
  }
  assert.match(css, /\*::-webkit-scrollbar-track \{[^}]*repeating-linear-gradient/);
  assert.match(css, /\*::-webkit-scrollbar-thumb \{[^}]*rgba\(var\(--glass-rgb\),\.62\)/);
  assert.match(albumCss, /body\.template-album \*::-webkit-scrollbar-thumb \{[^}]*background: rgba\(244,239,230,\.28\)/);
});

test('the Early Bird hero uses the album cover as its window icon and has no dark corner seams', () => {
  assert.match(components, /album-window-symbol-art/);
  assert.match(albumCss, /\.album-window-symbol-art \{/);
  assert.match(albumCss, /\.album-hero-window::after \{/);
  assert.match(albumCss, /\.album-hero \{[\s\S]*?border-radius: 0 0 6px 6px/);
});
