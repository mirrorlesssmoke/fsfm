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
  if (!Number.isInteger(bpm) || bpm < 40 || bpm > 240 || !beats.length) return null;
  return { bpm, beats };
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
    return {
      id: String(track.id || ''),
      title: editableText(track.title, ''),
      src: audioUrl || '',
      lyrics: publicLyricsPath(track.lyricsFile, page.identity?.route),
      instrumental: Boolean(track.instrumental),
      duration: editableText(track.duration, ''),
      ...(beat ? { bpm: beat.bpm, flashBeats: beat.beats } : {})
    };
  });
  const firstTrack = safeTracks[0];
  const art = safeUrl(album.artwork || '', { allowRelative: true, requireHttps: /^https:/i.test(album.artwork || '') });
  const config = {
    tracks: safeTracks,
    autoAdvance: player.behaviour?.autoAdvance !== false,
    lineWideLyricHighlight: player.behaviour?.lineWideLyricHighlight !== false
  };
  const preload = ['none', 'metadata', 'auto'].includes(player.behaviour?.preload) ? player.behaviour.preload : 'metadata';
  const albumTotal = escapeHtml(totalDuration(safeTracks));
  const dotfulReceipt = page?.identity?.slug === 'dotful';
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
      <button class="transport-button" id="previousTrack" type="button" aria-label="Previous track" title="Previous track"><span class="transport-glyph" aria-hidden="true"><span class="transport-bar"></span><span class="transport-arrow">◀</span></span></button>
      <button class="transport-button primary" id="playPause" type="button" aria-label="Play" title="Play">▶</button>
      <button class="transport-button" id="nextTrack" type="button" aria-label="Next track" title="Next track"><span class="transport-glyph" aria-hidden="true"><span class="transport-arrow">▶</span><span class="transport-bar"></span></span></button>
    </div>
    <div class="timeline"><time id="currentTime">0:00</time><input id="seekBar" type="range" min="0" max="1000" value="0" step="1" aria-label="Seek within track"><time id="trackDuration">--:--</time></div>
  </div>
  <p class="player-status" id="playerStatus" role="status">Select a track to begin playback.</p>
</div>`;
  const dotfulReceiptMarkup = `${transportMarkup}
<div class="track-total">
  <span class="track-total-label">Total</span>
  <span class="track-total-value">${albumTotal}</span>
</div>`;

  return `<div class="player-window" data-album-player>
    <div class="player-titlebar"><span>${escapeHtml(editableText(player.windowTitle, 'FSFM Media Player'))}</span><small>FAKE SPACE FOG MACHINE</small></div>
    <div class="player-inner">
      <div class="player-main-grid">
        <div class="player-visual">
          ${artLayer}<div class="player-visual-shade" aria-hidden="true"></div>
          <div class="player-visual-top"><div class="player-screen-label">NOW PLAYING</div><div class="player-track-count" id="playerTrackCount">TRACK 01 / ${String(safeTracks.length).padStart(2, '0')}</div></div>
          <div class="player-visual-bottom"><h2 id="currentTrackTitle">${escapeHtml(editableText(firstTrack?.title, 'SELECT A TRACK'))}</h2><p>${escapeHtml(editableText(player.artistName, editableText(album.artistLine, 'Fake Space Fog Machine')))}</p></div>
        </div>
        <div class="lyrics-screen" aria-live="polite" aria-atomic="true">
          <p class="lyrics-screen-heading">SYNCHRONISED LYRICS</p>
          <p class="lyrics-line previous" id="lyricPrevious"></p>
          <p class="lyrics-line current" id="lyricCurrent">${firstTrack?.instrumental ? '♪' : 'SELECT A TRACK'}</p>
          <p class="lyrics-line next" id="lyricNext"></p>
          <p class="lyrics-note" id="lyricStatus">${firstTrack?.instrumental ? 'INSTRUMENTAL TRACK' : ' '}</p>
        </div>
      </div>
${dotfulReceipt ? '' : `${indentBlock(transportMarkup, 6)}\n`}      <div class="track-list" id="trackList" data-track-total="${albumTotal}" aria-label="Choose a track">${dotfulReceipt ? `\n${indentBlock(dotfulReceiptMarkup, 8)}\n      ` : ''}</div>
      <audio class="player-audio" id="albumAudio" preload="${preload}"></audio>
      <script type="application/json" id="albumPlayerData">${safeJsonForHtml(config)}</script>
    </div>
  </div>`;
}
