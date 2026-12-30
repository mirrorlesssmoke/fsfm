import { editableText, escapeHtml, safeUrl, safeImageUrl, safeEmbedUrl, renderRichText } from './html.mjs';
import { renderAlbumPlayer } from './album-player.mjs';
import { COMPONENT_TYPES, PRESENTATION_VARIANTS } from '../core/parts.mjs';

const VARIANTS = new Set(PRESENTATION_VARIANTS);
const ICONS = {
  Spotify: '♫', TikTok: '♪', Bandcamp: 'B', Instagram: '◎', Twitter: '𝕏', YouTube: '▶'
};

function imageMarkup(src, alt, className = '') {
  const url = safeImageUrl(src);
  if (!url) return `<div class="media-placeholder ${escapeHtml(className)}" role="img" aria-label="${escapeHtml(alt || 'Image unavailable')}">Image unavailable</div>`;
  return `<span class="media-frame ${escapeHtml(className)}"><img src="${escapeHtml(url)}" alt="${escapeHtml(alt || '')}" loading="lazy" decoding="async"><span class="media-fallback" aria-hidden="true">Image unavailable in this source package</span></span>`;
}

function defaultVariant(section, context = {}) {
  const requested = section?.presentation?.variant;
  if (requested && VARIANTS.has(requested)) return requested;
  const template = context.page?.template;
  if (['divider', 'spacer'].includes(section?.type)) return 'plain';
  if (template === 'vista-window') return 'vista-window';
  if (template === 'editorial') return 'editorial';
  if (template === 'album') return section?.type === 'album-player' ? 'amber-player' : 'amber-editorial';
  return 'plain';
}

function vistaWindowTitle(section) {
  const labels = {
    'site-header': 'SITE IDENTITY', hero: 'FEATURED WINDOW',
    'artist-statement': 'ABOUT', 'embed-window': 'MEDIA PLAYER',
    'bandsintown-events': 'EVENTS', 'social-links': 'SOCIAL LINKS',
    'featured-release': 'FEATURED RELEASE', 'rich-text': 'NOTES',
    image: 'IMAGE VIEWER', gallery: 'IMAGE GALLERY', quote: 'QUOTE', 'link-button': 'LINK'
  };
  const requested = section.presentation?.windowTitle;
  if (requested !== undefined && requested !== null) return String(requested).trim();
  return (labels[section.type] || String(section.type || 'FSFM WINDOW').replace(/[-_]/g, ' ').toUpperCase()).trim();
}

/* ------------------------------------------------------------------ N2.3: canonical Vista window
 * One shared Aero-window renderer used by homepage hero/content windows and
 * vista-window template sections. Variants control behavior (draggable/dock,
 * shutdown, in-place minimize) without creating separate window systems.
 * Legacy class names are preserved as aliases for compatibility. [OpenCode, 2026-11-22]
 */
export function renderWindow({
  tag = 'section',
  id = '',
  className = '',
  ariaLabel = '',
  title = '',
  iconHtml = '<span class="window-mini-icon" aria-hidden="true">✧</span>',
  controls = 'minimize-close',
  draggable = false,
  dataAttrs = '',
  bodyClass = '',
  bodyHtml = '',
  titleId = '',
} = {}) {
  const safeTag = tag === 'div' ? 'div' : 'section';
  const classTokens = [...new Set([...(className || '').split(/\s+/).filter(Boolean), 'vista-window'])];
  const attrs = [
    id ? `id="${escapeHtml(id)}"` : '',
    `class="${escapeHtml(classTokens.join(' '))}"`,
    ariaLabel ? `aria-label="${escapeHtml(ariaLabel)}"` : '',
    dataAttrs,
  ].filter(Boolean).join(' ');
  const vistaActions = draggable || /data-vista-window/.test(dataAttrs || '');
  const titlebarClass = vistaActions ? 'titlebar vista-window-titlebar' : 'titlebar';
  const titlebarAttrs = draggable
    ? ' class="' + titlebarClass + '" data-vista-drag-handle tabindex="0" aria-label="Move ' + escapeHtml(title) + ' window" title="Drag to move · Use arrow keys to nudge"'
    : ' class="' + titlebarClass + '"';
  const icon = iconHtml || '<span class="window-mini-icon" aria-hidden="true">✧</span>';
  const titleSpan = titleId
    ? `<span id="${escapeHtml(titleId)}">${escapeHtml(title)}</span>`
    : `<span>${escapeHtml(title)}</span>`;
  const controlButtons = [];
  if (controls === 'minimize-close' || controls === 'minimize') {
    controlButtons.push(`<button type="button" class="caption-button vista-window-button minimize" data-window-action="minimize"${vistaActions ? ' data-vista-window-action="minimize"' : ''} aria-label="Minimize ${escapeHtml(title)} window" title="Minimize">−</button>`);
  }
  if (controls === 'minimize-close' || controls === 'close') {
    controlButtons.push(`<button type="button" class="caption-button vista-window-button close" data-window-action="close"${vistaActions ? ' data-vista-window-action="close"' : ''} aria-label="Close ${escapeHtml(title)} window" title="Close">×</button>`);
  }
  const controlsHtml = controlButtons.length ? `<div class="caption-buttons vista-window-controls">${controlButtons.join('')}</div>` : '';
  return `<${safeTag} ${attrs}><div${titlebarAttrs}><div class="window-title">${icon}${titleSpan}</div>${controlsHtml}</div><div class="window-body ${escapeHtml(bodyClass)}">${bodyHtml}</div></${safeTag}>`;
}

