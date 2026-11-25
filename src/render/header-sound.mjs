/** Shared header sound control, rendered by every template.
 *
 *  The visible orb is a button with a centred emoji. Its JSON config is
 *  emitted beside it so one client script can drive identical behaviour on
 *  the homepage taskbar and inner-page headers.
 *  [Jesse + OpenCode, 2026-11-25]
 */
import { escapeHtml, safeJsonForHtml, safeUrl } from './html.mjs';
import { normalizeHeaderIcon, normalizeSoundPlayer } from '../core/header-sound.mjs';

function partContent(page, name) {
  const part = page?.appearance?.parts?.[name];
  return part && typeof part === 'object' && !Array.isArray(part)
    && part.content && typeof part.content === 'object' && !Array.isArray(part.content)
    ? part.content
    : {};
}

/** Read a page's header settings, with the old homepage gadget as a fallback. */
export function headerSoundConfig(page, partName = 'siteHeader') {
  const content = partContent(page, partName);
  const legacy = partContent(page, 'desktopGadgets');
  const sound = normalizeSoundPlayer(content.soundPlayer || legacy.soundPlayer || legacy, legacy);
  const defaultMusicUrl = sound.musicUrl;
  return {
    enabled: sound.enabled,
    mode: sound.mode,
    musicUrl: safeUrl(sound.musicUrl, { allowRelative: false, requireHttps: true }) || safeUrl(defaultMusicUrl, { allowRelative: false, requireHttps: true }) || '',
    musicLoop: sound.musicLoop,
    bpm: sound.bpm,
    effectUrls: sound.effectUrls.map((url) => safeUrl(url, { allowRelative: false, requireHttps: true })).filter(Boolean),
    shuffle: sound.shuffle,
    repeatBehavior: sound.repeatBehavior,
    icon: normalizeHeaderIcon(content.icon)
  };
}

/** One button, one audio element and one config block, safe on any template. */
export function renderHeaderSoundControl(page, { partName = 'siteHeader', extraClass = '' } = {}) {
  const config = headerSoundConfig(page, partName);
  const classes = ['header-sound-orb', extraClass].filter(Boolean).join(' ');
  const idleLabel = config.mode === 'sound-effect' ? 'Play sound effect' : 'Play FSFM song';
  const iconHtml = config.icon
    ? `<span class="header-sound-icon" aria-hidden="true">${escapeHtml(config.icon)}</span>`
    : '';
  return `<span class="header-sound-wrap"><button type="button" class="${escapeHtml(classes)}" data-header-sound aria-pressed="false" aria-label="${escapeHtml(idleLabel)}" title="${escapeHtml(idleLabel)}">${iconHtml}</button><audio class="header-sound-audio" preload="none" aria-hidden="true" src="${escapeHtml(config.musicUrl)}"></audio><script type="application/json" id="fsfmHeaderSoundConfig">${safeJsonForHtml(config)}</script></span>`;
}
