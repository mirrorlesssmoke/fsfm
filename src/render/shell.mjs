/** The inner-page shell, rendered as named parts.
 *
 *  The markup was moved verbatim out of `page.mjs`. Each piece can be
 *  switched off from `appearance.parts`; missing settings mean "on".
 *
 *  [OpenCode, 2026-11-22]
 */
import { editableText, escapeHtml, safeRoute, safeUrl } from './html.mjs';
import { renderWallpaperLayer } from './wallpaper.mjs';
import { isPagePartEnabled } from '../core/parts.mjs';
import { renderHeaderSoundControl } from './header-sound.mjs';

function siteNavigation(site, pages, currentPage) {
  const items = (pages || [])
    .filter((page) => page?.publishing?.published !== false && (page?.template === 'homepage' || page?.publishing?.showInNavigation === true))
    .sort((a, b) => (Number(a.identity?.order) || 0) - (Number(b.identity?.order) || 0));
  const links = items.map((page) => {
    const current = page.identity?.route === currentPage.identity?.route;
    const href = safeRoute(page.identity?.route, '/');
    const label = editableText(page.publishing?.navigationLabel, editableText(page.template === 'homepage' ? 'Home' : page.identity?.name, 'Page'));
    const type = page.template === 'homepage' ? 'HOME' : page.template === 'album' ? 'ALBUM' : 'PAGE';
    return `<a href="${escapeHtml(href)}"${current ? ' aria-current="page"' : ''}><span>${escapeHtml(label)}</span><small>${type}</small></a>`;
  }).join('');
  return `<details class="site-menu"><summary aria-label="Open page menu"><span class="menu-glyph" aria-hidden="true">☰</span><span>Pages</span></summary><nav class="site-menu-panel" aria-label="Site pages">${links || '<span class="site-menu-empty">No published pages yet.</span>'}</nav></details>`;
}

function headerPaintClass(page) {
  const paint = page?.appearance?.parts?.siteHeader?.content?.paint;
  if (!paint || paint === 'default') return '';
  const token = String(paint).replace(/[^a-z0-9-]/g, '');
  return token ? ` header-paint-${token}` : '';
}

// A quiet price-sticker-style control for Dotful only. It reads like another
// header mark; the client swaps the glyph and paint when it is pressed.
function dotfulWallpaperToggle(page) {
  if (page?.identity?.slug !== 'dotful') return '';
  return '<button class="dotful-wallpaper-toggle" type="button" data-dotful-toggle aria-pressed="false" aria-label="Change wallpaper. Current wallpaper: sunny poster." title="Wallpaper"><span aria-hidden="true">✦</span></button>';
}

// TEMP DEBUG ONLY — remove this function and its call in renderGlobalHeader
// when the Dotful wallpaper work is done. These are plain HTML buttons on purpose.
function dotfulDebugButtons(page) {
  if (page?.identity?.slug !== 'dotful') return '';
  return '<div class="dotful-debug-controls" data-dotful-debug-controls>'
    + '<button type="button" data-dotful-debug-hide aria-pressed="false">Hide foreground</button>'
    + '<button type="button" data-dotful-debug-flash>Flash lightning</button>'
    + '</div>';
}

function renderGlobalHeader(site, nav, page) {
  return `<header class="global-header${headerPaintClass(page)}"><div class="brand-title">${renderHeaderSoundControl(page, { partName: 'siteHeader', extraClass: 'brand-mark' })}<a class="brand-link" href="/" aria-label="${escapeHtml(site.siteName)} home"><span>${escapeHtml(site.siteName)}</span></a>${dotfulWallpaperToggle(page)}</div>${nav}${dotfulDebugButtons(page)}</header>`;
}

function renderFooter(site, page) {
  const footerText = editableText(page?.templateData?.footerText, editableText(site.footerText, `© ${new Date().getFullYear()} ${site.siteName}`));
  return `<footer class="global-footer"><p>${escapeHtml(footerText)}</p></footer>`;
}

function renderPageIntro(site, page) {
  const hasHeading = (page.sections || []).some((section) => section.enabled !== false && ['hero', 'album-header'].includes(section.type));
  if (hasHeading) return '';
  const label = page.template === 'album' ? 'Release' : page.template === 'vista-window' ? 'FSFM' : 'Fake Space Fog Machine';
  const name = editableText(page.identity?.name, site.siteName);
  return `<header class="page-intro"><p class="eyebrow">${escapeHtml(label)}</p><h1>${escapeHtml(name)}</h1></header>`;
}

/** All inner-page chrome parts in their historical document order. */
export function renderInnerPageChrome(page, { site, pages = [], wallpapers } = {}) {
  const enabled = (name) => isPagePartEnabled(page, name);
  const menu = enabled('siteMenu') ? siteNavigation(site, pages, page) : '';
  return {
    header: enabled('siteHeader') ? renderGlobalHeader(site, menu, page) : menu,
    footer: enabled('pageFooter') ? renderFooter(site, page) : '',
    intro: enabled('pageIntro') ? renderPageIntro(site, page) : '',
    wallpaper: enabled('wallpaperLayer') ? renderWallpaperLayer(page, wallpapers) : ''
  };
}