function windowWrap(section, inner, extraClass = '', context = {}) {
  const presentation = section.presentation || {};
  const variant = defaultVariant(section, context);
  const isVistaWindow = context.page?.template === 'vista-window' && ['vista-window', 'vista-desktop'].includes(variant) && !['divider', 'spacer'].includes(section.type);
  const title = ['album-header', 'album-player'].includes(section.type) ? '' : (presentation.windowTitle || '').trim();
  const windowTitle = isVistaWindow ? vistaWindowTitle(section) : title;
  const groupId = section.group?.id ? ' data-layout-group="' + escapeHtml(section.group.id) + '"' : '';
  const presPad = ['compact', 'roomy'].includes(presentation.padding) ? 'pad-' + presentation.padding : '';
  const presBg = ['soft', 'glass', 'dark'].includes(presentation.background) ? 'bg-' + presentation.background : '';

  if (isVistaWindow) {
    const classes = ['content-section', 'variant-' + variant, 'vista-window-frame', presPad, presBg, extraClass].filter(Boolean).join(' ');
    const dataAttrs = `data-component="${escapeHtml(section.type)}"${groupId} data-vista-window data-vista-window-id="${escapeHtml(section.id || section.type)}" data-vista-window-title="${escapeHtml(windowTitle)}"`;
    return renderWindow({
      id: 'section-' + (section.id || section.type),
      className: classes,
      ariaLabel: windowTitle,
      title: windowTitle,
      iconHtml: vistaWindowIcon(section.type),
      controls: 'minimize-close',
      draggable: false,
      dataAttrs,
      bodyClass: 'component-body',
      bodyHtml: inner,
    });
  }

  const classes = ['content-section', 'variant-' + variant, presPad, presBg, extraClass].filter(Boolean).join(' ');
  const titlebar = title
    ? '<div class="component-titlebar"><span class="component-title">' + escapeHtml(title) + '</span></div>'
    : '';
  const bodyClass = 'component-body';
  return '<section class="' + classes + '" id="section-' + escapeHtml(section.id || section.type) + '" data-component="' + escapeHtml(section.type) + '"' + groupId + '>' + titlebar + '<div class="' + bodyClass + '">' + inner + '</div></section>';
}

function renderMarquee(content = {}) {
  const messages = (Array.isArray(content.messages) ? content.messages : []).map((x) => String(x).trim()).filter(Boolean);
  if (!messages.length) return '';
  const run = messages.map((message) => `<span class="marquee-item">${escapeHtml(message)}</span>`).join('<span class="marquee-separator" aria-hidden="true">✦</span>');
  return `<div class="marquee-track" role="group" aria-label="${escapeHtml(messages.join(' • '))}"><div class="marquee-run">${run}</div><div class="marquee-run" aria-hidden="true">${run}</div></div>`;
}

/** A direct link for a facade's <noscript> fallback. Spotify embeds become
 *  ordinary open.spotify.com links; other providers keep their URL. */
function directEmbedUrl(url) {
  const safe = safeEmbedUrl(url);
  if (!safe) return '';
  return safe.replace('/embed/', '/').replace(/[?&]utm_source=generator.*$/i, '').replace(/[?&]$/, '');
}

/** Frozen posters can be captured at four widths matching layout regimes:
 *  phone (<=640), wide-phone/small-tablet (641-760 single column), tablet
 *  (761-1024 two column), and desktop. The picture element keeps one image
 *  request and falls back to the desktop shot when a capture is not configured. */
function renderFacadePoster({ previewImage = '', previewImageTablet = '', previewImageWideMobile = '', previewImageMobile = '' } = {}) {
  const desktop = safeImageUrl(previewImage);
  const tablet = safeImageUrl(previewImageTablet);
  const wideMobile = safeImageUrl(previewImageWideMobile);
  const mobile = safeImageUrl(previewImageMobile);
  const fallback = desktop || tablet || wideMobile || mobile;
  if (!fallback) return '';
  const sources = [];
  if (mobile) sources.push(`<source media="(max-width: 640px)" srcset="${escapeHtml(mobile)}">`);
  if (wideMobile) sources.push(`<source media="(max-width: 760px)" srcset="${escapeHtml(wideMobile)}">`);
  if (tablet) sources.push(`<source media="(max-width: 1024px)" srcset="${escapeHtml(tablet)}">`);
  const image = `<img class="embed-facade-poster" src="${escapeHtml(fallback)}" alt="" decoding="async">`;
  return sources.length
    ? `<picture class="embed-facade-picture">${sources.join('')}${image}</picture>`
    : image;
}

