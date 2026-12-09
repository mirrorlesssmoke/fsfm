import { editableText, escapeHtml, safeJsonForHtml, safeUrl } from './html.mjs';
import path from 'node:path';

function publicLyricsPath(value, route = '/') {
  const raw = String(value || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!raw || raw.split('/').includes('..')) return '';
  const encoded = raw.split('/').map((part) => encodeURIComponent(part)).join('/');
  const routeValue = route || '/';
  const routeDir = routeValue.endsWith('/') ? routeValue : path.posix.dirname(routeValue);
  return path.posix.relative(routeDir, `/${encoded}`) || encoded;
}

function beatLightFor(track) {
  const bpm = Number(track?.bpm);
  const rawBeats = Array.isArray(track?.flashBeats) ? track.flashBeats : [];
  const beats = [...new Set(rawBeats.map((value) => Number(value)))].filter((beat) => Number.isInteger(beat) && beat >= 1 && beat <= 4).sort((a, b) => a - b);
  if (!Number.isFinite(bpm) || bpm < 40 || bpm > 240 || !beats.length) return null;
  return { bpm, beats };
}

function safeHex(value, fallback) {
  const raw = String(value || '').trim();
  return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw) ? raw : fallback;
}

/** Optional ordered tempo marks. Each clock is a timestamp such as "2:14" or a
 *  plain number of seconds. A change that keeps the same BPM is a beat anchor:
 *  beat 1 lands there and the intro before it stays dark. The legacy single
 *  `modulation` object is still accepted so older pages keep working. */
function modulationsFor(track) {
  const raw = Array.isArray(track?.modulations) && track.modulations.length
    ? track.modulations
    : track?.modulation && typeof track.modulation === 'object'
      ? [track.modulation]
      : [];
  const list = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const bpm = Number(entry.bpm);
    const at = String(entry.at ?? '').trim();
    if (!at || !Number.isFinite(bpm) || bpm < 40 || bpm > 240) continue;
    list.push({ at, bpm });
  }
  return list;
}

const TUHU_EFFECT_KEYS = ['stars', 'galaxy', 'rectangles', 'cornerLights', 'impulse', 'cursorSun', 'metronome'];
const TUHU_EFFECT_NUMBERS = {
  trailLength: [0.4, 3],
  glowIntensity: [0.4, 2],
  beatPulse: [0, 2],
  flareCount: [0, 12],
  starCount: [120, 2000],
  ringCount: [8, 60],
  cursorSize: [0.1, 1],
  metronomeVolume: [0, 100]
};

function tuhuEffectsFor(player) {
  const configured = player?.effects && typeof player.effects === 'object' ? player.effects : {};
  const effects = {};
  for (const key of TUHU_EFFECT_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(configured, key)) continue;
    effects[key] = Boolean(configured[key]);
  }
  for (const [key, [min, max]] of Object.entries(TUHU_EFFECT_NUMBERS)) {
    if (!Object.prototype.hasOwnProperty.call(configured, key)) continue;
    const value = Number(configured[key]);
    if (!Number.isFinite(value)) continue;
    effects[key] = Math.max(min, Math.min(max, value));
  }
  return effects;
}

