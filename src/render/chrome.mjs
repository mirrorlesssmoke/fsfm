/** Homepage desktop chrome, rendered as named parts.
 *
 *  The markup below was moved verbatim out of the monolithic homepage
 *  renderer. Each piece is now addressable and configurable through
 *  `appearance.parts`, with the historical "all on" behaviour as the default.
 *
 *  [OpenCode, 2026-11-22]
 */
import { escapeHtml, safeImageUrl, safeJsonForHtml, safeRoute, safeUrl } from './html.mjs';
import { wallpaperBackground } from './wallpaper.mjs';
import { isChromePartEnabled } from '../core/parts.mjs';
import { renderWindow } from './components.mjs';

function safeImage(value) { return safeImageUrl(value) || ''; }
function text(value, fallback = '') { return typeof value === 'string' ? value : fallback; }

/** Content now lives on the declared chrome part, not in `templateData`. */
function partContent(page, name) {
  const part = page?.appearance?.parts?.[name];
  return part && typeof part === 'object' && !Array.isArray(part)
    && part.content && typeof part.content === 'object' && !Array.isArray(part.content)
    ? part.content
    : {};
}

/* ---------------------------------------------------------------- gadgets */

function renderClockGadget(title = 'Clock') {
  return `<section class="fsfm-gadget" id="gadget-clock" data-gadget="clock" aria-label="${escapeHtml(title)} gadget">
    <header class="gadget-titlebar" data-drag-handle tabindex="0" aria-label="Drag ${escapeHtml(title)} gadget. Use arrow keys to move it."><span class="gadget-grip" aria-hidden="true">⠿</span><span class="gadget-title">${escapeHtml(title)}</span><span class="gadget-mark">FSFM</span></header>
    <div class="gadget-body clock-body"><svg class="analog-clock" viewBox="0 0 160 160" role="img" aria-label="Current local time">
      <defs><radialGradient id="clockGlass" cx="34%" cy="25%"><stop offset="0" stop-color="#fff" stop-opacity=".98"/><stop offset=".58" stop-color="#e8f7ff" stop-opacity=".82"/><stop offset="1" stop-color="#9fc9df" stop-opacity=".68"/></radialGradient></defs>
      <circle cx="80" cy="80" r="73" fill="url(#clockGlass)" stroke="#fff" stroke-width="2.5"/><circle cx="80" cy="80" r="66" fill="none" stroke="#5c7891" stroke-opacity=".45" stroke-width="1"/>
      <g class="clock-ticks" stroke="#314b64" stroke-linecap="round"><path d="M80 14v8 M80 138v8 M14 80h8 M138 80h8" stroke-width="2.5"/><path d="M80 19v4 M80 137v4 M19 80h4 M137 80h4 M49 26l2 4 M109 130l2 4 M26 49l4 2 M130 109l4 2 M111 26l-2 4 M51 130l-2 4 M134 49l-4 2 M30 109l-4 2" stroke-width="1.5"/></g>
      <g fill="#183149" font-family="Segoe UI,Arial" font-size="12" font-weight="700" text-anchor="middle" dominant-baseline="middle"><text x="80" y="35">12</text><text x="125" y="82">3</text><text x="80" y="128">6</text><text x="35" y="82">9</text></g>
      <g id="clockHands" transform="translate(80 80)"><path id="clockHour" d="M0 5 L0 -31" stroke="#1c354b" stroke-width="5" stroke-linecap="round"/><path id="clockMinute" d="M0 7 L0 -48" stroke="#24465f" stroke-width="3.5" stroke-linecap="round"/><path id="clockSecond" d="M0 12 L0 -55" stroke="#a64f32" stroke-width="1.5" stroke-linecap="round"/><circle r="4.3" fill="#24465f" stroke="#fff" stroke-width="1.2"/></g>
      <path d="M28 38 Q56 7 103 17" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="5" stroke-linecap="round"/></svg><div class="clock-digital" id="clockDigital">--:--:--</div></div>
  </section>`;
}