/** Third-party embeds render as a frozen, embed-sized plate first. When the
 *  content supplies a preview image, it is a real screenshot of the provider
 *  at rest: a single first-party image, with no iframe, timers or polling.
 *  The client only requests the provider after the visitor clicks, which keeps
 *  idle pages free of cross-origin work. Without a poster the plate stays a
 *  quiet empty frame instead. [Jesse + OpenCode, 2026-12-10] */
function renderIframeFacade({
  provider = 'media',
  title = '',
  height = 352,
  embedUrl = '',
  buttonLabel = '',
  previewImage = '',
  previewImageTablet = '',
  previewImageWideMobile = '',
  previewImageMobile = '',
  linkUrl = '',
  linkLabel = 'Open in a new tab',
  radius = '',
  extraClass = '',
  dataAttrs = ''
} = {}) {
  const url = safeEmbedUrl(embedUrl);
  if (!url) return '';
  const safeHeight = Math.max(180, Math.min(900, Number(height) || 352));
  const external = safeUrl(linkUrl, { allowRelative: false, requireHttps: true });
  const providerName = provider === 'discord' ? 'Discord' : provider === 'spotify' ? 'Spotify' : provider === 'bandsintown' ? 'shows' : 'player';
  const label = buttonLabel || `Load ${providerName}`;
  const art = renderFacadePoster({ previewImage, previewImageTablet, previewImageWideMobile, previewImageMobile });
  const classes = ['embed-facade', 'embed-facade-' + provider, art ? 'embed-facade-has-poster' : '', extraClass].filter(Boolean).join(' ');
  const radiusAttr = radius ? ` data-embed-radius="${escapeHtml(radius)}"` : '';
  const fallback = external
    ? `<noscript><a class="embed-facade-fallback" href="${escapeHtml(external)}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkLabel)}</a></noscript>`
    : '';
  return `<div class="${classes}" style="--embed-height:${safeHeight}px" data-embed-facade data-embed-kind="iframe" data-embed-provider="${escapeHtml(provider)}" data-embed-src="${escapeHtml(url)}" data-embed-title="${escapeHtml(title || 'Embedded media')}" data-embed-height="${safeHeight}"${radiusAttr}${dataAttrs}>${art}
    <button type="button" class="embed-facade-load" data-embed-load aria-label="${escapeHtml(label)}"><span class="embed-facade-chip" aria-hidden="true"><span class="embed-facade-dot"></span><span>${escapeHtml(label)}</span></span></button>${fallback}</div>`;
}

function renderEmbed(content = {}, preview = false, options = {}) {
  const url = safeEmbedUrl(content.url);
  if (preview) return `<div class="embed-preview"><span class="embed-preview-mark" aria-hidden="true">♫</span><strong>${escapeHtml(editableText(content.title, 'External media embed'))}</strong><span>Live media embed shown on the actual page.</span></div>`;
  if (!url) return `<p class="component-fallback">This embed needs a valid HTTPS URL.</p>`;
  const height = Math.max(180, Math.min(900, Number(content.height) || 352));
  const title = content.title || `${content.provider || 'External'} embed`;
  // Album player only: same two-tone corner mask as the homepage Spotify window.
  // [Jesse + OpenCode, 2026-11-25]
  const corners = options.corners
    ? '<span class="fsfm-spotify-corner" data-corner="tl" aria-hidden="true"></span><span class="fsfm-spotify-corner" data-corner="tr" aria-hidden="true"></span><span class="fsfm-spotify-corner" data-corner="bl" aria-hidden="true"></span><span class="fsfm-spotify-corner" data-corner="br" aria-hidden="true"></span>'
    : '';
  const frameClass = options.corners ? 'embed-frame fsfm-spotify-frame' : 'embed-frame';
  const facade = renderIframeFacade({
    provider: String(content.provider || (options.corners ? 'spotify' : 'media')).toLowerCase(),
    title,
    height,
    embedUrl: url,
    buttonLabel: content.buttonLabel || '',
    previewImage: content.previewImage || '',
    previewImageTablet: content.previewImageTablet || '',
    previewImageWideMobile: content.previewImageWideMobile || '',
    previewImageMobile: content.previewImageMobile || '',
    linkUrl: directEmbedUrl(url),
    linkLabel: content.linkLabel || 'Open in a new tab',
    radius: options.corners ? '12px' : ''
  });
  return `<div class="${frameClass}">${facade}${corners}</div>`;
}

