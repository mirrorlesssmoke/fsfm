/** Noticeboard — full-screen desktop-only corkboard room.
 *  Wordcloud clusters, live API notes, pin-and-stamp send sequence.
 *  [Jesse + OpenCode, 2026-12-19]
 */
import { escapeHtml, safeJsonForHtml } from './html.mjs';
import { renderSiteShell } from './page.mjs';
import { renderDesktopTaskbar } from './chrome.mjs';

function safeColor(value, fallback = '#F4EAD2') {
  return /^#[0-9a-fA-F]{6}$/.test(String(value || '')) ? value : fallback;
}
function esc(value) { return escapeHtml(String(value == null ? '' : value)); }

const API_BASE = 'https://fsfm-guestbook-api.mirrorlesssmoke.workers.dev';

// The deployed worker only accepts this pastel palette.
const NOTE_COLORS = ['#F4EAD2', '#D8ECF8', '#E5DCF2', '#DBEAD5', '#F4DCCD', '#F3D6DE', '#D7EFE3', '#E8E1D5', '#DDE3EA'];

function noteSize(note) {
  const len = String((note && note.message) || '').length;
  return len <= 60 ? 'small' : len <= 120 ? 'medium' : 'large';
}

/** Redacted-looking placeholder: 3–4 almost-black bars, never handwriting. */
function squiggleSvg(seed) {
  let s = 0;
  for (const ch of String(seed || 'note')) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s % 1000) / 1000; };
  const lines = 3 + Math.round(rand());
  let bars = '';
  for (let line = 0; line < lines; line += 1) {
    const y = 6 + line * 17;
    const w = 58 + Math.round(rand() * 36);
    const opacity = (0.32 + rand() * 0.14).toFixed(2);
    bars += `<rect x="3" y="${y}" width="${w}" height="8" rx="1" opacity="${opacity}"></rect>`;
  }
  return `<svg class="nb-squiggle" viewBox="0 0 100 72" preserveAspectRatio="none" aria-hidden="true" focusable="false">${bars}</svg>`;
}

/** Fallback positions (no JS). The client re-packs them into wordcloud clusters. */
const SLOT_LAYOUT = [
  { x: 56, y: 16, size: 'small' }, { x: 72, y: 14, size: 'small' },
  { x: 50, y: 40, size: 'medium' }, { x: 68, y: 38, size: 'medium' },
  { x: 85, y: 42, size: 'medium' }, { x: 52, y: 70, size: 'large' },
  { x: 71, y: 72, size: 'large' }, { x: 87, y: 68, size: 'large' }
];

// Spread down the left side: more cumulative height, even space above/below.
const POLAROID_POSITIONS = [
  { x: 12, y: 18, rot: -6 }, { x: 22, y: 48, rot: 4 }, { x: 12, y: 78, rot: -3 }
];

function noteCard(note, slot) {
  const size = noteSize(note);
  const color = safeColor(note.color);
  return `<button type="button" class="nb-note nb-size-${size}" data-nb-note="${slot.index}"
    style="--nb-x:${slot.x}%;--nb-y:${slot.y}%;--nb-color:${color}"
    aria-label="Open note from ${esc(note.name)}" data-size="${size}">
    <span class="nb-note-paper"><span class="nb-note-text">${squiggleSvg(note.id || slot.index)}</span></span>
  </button>`;
}

function polaroid(index) {
  const p = POLAROID_POSITIONS[index % POLAROID_POSITIONS.length];
  return `<button type="button" class="nb-polaroid" data-nb-photo="${index}"
    style="--nb-x:${p.x}%;--nb-y:${p.y}%;--nb-rot:${p.rot}deg"
    aria-label="View polaroid ${index + 1} full size">
    <span class="nb-polaroid-img"></span><span class="nb-polaroid-cap">fsfm</span>
  </button>`;
}

