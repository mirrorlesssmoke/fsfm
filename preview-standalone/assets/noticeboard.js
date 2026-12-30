(function () {
  'use strict';

  var room = document.querySelector('[data-noticeboard]');
  var dataNode = document.getElementById('fsfmNoticeboardData');
  if (!room || !dataNode) return;

  var data = {};
  try { data = JSON.parse(dataNode.textContent || '{}') || {}; } catch (e) { data = {}; }
  var apiBase = String(data.apiBase || '').replace(/\/$/, '');
  var notes = Array.isArray(data.notes) ? data.notes : [];

  var overlay = document.getElementById('nbOverlay');
  var detail = document.getElementById('nbNoteDetail');
  var photoDetail = document.getElementById('nbPhotoDetail');
  var compose = document.getElementById('nbCompose');
  var cutscene = document.getElementById('nbCutscene');
  var noteName = document.getElementById('nbNoteName');
  var noteText = document.getElementById('nbNoteText');
  var noteTime = document.getElementById('nbNoteTime');
  var form = compose ? compose.querySelector('[data-nb-form]') : null;
  var nameError = document.getElementById('nbNameError');
  var nameInput = form ? form.querySelector('input[name="name"]') : null;
  var activeDialog = null;
  var lastFocus = null;

  // Live notes from the Cloudflare worker, with the baked set as a fallback.
  function loadNotes() {
    if (!apiBase || typeof fetch !== 'function') return Promise.resolve(notes);
    return fetch(apiBase + '/api/notes')
      .then(function (res) { return res.ok ? res.json() : Promise.reject(new Error('API unavailable')); })
      .then(function (payload) {
        var list = payload && Array.isArray(payload.notes) ? payload.notes : [];
        if (!list.length) return notes;
        return list.slice(0, 40).map(function (n) {
          return {
            id: n.id, name: n.name, message: n.message, color: n.color,
            sentAt: n.sentAt || n.sent_at,
            verified: n.verified === true || n.verified === 1
          };
        });
      })
      .catch(function () { return notes; });
  }

  function daySeed() {
    var d = new Date();
    return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  }
  function shuffled(list, seed) {
    var out = list.slice();
    var s = seed >>> 0;
    for (var i = out.length - 1; i > 0; i -= 1) {
      s = (s * 1664525 + 1013904223) >>> 0;
      var j = s % (i + 1);
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }
  function noteSize(note) {
    var len = String((note && note.message) || '').length;
    return len <= 60 ? 'small' : len <= 120 ? 'medium' : 'large';
  }

  // Interleave three size pools: small, medium, large, ... daily order changes.
  function selectNotes() {
    if (!notes.length) return [];
    var pools = { small: [], medium: [], large: [] };
    shuffled(notes, daySeed()).forEach(function (note) { pools[noteSize(note)].push(note); });
    var order = ['small', 'medium', 'large'];
    var picked = [];
    var i = 0;
    while (picked.length < 8) {
      var added = false;
      for (var k = 0; k < order.length && picked.length < 8; k += 1) {
        var pool = pools[order[k]];
        if (i < pool.length) { picked.push(pool[i]); added = true; }
      }
      if (!added) break;
      i += 1;
    }
    return picked;
  }

  function squiggleSvg(seed) {
    var s = 0;
    var str = String(seed || 'note');
    for (var c = 0; c < str.length; c += 1) s = (s * 31 + str.charCodeAt(c)) >>> 0;
    function rand() { s = (s * 1664525 + 1013904223) >>> 0; return (s % 1000) / 1000; }
    var lines = 3 + Math.round(rand());
    var bars = '';
    for (var line = 0; line < lines; line += 1) {
      var y = 6 + line * 17;
      var w = 58 + Math.round(rand() * 36);
      var opacity = (0.32 + rand() * 0.14).toFixed(2);
      bars += '<rect x="3" y="' + y + '" width="' + w + '" height="8" rx="1" opacity="' + opacity + '"></rect>';
    }
    return '<svg class="nb-squiggle" viewBox="0 0 100 72" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + bars + '</svg>';
  }

  function formatUtc(iso) {
    var date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'UTC time unavailable';
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return date.getUTCFullYear() + '-' + pad(date.getUTCMonth() + 1) + '-' + pad(date.getUTCDate()) +
      ' ' + pad(date.getUTCHours()) + ':' + pad(date.getUTCMinutes()) + ':' + pad(date.getUTCSeconds()) + ' UTC';
  }

  /* Wordcloud packing, Win8.1 tile feel: three flat tile sizes, no rotation.
   * Big tiles anchor the middle; small ones nest into the gaps. Every reroll
   * seed yields a different but reproducible cluster. See CLUSTER-REROLLS.html.
   */
  var TILE = { small: [120, 96], medium: [176, 136], large: [244, 184] };
  // Jesse's picks from CLUSTER-REROLLS.html, rotated by UTC date.
  var CLUSTER_SEEDS = [2, 3, 4, 5, 6, 10, 18];
  var CLUSTER_SEED = CLUSTER_SEEDS[daySeed() % CLUSTER_SEEDS.length];
  var packTimer = null;

  function packLayout(seed, W, H) {
    var s = (seed >>> 0) || 1;
    function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return (s % 1000000) / 1000000; }
    var scale = Math.max(0.6, Math.min(1.25, W / 1280));
    var rx = Math.round(W * (0.30 + rnd() * 0.05));
    var ry = Math.round(H * (0.05 + rnd() * 0.04));
    var rw = W - rx - Math.round(W * (0.02 + rnd() * 0.04));
    var rh = H - ry - Math.round(H * (0.09 + rnd() * 0.04));
    var gap = Math.max(14, Math.round((18 + rnd() * 8) * scale));
    var step = Math.max(5, Math.round((5 + rnd() * 3) * scale));
    var sep = 0.55 + rnd() * 0.25;
    var noiseScale = (12000 + rnd() * 18000) * scale * scale;
    var cx = rx + rw / 2;
    var cy = ry + rh / 2;

    var buttons = [].slice.call(room.querySelectorAll('.nb-note'));
    var items = buttons.map(function (button, i) {
      var size = button.getAttribute('data-size') || 'medium';
      var dims = TILE[size] || TILE.medium;
      return { button: button, i: i, w: Math.round(dims[0] * scale), h: Math.round(dims[1] * scale) };
    }).filter(function (it) { return !it.button.hidden; });
    if (!items.length) return;
    items.sort(function (a, b) { return (b.w * b.h) - (a.w * a.h) || a.i - b.i; });

    var maxW = Math.max.apply(null, items.map(function (it) { return it.w; }));
    var maxH = Math.max.apply(null, items.map(function (it) { return it.h; }));
    var candidates = [];
    for (var gy = ry; gy <= ry + rh - maxH; gy += step) {
      for (var gx = rx; gx <= rx + rw - maxW; gx += step) {
        var dx = gx + maxW / 2 - cx;
        var dy = gy + maxH / 2 - cy;
        candidates.push({ x: gx, y: gy, d: dx * dx + dy * dy + rnd() * noiseScale });
      }
    }

    var placed = [];
    items.forEach(function (it) {
      var best = null;
      var bestScore = Infinity;
      for (var c = 0; c < candidates.length; c += 1) {
        var p = candidates[c];
        if (p.x + it.w > rx + rw || p.y + it.h > ry + rh) continue;
        var ok = true;
        for (var j = 0; j < placed.length; j += 1) {
          var q = placed[j];
          if (p.x < q.x + q.w + gap && p.x + it.w + gap > q.x &&
              p.y < q.y + q.h + gap && p.y + it.h + gap > q.y) { ok = false; break; }
        }
        if (!ok) continue;
        var score = p.d;
        var pcx = p.x + it.w / 2;
        var pcy = p.y + it.h / 2;
        for (var k = 0; k < placed.length; k += 1) {
          var r = placed[k];
          var ddx = pcx - (r.x + r.w / 2);
          var ddy = pcy - (r.y + r.h / 2);
          var dist2 = ddx * ddx + ddy * ddy;
          var minD = (Math.max(it.w, it.h) + Math.max(r.w, r.h)) * sep;
          if (dist2 < minD * minD) score += (minD * minD - dist2) * 0.35;
        }
        if (score < bestScore) { bestScore = score; best = p; }
      }
      if (!best) best = { x: rx + (placed.length % 2) * (maxW + gap), y: ry + Math.floor(placed.length / 2) * (maxH + gap) };

      var jx = (rnd() * 2 - 1) * 6;
      var jy = (rnd() * 2 - 1) * 6;
      it.button.style.setProperty('--nb-x', Math.round(best.x + it.w / 2 + jx) + 'px');
      it.button.style.setProperty('--nb-y', Math.round(best.y + it.h / 2 + jy) + 'px');
      it.button.style.width = it.w + 'px';
      it.button.style.height = it.h + 'px';
      it.button.style.minHeight = '0';
      it.button.style.maxWidth = 'none';
      placed.push({ x: best.x, y: best.y, w: it.w, h: it.h });
    });
  }

  function layoutWall() {
    var board = room.querySelector('.nb-board');
    if (!board || !board.clientWidth || !board.clientHeight) return;
    packLayout(CLUSTER_SEED, board.clientWidth, board.clientHeight);
  }

  function renderWall() {
    var board = room.querySelector('.nb-board');
    if (!board) return;
    var chosen = selectNotes();
    var buttons = board.querySelectorAll('.nb-note');
    Array.prototype.forEach.call(buttons, function (button, index) {
      var note = chosen[index];
      var paper = button.querySelector('.nb-note-paper');
      if (!paper) return;
      if (!note) { button.hidden = true; return; }
      button.hidden = false;
      var size = noteSize(note);
      button.className = 'nb-note nb-size-' + size;
      button.setAttribute('data-size', size);
      button.setAttribute('data-nb-note', String(index));
      button.setAttribute('aria-label', 'Open note from ' + note.name);
      button.style.setProperty('--nb-color', note.color || '#E8C56D');
      var textEl = paper.querySelector('.nb-note-text');
      if (textEl) textEl.innerHTML = squiggleSvg(note.id || index);
      button._note = note;
    });
    layoutWall();
    // Reveal only after API notes and packed positions are applied, so the
    // saturated baked placeholders never flash on load.
    board.classList.add('is-ready');
  }

  // Cross-dimming that survives gaps between items: keep the focus state until
  // another item is entered or the pointer leaves the board, with a short grace
  // period so moving between notes does not flicker the dimming off.
  var focusTimer = null;
  function setFocus(target) {
    var board = room.querySelector('.nb-board');
    if (!board) return;
    window.clearTimeout(focusTimer);
    board.classList.add('is-focusing');
    [].slice.call(board.querySelectorAll('.nb-note, .nb-polaroid')).forEach(function (el) {
      el.classList.toggle('is-active', el === target);
    });
  }
  function clearFocusSoon() {
    window.clearTimeout(focusTimer);
    focusTimer = window.setTimeout(function () {
      var board = room.querySelector('.nb-board');
      if (!board) return;
      board.classList.remove('is-focusing');
      [].slice.call(board.querySelectorAll('.is-active')).forEach(function (el) { el.classList.remove('is-active'); });
    }, 160);
  }
  [].slice.call(room.querySelectorAll('.nb-note, .nb-polaroid')).forEach(function (el) {
    el.addEventListener('pointerenter', function () { setFocus(el); });
    el.addEventListener('pointerleave', clearFocusSoon);
    el.addEventListener('focus', function () { setFocus(el); });
    el.addEventListener('blur', clearFocusSoon);
  });
  var boardEl = room.querySelector('.nb-board');
  if (boardEl) boardEl.addEventListener('pointerleave', clearFocusSoon);

  function focusables(dialog) {
    var close = overlay.querySelector('[data-nb-close]');
    var nodes = close ? [close] : [];
    return nodes.concat(Array.prototype.slice.call(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href]')))
      .filter(function (el) { return !el.hidden && overlay.contains(el); });
  }

  function openOverlay(dialog, trigger) {
    lastFocus = trigger || document.activeElement;
    activeDialog = dialog;
    overlay.hidden = false;
    detail.hidden = dialog !== detail;
    photoDetail.hidden = dialog !== photoDetail;
    compose.hidden = dialog !== compose;
    var items = focusables(dialog);
    (items[0] || dialog).focus();
  }

  function closeOverlay() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    detail.hidden = true;
    photoDetail.hidden = true;
    compose.hidden = true;
    activeDialog = null;
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus(); } catch (e) {}
    }
  }

  function openNote(button) {
    var note = button && button._note;
    if (!note) return;
    noteName.textContent = String(note.name || 'Anonymous') + ' said...';
    noteText.textContent = String(note.message || '');
    noteTime.textContent = formatUtc(note.sentAt);
    detail.style.setProperty('--gb-color', note.color || '#E8C56D');
    openOverlay(detail, button);
  }

  /* New send sequence — fold, cut, slide, pin, stamp, cut back.
   * The compose sheet folds flat, hard cut to a close-up of the cork, the note
   * slides in and settles, a brass pin drops through it, a FOR REVIEW stamp
   * slams down, then we cut back to the board. */
  function playSendCutscene(color, done) {
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !cutscene) { done(); return; }
    var cutNote = document.getElementById('nbCutNote');
    if (cutNote) cutNote.style.setProperty('--cut-color', color || '#F4EAD2');
    if (compose) compose.classList.add('is-folding');
    window.setTimeout(function () {
      if (compose) compose.classList.remove('is-folding');
      overlay.hidden = true;
      cutscene.hidden = false;
      window.setTimeout(function () {
        cutscene.classList.add('is-sliding');
        window.setTimeout(function () { cutscene.classList.add('is-pinned'); }, 900);
        window.setTimeout(function () { cutscene.classList.add('is-stamped'); }, 1350);
        window.setTimeout(function () {
          cutscene.classList.remove('is-sliding', 'is-pinned', 'is-stamped');
          cutscene.hidden = true;
          done();
        }, 2150);
      }, 180);
    }, 420);
  }

  var blocked = /^(fsfm|fakespace|fakespacefogmachine|f5fm|fakespacefm)$/i;
  function validateName() {
    var value = String(nameInput && nameInput.value || '').trim();
    var normalized = value.toLowerCase().replace(/[^a-z0-9]/g, '');
    var bad = blocked.test(normalized);
    if (nameError) nameError.hidden = !bad;
    if (nameInput) nameInput.setAttribute('aria-invalid', bad ? 'true' : 'false');
    return !bad;
  }

  room.addEventListener('click', function (event) {
    if (!overlay.hidden || !cutscene.hidden) return;
    var noteButton = event.target.closest('[data-nb-note]');
    if (noteButton) { openNote(noteButton); return; }
    var photoButton = event.target.closest('[data-nb-photo]');
    if (photoButton) { openOverlay(photoDetail, photoButton); return; }
    if (event.target.closest('[data-nb-add]')) {
      if (form) form.reset();
      if (nameError) nameError.hidden = true;
      openOverlay(compose, event.target.closest('[data-nb-add]'));
    }
  });

  overlay.addEventListener('click', function (event) {
    if (event.target.closest('[data-nb-close]')) { closeOverlay(); return; }
    if (activeDialog && !event.target.closest('.nb-note-detail, .nb-photo-detail, .nb-compose')) closeOverlay();
  });

  document.addEventListener('keydown', function (event) {
    if (overlay.hidden || !activeDialog) return;
    if (event.key === 'Escape') { event.preventDefault(); closeOverlay(); return; }
    if (event.key !== 'Tab') return;
    var items = focusables(activeDialog);
    if (!items.length) { event.preventDefault(); return; }
    var first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  if (nameInput) nameInput.addEventListener('input', validateName);
  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!validateName()) return;
      var colorInput = form.querySelector('input[name="color"]:checked');
      var color = colorInput ? colorInput.value : '#F4EAD2';
      var send = form.querySelector('.nb-send');
      if (send) send.disabled = true;
      var submitted = Promise.resolve();
      if (apiBase) {
        submitted = fetch(apiBase + '/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: nameInput ? nameInput.value.trim() : '',
            message: form.querySelector('textarea[name="message"]').value.trim(),
            color: color,
            website: ''
          })
        }).catch(function () {});
      }
      submitted.then(function () {
        playSendCutscene(color, function () {
          form.reset();
          if (send) send.disabled = false;
        });
      });
    });
  }

  loadNotes().then(function (list) { notes = list; renderWall(); });
  window.addEventListener('resize', function () {
    window.clearTimeout(packTimer);
    packTimer = window.setTimeout(layoutWall, 120);
  });
}());