function renderSocialLinks(content = {}) {
  const links = (Array.isArray(content.links) ? content.links : []).filter((item) => item?.label && safeUrl(item.url, { allowRelative: false, requireHttps: true }));
  if (!links.length) return '';
  return `<ul class="social-link-list">${links.map((item) => {
    const url = safeUrl(item.url, { allowRelative: false, requireHttps: true });
    return `<li><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"><span class="social-link-icon" aria-hidden="true">${escapeHtml(ICONS[item.label] || '↗')}</span><span>${escapeHtml(item.label)}</span><span class="external-indicator" aria-hidden="true">↗</span></a></li>`;
  }).join('')}</ul>`;
}

function renderHomeSocialLinks(content = {}) {
  const paths = {
    TikTok: '<path fill="currentColor" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>',
    Bandcamp: '<path fill="currentColor" d="M0 18.75l7.437-13.5H24l-7.438 13.5H0z"/>',
    Genius: '<path fill="currentColor" d="M0 6.827c0 2.164.79 4.133 2.167 5.51.393.393.786.59 1.18.983h.195c.197 0 .196-.196.196-.196-.393-.787-.588-1.77-.588-2.754 0-2.164.982-4.329 2.36-5.706V1.518c0-.197-.197-.196-.197-.196h-2.95C.789 2.896 0 4.664 0 6.827zm2.559 12.59c2.36 2.164 5.31 3.343 8.851 3.343 7.082 0 12.59-5.702 12.59-12.586 0-3.344-1.378-6.492-3.542-8.656h-.196c0-.197-.196 0-.196 0 .59 1.574.983 3.147.983 4.918 0 7.278-5.902 13.373-13.377 13.373-1.77 0-3.344-.393-4.917-.983-.197 0-.196.199-.196.395zm5.9-11.998c0 .59.395 1.178.788 1.571h.392c3.54 1.18 4.722-.193 4.722-1.767V5.056c0-.196.196-.196.196-.196h.787c.197 0 .196-.196.196-.196-.196-1.18-.784-2.358-1.571-3.342h-2.363c0-.197-.196 0-.196.196v2.95c0 1.574-1.18 2.754-2.754 2.951 0-.197-.196 0-.196 0z"/>',
    Instagram: '<path fill="currentColor" d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/>',
    Twitter: '<path fill="currentColor" d="M23.953 4.57a10 10 0 0 1-2.825.775 4.958 4.958 0 0 0 2.163-2.723 9.99 9.99 0 0 1-3.127 1.184 4.92 4.92 0 0 0-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 0 0-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 0 1-2.228-.616v.06a4.923 4.923 0 0 0 3.946 4.827 4.996 4.996 0 0 1-2.212.085 4.936 4.936 0 0 0 4.604 3.417 9.867 9.867 0 0 1-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 0 0 7.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0 0 24 4.59z"/>',
    YouTube: '<path fill="currentColor" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>',
    Spotify: '<path fill="currentColor" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/>',
    Discord: '<path fill="currentColor" d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/>'
  };
  const links = (Array.isArray(content.links) ? content.links : []).filter((item) => item?.label && safeUrl(item.url, { allowRelative: false, requireHttps: true }));
  if (!links.length) return '';
  return `<div class="icon-row">${links.map((item) => {
    const url = safeUrl(item.url, { allowRelative: false, requireHttps: true });
    const svg = paths[item.label] || '<path d="M7 17 17 7M7 7h10v10" stroke="currentColor" stroke-width="2" fill="none"/>';
    const providerClass = item.label === 'Discord' ? ' icon-orb-discord' : '';
    return `<a class="icon-orb${providerClass}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(item.label)}"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${svg}</svg></a>`;
  }).join('')}</div>`;
}

function homeTitleIcon(type) {
  const icons = {
    'artist-statement': '<span class="window-mini-icon" aria-hidden="true">i</span>',
    'embed-window': '<span class="window-mini-icon music" aria-hidden="true">♫</span>',
    'discord': '<span class="window-mini-icon discord" aria-hidden="true">D</span>',
    // A circle with two hands reads as a clock; the old quadrant glyph looked
    // like a pie chart. [Jesse + OpenCode, 2026-12-13]
    'bandsintown-events': '<span class="window-mini-icon calendar" aria-hidden="true"><svg class="mini-clock" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.3V8l2.6 1.7"/></svg></span>',
    'social-links': '<span class="window-mini-icon social" aria-hidden="true">✧</span>'
  };
  return icons[type] || '<span class="window-mini-icon" aria-hidden="true">✧</span>';
}

/** The Discord widget reuses the homepage embed window, but has its own title,
 *  body and join panel so it does not inherit the Spotify player treatment. */
function homeWindowKind(section) {
  return section.type === 'embed-window' && String(section.content?.provider || '').toLowerCase() === 'discord' ? 'discord' : section.type;
}

function renderDiscordWidget(content = {}, preview = false) {
  if (preview) return '<div class="component-fallback">Discord widget preview. The live server widget will load on the deployed page.</div>';
  const serverId = String(content.serverId || '').trim();
  const theme = content.theme === 'light' ? 'light' : 'dark';
  const widgetUrl = safeEmbedUrl(content.url) || (serverId ? `https://discord.com/widget?id=${encodeURIComponent(serverId)}&theme=${theme}` : '');
  if (!widgetUrl) return '<p class="component-fallback">This Discord widget needs a valid HTTPS URL.</p>';
  const height = Math.max(300, Math.min(600, Number(content.height) || 500));
  const invite = safeUrl(content.inviteUrl, { allowRelative: false, requireHttps: true });
  const serverName = editableText(content.serverName, 'FSFM Discord');
  const blurb = editableText(content.blurb, 'Come hang out in the fog.');
  const facade = renderIframeFacade({
    provider: 'discord',
    title: serverName,
    height,
    embedUrl: widgetUrl,
    buttonLabel: 'Load Discord',
    previewImage: content.previewImage || '',
    previewImageTablet: content.previewImageTablet || '',
    previewImageWideMobile: content.previewImageWideMobile || '',
    previewImageMobile: content.previewImageMobile || '',
    linkUrl: invite || '',
    linkLabel: 'Join the server',
    dataAttrs: ' data-embed-sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts"'
  });
  return `<div class="discord-window-inner"><div class="discord-widget-frame">${facade}</div><aside class="discord-join-panel"><span class="discord-mark" aria-hidden="true">D</span><h2>${escapeHtml(serverName)}</h2><p>${escapeHtml(blurb)}</p>${invite ? `<a class="discord-join-link" href="${escapeHtml(invite)}" target="_blank" rel="noopener noreferrer">JOIN THE SERVER <span aria-hidden="true">↗</span></a>` : ''}</aside></div>`;
}

