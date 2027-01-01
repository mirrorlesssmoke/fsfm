/** The homepage is now an assembly of parts, not a self-contained renderer.
 *  Its sections come from the shared component list; its desktop chrome comes
 *  from named, configurable chrome parts. Markup is unchanged unless a part
 *  is explicitly disabled in content. [OpenCode, 2026-11-22]
 */
import { renderComponentList } from './components.mjs';
import { renderSiteShell } from './page.mjs';
import { renderDesktopChrome } from './chrome.mjs';

export function renderHomepage(page, { site, pages = [], wallpapers, assets = '/assets', preview = false } = {}) {
  if (!page || page.template !== 'homepage' || !site) throw new Error('renderHomepage requires a homepage record and site settings.');

  const rendered = renderComponentList(page.sections || [], { page, site, wallpapers, preview });
  const chrome = renderDesktopChrome(page, { site, pages, wallpapers });

  /* Mobile/tablet-only one-time popup: warm offwhite note over a dimmed page,
     dismissible with the X, tapping outside, or Escape. */
  const desktopPopup = `<div class="desktop-popup" id="desktopPopup" role="dialog" aria-modal="true" aria-labelledby="desktopPopupTitle" hidden><div class="desktop-popup-backdrop" id="desktopPopupBackdrop"></div><section class="desktop-popup-note"><button type="button" class="desktop-popup-close" id="desktopPopupClose" aria-label="Close note">×</button><h2 id="desktopPopupTitle">hold your horses!</h2><p>hey!! welcome to my website</p><p>just a headsup that you appear to be visiting on a smaller screen, and i just wanted to let you know this website isn't really built to accommodate it! there's some cooler stuff to play around with on bigger monitors if you ever decide to give that a go. in the meantime thanks for showing up at all. happy listening</p><p class="desktop-popup-sign">- jesse</p></section></div>`;
  const bodyHtml = `${chrome.beforeMain}
  <main class="wrap" id="main-content">${chrome.hero}${rendered.html}${chrome.footer}${chrome.belowFooter || ''}</main>
  ${desktopPopup}
  ${chrome.afterMain}`;

  const pageWithData = {
    ...page,
    seo: {
      ...page.seo,
      title: page.seo?.title || site.siteName,
      description: page.seo?.description || site.description,
      canonical: page.seo?.canonical || 'https://fsfm.port82.net/',
      allowIndexing: page.seo?.allowIndexing !== false
    }
  };

  return renderSiteShell({
    page: pageWithData,
    site,
    pages,
    wallpapers,
    bodyHtml,
    scripts: [...rendered.scripts, ...chrome.scripts],
    assets,
    preview,
    homepageMode: true,
    homepageHead: chrome.head
  });
}
