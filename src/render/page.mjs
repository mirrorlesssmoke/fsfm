import { escapeHtml, safeCanonical, safeImageUrl, safeJsonForHtml, safeRoute, safeUrl } from './html.mjs';
import { fontSetForPage } from '../core/font-sets.mjs';
import { HEADER_PAINTS } from '../core/parts.mjs';
import { renderComponentList } from './components.mjs';
import { renderAtmosphere } from './effects.mjs';
import { renderInnerPageChrome } from './shell.mjs';

function structuredData(page, site, canonical, description, pages = []) {
  const siteUrl = safeCanonical(site.baseUrl, 'https://fsfm.port82.net/');
  const siteId = new URL('#website', siteUrl).href;
  const artistId = new URL('#artist', siteUrl).href;
  // Jesse is the person behind the MusicGroup. Keep the name overridable from
  // site content so Studio can edit it later without another code change.
  const personId = new URL('#person', siteUrl).href;
  const creatorName = site.creatorName || 'Jesse Scarsbrook';
  const pageId = `${canonical.replace(/#.*$/, '')}#webpage`;
  const pageName = page.template === 'album'
    ? (page.templateData?.album?.title || page.identity.name)
    : (page.identity?.name || site.siteName);
  const isHome = page.template === 'homepage';
  const isAlbum = page.template === 'album';
  const genres = Array.isArray(site.artistGenres) ? site.artistGenres.filter(Boolean) : [];
  const foundingLocation = site.artistLocation
    ? { '@type': 'Place', name: site.artistLocation }
    : null;
  const socialImagePath = page.seo?.socialImage || site.seoDefaults?.socialImage || '';
  let socialImageUrl = '';
  try { socialImageUrl = safeImageUrl(socialImagePath) ? new URL(safeImageUrl(socialImagePath), siteUrl).href : ''; } catch { socialImageUrl = ''; }
  const socialImageWidth = Number(page.seo?.socialImageWidth || site.seoDefaults?.socialImageWidth) || null;
  const socialImageHeight = Number(page.seo?.socialImageHeight || site.seoDefaults?.socialImageHeight) || null;
  const primaryImage = socialImageUrl ? {
    '@type': 'ImageObject',
    url: socialImageUrl,
    ...(socialImageWidth ? { width: socialImageWidth } : {}),
    ...(socialImageHeight ? { height: socialImageHeight } : {}),
    ...(site.seoDefaults?.socialImageAlt ? { caption: site.seoDefaults.socialImageAlt } : {})
  } : null;
  const breadcrumbs = [{
    '@type': 'ListItem',
    position: 1,
    name: 'Home',
    item: siteUrl
  }];
  if (!isHome) {
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 2,
      name: pageName,
      item: canonical
    });
  }
  const albumPage = (pages || []).find((entry) => entry?.template === 'album' && entry?.publishing?.published !== false);
  let albumId = '';
  if (albumPage) {
    const albumCanonical = safeCanonical(albumPage.seo?.canonical, new URL(safeRoute(albumPage.identity?.route, '/'), siteUrl).href);
    albumId = `${albumCanonical.replace(/#.*$/, '')}#album`;
  }

  const graph = [
    {
      '@type': 'WebSite',
      '@id': siteId,
      url: siteUrl,
      name: site.siteName,
      description: site.description || '',
      publisher: { '@id': artistId },
      inLanguage: 'en'
    },
    {
      '@type': 'MusicGroup',
      '@id': artistId,
      name: site.siteName,
      url: siteUrl,
      description: description || site.description || '',
      ...(socialImageUrl ? { image: socialImageUrl } : {}),
      ...(genres.length ? { genre: genres } : {}),
      ...(foundingLocation ? { foundingLocation } : {}),
      sameAs: (site.socialProfiles || [])
        .map((item) => safeUrl(item.url, { allowRelative: false, requireHttps: true }))
        .filter(Boolean),
      member: { '@id': personId },
      ...(albumId ? { album: [{ '@id': albumId }] } : {})
    },
    {
      '@type': 'Person',
      '@id': personId,
      name: creatorName,
      url: siteUrl,
      jobTitle: 'Musician'
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonical.replace(/#.*$/, '')}#breadcrumb`,
      itemListElement: breadcrumbs
    },
    {
      '@type': 'WebPage',
      '@id': pageId,
      url: canonical,
      name: pageName,
      description,
      isPartOf: { '@id': siteId },
      breadcrumb: { '@id': `${canonical.replace(/#.*$/, '')}#breadcrumb` },
      inLanguage: 'en',
      ...(primaryImage ? { primaryImageOfPage: primaryImage } : {}),
      ...(isHome ? { mainEntity: { '@id': artistId } } : {})
    }
  ];

  if (isAlbum) {
    const album = page.templateData?.album || {};
    const player = page.templateData?.player || {};
    const albumNode = {
      '@type': 'MusicAlbum',
      '@id': `${canonical.replace(/#.*$/, '')}#album`,
      name: pageName,
      url: canonical,
      description,
      byArtist: { '@id': artistId },
      mainEntityOfPage: { '@id': pageId },
      isPartOf: { '@id': siteId },
      albumProductionType: 'StudioAlbum',
      albumReleaseType: 'AlbumRelease',
      ...(genres.length ? { genre: genres } : {}),
      ...(album.releaseDate ? { datePublished: album.releaseDate } : {}),
      ...(Array.isArray(player.tracks) && player.tracks.length ? { numTracks: player.tracks.length } : {}),
      track: (player.tracks || []).map((track) => ({
        '@type': 'MusicRecording',
        name: track.title
      }))
    };
    const albumImage = safeImageUrl(album.artwork);
    if (albumImage) {
      try { albumNode.image = new URL(albumImage, siteUrl).href; } catch { /* omit malformed structured-data image */ }
    }
    graph.find((node) => node['@type'] === 'WebPage').mainEntity = { '@id': albumNode['@id'] };
    graph.push(albumNode);
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export function renderSiteShell({ page, site, pages = [], wallpapers, bodyHtml, scripts = [], assets = '/assets', pageTitle, description, preview = false, homepageMode = false, homepageHead = '' }) {
  const title = pageTitle || page.seo?.title || site.seoDefaults?.title || site.siteName;
  const desc = description || page.seo?.description || site.seoDefaults?.description || site.description || '';
  const fallbackRoute = safeRoute(page.identity?.route, '/');
  const baseUrl = safeCanonical(site.baseUrl, 'https://fsfm.port82.net/');
  const canonical = safeCanonical(page.seo?.canonical, new URL(fallbackRoute, baseUrl).href);
  const socialImage = safeImageUrl(page.seo?.socialImage || site.seoDefaults?.socialImage || site.favicon);
  const robots = preview || page.seo?.allowIndexing === false ? 'noindex, nofollow' : 'index, follow';
  const shell = homepageMode ? null : renderInnerPageChrome(page, { site, pages, wallpapers });
  const scriptsToLoad = homepageMode ? new Set() : new Set(['wallpaper-engine.js', 'runtime.js', 'header-sound-player.js']);
  if (scripts.includes('embed-facade')) scriptsToLoad.add('embed-facade.js');
  if (scripts.includes('album-player')) scriptsToLoad.add('album-player.js');
  const atmosphere = renderAtmosphere(page);
  if (atmosphere.scripts.includes('album-atmosphere.js')) scriptsToLoad.add('album-atmosphere.js');
  if (page.template === 'vista-window') scriptsToLoad.add('vista-windows.js');
  if (!homepageMode && page.identity?.slug === 'tkt') scriptsToLoad.add('tkt-pass.js');
  if (homepageMode) {
    for (const name of scripts) scriptsToLoad.add(name.endsWith('.js') ? name : `${name}.js`);
  }
  const wallpaper = shell?.wallpaper || '';
  const ld = structuredData(page, site, canonical, desc, pages);
  const socialImageUrl = socialImage ? new URL(socialImage, baseUrl).href : '';
  const socialImageAlt = page.seo?.socialImageAlt || site.seoDefaults?.socialImageAlt || '';
  const socialImageWidth = Number(page.seo?.socialImageWidth || site.seoDefaults?.socialImageWidth) || 0;
  const socialImageHeight = Number(page.seo?.socialImageHeight || site.seoDefaults?.socialImageHeight) || 0;
  const socialImageType = /\.png$/i.test(socialImage || '') ? 'image/png'
    : /\.webp$/i.test(socialImage || '') ? 'image/webp'
      : /\.jpe?g$/i.test(socialImage || '') ? 'image/jpeg' : '';
  const ogType = page.template === 'album' ? 'music.album' : 'website';
  const locale = page.seo?.locale || site.seoDefaults?.locale || 'en_GB';
  const twitterHandle = page.seo?.twitterHandle || site.seoDefaults?.twitterHandle || '';
  const authorName = site.creatorName || '';
  const themeColor = page.seo?.themeColor || site.seoDefaults?.themeColor || '';
  const template = page.template || 'editorial';
  const effects = page.appearance?.effects || {};
  const backgroundEffects = effects.backgroundEffects === false ? 'false' : 'true';
  const pageTransition = effects.pageTransition === false ? 'false' : 'true';
  const respectReducedMotion = effects.respectReducedMotion === false ? 'false' : 'true';
  const albumAtmosphere = atmosphere.html;
  // The mode is content-driven, but the homepage body stays byte-for-byte unchanged.
  const atmosphereModeAttr = homepageMode ? '' : ` data-atmosphere-mode="${escapeHtml(atmosphere.mode)}"`;
  const pageSlugAttr = homepageMode ? '' : ` data-page-slug="${escapeHtml(page.identity?.slug || '')}"`;
  // The homepage keeps its byte-for-byte body opening and its own Vista CSS.
  const fontSet = homepageMode ? null : fontSetForPage(page);
  const fontSetAttr = fontSet ? ` data-font-set="${escapeHtml(fontSet)}"` : '';
  const requestedPaint = page?.appearance?.parts?.siteHeader?.content?.paint;
  const chromePaint = !homepageMode && HEADER_PAINTS.includes(requestedPaint) && requestedPaint !== 'default' ? requestedPaint : '';
  const chromePaintAttr = chromePaint ? ` data-chrome-paint="${escapeHtml(chromePaint)}"` : '';
  /* Roboto Mono is self-hosted in media/fonts and declared in site.css. */
  const fontLinks = homepageMode || fontSet === 'early-bird'
    ? '<link rel="preload" href="/media/fonts/roboto-mono-latin.woff2" as="font" type="font/woff2" crossorigin>'
    : '';
  const siteChrome = homepageMode ? bodyHtml : `<div class="site-shell">${shell.header}<main id="main-content" class="page-main template-main-${escapeHtml(template)}">${shell.intro}${bodyHtml}</main>${shell.footer}</div>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <meta name="robots" content="${robots}">
  ${authorName ? `<meta name="author" content="${escapeHtml(authorName)}">` : ''}
  ${themeColor ? `<meta name="theme-color" content="${escapeHtml(themeColor)}">` : ''}
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <link rel="author" href="/humans.txt">
  <link rel="preconnect" href="https://github.com" crossorigin>
  <link rel="preconnect" href="https://objects.githubusercontent.com" crossorigin>
  ${site.favicon ? `<link rel="icon" href="${escapeHtml(safeImageUrl(site.favicon) || '/favicon.ico')}">` : ''}
  <meta property="og:type" content="${ogType}">
  <meta property="og:site_name" content="${escapeHtml(site.siteName)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:locale" content="${escapeHtml(locale)}">
  ${socialImageUrl ? `<meta property="og:image" content="${escapeHtml(socialImageUrl)}">
  <meta property="og:image:secure_url" content="${escapeHtml(socialImageUrl)}">${socialImageType ? `
  <meta property="og:image:type" content="${socialImageType}">` : ''}${socialImageWidth ? `
  <meta property="og:image:width" content="${socialImageWidth}">` : ''}${socialImageHeight ? `
  <meta property="og:image:height" content="${socialImageHeight}">` : ''}${socialImageAlt ? `
  <meta property="og:image:alt" content="${escapeHtml(socialImageAlt)}">` : ''}` : ''}
  <meta name="twitter:card" content="${socialImageWidth && socialImageHeight ? 'summary_large_image' : 'summary'}">
  ${twitterHandle ? `<meta name="twitter:site" content="${escapeHtml(twitterHandle)}">
  <meta name="twitter:creator" content="${escapeHtml(twitterHandle)}">` : ''}
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(desc)}">
  ${socialImageUrl ? `<meta name="twitter:image" content="${escapeHtml(socialImageUrl)}">` : ''}
  ${socialImageUrl && socialImageAlt ? `<meta name="twitter:image:alt" content="${escapeHtml(socialImageAlt)}">` : ''}
  <link rel="stylesheet" href="${escapeHtml(assets)}/site.css">
  ${homepageMode ? `<link rel="stylesheet" href="${escapeHtml(assets)}/homepage-vista.css">` : ''}${fontLinks}
  ${homepageHead}
  <script type="application/ld+json">${safeJsonForHtml(ld)}</script>
</head>
<body class="template-${escapeHtml(template)}" data-template="${escapeHtml(template)}"${pageSlugAttr}${fontSetAttr}${chromePaintAttr} data-background-effects="${backgroundEffects}" data-page-transition="${pageTransition}" data-respect-reduced-motion="${respectReducedMotion}"${atmosphereModeAttr}>
  ${wallpaper}
  ${albumAtmosphere}
  ${siteChrome}
  ${[...scriptsToLoad].map((name) => `<script src="${escapeHtml(assets)}/${escapeHtml(name)}" defer></script>`).join('\n  ')}
</body>
</html>`;
}

export function renderPage(page, { site, pages = [], wallpapers, assets = '/assets', preview = false, previewEmbeds = preview } = {}) {
  if (!page || !site) throw new Error('renderPage requires a page record and site settings.');
  const rendered = renderComponentList(page.sections || [], { page, site, wallpapers, preview: previewEmbeds });
  const bodyHtml = `<div class="page-content">${rendered.html}</div>`;
  return renderSiteShell({ page, site, pages, wallpapers, bodyHtml, scripts: rendered.scripts, assets, preview });
}