function vistaWindowIcon(type) {
  const icons = {
    'artist-statement': 'i',
    'embed-window': '♫',
    'bandsintown-events': '<svg class="mini-clock" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.3V8l2.6 1.7"/></svg>',
    'social-links': '✧',
    'hero': '✦',
    'featured-release': '◉',
    'rich-text': '✎',
    'marquee': '✦',
  };
  const glyph = icons[type] || '✦';
  return `<span class="window-mini-icon vista-window-icon" aria-hidden="true">${glyph}</span>`;
}

function renderHomeWindow(section, inner, preview = false) {
  const type = section.type;
  if (type === 'marquee') {
    const messages = (Array.isArray(section.content?.messages) ? section.content.messages : []).map((message) => String(message).trim()).filter(Boolean);
    const run = (hidden = false) => `<span${hidden ? ' aria-hidden="true"' : ''}>${messages.map((message) => `<span class="marquee-message">${escapeHtml(message)}</span><button type="button" class="star-icon" aria-label="Change wallpaper theme" title="Change wallpaper theme">✦</button>`).join('')}</span>`;
    return `<div class="marquee" id="home-marquee"${messages.length ? '' : ' hidden'}><div class="marquee-track" id="marqueeTrack" role="group" aria-label="${escapeHtml(messages.join(' • '))}">${messages.length ? `${run()}${run(true)}` : ''}</div><button type="button" class="marquee-stop" data-marquee-stop hidden aria-label="Stop marquee scrolling" title="Stop scrolling">❚❚</button></div>`;
  }
  const kind = homeWindowKind(section);
  const title = editableText(section.presentation?.windowTitle, ({'artist-statement':'ABOUT FSFM','embed-window':'FSFM ON SPOTIFY','discord':'FSFM DISCORD','bandsintown-events':'ON THE HORIZON','social-links':'FIND FSFM'}[kind] || 'FSFM'));
  const ids = {'artist-statement':'about','embed-window':'spotify','discord':'discord','bandsintown-events':'events','social-links':'social'};
  const extras = {'artist-statement':'bio-window','embed-window':'spotify-window','discord':'discord-window','bandsintown-events':'events-window','social-links':'social-window'};
  const id = `home-${ids[kind] || (section.id || type)}`;
  const bodyClass = kind === 'artist-statement' ? 'bio-window-body' : kind === 'embed-window' ? 'spotify-window-body' : kind === 'discord' ? 'discord-window-body' : kind === 'bandsintown-events' ? 'bit-container' : kind === 'social-links' ? 'social-window-body' : 'home-component-body';
  const aria = kind === 'artist-statement' ? 'About Fake Space Fog Machine' : kind === 'embed-window' ? 'Fake Space Fog Machine on Spotify' : kind === 'discord' ? 'FSFM Discord server' : kind === 'bandsintown-events' ? 'Upcoming events' : kind === 'social-links' ? 'Social links' : title;
  const presentation = section.presentation || {};
  const presPad = ['compact', 'roomy'].includes(presentation.padding) ? 'pad-' + presentation.padding : '';
  const presBg = ['soft', 'glass', 'dark'].includes(presentation.background) ? 'bg-' + presentation.background : '';
  const body = kind === 'artist-statement'
    ? `<div class="bio-text">${renderRichText(section.content?.body || '')}</div>`
    : kind === 'embed-window'
      ? (() => {
          const spotify = section.content || {};
          const corners = '<span class="fsfm-spotify-corner" data-corner="tl" aria-hidden="true"></span><span class="fsfm-spotify-corner" data-corner="tr" aria-hidden="true"></span><span class="fsfm-spotify-corner" data-corner="bl" aria-hidden="true"></span><span class="fsfm-spotify-corner" data-corner="br" aria-hidden="true"></span>';
          const facade = renderIframeFacade({
            provider: String(spotify.provider || 'spotify').toLowerCase(),
            title: spotify.title || 'Fake Space Fog Machine on Spotify',
            height: Math.max(180, Math.min(900, Number(spotify.height) || 352)),
            embedUrl: spotify.url,
            buttonLabel: spotify.buttonLabel || 'Load Spotify player',
            previewImage: spotify.previewImage || '',
            previewImageTablet: spotify.previewImageTablet || '',
            previewImageWideMobile: spotify.previewImageWideMobile || '',
            previewImageMobile: spotify.previewImageMobile || '',
            linkUrl: spotify.linkUrl || directEmbedUrl(spotify.url),
            linkLabel: spotify.linkLabel || 'Open Spotify',
            radius: '12px',
            extraClass: 'embed-facade-window'
          });
          return `${facade}${corners}`;
        })()
      : kind === 'discord' ? renderDiscordWidget(section.content || {}, preview)
      : kind === 'social-links' ? renderHomeSocialLinks(section.content || {})
      : kind === 'bandsintown-events' ? renderBandsintown(section.content || {}, preview)
      : inner;
  return renderWindow({
    id,
    className: ['reveal', 'content-window', extras[kind] || 'home-component-window', presPad, presBg].filter(Boolean).join(' '),
    ariaLabel: aria,
    title,
    iconHtml: homeTitleIcon(kind),
    controls: 'minimize-close',
    draggable: false,
    dataAttrs: `data-component="${escapeHtml(type)}"`,
    bodyClass,
    bodyHtml: body,
  });
}