function renderScene(page) {
  const data = page.templateData || {};
  const notes = Array.isArray(data.notes) ? data.notes.slice() : [];
  const year = new Date().getFullYear();
  return `<div class="nb-room" data-noticeboard>
  <div class="nb-stars" aria-hidden="true"></div>
  <div class="nb-board-wrap">
    <div class="nb-board" role="group" aria-label="Noticeboard notes">
      ${POLAROID_POSITIONS.map((_, i) => polaroid(i)).join('')}
      ${SLOT_LAYOUT.map((slot, i) => noteCard(notes[i] || { name: 'Anonymous', message: '', color: '#F4EAD2' }, { ...slot, index: i })).join('\n')}
      <button type="button" class="nb-add-sign" data-nb-add aria-label="Add your note">
        <span class="nb-add-plus">[ + ]</span><span>ADD A NOTE</span>
      </button>
    </div>
  </div>
</div>

<footer class="global-footer nb-global-footer"><p>© ${year} FAKE SPACE FOG MACHINE</p></footer>

<div class="nb-overlay" id="nbOverlay" hidden>
  <button type="button" class="nb-close" data-nb-close aria-label="Close">×</button>
  <article class="nb-note-detail" id="nbNoteDetail" role="dialog" aria-modal="true" aria-labelledby="nbNoteName" hidden>
    <h2 id="nbNoteName"></h2>
    <p id="nbNoteText"></p>
    <time id="nbNoteTime"></time>
  </article>
  <article class="nb-photo-detail" id="nbPhotoDetail" role="dialog" aria-modal="true" aria-label="Polaroid photo" hidden>
    <span class="nb-photo-big"></span>
  </article>
  <section class="nb-compose" id="nbCompose" role="dialog" aria-modal="true" aria-labelledby="nbComposeTitle" hidden>
    <h2 id="nbComposeTitle">ADD A NOTE</h2>
    <form data-nb-form novalidate>
      <label class="nb-field"><span>Your name</span><input type="text" name="name" maxlength="24" required autocomplete="name"></label>
      <p class="nb-error" id="nbNameError" hidden>Please choose another name.</p>
      <label class="nb-field"><span>Your note</span><textarea name="message" maxlength="180" required rows="4"></textarea></label>
      <fieldset class="nb-colors"><legend>Note colour</legend>
        <div class="nb-swatches">
          ${NOTE_COLORS.map((c, i) => `<label class="nb-swatch" title="${esc(c)}">
            <input type="radio" name="color" value="${c}"${i === 0 ? ' checked' : ''}>
            <span class="nb-swatch-chip" style="--sw:${c}"></span><small>${esc(['Cream', 'Sky', 'Lilac', 'Mint', 'Peach', 'Rose', 'Sage', 'Sand', 'Steel'][i])}</small>
          </label>`).join('')}
        </div>
      </fieldset>
      <div class="nb-actions"><button type="button" class="nb-cancel" data-nb-close>Cancel</button><button type="submit" class="nb-send">Send for review</button></div>
    </form>
  </section>
</div>

<div class="nb-cutscene" id="nbCutscene" hidden aria-live="polite">
  <div class="nb-cut-cork"></div>
  <div class="nb-cut-note" id="nbCutNote">${squiggleSvg('send-preview')}</div>
  <span class="nb-cut-pin" aria-hidden="true"></span>
  <span class="nb-cut-stamp" aria-hidden="true">FOR REVIEW</span>
</div>

<script type="application/json" id="fsfmNoticeboardData">${safeJsonForHtml({ notes, apiBase: API_BASE })}</script>`;
}

export function renderNoticeboard(page, { site, pages = [], wallpapers, assets = '/assets', preview = false } = {}) {
  if (!page || page.template !== 'noticeboard' || !site) throw new Error('renderNoticeboard requires a noticeboard page and site settings.');
  const taskbar = renderDesktopTaskbar(site, pages, page);
  const bodyHtml = `${taskbar}\n${renderScene(page)}`;
  return renderSiteShell({
    page, site, pages, wallpapers, bodyHtml,
    scripts: ['header-sound-player.js', 'noticeboard.js'],
    assets, preview, homepageMode: true,
    homepageHead: `<link rel="stylesheet" href="${escapeHtml(assets)}/noticeboard.css">`
  });
}