function renderCalendarGadget(title = 'Calendar') {
  return `<section class="fsfm-gadget" id="gadget-calendar" data-gadget="calendar" aria-label="${escapeHtml(title)} gadget"><header class="gadget-titlebar" data-drag-handle tabindex="0" aria-label="Drag ${escapeHtml(title)} gadget. Use arrow keys to move it."><span class="gadget-grip" aria-hidden="true">⠿</span><span class="gadget-title">${escapeHtml(title)}</span><span class="gadget-mark">FSFM</span></header><div class="gadget-body calendar-body"><div class="calendar-heading"><button type="button" class="calendar-nav" data-calendar-step="-1" aria-label="Previous month">‹</button><strong id="calendarMonth">MONTH YEAR</strong><button type="button" class="calendar-nav" data-calendar-step="1" aria-label="Next month">›</button></div><div class="calendar-grid calendar-weekdays" aria-hidden="true"><span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span></div><div class="calendar-grid" id="calendarDays" aria-label="Calendar dates"></div><div class="calendar-legend"><i></i> FSFM dates</div></div></section>`;
}

function gadgetShell(id, title, body, compact = false, label = title) {
  return `<section class="fsfm-gadget${compact ? ' gadget-compact' : ''}" id="${id}" data-gadget="${id.replace(/^gadget-/, '')}" aria-label="${escapeHtml(label)} gadget"><header class="gadget-titlebar" data-drag-handle tabindex="0" aria-label="Drag ${escapeHtml(title)} gadget. Use arrow keys to move it."><span class="gadget-grip" aria-hidden="true">⠿</span><span class="gadget-title">${escapeHtml(title)}</span><span class="gadget-mark">FSFM</span></header>${body}</section>`;
}