function renderFeaturedRelease(content = {}) {
  const url = safeUrl(content.url, { allowRelative: false, requireHttps: true });
  if (!content.title || !url) return '';
  const artwork = content.artwork ? imageMarkup(content.artwork, content.artworkAlt || `${content.title} artwork`, 'featured-artwork') : '';
  return `<article class="featured-release">${artwork}<div class="featured-copy"><h3>${escapeHtml(content.title)}</h3>${content.description ? `<p>${escapeHtml(content.description)}</p>` : ''}<a class="component-button" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(editableText(content.linkText, 'Listen'))}</a></div></article>`;
}

function renderBandsintown(content = {}, preview = false) {
  if (preview) return '<div class="component-fallback">Bandsintown event widget preview. The live widget will load on the deployed page.</div>';
  if (!content.artistName || !content.appId) return '<p class="component-fallback">Event listings are not configured yet.</p>';
  const attrs = {
    'data-artist-name': content.artistName,
    'data-app-id': content.appId,
    'data-display-details': content.displayDetails !== false,
    'data-display-lineup': content.displayLineup !== false,
    'data-display-start-time': content.displayStartTime !== false,
    'data-display-local-dates': content.displayLocalDates !== false,
    'data-local-dates-position': content.localDatesPosition || 'tab',
    'data-font': content.font || 'Segoe UI',
    'data-follow-section-position': content.followSectionPosition || 'hidden',
    'data-follow-section-alignment': content.followSectionAlignment || 'center',
    'data-follow-section-cta-text': content.followSectionCtaText || 'FOLLOW',
    'data-event-rsvp-position': content.eventRsvpPosition || 'hidden',
    'data-play-my-city-position': content.playMyCityPosition || 'bottom',
    'data-play-my-city-alignment': content.playMyCityAlignment || 'center',
    'data-play-my-city-cta-icon': content.playMyCityCtaIcon !== false,
    'data-event-rsvp-only-show-icon': content.eventRsvpOnlyShowIcon !== false
  };
  const serialized = Object.entries(attrs).map(([key, value]) => `${key}="${escapeHtml(String(value))}"`).join(' ');
  const artistId = String(content.artistName || '').replace(/^id_/, '');
  const profileUrl = /^\d+$/.test(artistId) ? `https://www.bandsintown.com/a/${artistId}` : '';
  const fallback = profileUrl
    ? `<noscript><a class="embed-facade-fallback" href="${escapeHtml(profileUrl)}" target="_blank" rel="noopener noreferrer">View upcoming shows on Bandsintown</a></noscript>`
    : '';
  const art = renderFacadePoster({
    previewImage: content.previewImage,
    previewImageTablet: content.previewImageTablet,
    previewImageWideMobile: content.previewImageWideMobile,
    previewImageMobile: content.previewImageMobile,
  });
  const classes = 'embed-facade embed-facade-bandsintown' + (art ? ' embed-facade-has-poster' : '');
  // The initializer stays in the HTML (hidden) so Bandsintown keeps reading the
  // CMS attributes, but its script is only requested after the visitor clicks.
  return `<div class="bandsintown-widget"><div class="${classes}" data-embed-facade data-embed-kind="bandsintown" data-embed-provider="bandsintown">${art}
      <button type="button" class="embed-facade-load" data-embed-load aria-label="Load upcoming shows"><span class="embed-facade-chip" aria-hidden="true"><span class="embed-facade-dot"></span><span>Load upcoming shows</span></span></button>${fallback}</div>
    <a class="bit-widget-initializer" ${serialized} hidden> </a></div>`;
}

