/** Tuh'u-only page behaviour: per-song beat lighting and the electric
 *  superposition canvas. The shared sound-player click still runs; this module
 *  only layers Tuh'u-specific paint on top. Beat lighting never reads, pauses,
 *  reloads or replaces the audio element. No other page slug is affected.
 *
 *  The beat palette and effect switches come from templateData.player: each
 *  track may carry color1/color2 and an ordered modulations list, and the
 *  player may carry an effects object. The Studio writes those fields.
 *  [Jesse + OpenCode, 2026-11-26]
 */
(function () {
  'use strict';
  var body = document.body;
  if (!body || body.getAttribute('data-page-slug') !== 'tuhu') return;

  var albumAudio = body.querySelector('#albumAudio');
  var albumConfig = {};
  var configNode = body.querySelector('#albumPlayerData');
  var playerRoot = body.querySelector('[data-album-player]');
  var beatRaf = null;
  var beatTimer = null;
  var lastBeatIndex = -1;
  var lastBeatSrc = '';
  var currentTrack = null;
  var selectedTrackIndex = -1;
  var playing = false;

  /* The site accent is white at rest. While a song is actually playing the
     page adopts that track's two beat colours, with colour 1 becoming the
     accent. Pausing hands the page back to white. [Jesse + OpenCode, 2026-12-02] */
  var AT_REST_COLOR = '#ffffff';
  /* Build the media query once instead of on every check; the canvas loop
     reads reduced motion dozens of times per frame. */
  var reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  if (configNode) {
    try { albumConfig = JSON.parse(configNode.textContent || '{}') || {}; } catch (_) { albumConfig = {}; }
  }

  var effects = albumConfig.effects && typeof albumConfig.effects === 'object' ? albumConfig.effects : {};
  var EFFECT_CLASSES = {
    stars: 'tuhu-fx-stars',
    galaxy: 'tuhu-fx-galaxy',
    rectangles: 'tuhu-fx-rectangles',
    cornerLights: 'tuhu-fx-corner-lights',
    impulse: 'tuhu-fx-impulse',
    cursorSun: 'tuhu-fx-cursor-sun',
    metronome: 'tuhu-fx-metronome'
  };

  function effectOn(name) {
    if (!Object.prototype.hasOwnProperty.call(effects, name)) {
      // The page is black at rest. Corner lights and the page impulse are the
      // two playback-only effects that stay on until Studio says otherwise.
      return name === 'cornerLights' || name === 'impulse';
    }
    return Boolean(effects[name]);
  }

  /* Every light shares one set of tunables so Studio can lengthen trails,
     brighten the field and soften the beat without editing code. Values are
     clamped to the same ranges Tina and Studio expose. [Jesse + OpenCode, 2026-12-04] */
  function effectNumber(name, fallback, min, max) {
    var value = Number(effects[name]);
    if (!Number.isFinite(value)) return fallback;
    return Math.max(min, Math.min(max, value));
  }

  var FX = {
    trailLength: effectNumber('trailLength', 1.8, .4, 3),
    glowIntensity: effectNumber('glowIntensity', 1, .4, 2),
    beatPulse: effectNumber('beatPulse', 1, 0, 2),
    flareCount: Math.round(effectNumber('flareCount', 4, 0, 12)),
    starCount: Math.round(effectNumber('starCount', 900, 120, 2000)),
    ringCount: Math.round(effectNumber('ringCount', 30, 8, 60)),
    cursorSize: effectNumber('cursorSize', .5, .1, 1),
    metronomeVolume: effectNumber('metronomeVolume', 100, 0, 100)
  };

  /* Longer trails mean slower decay. One multiplier feeds every fading light. */
  function trailFactor() {
    return 1 / Math.max(.4, FX.trailLength);
  }

  function applyEffects() {
    Object.keys(EFFECT_CLASSES).forEach(function (name) {
      body.classList.toggle(EFFECT_CLASSES[name], effectOn(name));
    });
  }

  function reducedMotionNow() {
    return !!(reduceMotionQuery && reduceMotionQuery.matches);
  }

  function safeColor(value, fallback) {
    var raw = String(value || '').trim();
    return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw) ? raw : fallback;
  }

  function clockValue(value) {
    var raw = String(value || '').trim();
    if (!raw) return null;
    if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
    var match = /^(\d{1,3}):([0-5]\d)(?:\.(\d{1,2}))?$/.exec(raw);
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]) + (match[3] ? Number('0.' + match[3]) : 0);
  }

  /* Studio stores an ordered list of tempo marks. Older pages may still carry
     the single `modulation` object, so both shapes are accepted here. Invalid
     entries are dropped before they can move the beat grid.
     [Jesse + OpenCode, 2026-12-04] */
  function modulationList(track) {
    var raw = [];
    if (track && Array.isArray(track.modulations) && track.modulations.length) raw = track.modulations;
    else if (track && track.modulation && typeof track.modulation === 'object') raw = [track.modulation];
    var list = [];
    for (var i = 0; i < raw.length; i += 1) {
      var change = raw[i] || {};
      var at = clockValue(change.at);
      var bpm = Number(change.bpm);
      if (at === null || at < 0 || !Number.isFinite(bpm) || bpm < 40 || bpm > 240) continue;
      list.push({ at: at, bpm: bpm });
    }
    list.sort(function (a, b) { return a.at - b.at || a.bpm - b.bpm; });
    var unique = [];
    for (i = 0; i < list.length; i += 1) {
      if (unique.length && Math.abs(unique[unique.length - 1].at - list[i].at) < .0005) unique[unique.length - 1] = list[i];
      else unique.push(list[i]);
    }
    return unique;
  }

  function baseBpm(track) {
    var base = Number(track && track.bpm);
    if (!Number.isFinite(base) || base < 40 || base > 240) base = 82;
    return base;
  }

  /* The beat clock is read several times per frame. Cache the parsed tempo map
     and anchor per track object so the loop never re-sorts modulations. */
  var clockCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function clockFor(track) {
    if (!track) return { bpm: 82, list: [], anchor: 0 };
    if (clockCache) {
      var cached = clockCache.get(track);
      if (cached) return cached;
    }
    var base = baseBpm(track);
    var list = modulationList(track);
    var anchor = 0;
    var walk = base;
    for (var i = 0; i < list.length; i += 1) {
      if (Math.abs(list[i].bpm - walk) <= 0.0005) { anchor = list[i].at; break; }
      walk = list[i].bpm;
    }
    var clock = { bpm: base, list: list, anchor: anchor };
    if (clockCache) clockCache.set(track, clock);
    return clock;
  }

  function bpmAt(track, time) {
    var clock = clockFor(track);
    var bpm = clock.bpm;
    var list = clock.list;
    for (var i = 0; i < list.length; i += 1) {
      if (time < list[i].at) break;
      bpm = list[i].bpm;
    }
    return bpm;
  }

  /* A tempo change that keeps the same BPM is really a beat anchor: the intro
     before it stays dark and beat 1 lands exactly on the marker. A genuine
     tempo change leaves the beat clock running from the start of the song.
     [Jesse + OpenCode, 2026-12-03] */
  function beatAnchor(track) {
    return clockFor(track).anchor;
  }

  /* Walk the full tempo map in order. Real tempo changes keep counting beats
     continuously; a same-tempo mark re-anchors the count so beat 1 lands there.
     Every light reads this one clock, so multiple changes never split the grid.
     [Jesse + OpenCode, 2026-12-04] */
  function beatFloatAt(track, time) {
    var clock = clockFor(track);
    var bpm = clock.bpm;
    var list = clock.list;
    var anchor = clock.anchor;
    if (time < anchor) return -1;
    var beats = 0;
    var cursor = 0;
    for (var i = 0; i < list.length; i += 1) {
      var change = list[i];
      if (change.at < anchor) {
        beats += (change.at - cursor) / (60 / bpm);
        cursor = change.at;
        bpm = change.bpm;
        continue;
      }
      if (change.at > time) break;
      beats += (change.at - cursor) / (60 / bpm);
      cursor = change.at;
      if (Math.abs(change.bpm - bpm) <= 0.0005) beats = 0;
      else bpm = change.bpm;
    }
    return beats + (time - cursor) / (60 / bpm);
  }

  function beatIndexAt(track, time) {
    var beat = beatFloatAt(track, time);
    return beat < 0 ? -1 : Math.floor(beat);
  }

  function flashBeats(track) {
    var raw = Array.isArray(track && track.flashBeats) ? track.flashBeats : [];
    var beats = [];
    for (var i = 0; i < raw.length; i += 1) {
      var beat = Number(raw[i]);
      if (beat >= 1 && beat <= 4 && Math.floor(beat) === beat && beats.indexOf(beat) === -1) beats.push(beat);
    }
    return beats.sort();
  }

  /* The tempo fallback keeps the ambient field moving for older pages, but a
     song with no authored BPM or beat marks must not flash a beat grid.
     [Jesse + OpenCode, 2026-12-06] */
  function hasBeatLighting(track) {
    var bpm = Number(track && track.bpm);
    return Number.isFinite(bpm) && bpm >= 40 && bpm <= 240 && flashBeats(track).length > 0;
  }

  function trackForSource(src) {
    var tracks = Array.isArray(albumConfig.tracks) ? albumConfig.tracks : [];
    for (var i = 0; i < tracks.length; i += 1) {
      var track = tracks[i] || {};
      var full = '';
      try { full = new URL(track.src || '', window.location.href).href.split('#')[0]; } catch (_) { full = track.src || ''; }
      if (full && full === src) return track;
    }
    return null;
  }

  /* Several songs can share one placeholder audio URL while carrying their own
     palette and tempo. The shared player publishes the selected row index, so
     track identity comes from the list rather than the first matching source.
     [Jesse + OpenCode, 2026-12-06] */
  function trackForIndex(index) {
    var tracks = Array.isArray(albumConfig.tracks) ? albumConfig.tracks : [];
    var value = Number(index);
    if (!Number.isInteger(value) || value < 0 || value >= tracks.length) return null;
    return tracks[value] || null;
  }

  function activeTrack() {
    return trackForIndex(selectedTrackIndex) || currentTrack || trackForSource(sourceNow());
  }

  var initialIndex = Number(playerRoot && playerRoot.getAttribute('data-track-index'));
  if (Number.isInteger(initialIndex) && initialIndex >= 0) selectedTrackIndex = initialIndex;

  document.addEventListener('album:trackchange', function (event) {
    var detail = event && event.detail ? event.detail : {};
    var index = Number(detail.index);
    var track = trackForIndex(index);
    if (!track) return;
    selectedTrackIndex = index;
    currentTrack = track;
    lastBeatIndex = -1;
    clearBeat();
    applyTrack(track);
  });

  function setPalette(color1, color2) {
    body.style.setProperty('--tuhu-c1', color1);
    body.style.setProperty('--tuhu-c2', color2);
    body.setAttribute('data-tuhu-palette', color1 + '|' + color2);
  }

  function applyTrack(track) {
    currentTrack = track || null;
    if (!playing || !currentTrack) {
      setPalette(AT_REST_COLOR, AT_REST_COLOR);
      return;
    }
    setPalette(
      safeColor(currentTrack.color1, AT_REST_COLOR),
      safeColor(currentTrack.color2, AT_REST_COLOR)
    );
  }

  /* Seed the canvas palette straight from the playing track. Without this the
     first active frames mix white into the field, which read as a bright
     misfire flash before the track colours settled. */
  function snapFieldPalette(track) {
    if (!field || !track) return;
    field.colorA = safeColor(track.color1, AT_REST_COLOR);
    field.colorB = safeColor(track.color2, AT_REST_COLOR);
  }

  /* Quiet playback fades the foreground back to 25% so the field can breathe.
     The fade waits five seconds of playback without pointer movement and the
     next movement restores full contrast. The lyric window never dims.
     [Jesse + OpenCode, 2026-12-03] */
  var IDLE_DIM_DELAY = 5000;
  var idleDimTimer = null;

  function clearIdleDim() {
    if (idleDimTimer !== null) {
      window.clearTimeout(idleDimTimer);
      idleDimTimer = null;
    }
    body.classList.remove('tuhu-idle-dim');
  }

  function scheduleIdleDim() {
    clearIdleDim();
    if (!playing || document.hidden) return;
    idleDimTimer = window.setTimeout(function () {
      idleDimTimer = null;
      if (playing && !document.hidden) body.classList.add('tuhu-idle-dim');
    }, IDLE_DIM_DELAY);
  }

  /* Public playback trigger. The body attribute and class are readable from
     CSS, while the document event lets any other script react to start/stop.
     [Jesse + OpenCode, 2026-12-02] */
  function setPlaybackState(next) {
    playing = !!next;
    if (playing) body.setAttribute('data-tuhu-playing', 'true');
    else body.removeAttribute('data-tuhu-playing');
    if (playing) scheduleIdleDim();
    else clearIdleDim();
    applyTrack(activeTrack());
    if (playing) snapFieldPalette(activeTrack());
    document.dispatchEvent(new CustomEvent('tuhu:playback', {
      detail: {
        playing: playing,
        track: currentTrack,
        color1: playing && currentTrack ? safeColor(currentTrack.color1, AT_REST_COLOR) : AT_REST_COLOR
      }
    }));
  }

  function sourceNow() {
    if (!albumAudio) return '';
    return (albumAudio.currentSrc || albumAudio.src || '').split('#')[0];
  }

  function stopBeatLighting() {
    if (beatRaf !== null) {
      window.cancelAnimationFrame(beatRaf);
      beatRaf = null;
    }
    if (beatTimer) {
      window.clearTimeout(beatTimer);
      beatTimer = null;
    }
    body.classList.remove('tuhu-playing', 'tuhu-beat-on', 'tuhu-pair-a', 'tuhu-pair-b');
    body.removeAttribute('data-tuhu-beat');
    body.removeAttribute('data-tuhu-selected');
    lastBeatIndex = -1;
  }

  function clearBeat() {
    body.classList.remove('tuhu-beat-on', 'tuhu-pair-a', 'tuhu-pair-b');
    body.removeAttribute('data-tuhu-selected');
  }

  function flashBeat(beat, selected, beatMs) {
    body.setAttribute('data-tuhu-beat', String(beat));
    body.setAttribute('data-tuhu-selected', selected ? '1' : '0');
    body.classList.remove('tuhu-beat-on', 'tuhu-pair-a', 'tuhu-pair-b');
    // Force a style flush so each beat restarts the same short animation.
    void body.offsetWidth;
    if (selected) body.classList.add('tuhu-beat-on');
    else body.classList.add(beat % 2 === 0 ? 'tuhu-pair-a' : 'tuhu-pair-b');
    /* The DOM pulse lasts one beat at the song's tempo, so a fast song never
       overlaps the next hit with a stale flash. [Jesse + OpenCode, 2026-12-04] */
    var hold = Math.max(120, Math.min(900, (Number(beatMs) || 680) * .92));
    body.style.setProperty('--tuhu-beat-ms', hold.toFixed(0) + 'ms');
    if (beatTimer) window.clearTimeout(beatTimer);
    beatTimer = window.setTimeout(function () {
      clearBeat();
      beatTimer = null;
    }, hold);
  }

  function paintBeat() {
    beatRaf = null;
    if (document.hidden || !albumAudio || albumAudio.paused || reducedMotionNow()) {
      stopBeatLighting();
      return;
    }
    var src = sourceNow();
    var track = activeTrack();
    if (src !== lastBeatSrc) {
      lastBeatSrc = src;
      lastBeatIndex = -1;
      applyTrack(track);
    }
    if (!track) {
      stopBeatLighting();
      return;
    }
    if (!hasBeatLighting(track)) {
      if (lastBeatIndex !== -1) {
        lastBeatIndex = -1;
        clearBeat();
      }
      beatRaf = window.requestAnimationFrame(paintBeat);
      return;
    }
    var time = albumAudio.currentTime || 0;
    var beatFloat = beatFloatAt(track, time);
    if (beatFloat < 0) {
      if (lastBeatIndex !== -1) {
        lastBeatIndex = -1;
        clearBeat();
      }
      beatRaf = window.requestAnimationFrame(paintBeat);
      return;
    }
    var index = Math.floor(beatFloat);
    if (index !== lastBeatIndex) {
      lastBeatIndex = index;
      var beat = (index % 4) + 1;
      flashBeat(beat, flashBeats(track).indexOf(beat) !== -1, 60000 / bpmAt(track, time));
    }
    beatRaf = window.requestAnimationFrame(paintBeat);
  }

  function syncBeatLighting() {
    if (document.hidden || !albumAudio || albumAudio.paused || reducedMotionNow()) {
      stopBeatLighting();
      return;
    }
    body.classList.add('tuhu-playing');
    ensureFieldLoop();
    if (beatRaf === null) {
      lastBeatIndex = -1;
      beatRaf = window.requestAnimationFrame(paintBeat);
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopBeatLighting();
      clearIdleDim();
    } else {
      syncBeatLighting();
      if (playing) scheduleIdleDim();
    }
  });
  if (albumAudio) {
    albumAudio.addEventListener('play', function () {
      setPlaybackState(true);
      syncBeatLighting();
    });
    albumAudio.addEventListener('playing', function () {
      setPlaybackState(true);
      syncBeatLighting();
    });
    albumAudio.addEventListener('pause', function () {
      setPlaybackState(false);
      stopBeatLighting();
    });
    albumAudio.addEventListener('ended', function () {
      setPlaybackState(false);
      stopBeatLighting();
    });
    albumAudio.addEventListener('loadedmetadata', function () {
      applyTrack(activeTrack());
      syncBeatLighting();
    });
  }

  /* Cursor sunlight: the effect only follows the pointer when Studio has the
   * switch on, so the page stays completely still at rest. */
  var pointerRaf = null;
  document.addEventListener('pointermove', function (event) {
    if (playing) scheduleIdleDim();
    if (field) {
      field.pointer.tx = event.clientX / Math.max(1, window.innerWidth);
      field.pointer.ty = event.clientY / Math.max(1, window.innerHeight);
    }
    if (!playing || !effectOn('cursorSun') || pointerRaf !== null) return;
    pointerRaf = window.requestAnimationFrame(function () {
      pointerRaf = null;
      body.style.setProperty('--tuhu-cx', event.clientX + 'px');
      body.style.setProperty('--tuhu-cy', event.clientY + 'px');
    });
  }, { passive: true });

  /* Keep the canvas pixel grid in sync with the viewport. While a song plays
     the running frame loop repaints; at rest we repaint the static stars once. */
  var fieldResizeRaf = null;
  window.addEventListener('resize', function () {
    if (fieldResizeRaf !== null) return;
    fieldResizeRaf = window.requestAnimationFrame(function () {
      fieldResizeRaf = null;
      if (!field) return;
      resizeField();
      if (!playing || !albumAudio || albumAudio.paused) drawFieldRest();
    });
  }, { passive: true });

  /* ---------- Electric Superposition canvas field -------------------------
     Ported from the archived Tuh'u electric-superposition design mock. The demo's
     stars, particles, grid, galaxy rings, interference nodes, flares, corner
     sweeps, page washes and impulse are kept; they are wired to the real
     album audio, the real track palette and the real Studio switches. The site
     is black-only, so the light-mode aurora/ink branches are dropped and the
     cursor sun is restaged as a cool pool on black. At rest the field paints
     one static star frame and stops. [Jesse + OpenCode, 2026-12-03] */
  var field = null;
  var fieldRaf = null;
  var fieldAudioCtx = null;
  /* The field repaints every frame while a song plays. During an active
     scroll, cap it at 30 FPS so the canvas doesn't compete with the
     compositor; full speed returns as soon as the page settles. */
  var fieldLastScrollAt = 0;
  var fieldLastPaint = 0;
  window.addEventListener('scroll', function () {
    fieldLastScrollAt = Date.now();
  }, { passive: true });

  function fClamp(v, min, max) { return v < min ? min : v > max ? max : v; }
  function fLerp(a, b, t) { return a + (b - a) * t; }
  var rgbCache = Object.create(null);
  var rgbCacheCount = 0;
  function fToRgb(color) {
    var c = String(color || '').trim();
    var cached = rgbCache[c];
    if (cached) return cached;
    var out = [255, 255, 255];
    if (c.charCodeAt(0) !== 35) {
      var m = c.match(/rgba?\(([^)]+)\)/);
      if (m) {
        var parts = m[1].split(',');
        out = [Number(parts[0]) || 0, Number(parts[1]) || 0, Number(parts[2]) || 0];
      }
    } else {
      var hex = c.slice(1);
      var full = hex.length === 3 ? hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2] : hex;
      var n = parseInt(full, 16);
      if (Number.isFinite(n)) out = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    if (rgbCacheCount > 4096) { rgbCache = Object.create(null); rgbCacheCount = 0; }
    rgbCache[c] = out;
    rgbCacheCount += 1;
    return out;
  }
  function fMix(a, b, t) {
    var ca = fToRgb(a), cb = fToRgb(b);
    return 'rgb(' + Math.round(fLerp(ca[0], cb[0], t)) + ',' + Math.round(fLerp(ca[1], cb[1], t)) + ',' + Math.round(fLerp(ca[2], cb[2], t)) + ')';
  }
  /* Canvas styles are rebuilt every frame, so cache the quantised rgba()
     output. This removes thousands of string allocations and hex/colour
     parses per second (900 stars alone) without changing the pixels. */
  var styleCache = Object.create(null);
  var styleCacheCount = 0;
  function fRgba(color, alpha) {
    var rgb = fToRgb(color);
    var a = alpha > 0 ? (alpha < 1 ? alpha : 1) : 0;
    var bucket = Math.round(a * 200);
    var key = ((rgb[0] << 16) | (rgb[1] << 8) | rgb[2]) * 201 + bucket;
    var style = styleCache[key];
    if (style !== undefined) return style;
    if (styleCacheCount > 6000) { styleCache = Object.create(null); styleCacheCount = 0; }
    style = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (bucket / 200).toFixed(3) + ')';
    styleCache[key] = style;
    styleCacheCount += 1;
    return style;
  }
  /* Soft radial glows are the hottest path on the canvas: the old code built a
     fresh gradient for every flare, corner, cursor and bloom call. Render one
     cached sprite per quantised colour and scale it with drawImage instead. */
  var glowCache = Object.create(null);
  var glowCacheCount = 0;
  function glowSprite(color) {
    var rgb = fToRgb(color);
    var r = rgb[0] & 248, g = rgb[1] & 248, b = rgb[2] & 248;
    var key = (r << 16) | (g << 8) | b;
    var sprite = glowCache[key];
    if (sprite) return sprite;
    if (glowCacheCount > 192) { glowCache = Object.create(null); glowCacheCount = 0; }
    var size = 128;
    var off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    var octx = off.getContext('2d');
    var grad = octx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
    grad.addColorStop(.42, 'rgba(' + r + ',' + g + ',' + b + ',.32)');
    grad.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, size, size);
    glowCache[key] = off;
    glowCacheCount += 1;
    return off;
  }

  function resizeField() {
    if (!field) return;
    var rect = field.canvas.getBoundingClientRect();
    field.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    field.w = Math.max(1, Math.round(rect.width || window.innerWidth));
    field.h = Math.max(1, Math.round(rect.height || window.innerHeight));
    field.canvas.width = Math.round(field.w * field.dpr);
    field.canvas.height = Math.round(field.h * field.dpr);
    field.ctx.setTransform(field.dpr, 0, 0, field.dpr, 0, 0);
  }

  function initField() {
    if (field) return field;
    var canvas = body.querySelector('.tuhu-field');
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    field = {
      canvas: canvas, ctx: ctx,
      w: 0, h: 0, dpr: 1, reveal: 0, lastFrame: 0,
      colorA: AT_REST_COLOR, colorB: AT_REST_COLOR,
      pointer: { x: .5, y: .45, tx: .5, ty: .45 },
      ringLag: { x: 0, y: 0, vx: 0, vy: 0 },
      lastBeat: -1, cornerPairAlt: false,
      stars: [], particles: [], flares: [], cornerFlashes: [], pageFlashes: []
    };
    var seedTrack = activeTrack();
    if (seedTrack) {
      field.colorA = safeColor(seedTrack.color1, AT_REST_COLOR);
      field.colorB = safeColor(seedTrack.color2, AT_REST_COLOR);
    }
    var i;
    for (i = 0; i < 72; i += 1) {
      field.particles.push({
        x: Math.random(), y: Math.random(),
        vx: (Math.random() - .5) * .000016,
        vy: (Math.random() - .5) * .000016,
        phase: Math.random() * Math.PI * 2,
        size: i % 11 === 0 ? 1.8 : 1
      });
    }
    for (i = 0; i < FX.starCount; i += 1) {
      field.stars.push({
        x: Math.random(), y: Math.random(),
        r: Math.random() < .78 ? .7 : (Math.random() < .72 ? 1.1 : 1.8),
        phase: Math.random() * Math.PI * 2,
        speed: .35 + Math.random() * 1.6,
        tint: Math.random()
      });
    }
    resizeField();
    drawFieldRest();
    return field;
  }

  function fieldBase() {
    var ctx = field.ctx;
    ctx.setTransform(field.dpr, 0, 0, field.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, field.w, field.h);
  }

  function drawGlow(x, y, r, color, alpha) {
    alpha *= FX.glowIntensity;
    if (alpha <= .001) return;
    var ctx = field.ctx;
    var prev = ctx.globalAlpha;
    var next = prev * (alpha >= 1 ? 1 : alpha);
    if (next <= .001) return;
    ctx.globalAlpha = next;
    ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = prev;
  }

  function drawStars(now, active, energy) {
    var ctx = field.ctx;
    var pulse = Math.max(0, energy || 0);
    var w = field.w;
    var h = field.h;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (var i = 0; i < field.stars.length; i += 1) {
      var s = field.stars[i];
      var tw = active ? .55 + .45 * Math.sin(now * .001 * s.speed + s.phase) : .7;
      var a = .12 + tw * .22 + pulse * .16;
      a *= s.r > 1.2 ? 1 : .8;
      if (a < .01) continue;
      var x = s.x * w;
      var y = s.y * h;
      if (s.tint > .92) ctx.fillStyle = fRgba('#b8d8ff', a);
      else if (s.tint > .84) ctx.fillStyle = fRgba('#ffd8b0', a);
      else ctx.fillStyle = fRgba('#ffffff', a);
      ctx.fillRect(x, y, s.r, s.r);
      if (s.r > 1.4 && tw > .8) {
        ctx.fillStyle = fRgba('#ffffff', a * .35);
        ctx.fillRect(x - 1, y, s.r + 2, 1);
        ctx.fillRect(x, y - 1, 1, s.r + 2);
      }
    }
    ctx.restore();
  }

  function drawGrid(now, energy, reduce) {
    var ctx = field.ctx;
    ctx.save();
    ctx.strokeStyle = fRgba('#ffffff', .03 + Math.max(0, energy || 0) * .03);
    ctx.lineWidth = 1;
    var drift = reduce ? 0 : (now * .008) % 34;
    var x, y;
    /* Every line shares one style, so batch the whole grid into a single path
       and stroke once instead of starting a new path per line. */
    ctx.beginPath();
    for (x = -34 + drift; x < field.w + 34; x += 34) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, field.h);
    }
    for (y = -34 + drift * .6; y < field.h + 34; y += 34) {
      ctx.moveTo(0, y);
      ctx.lineTo(field.w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function fieldBeatState(time) {
    var track = activeTrack();
    if (!track) return null;
    var bpm = bpmAt(track, time);
    if (!hasBeatLighting(track)) {
      return { track: track, index: -1, rawIndex: -1, phase: 0, bpm: bpm, selected: false, valid: false };
    }
    var beatFloat = beatFloatAt(track, time);
    if (beatFloat < 0) {
      return { track: track, index: -1, rawIndex: -1, phase: 0, bpm: bpm, selected: false, valid: false };
    }
    var rawIndex = Math.floor(beatFloat);
    var index = rawIndex % 4;
    var beat = index + 1;
    return {
      track: track,
      index: index,
      rawIndex: rawIndex,
      phase: beatFloat - rawIndex,
      bpm: bpm,
      selected: flashBeats(track).indexOf(beat) !== -1,
      valid: true
    };
  }

  /* One beat envelope feeds every light: grid, stars, particles, galaxy, cursor,
     impulse and the falling glows all rise on the hit and fade together. */
  function beatEnergy(state) {
    if (!state || !state.valid) return 0;
    var decay = (state.selected ? 4.8 : 6.2) * trailFactor();
    return Math.exp(-state.phase * decay) * (state.selected ? 1 : .35) * FX.beatPulse;
  }

  function fieldPair(now) {
    var t = now * .00016;
    var drift = playing ? 1 : .4;
    var px = (field.pointer.x - .5) * .025;
    var py = (field.pointer.y - .5) * .018;
    return {
      a: {
        x: field.w * (.31 + .045 * Math.sin(t * 1.15) + px),
        y: field.h * (.39 + .055 * Math.cos(t * .9) + py),
        color: field.colorA,
        alt: field.colorB
      },
      b: {
        x: field.w * (.71 + .04 * Math.cos(t * 1.02 + .8) * drift - px * .8),
        y: field.h * (.61 + .065 * Math.sin(t * .82 + .6) * drift + py),
        color: field.colorB,
        alt: field.colorA
      }
    };
  }

  function drawBeatSegments(state) {
    if (!effectOn('rectangles') || !state.valid || state.index < 0) return;
    var color = (state.index === 1 || state.index === 2) ? field.colorA : field.colorB;
    var a = .12 * Math.exp(-state.phase * 1.35 * trailFactor());
    if (a < .002) return;
    var ctx = field.ctx;
    var hw = field.w * .5;
    var hh = field.h * .5;
    var x = state.index === 1 || state.index === 3 ? hw : 0;
    var y = state.index >= 2 ? hh : 0;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = fRgba(color, a);
    ctx.fillRect(x, y, hw, hh);
    ctx.restore();
  }

  function drawGalaxy(pair, state, now, reduce) {
    if (field.reveal <= .01 || !effectOn('galaxy')) return;
    var ctx = field.ctx;
    var minDim = Math.min(field.w, field.h);
    var selectedPulse = state.valid && state.selected ? Math.exp(-state.phase * 4.8 * trailFactor()) * FX.beatPulse : 0;
    var ambientPulse = state.valid ? Math.exp(-state.phase * 6.2 * trailFactor()) * .28 * FX.beatPulse : 0;
    var beatPulse = Math.max(selectedPulse, ambientPulse);
    var pulse = 1 + beatPulse * .085;
    var ringBoost = 1 + beatPulse * (state.selected ? .85 : .35);
    var speed = state.valid ? (now * .00042 * (state.bpm / 120)) : 0;

    ctx.save();
    ctx.globalAlpha = field.reveal;
    ctx.globalCompositeOperation = 'screen';

    var glowR = minDim * (.44 + beatPulse * .055);
    drawGlow(pair.a.x, pair.a.y, glowR, pair.a.color, .22 + selectedPulse * .06);
    drawGlow(pair.b.x, pair.b.y, glowR * .95, pair.b.color, .2 + selectedPulse * .05);
    var bloomR = minDim * (.14 + beatPulse * .05);
    drawGlow((pair.a.x + pair.b.x) * .5, (pair.a.y + pair.b.y) * .5, bloomR, fMix(pair.a.color, pair.b.color, .5), .07 + selectedPulse * .08);

    var rings = FX.ringCount;
    for (var i = 0; i < rings; i += 1) {
      var phase = reduce ? i : i + Math.sin(speed * 4.1 + i * .42) * .35;
      var base = (24 + phase * 18) * pulse;
      var fade = i * .0032;
      var aA = (.2 - fade) * ringBoost;
      if (aA > .002) {
        ctx.strokeStyle = fRgba(pair.a.color, aA);
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.ellipse(pair.a.x, pair.a.y, base * 1.18, base * .72, -.32, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (aA > .002) {
        ctx.strokeStyle = fRgba(pair.b.color, aA);
        ctx.beginPath();
        ctx.ellipse(pair.b.x, pair.b.y, base * 1.05, base * .78, .28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    var dx = pair.b.x - pair.a.x;
    var dy = pair.b.y - pair.a.y;
    var dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / dist, ny = dx / dist;
    var mx = (pair.a.x + pair.b.x) * .5;
    var my = (pair.a.y + pair.b.y) * .5;
    var nodes = 22;
    for (var j = 0; j < nodes; j += 1) {
      var t = j / (nodes - 1);
      var wave = reduce ? 0 : Math.sin(speed * 6 + j * .7) * 16;
      var spread = (t - .5) * dist * .44;
      var px = mx + (dx / dist) * spread + nx * wave;
      var py = my + (dy / dist) * spread + ny * wave;
      var ax = px - pair.a.x, ay = py - pair.a.y;
      var bx = px - pair.b.x, by = py - pair.b.y;
      var da = Math.sqrt(ax * ax + ay * ay);
      var db = Math.sqrt(bx * bx + by * by);
      var node = 1 - Math.abs(da - db) / 95;
      if (node < .08) continue;
      ctx.fillStyle = fRgba(da < db ? pair.a.alt : pair.b.alt, .11 * node * (1 + beatPulse * 1.1));
      ctx.beginPath();
      ctx.arc(px, py, 1.1 + node * 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(pair, active, bpm, energy, now, reduce) {
    if (field.reveal <= .01) return;
    var ctx = field.ctx;
    var minDim = Math.min(field.w, field.h);
    var pulse = Math.max(0, energy || 0);
    var speedMul = active ? Math.max(1, (Number(bpm) || 120) / 140) : .35;
    var w = field.w;
    var h = field.h;
    var movement = active && !reduce;
    ctx.save();
    ctx.globalAlpha = field.reveal;
    pendingLoop: for (var i = 0; i < field.particles.length; i += 1) {
      var p = field.particles[i];
      if (movement) {
        p.x += p.vx * speedMul * 16;
        p.y += p.vy * speedMul * 16;
        p.phase += .0025 * speedMul;
      }
      if (p.x < -.05) p.x = 1.05; else if (p.x > 1.05) p.x = -.05;
      if (p.y < -.05) p.y = 1.05; else if (p.y > 1.05) p.y = -.05;
      var wobbleX = reduce ? 0 : Math.sin(now * .00022 + p.phase) * 7;
      var wobbleY = reduce ? 0 : Math.cos(now * .0002 + p.phase) * 7;
      var x = p.x * w + wobbleX;
      var y = p.y * h + wobbleY;
      var ax = x - pair.a.x, ay = y - pair.a.y;
      var bx = x - pair.b.x, by = y - pair.b.y;
      var da2 = ax * ax + ay * ay;
      var db2 = bx * bx + by * by;
      var alpha = .5 - Math.sqrt(da2 < db2 ? da2 : db2) / (minDim * 2.1) + pulse * .06;
      if (alpha <= .01) continue pendingLoop;
      ctx.fillStyle = fRgba(da2 < db2 ? pair.a.color : pair.b.color, alpha);
      ctx.fillRect(x, y, p.size, p.size * (p.size > 1.5 ? 2.2 : 1));
    }
    ctx.restore();
  }

  function spawnFlares(pair, now, beatIdx) {
    var count = FX.flareCount <= 0 ? 0 : FX.flareCount + (beatIdx % 2 === 0 ? 1 : 2);
    var i;
    for (i = 0; i < count; i += 1) {
      if (field.flares.length >= 24) field.flares.shift();
      var anchor = Math.random() < .5 ? pair.a : pair.b;
      var angle = Math.random() * Math.PI * 2;
      var dist = 40 + Math.random() * Math.min(field.w, field.h) * .22;
      field.flares.push({
        x: anchor.x + Math.cos(angle) * dist,
        y: anchor.y + Math.sin(angle) * dist * .65,
        vx: (Math.random() - .5) * .018,
        vy: (Math.random() - .5) * .018,
        life: 1,
        decay: (.008 + Math.random() * .006) * trailFactor(),
        size: 18 + Math.random() * 42,
        color: i % 2 === 0 ? field.colorA : field.colorB,
        streak: Math.random() < .45,
        angle: Math.random() * Math.PI
      });
    }
    var cornerPair = field.cornerPairAlt ? [1, 2] : [0, 3];
    field.cornerPairAlt = !field.cornerPairAlt;
    var colors = Math.random() < .5 ? [field.colorA, field.colorB] : [field.colorB, field.colorA];
    for (i = 0; i < 2; i += 1) {
      if (field.cornerFlashes.length >= 8) field.cornerFlashes.shift();
      field.cornerFlashes.push({
        corner: cornerPair[i],
        life: 1,
        decay: (.032 + Math.random() * .012) * trailFactor(),
        color: colors[i]
      });
    }
    if (field.pageFlashes.length >= 4) field.pageFlashes.shift();
    field.pageFlashes.push({ life: 1, decay: .055 * trailFactor(), color: colors[0], color2: colors[1] });
  }

  function drawFlares() {
    if (!field.flares.length) return;
    var ctx = field.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (var i = field.flares.length - 1; i >= 0; i -= 1) {
      var f = field.flares[i];
      f.life -= f.decay;
      if (f.life <= 0) { field.flares.splice(i, 1); continue; }
      f.x += f.vx;
      f.y += f.vy;
      var a = f.life * .22;
      drawGlow(f.x, f.y, f.size * (1.1 - f.life * .2), f.color, a);
      if (f.streak) {
        ctx.strokeStyle = fRgba(f.color, a * .85);
        ctx.lineWidth = 1;
        ctx.beginPath();
        var len = f.size * .9;
        ctx.moveTo(f.x - Math.cos(f.angle) * len, f.y - Math.sin(f.angle) * len * .35);
        ctx.lineTo(f.x + Math.cos(f.angle) * len, f.y + Math.sin(f.angle) * len * .35);
        ctx.stroke();
      }
      ctx.fillStyle = fRgba('#ffffff', a * .45);
      ctx.fillRect(f.x - 1, f.y - 1, 2, 2);
    }
    ctx.restore();
  }

  function drawPageFlashes() {
    if (!field.pageFlashes.length) return;
    var ctx = field.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (var i = field.pageFlashes.length - 1; i >= 0; i -= 1) {
      var f = field.pageFlashes[i];
      f.life -= f.decay;
      if (f.life <= 0) { field.pageFlashes.splice(i, 1); continue; }
      var a = f.life * f.life;
      ctx.fillStyle = fRgba(f.color, .04 * a);
      ctx.fillRect(0, 0, field.w, field.h);
      drawGlow(field.w * .5, field.h * .5, Math.max(field.w, field.h) * .7, f.color, .1 * a);
      drawGlow(field.w * .5, field.h * .5, Math.max(field.w, field.h) * .45, f.color2, .07 * a);
    }
    ctx.restore();
  }

  function drawCornerFlashes(now) {
    var ctx = field.ctx;
    var baseR = Math.max(field.w, field.h) * .34;
    var ambient = .035 * field.reveal;
    var corners = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (var i = 0; i < 4; i += 1) {
      drawGlow(corners[i].x * field.w, corners[i].y * field.h, baseR, i % 2 === 0 ? field.colorA : field.colorB, ambient);
    }
    for (var j = field.cornerFlashes.length - 1; j >= 0; j -= 1) {
      var f = field.cornerFlashes[j];
      f.life -= f.decay;
      if (f.life <= 0) { field.cornerFlashes.splice(j, 1); continue; }
      var c = corners[f.corner];
      var cx = c.x * field.w;
      var cy = c.y * field.h;
      var a = f.life * f.life;
      var r = Math.max(field.w, field.h) * (.62 + (1 - f.life) * .12);
      drawGlow(cx, cy, r, f.color, .34 * a);
      drawGlow(cx, cy, r * .55, '#ffffff', .08 * a);
      ctx.save();
      ctx.translate(cx, cy);
      var ang = f.corner === 0 ? .78 : f.corner === 1 ? 2.36 : f.corner === 2 ? -.78 : -2.36;
      ctx.rotate(ang + Math.sin(now * .002 + f.corner) * .03);
      var grad = ctx.createLinearGradient(0, 0, Math.max(field.w, field.h) * .8, 0);
      grad.addColorStop(0, fRgba(f.color, .18 * a));
      grad.addColorStop(.45, fRgba(f.color, .05 * a));
      grad.addColorStop(1, fRgba(f.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, Math.max(field.w, field.h) * .85, -.35, .35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawImpulse(state) {
    if (!effectOn('impulse') || !state.valid || state.index < 0) return;
    var p = state.selected ? Math.exp(-state.phase * 3 * trailFactor()) : Math.exp(-state.phase * 4.6 * trailFactor()) * .3;
    if (p < .008) return;
    var ctx = field.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = fRgba('#ffffff', p * (state.selected ? .07 : .025));
    ctx.fillRect(0, 0, field.w, field.h);
    var r = Math.max(field.w, field.h) * .8;
    var edgeA = p * (state.selected ? .12 : .04);
    drawGlow(0, 0, r * .55, '#fff7e6', edgeA);
    drawGlow(field.w, 0, r * .55, '#fff7e6', edgeA);
    drawGlow(0, field.h, r * .55, '#fff7e6', edgeA);
    drawGlow(field.w, field.h, r * .55, '#fff7e6', edgeA);
    ctx.restore();
  }

  function drawCursorSun(now, energy) {
    if (!effectOn('cursorSun')) return;
    var minDim = Math.min(field.w, field.h);
    var cx = field.pointer.x * field.w;
    var cy = field.pointer.y * field.h;
    var pulse = Math.max(0, energy || 0);
    var reduce = reducedMotionNow();
    var drift = reduce ? 0 : Math.sin(now * .0008) * .015;
    var breathe = reduce ? 1 : .92 + .08 * Math.sin(now * .0011);
    var size = FX.cursorSize;
    var ctx = field.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawGlow(cx, cy, minDim * (size + drift), field.colorA, .12 * breathe * (1 + pulse * .5));
    drawGlow(cx, cy, minDim * size * .52, fMix(field.colorA, '#ffffff', .45), .16 * breathe * (1 + pulse * .4));
    drawGlow(cx, cy, minDim * size * .18, '#ffffff', .22 * breathe * (1 + pulse * .3));
    ctx.restore();
  }

  function ensureFieldLoop() {
    if (!initField()) return;
    if (fieldRaf === null) {
      field.lastFrame = 0;
      fieldRaf = window.requestAnimationFrame(drawFieldFrame);
    }
  }

  function drawFieldRest() {
    if (!field) return;
    fieldBase();
    drawStars(0, false);
    field.reveal = 0;
    field.lastBeat = -1;
  }

  function drawFieldFrame(now) {
    fieldRaf = null;
    if (!field) return;
    var dt = fClamp((now - (field.lastFrame || now)) / 1000, 0, .05);
    field.lastFrame = now;
    var reduce = reducedMotionNow();
    var active = !!playing && !!albumAudio && !albumAudio.paused && !document.hidden && !reduce;
    if (active && Date.now() - fieldLastScrollAt < 140 && now - fieldLastPaint < 1000 / 30) {
      fieldRaf = window.requestAnimationFrame(drawFieldFrame);
      return;
    }
    fieldLastPaint = now;
    var track = activeTrack();
    /* Keep the track colours while the galaxy fades out, otherwise the field
       washes through white on pause. Only settle back to white once the fade
       has finished. */
    var fading = !active && field.reveal > .01;
    var targetA = (active || fading) && track ? safeColor(track.color1, AT_REST_COLOR) : AT_REST_COLOR;
    var targetB = (active || fading) && track ? safeColor(track.color2, AT_REST_COLOR) : AT_REST_COLOR;
    var k = 1 - Math.pow(active ? .075 : .14, dt);
    field.colorA = fMix(field.colorA, targetA, k);
    field.colorB = fMix(field.colorB, targetB, k);
    /* Rise quickly on play, but let the galaxy fade out slowly on pause. */
    field.reveal += ((active ? 1 : 0) - field.reveal) * (1 - Math.pow(active ? .07 : .4, dt));
    field.pointer.x = fLerp(field.pointer.x, field.pointer.tx, 1 - Math.pow(.001, dt));
    field.pointer.y = fLerp(field.pointer.y, field.pointer.ty, 1 - Math.pow(.001, dt));

    var state = { index: -1, rawIndex: -1, phase: 0, bpm: track ? Number(track.bpm) || 120 : 120, selected: false, valid: false };
    if (active) {
      var beatState = fieldBeatState(albumAudio.currentTime || 0);
      if (beatState) state = beatState;
      if (state.valid) {
        if (state.rawIndex !== field.lastBeat) {
          field.lastBeat = state.rawIndex;
          if (state.rawIndex % 4 === 0) metronomeClick(true);
          else metronomeClick(false);
          if (!state.selected && effectOn('cornerLights')) spawnFlares(fieldPair(now), now, state.rawIndex);
        }
      } else if (field.lastBeat !== -1) {
        field.lastBeat = -1;
        field.flares.length = 0;
        field.cornerFlashes.length = 0;
        field.pageFlashes.length = 0;
      }
    } else {
      field.lastBeat = -1;
      /* Drop any in-flight party flashes when the song stops, so the loop can
         settle back to the static star frame instead of spinning on dead state. */
      field.flares.length = 0;
      field.cornerFlashes.length = 0;
      field.pageFlashes.length = 0;
    }

    var energy = beatEnergy(state);
    var pair = fieldPair(now);
    fieldBase();
    if (active) drawGrid(now, energy, reduce);
    drawStars(now, active, energy);
    if (active) drawBeatSegments(state);
    drawGalaxy(pair, state, now, reduce);
    drawParticles(pair, active, state.bpm, energy, now, reduce);
    if (active) {
      drawCursorSun(now, energy);
      if (effectOn('cornerLights')) {
        drawFlares();
        drawCornerFlashes(now);
        drawPageFlashes();
      }
      drawImpulse(state);
    }

    var needs = active || field.reveal > .01
      || field.flares.length > 0 || field.cornerFlashes.length > 0 || field.pageFlashes.length > 0;
    if (needs) fieldRaf = window.requestAnimationFrame(drawFieldFrame);
    else drawFieldRest();
  }

  function ensureFieldAudio() {
    if (fieldAudioCtx) {
      if (fieldAudioCtx.state === 'suspended') fieldAudioCtx.resume().catch(function () {});
      return fieldAudioCtx;
    }
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { fieldAudioCtx = new Ctx(); } catch (_) { fieldAudioCtx = null; }
    return fieldAudioCtx;
  }

  function metronomeClick(strong) {
    if (!effectOn('metronome') || !playing || reducedMotionNow()) return;
    if (FX.metronomeVolume <= 0) return;
    var ac = ensureFieldAudio();
    if (!ac) return;
    var volume = FX.metronomeVolume / 100;
    try {
      var t = ac.currentTime;
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(strong ? 1760 : 1320, t);
      osc.frequency.exponentialRampToValueAtTime(strong ? 880 : 740, t + .045);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime((strong ? .03 : .018) * volume, t + .002);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .07);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + .075);
    } catch (_) { /* audio is decorative; never break the player */ }
  }

  /* Bootstrap last. The first field paint reads the colour/grid/glow caches
     and the reduced-motion query, so every top-level initialiser above must
     already have run. [Jesse + OpenCode, 2026-12-05] */
  applyEffects();
  applyTrack(activeTrack());
  initField();
})();