function durationSeconds(value) {
  const match = /^(\d{1,3}):([0-5]\d)$/.exec(String(value || '').trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatDuration(total) {
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

function totalDuration(tracks) {
  let total = 0;
  let counted = 0;
  for (const track of tracks) {
    const seconds = durationSeconds(track?.duration);
    if (seconds === null) continue;
    total += seconds;
    counted += 1;
  }
  return counted ? formatDuration(total) : '--:--';
}

export function renderAlbumPlayer(page) {
  const player = page?.templateData?.player || {};
  const album = page?.templateData?.album || {};
  const tracks = Array.isArray(player.tracks) ? player.tracks : [];
  const safeTracks = tracks.map((track) => {
    const audio = track.audioUrl || track.audioFile || '';
    const audioUrl = safeUrl(audio, { allowRelative: true, requireHttps: /^https:/i.test(audio) });
    const beat = beatLightFor(track);
    const modulations = modulationsFor(track);
    return {
      id: String(track.id || ''),
      title: editableText(track.title, ''),
      src: audioUrl || '',
      lyrics: publicLyricsPath(track.lyricsFile, page.identity?.route),
      instrumental: Boolean(track.instrumental),
      duration: editableText(track.duration, ''),
      color1: safeHex(track.color1, '#ffffff'),
      color2: safeHex(track.color2, '#ffffff'),
      ...(beat ? { bpm: beat.bpm, flashBeats: beat.beats } : {}),
      ...(modulations.length ? { modulations } : {})
    };
  });
  const firstTrack = safeTracks[0];
  const art = safeUrl(album.artwork || '', { allowRelative: true, requireHttps: /^https:/i.test(album.artwork || '') });
  const config = {
    tracks: safeTracks,
    effects: tuhuEffectsFor(player),
    autoAdvance: player.behaviour?.autoAdvance !== false,
    lineWideLyricHighlight: player.behaviour?.lineWideLyricHighlight !== false
  };
  const preload = ['none', 'metadata', 'auto'].includes(player.behaviour?.preload) ? player.behaviour.preload : 'metadata';
  const albumTotal = escapeHtml(totalDuration(safeTracks));
  const tuhuReceipt = page?.identity?.slug === 'tuhu';
  const artLayer = art
    ? `<img class="player-artwork" src="${escapeHtml(art)}" alt="" aria-hidden="true" loading="lazy" decoding="async">`
    : '';
  const indentBlock = (markup, spaces) => markup
    .split('\n')
    .map((line) => `${' '.repeat(spaces)}${line}`)
    .join('\n');
  const transportMarkup = `<div class="player-transport">
  <div class="transport-row">
    <div class="transport-buttons">
      <button class="transport-button" id="previousTrack" type="button" aria-label="Previous track" title="Previous track"><span class="transport-glyph transport-prev" aria-hidden="true"><span class="transport-bar"></span><span class="transport-arrow">◀</span></span></button>
      <button class="transport-button primary" id="playPause" type="button" aria-label="Play" title="Play">▶</button>
      <button class="transport-button" id="nextTrack" type="button" aria-label="Next track" title="Next track"><span class="transport-glyph transport-next" aria-hidden="true"><span class="transport-arrow">▶</span><span class="transport-bar"></span></span></button>
    </div>
    <div class="timeline"><time id="currentTime">0:00</time><input id="seekBar" type="range" min="0" max="1000" value="0" step="1" aria-label="Seek within track"><time id="trackDuration">--:--</time></div>
  </div>
  <p class="player-status" id="playerStatus" role="status">Select a track to begin playback.</p>
</div>`;
  /* Tuh'u keeps only the total inside the receipt. The transport renders as
     its own grid cell beside the lyric window below, so the buttons stack in
     the lower-right quadrant instead of being pushed under the lyrics. */
  const tuhuReceiptMarkup = `<div class="track-total">
  <span class="track-total-label">Total</span>
  <span class="track-total-value">${albumTotal}</span>
</div>`;
  const trackCount = `TRACK 01 / ${String(safeTracks.length).padStart(2, '0')}`;
  const trackTitleMarkup = `<h2 id="currentTrackTitle">${escapeHtml(editableText(firstTrack?.title, 'SELECT A TRACK'))}</h2><p>${escapeHtml(editableText(player.artistName, editableText(album.artistLine, 'Fake Space Fog Machine')))}</p>`;
  /* Tuh'u moves NOW PLAYING down beside the title/artist block; every other
     template keeps the original top-corner label. */
  const playerVisualMarkup = tuhuReceipt
    ? `<div class="player-visual-top"><div class="player-track-count" id="playerTrackCount">${trackCount}</div></div>
          <div class="player-visual-bottom"><div class="player-visual-caption">${trackTitleMarkup}</div><div class="player-screen-label player-now-playing">NOW PLAYING</div></div>`
    : `<div class="player-visual-top"><div class="player-screen-label">NOW PLAYING</div><div class="player-track-count" id="playerTrackCount">${trackCount}</div></div>
          <div class="player-visual-bottom">${trackTitleMarkup}</div>`;

  const visualMarkup = `<div class="player-visual">
          ${artLayer}<div class="player-visual-shade" aria-hidden="true"></div>
          ${playerVisualMarkup}
        </div>`;
  const lyricsMarkup = `<div class="lyrics-screen" aria-live="polite" aria-atomic="true">
          ${tuhuReceipt ? '<p class="lyrics-screen-heading">SYNCHRONISED LYRICS</p>' : ''}
          <p class="lyrics-line previous" id="lyricPrevious"></p>
          <p class="lyrics-line current" id="lyricCurrent">${firstTrack?.instrumental ? '♪' : 'SELECT A TRACK'}</p>
          <p class="lyrics-line next" id="lyricNext"></p>
          <p class="lyrics-note" id="lyricStatus">${firstTrack?.instrumental ? 'INSTRUMENTAL TRACK' : ' '}</p>
        </div>`;
  const trackListMarkup = `<div class="track-list" id="trackList" data-track-total="${albumTotal}" aria-label="Choose a track">${tuhuReceipt ? `\n${indentBlock(tuhuReceiptMarkup, 10)}\n        ` : ''}</div>`;
  /* Tuh'u gets two explicit rows: the top pair keeps the square cover and its
     receipt, while the bottom pair gives the lyric window most of the width and
     leaves a narrow control strip for the transport. */
  const innerMarkup = tuhuReceipt
    ? `      <div class="player-top-row">
${indentBlock(visualMarkup, 8)}
${indentBlock(trackListMarkup, 8)}
      </div>
      <div class="player-bottom-row">
${indentBlock(lyricsMarkup, 8)}
${indentBlock(transportMarkup, 8)}
      </div>`
    : `      <div class="player-main-grid">
${indentBlock(visualMarkup, 8)}
${indentBlock(lyricsMarkup, 8)}
      </div>
${indentBlock(transportMarkup, 6)}
${indentBlock(trackListMarkup, 6)}`;

  return `<div class="player-window" data-album-player>
    <div class="player-titlebar"><span>${escapeHtml(editableText(player.windowTitle, 'FSFM Media Player'))}</span><small>FAKE SPACE FOG MACHINE</small></div>
    <div class="player-inner">
${innerMarkup}
      <audio class="player-audio" id="albumAudio" preload="${preload}"></audio>
      <script type="application/json" id="albumPlayerData">${safeJsonForHtml(config)}</script>
    </div>
  </div>`;
}