function renderSectionInner(section, context = {}) {
  const c = section.content || {};
  switch (section.type) {
    case 'site-header':
      return `<div class="block-site-header">${c.logo ? imageMarkup(c.logo, editableText(c.name, 'Site logo'), 'site-logo') : ''}<div><strong>${escapeHtml(editableText(c.name, context.site.siteName))}</strong>${c.handle ? `<span>${escapeHtml(c.handle)}</span>` : ''}</div></div>`;
    case 'hero':
      return `<div class="block-hero">${c.eyebrow ? `<p class="eyebrow">${escapeHtml(c.eyebrow)}</p>` : ''}<h1>${escapeHtml(c.title || '')}</h1>${c.subtitle ? `<p class="hero-subtitle">${escapeHtml(c.subtitle)}</p>` : ''}${c.image ? imageMarkup(c.image, c.imageAlt || c.title, 'hero-image') : ''}${c.linkText && safeUrl(c.linkUrl) ? `<a class="component-button" href="${escapeHtml(safeUrl(c.linkUrl))}">${escapeHtml(c.linkText)}</a>` : ''}</div>`;
    case 'marquee': return renderMarquee(c);
    case 'artist-statement': {
      if (!c.body) return '';
      if (context.page?.template === 'album') return `<div class="intro-quote"><div class="bio-text">${renderRichText(c.body)}</div></div>`;
      return `<div class="artist-statement">${renderRichText(c.body)}</div>`;
    }
    case 'embed-window': return renderEmbed(c, context.preview);
    case 'bandsintown-events': return renderBandsintown(c, context.preview);
    case 'social-links': return context.page?.template === 'homepage' ? renderHomeSocialLinks(c) : renderSocialLinks(c);
    case 'featured-release': return renderFeaturedRelease(c);
    case 'rich-text': return `${c.heading ? `<h2>${escapeHtml(c.heading)}</h2>` : ''}<div class="rich-text">${renderRichText(c.body || '')}</div>`;
    case 'image': return `${imageMarkup(c.src, c.alt || '', 'content-image')}${c.caption ? `<p class="image-caption">${escapeHtml(c.caption)}</p>` : ''}`;
    case 'gallery': {
      const images = Array.isArray(c.images) ? c.images : [];
      if (!images.length) return '';
      return `<div class="image-gallery">${images.map((src, index) => imageMarkup(src, `${c.altText || 'Gallery image'} ${index + 1}`, 'gallery-image')).join('')}</div>${c.caption ? `<p class="image-caption">${escapeHtml(c.caption)}</p>` : ''}`;
    }
    case 'quote': return c.text ? `<blockquote class="editorial-quote"><p>${escapeHtml(c.text)}</p>${c.attribution ? `<cite>${escapeHtml(c.attribution)}</cite>` : ''}</blockquote>` : '';
    case 'link-button': {
      const url = safeUrl(c.url);
      return c.label && url ? `<a class="component-button button-${['primary','secondary','text'].includes(c.style) ? c.style : 'primary'}" href="${escapeHtml(url)}"${/^https:/.test(url) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(c.label)}</a>` : '';
    }
    case 'divider': return c.style === 'star' ? '<div class="ornamental-divider" aria-hidden="true">✦ ✧ ✦</div>' : '<hr class="content-divider">';
    case 'spacer': return `<div class="content-spacer" style="--spacer-height:${Math.max(0, Math.min(400, Number(c.size) || 32))}px" aria-hidden="true"></div>`;
    case 'album-header': {
      const a = context.page?.templateData?.album || {};
      const art = safeImageUrl(a.artwork);
      /* The hero can carry its own artwork without changing the window icon or
         the player cover. Missing heroArtwork falls back to the album cover. */
      const heroArt = safeImageUrl(a.heroArtwork) || art;
      const artworkLayers = heroArt ? `<div class="album-hero-art" aria-hidden="true"><img class="album-hero-blur" src="${escapeHtml(heroArt)}" alt="" decoding="async"><img class="album-hero-sharp" src="${escapeHtml(heroArt)}" alt="" decoding="async" fetchpriority="high"></div>` : '';
      const windowIcon = art ? `<img class="album-window-symbol album-window-symbol-art" src="${escapeHtml(art)}" alt="" aria-hidden="true">` : '<span class="album-window-symbol" aria-hidden="true">◉</span>';
      const heroSize = a.heroSize === 'resize' ? 'resize' : 'default';
      const titlebar = context.page?.identity?.slug === 'teb' ? '' : `<div class="album-window-titlebar">${windowIcon}<span>${escapeHtml(editableText(a.windowTitle, editableText(a.title, context.page.identity.name)))}</span></div>`;
      return `<div class="album-hero-window" data-hero-size="${heroSize}">${titlebar}<header class="album-hero">${artworkLayers}<div class="album-hero-shade" aria-hidden="true"></div><div class="album-hero-inner">${a.eyebrow ? `<p class="album-eyebrow">${escapeHtml(a.eyebrow)}</p>` : ''}<h1>${escapeHtml(editableText(a.title, context.page.identity.name))}</h1><p class="album-artist-line">${escapeHtml(editableText(a.artistLine, context.site.siteName))}</p></div></header></div>`;
    }
    case 'album-player': return renderAlbumPlayer(context.page);
    case 'spotify-embed': {
      const spotify = context.page?.templateData?.spotify || {};
      const album = context.page?.templateData?.album || {};
      return `<div class="player-listen"><div class="player-listen-label">${escapeHtml(editableText(spotify.label, 'OUT ON SPOTIFY'))}</div>${renderEmbed({ provider: 'spotify', url: spotify.embedUrl, title: `${editableText(album.title, 'Album')} on Spotify`, previewImage: spotify.previewImage || '', previewImageTablet: spotify.previewImageTablet || '', previewImageMobile: spotify.previewImageMobile || '', linkUrl: spotify.embedUrl ? directEmbedUrl(spotify.embedUrl) : '', height: spotify.height }, context.preview, { corners: true })}</div>`;
    }
    default: return '';
  }
}