export function renderDesktopGadgets(page) {
  const g = partContent(page, 'desktopGadgets');
  const featured = g.featuredRelease || {};
  const labels = g.labels || {};
  const label = (key, fallback) => text(labels[key], fallback);
  const artwork = safeImage(featured.artwork);
  const featuredUrl = safeUrl(featured.url, { allowRelative: false, requireHttps: true }) || '';
  const featuredHref = featuredUrl ? `href="${escapeHtml(featuredUrl)}"${featuredUrl.startsWith('https://') ? ' target="_blank" rel="noopener noreferrer"' : ''}` : 'aria-disabled="true"';
  const featuredRelease = `<section class="fsfm-gadget" id="gadget-now-playing" data-gadget="featured-release" aria-label="Featured release gadget"><header class="gadget-titlebar" data-drag-handle tabindex="0" aria-label="Drag Featured Release gadget. Use arrow keys to move it."><span class="gadget-grip" aria-hidden="true">⠿</span><span class="gadget-title" id="featuredGadgetTitle">${escapeHtml(text(featured.windowTitle, label('featuredRelease', 'FEATURED RELEASE')))}</span><span class="gadget-mark">FSFM</span></header><a class="featured-release-link" id="featuredReleaseLink" ${featuredHref} aria-label="Open featured release"><div class="gadget-body featured-body"><div class="featured-art" id="featuredAlbumArt"${artwork ? '' : ' hidden'}>${artwork ? `<img id="featuredAlbumCover" src="${escapeHtml(artwork)}" alt="${escapeHtml(text(featured.title, 'Featured release'))} artwork" loading="lazy">` : '<img id="featuredAlbumCover" alt="" hidden>'}</div><div class="featured-copy"><strong id="featuredAlbumTitle">${escapeHtml(text(featured.title))}</strong><small id="featuredAlbumMeta">${escapeHtml(text(featured.description))}</small><span id="featuredLinkText">${escapeHtml(text(featured.linkText, 'OUT NOW....'))}</span></div></div></a></section>`;
  const photo = gadgetShell('gadget-photos', label('pictureFrame', 'Picture Frame'), `<div class="gadget-body photo-body"><div class="photo-stage" id="photoStage"><img id="gadgetPhoto" alt="FSFM picture frame photograph" hidden><div class="photo-empty" id="photoEmpty" hidden><span>PICTURE FRAME</span></div></div><div class="photo-controls" hidden><button type="button" id="photoPrevious" aria-label="Previous photo">‹</button><span id="photoCounter" hidden></span><button type="button" id="photoNext" aria-label="Next photo">›</button></div></div>`);
  const date = gadgetShell('gadget-dates', label('importantDates', 'Important Dates'), `<div class="gadget-body dates-body"><div id="gadgetDateList" class="gadget-date-list"><div class="gadget-empty">ADD DATES IN PAGES CMS</div></div></div>`);
  const noteText = text(g.stickyNote?.text, '');
  const note = gadgetShell('gadget-note', label('stickyNote', 'Sticky Note'), `<div class="gadget-body note-body"><p id="gadgetStickyText">${escapeHtml(noteText)}</p><span class="note-pin" aria-hidden="true"></span></div>`);
  const barrel = gadgetShell('gadget-barrel-roll', label('barrelRoll', 'Barrel Roll'), `<div class="gadget-body control-body"><button type="button" id="barrelRollButton" class="gadget-control-button">${escapeHtml(label('barrelRollButton', 'DO A BARREL ROLL'))}</button></div>`, true);
  const bubbles = gadgetShell('gadget-bubbles', label('bubbleFrequency', 'Bubble Frequency'), `<div class="gadget-body gadget-range-body"><label class="gadget-range-label" for="bubbleRateSlider">${escapeHtml(label('bubbleFrequencyLabel', 'AMBIENT BUBBLES'))}</label><input id="bubbleRateSlider" type="range" min="0" max="100" step="1" value="${Math.max(0, Math.min(100, Number.isFinite(Number(g.bubbleDefault)) ? Number(g.bubbleDefault) : 50))}" aria-label="Bubble frequency"><output class="gadget-range-output" id="bubbleRateValue" for="bubbleRateSlider">DEFAULT · 1×</output></div>`, true);
  const radioUrl = safeUrl(g.soundPlayer?.musicUrl || g.radioAudioUrl || 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3', { allowRelative: false, requireHttps: true }) || 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3';
  const radio = gadgetShell('gadget-radio', label('radio', 'FSFM Radio'), `<div class="gadget-body control-body"><button type="button" id="homeMusicToggle" class="gadget-control-button" aria-pressed="false"><span aria-hidden="true">▶</span> <span id="homeMusicLabel">${escapeHtml(label('radioPlay', 'PLAY MUSIC'))}</span></button></div><audio id="homeMusicAudio" preload="none" loop aria-hidden="true" src="${escapeHtml(radioUrl)}"></audio>`, true);
  const gameUrl = safeUrl(g.purblePlaceUrl || 'https://www.play-games.com/iframe/37376.html', { allowRelative: false, requireHttps: true }) || 'https://www.play-games.com/iframe/37376.html';
  const purble = gadgetShell('gadget-purble', label('purblePlace', 'Purble Place'), `<div class="gadget-body control-body"><button type="button" id="purbleOpenButton" class="gadget-control-button">${escapeHtml(label('purblePlaceButton', 'OPEN PURBLE PLACE'))}</button></div>`, true);
  const config = `<script type="application/json" id="fsfmGadgetConfig">${safeJsonForHtml({ photos: g.photos || [], dates: g.dates || [], stickyNote: g.stickyNote || { text: '' }, funWidgets: g.funWidgets || {}, visibility: g.visibility || {}, positions: g.positions || {}, gameUrl })}</script>`;
  return {
    desktop: `<div class="fsfm-gadgets-desktop" id="fsfmGadgets" aria-label="FSFM desktop gadgets">${renderClockGadget(label('clock', 'Clock'))}${renderCalendarGadget(label('calendar', 'Calendar'))}${featuredRelease}${photo}${date}${note}</div>${config}`,
    extras: `<div class="fsfm-gadgets-extras" aria-label="Extra desktop gadgets">${barrel}${bubbles}${radio}${purble}</div>`
  };
}

/* --------------------------------------------------------------- taskbar */

export function renderDesktopTaskbar(site, pages, currentPage) {
  const navPages = [currentPage, ...(pages || [])]
    .filter((page) => page?.publishing?.published !== false && (page?.template === 'homepage' || page?.publishing?.showInNavigation === true))
    .filter((page, index, arr) => arr.findIndex((candidate) => candidate.identity?.route === page.identity?.route) === index)
    .sort((a, b) => (Number(a.identity?.order) || 0) - (Number(b.identity?.order) || 0));
  const links = navPages.map((page) => {
    const isCurrent = page.identity?.route === currentPage.identity?.route;
    const href = safeRoute(page.identity?.route, '/');
    const label = page.template === 'homepage' ? (text(partContent(page, 'desktopTaskbar').homeNavigationLabel, 'Home') || 'Home') : (page.publishing?.navigationLabel || page.identity?.name || 'Page');
    const type = page.template === 'homepage' ? 'HOME' : page.template === 'album' ? 'ALBUM' : 'PAGE';
    return `<a href="${escapeHtml(href)}" class="task-menu-link${isCurrent ? ' active' : ''}"${isCurrent ? ' aria-current="page"' : ''}><span>${escapeHtml(label)}</span><small>${type}</small></a>`;
  }).join('');
  return `<nav class="taskbar" aria-label="Desktop navigation"><div class="taskbar-inner"><div class="brand-title"><div class="start-orb" aria-hidden="true"></div><span id="taskbarSiteName">${escapeHtml(site.siteName)}</span></div><details class="task-menu"><summary aria-label="Open page menu"><span aria-hidden="true">☰</span><span>Pages</span></summary><div class="task-menu-panel">${links || '<span class="task-menu-empty">No published pages yet.</span>'}</div></details></div></nav>`;
}

/* ------------------------------------------------------------------ hero */

export function renderDesktopHero(page, site) {
  const hero = partContent(page, 'desktopHero');
  const favicon = safeImage(site.favicon);
  const icon = favicon ? `<img class="hero-favicon" src="${escapeHtml(favicon)}" alt="" aria-hidden="true" width="14" height="14">` : '<span class="hero-favicon-fallback" aria-hidden="true">✧</span>';
  const bodyHtml = `<header class="hero" id="heroSection"><div class="hero-badge" id="heroBadge">${escapeHtml(text(hero.badge, ':]'))}</div><div class="hero-mark" id="heroTitle">${escapeHtml(text(hero.title, page.identity?.name || 'Fake Space Fog Machine'))}</div><div class="hero-sub" id="heroSubtitle">${escapeHtml(text(hero.subtitle))}</div><div class="hero-handle" id="heroHandle">${escapeHtml(text(hero.handle))}</div></header>`;
  return renderWindow({
    tag: 'div',
    className: 'aero-window hero-window',
    ariaLabel: 'Homepage hero window',
    title: text(hero.windowTitle, 'Homepage'),
    titleId: 'heroWindowTitle',
    iconHtml: icon,
    controls: 'minimize-close',
    draggable: false,
    bodyClass: '',
    bodyHtml,
  });
}

/* ------------------------------------------------------------ overlays */

export function renderPurbleOverlay(page) {
  const gadgets = partContent(page, 'desktopGadgets');
  const dialogTitle = text(gadgets.labels?.purblePlace, 'Purble Place').toUpperCase();
  const gameUrl = safeUrl(gadgets.purblePlaceUrl || 'https://www.play-games.com/iframe/37376.html', { allowRelative: false, requireHttps: true }) || 'https://www.play-games.com/iframe/37376.html';
  return `<div class="purble-overlay" id="purbleOverlay" hidden><section class="purble-dialog" role="dialog" aria-modal="true" aria-labelledby="purbleDialogTitle"><header class="purble-titlebar"><span id="purbleDialogTitle">${escapeHtml(dialogTitle)}</span><button type="button" id="purbleCloseButton" aria-label="Close Purble Place">×</button></header><iframe class="purble-frame" id="purbleFrame" title="Purble Place game" src="about:blank" data-src="${escapeHtml(gameUrl)}" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-popups allow-popups-to-escape-sandbox"></iframe><div class="purble-fallback">Game not loading? <a href="${escapeHtml(gameUrl)}" target="_blank" rel="noopener noreferrer">Open Purble Place in a new tab</a>.</div></section></div>`;
}

export function renderBootOverlay(page, site) {
  const labels = partContent(page, 'bootOverlay');
  return `<script>try{if(sessionStorage.getItem('fsfm_boot_seen_v1')==='1')document.documentElement.classList.add('fsfm-boot-seen')}catch(e){}</script><div class="fsfm-boot-overlay" id="fsfmBootScreen" role="status" aria-live="polite"><div class="boot-brand" id="bootBrand">${escapeHtml(site.siteName.toUpperCase())}</div><div class="boot-progress-container"><div class="boot-progress-bar" id="bootProgressBar"></div></div><div class="boot-status" id="bootStatus">${escapeHtml(text(labels.bootLoading, 'LOADING YOUR DESKTOP'))}</div><div class="boot-caption">${escapeHtml(text(labels.bootCaption, 'SONIC SPACE-AGE AESTHETICS'))}</div></div>`;
}

export function renderShutdownOverlay(page) {
  const labels = partContent(page, 'shutdownOverlay');
  return `<div class="fsfm-shutdown" id="fsfmShutdown" hidden role="status" aria-live="polite"><div class="shutdown-dialog"><strong id="shutdownTitle">${escapeHtml(text(labels.shutdownTitle, 'Goodnight.'))}</strong><p id="shutdownMessage">${escapeHtml(text(labels.shutdownMessage, 'Closing the FSFM desktop...'))}</p></div></div>`;
}

/* ------------------------------------------------- theme + runtime config */

export function renderThemeHead(page, wallpapers) {
  const wallpaperSettings = page.appearance?.wallpaper || {};
  const catalogue = wallpapers?.presets || [];
  const presetIds = Array.isArray(wallpaperSettings.presets) ? wallpaperSettings.presets : [];
  const selected = presetIds.length ? catalogue.filter((item) => presetIds.includes(item.id)) : catalogue.filter((item) => item.family === 'vista');
  const aurora = { sky: '#06162d', deep: '6, 22, 45', mid: '11, 48, 70', glass: '44, 155, 160', accent: '#238e9e', bright: '74, 211, 194', hi: '174, 245, 226' };
  const mapTheme = (preset) => ({ id: preset.id, name: preset.name, img: safeImage(preset.imageUrl), background: wallpaperBackground(preset), sky: preset.palette?.sky || aurora.sky, deep: preset.palette?.deep || aurora.deep, mid: preset.palette?.mid || aurora.mid, glass: preset.palette?.glass || aurora.glass, accent: preset.palette?.accent || aurora.accent, bright: preset.palette?.bright || aurora.bright, hi: preset.palette?.highlight || preset.palette?.hi || aurora.hi });
  let themeList = selected.map(mapTheme);
  if (wallpaperSettings.mode === 'preset') { const one = catalogue.find((item) => item.id === wallpaperSettings.preset); themeList = one ? [mapTheme(one)] : themeList.slice(0, 1); }
  if (!themeList.length) themeList = catalogue.filter((item) => item.family === 'vista').slice(0, 4).map(mapTheme);
  if (wallpaperSettings.mode === 'custom' && safeImage(wallpaperSettings.customImage)) { const palette = themeList[0] || mapTheme(catalogue[0] || { id: 'vista-aqua-glass', name: 'Aqua Glass', palette: {} }); themeList = [{ ...palette, id: 'custom', name: 'Custom wallpaper', img: safeImage(wallpaperSettings.customImage) }]; }
  const themeConfig = { themes: themeList, settings: wallpaperSettings };
  return `<script>window.__FSFM_THEME_CONFIG__=${safeJsonForHtml(themeConfig)};window.VISTA_THEMES=window.__FSFM_THEME_CONFIG__.themes;window.paintPalette=function(t){var r=document.documentElement.style;r.setProperty('--sky-bg',t.sky||'#004b4c');r.setProperty('--deep-rgb',t.deep||'0,75,76');r.setProperty('--mid-rgb',t.mid||'0,110,112');r.setProperty('--glass-rgb',t.glass||'30,170,175');r.setProperty('--bright-rgb',t.bright||'38,201,207');r.setProperty('--hi-rgb',t.hi||'129,254,250');r.setProperty('--accent',t.accent||'#007a82');};(function(){var a=window.__FSFM_THEME_CONFIG__.settings||{},list=window.VISTA_THEMES||[],idx=0;if(a.mode==='preset'){idx=0;}else if(a.mode==='custom'){idx=0;}else if(a.initialSelection==='random'){idx=Math.floor(Math.random()*list.length);try{var last=Number(sessionStorage.getItem('fsfm_home_theme'));if(list.length>1&&idx===last)idx=(idx+1+Math.floor(Math.random()*(list.length-1)))%list.length;sessionStorage.setItem('fsfm_home_theme',String(idx));}catch(e){}}else{var found=list.findIndex(function(t){return t.id===a.initialSelection;});idx=found>=0?found:0;}window.__themeIdx=idx; if(list[idx])window.paintPalette(list[idx]);})();</script>`;
}

export function renderRuntimeConfig(page) {
  const wallpaperSettings = page.appearance?.wallpaper || {};
  const g = partContent(page, 'desktopGadgets');
  const boot = partContent(page, 'bootOverlay');
  const shutdown = partContent(page, 'shutdownOverlay');
  const taskbar = partContent(page, 'desktopTaskbar');
  const labels = {};
  // Keep the historical key order: client scripts and the saved HTML baseline
  // both depend on it. [OpenCode, 2026-11-24]
  for (const [source, key] of [
    [boot, 'bootLoading'], [boot, 'bootWelcome'], [boot, 'bootReady'], [boot, 'bootCaption'],
    [shutdown, 'shutdownTitle'], [shutdown, 'shutdownMessage'],
    [taskbar, 'homeNavigationLabel']
  ]) {
    if (typeof source[key] === 'string') labels[key] = source[key];
  }
  const runtimeWallpaper = { ...wallpaperSettings, fit: wallpaperSettings.customFit || wallpaperSettings.fit || 'cover', position: String(wallpaperSettings.customPosition || wallpaperSettings.position || 'center').replaceAll('-', ' ') };
  const sound = g.soundPlayer || {};
  const defaultMusicUrl = 'https://github.com/jesseiskewl01/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3';
  const soundPlayer = {
    enabled: sound.enabled !== false,
    mode: sound.mode === 'sound-effect' ? 'sound-effect' : 'music',
    musicUrl: safeUrl(sound.musicUrl || g.radioAudioUrl || defaultMusicUrl, { allowRelative: false, requireHttps: true }) || defaultMusicUrl,
    musicLoop: sound.musicLoop !== false,
    bpm: Math.max(40, Math.min(240, Number.isFinite(Number(sound.bpm || g.radioBpm)) ? Number(sound.bpm || g.radioBpm) : 82)),
    effectUrls: (Array.isArray(sound.effectUrls) ? sound.effectUrls : []).map((url) => safeUrl(url, { allowRelative: false, requireHttps: true })).filter(Boolean),
    shuffle: sound.shuffle === true,
    repeatBehavior: ['cut', 'overlap', 'do-nothing'].includes(sound.repeatBehavior) ? sound.repeatBehavior : 'cut'
  };
  const homeRuntime = { labels, gadgetLabels: g.labels || {}, shutdownRedirectUrl: safeUrl(g.shutdownRedirectUrl, { allowRelative: false, requireHttps: true }) || 'https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg', marqueeMessages: (page.sections || []).find((s) => s.type === 'marquee' && s.enabled !== false)?.content?.messages || [], bubbleDefault: Math.max(0, Math.min(100, Number.isFinite(Number(g.bubbleDefault)) ? Number(g.bubbleDefault) : 50)), soundPlayer, wallpaper: runtimeWallpaper, effects: page.appearance?.effects || {} };
  return `<script type="application/json" id="fsfmHomeRuntimeConfig">${safeJsonForHtml(homeRuntime)}</script>`;
}

/* -------------------------------------------------------------- assembly */

/** All desktop parts in their historical document order. */
export function renderDesktopChrome(page, { site, pages = [], wallpapers } = {}) {
  const enabled = (name) => isChromePartEnabled(page, name);
  const canvas = enabled('bubbleCanvas') ? '<canvas id="bgCanvas" aria-hidden="true"></canvas>' : '';
  const walls = (enabled('desktopWalls') ? '<div class="wall" id="wallA" aria-hidden="true"></div><div class="wall" id="wallB" aria-hidden="true"></div>' : '') + canvas;
  const gadgets = enabled('desktopGadgets') ? renderDesktopGadgets(page) : null;
  const footerContent = partContent(page, 'homepageFooter');
  const footer = enabled('homepageFooter') ? `<footer class="site-footer" id="siteFooter">${escapeHtml(text(footerContent.footerText, site.footerText))}</footer>` : '';
  const beforeMain = [
    enabled('bootOverlay') ? renderBootOverlay(page, site) : '',
    walls,
    gadgets ? gadgets.desktop : '',
    enabled('desktopTaskbar') ? renderDesktopTaskbar(site, pages, page) : ''
  ].join('\n  ');
  return {
    head: enabled('themeEngine') ? renderThemeHead(page, wallpapers) : '',
    beforeMain,
    hero: enabled('desktopHero') ? renderDesktopHero(page, site) : '',
    footer,
    belowFooter: gadgets ? gadgets.extras : '',
    afterMain: [
      enabled('purbleOverlay') ? renderPurbleOverlay(page) : '',
      enabled('shutdownOverlay') ? renderShutdownOverlay(page) : ''
    ].join('') + (enabled('desktopRuntime') ? '\n  ' + renderRuntimeConfig(page) : ''),
    scripts: enabled('desktopRuntime') ? ['homepage-desktop', 'homepage-interactions', 'homepage-gadgets'] : []
  };
}