export const RENDERED_COMPONENT_TYPES = COMPONENT_TYPES;

export function renderComponent(section, context = {}) {
  if (!section || section.enabled === false) return { html: '', scripts: [] };
  const inner = renderSectionInner(section, context);
  if (!inner.trim() && !(context.page?.template === 'homepage' && section.type === 'marquee')) return { html: '', scripts: [] };
  const scripts = [];
  // Facades are self-contained markup; one local script upgrades every embed
  // only after the visitor clicks it. [Jesse + OpenCode, 2026-12-10]
  if (!context.preview && ['embed-window', 'bandsintown-events', 'spotify-embed'].includes(section.type)) scripts.push('embed-facade');
  if (section.type === 'album-player') scripts.push('album-player');
  if (context.page?.template === 'homepage') {
    if (section.type === 'marquee') return { html: renderHomeWindow(section, inner, context.preview), scripts: [] };
    return { html: renderHomeWindow(section, inner, context.preview), scripts };
  }
  if (section.type === 'divider' || section.type === 'spacer') {
    return { html: windowWrap(section, inner, `component-${section.type}`, context), scripts: [] };
  }
  return { html: windowWrap(section, inner, '', context), scripts };
}

export function renderComponentList(sections = [], context = {}) {
  const html = [];
  const scripts = new Set();
  let index = 0;
  while (index < sections.length) {
    const section = sections[index];
    if (section.enabled === false) { index += 1; continue; }
    const groupId = section.group?.id;
    if (groupId) {
      const grouped = [];
      while (index < sections.length && sections[index].group?.id === groupId) {
        const item = renderComponent(sections[index], context);
        if (item.html) grouped.push(item.html);
        item.scripts.forEach((script) => scripts.add(script));
        index += 1;
      }
      if (grouped.length) {
        const layout = ['grid','stack','columns'].includes(section.group.layout) ? section.group.layout : 'grid';
        const columns = Math.max(1, Math.min(4, Number(section.group.columns) || 2));
        if (context.page?.template === 'homepage' && layout === 'grid') html.push(`<div class="home-window-grid" style="--group-columns:${columns}">${grouped.join('\n')}</div>`);
        else html.push(`<div class="component-group group-${layout}" style="--group-columns:${columns}">${grouped.join('\n')}</div>`);
      }
      continue;
    }
    const item = renderComponent(section, context);
    if (item.html) html.push(item.html);
    item.scripts.forEach((script) => scripts.add(script));
    index += 1;
  }
  return { html: html.join('\n'), scripts: [...scripts] };
}
