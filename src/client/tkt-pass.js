/** The Kebab Tape-only page behaviour: per-song beat lighting and the electric
 *  superposition canvas. The shared sound-player click still runs; this module
 *  only layers The Kebab Tape-specific paint on top. Beat lighting never reads, pauses,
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
  if (!body || body.getAttribute('data-page-slug') !== 'tkt') return;

  var albumAudio = body.querySelector('#albumAudio');
  var albumConfig = {};
  var configNode = body.querySelector('#albumPlayerData');
  var playerRoot = body.querySelector('[data-album-player]');
  var beatTimer = null;
  var beatToken = 0;
  var lastBeatIndex = -1;
  var currentTrack = null;
  var selectedTrackIndex = -1;
  var playing = false;
  var switchingTrack = false;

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
    stars: 'tkt-fx-stars',
    galaxy: 'tkt-fx-galaxy',
    rectangles: 'tkt-fx-rectangles',
    cornerLights: 'tkt-fx-corner-lights',
    impulse: 'tkt-fx-impulse',
    cursorSun: 'tkt-fx-cursor-sun',
    metronome: 'tkt-fx-metronome'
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

  /* A track can opt out of every light (e.g. YBC 4644). Effects remain a
     player-wide config; this per-track flag only gates them at runtime. */
  function trackEffectsOff() {
    var track = activeTrack();
    return !!(track && track.noEffects === true);
  }

  function applyEffects() {
    var off = trackEffectsOff();
    Object.keys(EFFECT_CLASSES).forEach(function (name) {
      body.classList.toggle(EFFECT_CLASSES[name], !off && effectOn(name));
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
      if (at === null || at < 0 || !Number.isFinite(bpm) || bpm < 0 || bpm > 240 || (bpm > 0 && bpm < 40)) continue;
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
    if (bpmAt(track, time) <= 0) return -1;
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
    if (track && track.noEffects === true) return false;
    var bpm = Number(track && track.bpm);
    return Number.isFinite(bpm) && bpm >= 40 && bpm <= 240 && flashBeats(track).length > 0;
  }

  /* Track 6 (Outro) opts out of every light except the rings, which keep
     turning gently so it's obvious the player is still running. [Jesse + OpenCode, 2026-12-26] */
  function isOutroTrack(track) {
    return !!(track && track.noEffects === true);
  }

  /* A bpm: 0 modulation window (or an authored effectsStart lead-in, like
     loved*'s 00:18.12 intro) means the song is still playing but the beat grid
     is dark. The canvas keeps ambient haziness with colour drained to white
     and rings still turning; no beat flashes, no cursor, no flares.
     [Jesse + OpenCode, 2026-12-29] */
  function effectsStartAt(track) {
    var start = clockValue(track && track.effectsStart);
    return start === null ? 0 : start;
  }

  function isPauseWindow(track, time) {
    if (!track || isOutroTrack(track)) return false;
    if (time < effectsStartAt(track)) return true;
    return bpmAt(track, time) <= 0;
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
    /* The shared player pauses and reloads audio on every track swap. Ignore
       that pause while moving through the album so the page never fades back
       in between songs. [Jesse + OpenCode, 2026-12-28] */
    switchingTrack = detail.continuing === true;
    clearBeat();
    applyEffects();
    applyTrack(track);
  });

  function setPalette(color1, color2) {
    document.documentElement.style.setProperty('--tkt-c1', color1);
    document.documentElement.style.setProperty('--tkt-c2', color2);
    body.style.setProperty('--tkt-c1', color1);
    body.style.setProperty('--tkt-c2', color2);
    body.setAttribute('data-tkt-palette', color1 + '|' + color2);
  }

  function applyTrack(track) {
    currentTrack = track || null;
    var ambient = isOutroTrack(currentTrack) || isPauseWindow(currentTrack, albumAudio ? albumAudio.currentTime || 0 : 0);
    if (!playing || !currentTrack || ambient) {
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
    body.classList.remove('tkt-idle-dim');
  }

  function scheduleIdleDim() {
    clearIdleDim();
    if (!playing || document.hidden) return;
    idleDimTimer = window.setTimeout(function () {
      idleDimTimer = null;
      if (playing && !document.hidden) body.classList.add('tkt-idle-dim');
    }, IDLE_DIM_DELAY);
  }

  /* Public playback trigger. The body attribute and class are readable from
     CSS, while the document event lets any other script react to start/stop.
     [Jesse + OpenCode, 2026-12-02] */
  function setPlaybackState(next) {
    playing = !!next;
    if (playing) body.setAttribute('data-tkt-playing', 'true');
    else body.removeAttribute('data-tkt-playing');
    if (playing) scheduleIdleDim();
    else clearIdleDim();
    applyTrack(activeTrack());
    if (playing) snapFieldPalette(activeTrack());
    document.dispatchEvent(new CustomEvent('tkt:playback', {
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
    beatToken += 1;
    if (beatTimer) {
      window.clearTimeout(beatTimer);
      beatTimer = null;
    }
    body.classList.remove('tkt-playing', 'tkt-beat-on', 'tkt-pair-a', 'tkt-pair-b');
    body.removeAttribute('data-tkt-beat');
    body.removeAttribute('data-tkt-selected');
    lastBeatIndex = -1;
  }

  function clearBeat() {
    body.classList.remove('tkt-beat-on', 'tkt-pair-a', 'tkt-pair-b');
    body.removeAttribute('data-tkt-selected');
  }

  function flashBeat(beat, selected, beatMs) {
    var token = ++beatToken;
    body.setAttribute('data-tkt-beat', String(beat));
    body.setAttribute('data-tkt-selected', selected ? '1' : '0');
    body.classList.remove('tkt-beat-on', 'tkt-pair-a', 'tkt-pair-b');
    /* Adding the class on the next frame lets the browser restyle between
       removal and add, so the animation restarts without reading offsetWidth. */
    window.requestAnimationFrame(function () {
      if (token !== beatToken) return;
      if (selected) body.classList.add('tkt-beat-on');
      else body.classList.add(beat % 2 === 0 ? 'tkt-pair-a' : 'tkt-pair-b');
    });
    /* The DOM pulse lasts one beat at the song's tempo, so a fast song never
       overlaps the next hit with a stale flash. [Jesse + OpenCode, 2026-12-04] */
    var hold = Math.max(120, Math.min(900, (Number(beatMs) || 680) * .92));
    body.style.setProperty('--tkt-beat-ms', hold.toFixed(0) + 'ms');
    if (beatTimer) window.clearTimeout(beatTimer);
    beatTimer = window.setTimeout(function () {
      clearBeat();
      beatTimer = null;
    }, hold);
  }

  function syncBeatLighting() {
    if (document.hidden || !albumAudio || albumAudio.paused || reducedMotionNow()) {
      stopBeatLighting();
      return;
    }
    body.classList.add('tkt-playing');
    ensureFieldLoop();
  }

  /* The shared player also publishes failures and track swaps, which may not
     emit pause/ended. Always restore the page when it says playback stopped. */
  document.addEventListener('album:playbackstate', function (event) {
    if (switchingTrack) return;
    if (event && event.detail && event.detail.playing === false) {
      setPlaybackState(false);
      stopBeatLighting();
    }
  });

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
      switchingTrack = false;
      setPlaybackState(true);
      syncBeatLighting();
    });
    albumAudio.addEventListener('playing', function () {
      switchingTrack = false;
      setPlaybackState(true);
      syncBeatLighting();
    });
    albumAudio.addEventListener('pause', function () {
      if (switchingTrack) return;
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
      field.pointerLastAt = (window.performance && performance.now) ? performance.now() : 0;
      field.pointer.tx = event.clientX / Math.max(1, window.innerWidth);
      field.pointer.ty = event.clientY / Math.max(1, window.innerHeight);
    }
    if (!playing || !effectOn('cursorSun') || pointerRaf !== null) return;
    pointerRaf = window.requestAnimationFrame(function () {
      pointerRaf = null;
      body.style.setProperty('--tkt-cx', event.clientX + 'px');
      body.style.setProperty('--tkt-cy', event.clientY + 'px');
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
     Ported from the archived The Kebab Tape electric-superposition design mock. The demo's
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
  var lastAmbientState = null;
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
  var mixCache = Object.create(null);
  var mixCacheCount = 0;
  function fMix(a, b, t) {
    var bucket = Math.round((t > 0 ? (t < 1 ? t : 1) : 0) * 100);
    var key = a + '|' + b + '|' + bucket;
    var cached = mixCache[key];
    if (cached !== undefined) return cached;
    var ca = fToRgb(a), cb = fToRgb(b);
    var v = bucket / 100;
    cached = 'rgb(' + Math.round(fLerp(ca[0], cb[0], v)) + ',' + Math.round(fLerp(ca[1], cb[1], v)) + ',' + Math.round(fLerp(ca[2], cb[2], v)) + ')';
    if (mixCacheCount > 4096) { mixCache = Object.create(null); mixCacheCount = 0; }
    mixCache[key] = cached;
    mixCacheCount += 1;
    return cached;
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
    buildStarLayer();
  }

  function initField() {
    if (field) return field;
    var canvas = body.querySelector('.tkt-field');
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    field = {
      canvas: canvas, ctx: ctx,
      w: 0, h: 0, dpr: 1, reveal: 0, lastFrame: 0, lastRestPaint: 0, pointerLastAt: 0,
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

  function buildStarLayer() {
    if (!field || !field.w || !field.h) return;
    var off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(field.w * field.dpr));
    off.height = Math.max(1, Math.round(field.h * field.dpr));
    var octx = off.getContext('2d');
    if (!octx) return;
    octx.setTransform(field.dpr, 0, 0, field.dpr, 0, 0);
    for (var i = 0; i < field.stars.length; i += 1) {
      var s = field.stars[i];
      var a = (.12 + .7 * .22) * (s.r > 1.2 ? 1 : .8);
      octx.fillStyle = s.tint > .92 ? fRgba('#b8d8ff', a) : (s.tint > .84 ? fRgba('#ffd8b0', a) : fRgba('#ffffff', a));
      octx.fillRect(s.x * field.w, s.y * field.h, s.r, s.r);
    }
    field.starLayer = off;
  }

  function drawStars(now, active, energy) {
    var ctx = field.ctx;
    var pulse = Math.max(0, energy || 0);
    var w = field.w;
    var h = field.h;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (field.starLayer) {
      ctx.globalAlpha = active ? Math.min(1, Math.max(.7, .86 + .14 * Math.sin(now * .0016) + pulse * .08)) : 1;
      var reduceStars = reducedMotionNow();
      var driftX = (!active && !reduceStars) ? Math.sin(now * .00012) * 4 : 0;
      var driftY = (!active && !reduceStars) ? Math.cos(now * .00009) * 3 : 0;
      ctx.drawImage(field.starLayer, driftX, driftY, w, h);
      ctx.globalAlpha = 1;
      /* Only the few bright stars twinkle per frame; the rest are baked. */
      for (var j = 0; j < field.stars.length; j += 1) {
        var b = field.stars[j];
        if (b.r <= 1.4) continue;
        var tw = active ? .55 + .45 * Math.sin(now * .001 * b.speed + b.phase) : .7;
        if (tw <= .8) continue;
        var bx = b.x * w, by = b.y * h;
        var ba = (.12 + tw * .22 + pulse * .16) * .6;
        ctx.fillStyle = fRgba('#ffffff', ba * .35);
        ctx.fillRect(bx - 1, by, b.r + 2, 1);
        ctx.fillRect(bx, by - 1, 1, b.r + 2);
      }
    } else {
      for (var i = 0; i < field.stars.length; i += 1) {
        var s = field.stars[i];
        var tw2 = active ? .55 + .45 * Math.sin(now * .001 * s.speed + s.phase) : .7;
        var a = (.12 + tw2 * .22 + pulse * .16) * (s.r > 1.2 ? 1 : .8);
        ctx.fillStyle = fRgba(s.tint > .92 ? '#b8d8ff' : (s.tint > .84 ? '#ffd8b0' : '#ffffff'), a);
        ctx.fillRect(s.x * w, s.y * h, s.r, s.r);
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
    if (!hasBeatLighting(track) || bpm <= 0 || time < effectsStartAt(track)) {
      clearBeat();
      return { track: track, index: -1, rawIndex: -1, phase: 0, bpm: bpm, selected: false, valid: false };
    }
    var beatFloat = beatFloatAt(track, time);
    if (beatFloat < 0) {
      lastBeatIndex = -1;
      clearBeat();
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
    var a = .22 * Math.exp(-state.phase * 1.35 * trailFactor());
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

  function drawGalaxy(pair, state, now, reduce, slowRings) {
    if (field.reveal <= .01 || !effectOn('galaxy')) return;
    var ctx = field.ctx;
    var minDim = Math.min(field.w, field.h);
    var selectedPulse = state.valid && state.selected ? Math.exp(-state.phase * 4.8 * trailFactor()) * FX.beatPulse : 0;
    var ambientPulse = state.valid ? Math.exp(-state.phase * 6.2 * trailFactor()) * .28 * FX.beatPulse : 0;
    var beatPulse = Math.max(selectedPulse, ambientPulse);
    var pulse = 1 + beatPulse * .085;
    var ringBoost = 1 + beatPulse * (state.selected ? .85 : .35);
    var speed = state.valid ? (now * .00042 * (state.bpm / 120)) : (slowRings ? now * .0001 : 0);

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
      var base = (48 + phase * 36) * pulse;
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

  function drawParticles(pair, active, bpm, energy, now, reduce, slowDrift) {
    if (field.reveal <= .01) return;
    var ctx = field.ctx;
    var minDim = Math.min(field.w, field.h);
    var pulse = Math.max(0, energy || 0);
    var speedMul = slowDrift ? 0.3 : (active ? Math.max(1, (Number(bpm) || 120) / 140) : .35);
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
      ctx.fillStyle = fRgba(f.color, .08 * a);
      ctx.fillRect(0, 0, field.w, field.h);
      drawGlow(field.w * .5, field.h * .5, Math.max(field.w, field.h) * .7, f.color, .1 * a);
      drawGlow(field.w * .5, field.h * .5, Math.max(field.w, field.h) * .45, f.color2, .07 * a);
    }
    ctx.restore();
  }

  var CORNERS = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
  var gradientCache = Object.create(null);
  var gradientCacheCount = 0;
  function cornerGradient(color, a) {
    var bucket = Math.max(1, Math.round(a * 100));
    var span = Math.max(field.w, field.h) * .8;
    var key = color + '|' + bucket + '|' + Math.round(span);
    var grad = gradientCache[key];
    if (grad) return grad;
    var ctx = field.ctx;
    grad = ctx.createLinearGradient(0, 0, span, 0);
    var v = bucket / 100;
    grad.addColorStop(0, fRgba(color, .18 * v));
    grad.addColorStop(.45, fRgba(color, .05 * v));
    grad.addColorStop(1, fRgba(color, 0));
    if (gradientCacheCount > 256) { gradientCache = Object.create(null); gradientCacheCount = 0; }
    gradientCache[key] = grad;
    gradientCacheCount += 1;
    return grad;
  }

  function drawCornerFlashes(now) {
    var ctx = field.ctx;
    var baseR = Math.max(field.w, field.h) * .34;
    var ambient = .035 * field.reveal;
    var corners = CORNERS;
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
      drawGlow(cx, cy, r, f.color, .5 * a);
      drawGlow(cx, cy, r * .55, '#ffffff', .14 * a);
      ctx.save();
      ctx.translate(cx, cy);
      var ang = f.corner === 0 ? .78 : f.corner === 1 ? 2.36 : f.corner === 2 ? -.78 : -2.36;
      ctx.rotate(ang + Math.sin(now * .002 + f.corner) * .03);
      ctx.fillStyle = cornerGradient(f.color, a);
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

  /* Occasional quiet shooting star across the idle black field. */
  function drawShootingStar(now) {
    var cycle = 11000;
    var t = now % cycle;
    if (t > 650) return;
    var p = t / 650;
    var x = field.w * (.12 + p * .55);
    var y = field.h * (.16 + p * .24);
    var a = Math.sin(p * Math.PI) * .55;
    var ctx = field.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = fRgba('#ffffff', a);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 70, y - 28);
    ctx.stroke();
    ctx.restore();
  }

  function drawFieldFrame(now) {
    fieldRaf = null;
    if (!field) return;
    var dt = fClamp((now - (field.lastFrame || now)) / 1000, 0, .05);
    field.lastFrame = now;
    var reduce = reducedMotionNow();
    var active = !!playing && !!albumAudio && !albumAudio.paused && !document.hidden && !reduce;
    /* Cap active canvas paint at 40fps (30fps while scrolling) and rest at
       12fps. The glow field is soft and slow-moving, so the extra frame budget
       is invisible while leaving plenty of headroom for the rest of the page. */
    var minInterval = active ? (Date.now() - fieldLastScrollAt < 140 ? 1000 / 30 : 1000 / 40) : 1000 / 12;
    if (!document.hidden && now - fieldLastPaint < minInterval) {
      fieldRaf = window.requestAnimationFrame(drawFieldFrame);
      return;
    }
    fieldLastPaint = now;
    field.lastRestPaint = now;
    var track = activeTrack();
    var pauseWindow = isPauseWindow(track, albumAudio.currentTime || 0);
    var outroMode = isOutroTrack(track);
    var ambientOnly = pauseWindow || outroMode;
    /* Drain the page accent back to white on entering a pause/outro window and
       restore the track colours when the beat grid returns. The CSS accent
       switches in one frame; the canvas interpolates its own colours smoothly. */
    if (lastAmbientState !== ambientOnly) {
      lastAmbientState = ambientOnly;
      applyTrack(track);
    }
    /* Keep the track colours while the galaxy fades out, otherwise the field
       washes through white on pause. Only settle back to white once the fade
       has finished. During a bpm: 0 pause window or on Outro the colour drains
       back to the white rest default. [Jesse + OpenCode, 2026-12-26] */
    var fading = !active && field.reveal > .01;
    var useTrackColors = active && !ambientOnly && track;
    var targetA = (useTrackColors || fading) && track ? safeColor(track.color1, AT_REST_COLOR) : AT_REST_COLOR;
    var targetB = (useTrackColors || fading) && track ? safeColor(track.color2, AT_REST_COLOR) : AT_REST_COLOR;
    var k = 1 - Math.pow(active ? .075 : .14, dt);
    if (field.colorA !== targetA) field.colorA = fMix(field.colorA, targetA, k);
    if (field.colorB !== targetB) field.colorB = fMix(field.colorB, targetB, k);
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
          flashBeat(state.index + 1, state.selected, 60000 / (state.bpm || 120));
          if (state.rawIndex % 4 === 0) metronomeClick(true);
          else metronomeClick(false);
          if (effectOn('cornerLights')) spawnFlares(fieldPair(now), now, state.rawIndex);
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
    if (outroMode) {
      /* Track 6 (Outro): gently moving rings, nothing else. */
      drawGalaxy(pair, state, now, reduce, true);
    } else {
      if (active) drawGrid(now, energy, reduce);
      drawStars(now, active, energy);
      if (!active && !reduce) {
        drawShootingStar(now);
        if (now - field.pointerLastAt < 2000) {
          drawGlow(field.pointer.x * field.w, field.pointer.y * field.h, Math.min(field.w, field.h) * .16, field.colorA, .045);
        }
      }
      if (active && !ambientOnly) drawBeatSegments(state);
      drawGalaxy(pair, state, now, reduce, ambientOnly);
      if (!outroMode) drawParticles(pair, active, ambientOnly ? 1 : state.bpm, energy, now, reduce, ambientOnly);
      if (active && !ambientOnly) {
        drawCursorSun(now, energy);
        if (effectOn('cornerLights')) {
          drawFlares();
          drawCornerFlashes(now);
          drawPageFlashes();
        }
        drawImpulse(state);
      }
    }

    var needs = active || field.reveal > .01
      || field.flares.length > 0 || field.cornerFlashes.length > 0 || field.pageFlashes.length > 0
      || (!reduce && !document.hidden);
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

  /* "jate button": first click crossfades every copy of the cover to the
     hosted head-anatomy image; the next interaction anywhere restores it. */
  var jateArt = albumConfig.jateArtwork || '';
  if (jateArt) { var jatePreload = new Image(); jatePreload.src = jateArt; }
  var jateImages = [].slice.call(document.querySelectorAll('.album-hero-blur, .album-hero-sharp, .player-artwork'));
  var jateButton = document.querySelector('[data-component="link-button"] .component-button');
  var jateQuote = document.querySelector('#section-tkt-quote-1 .editorial-quote p');
  var jateQuoteOriginal = jateQuote ? jateQuote.textContent : '';
  var jateActive = false;

  function setJate(active) {
    if (!jateArt || !jateImages.length) return;
    jateActive = !!active;
    body.classList.toggle('tkt-jate', jateActive);
    if (jateQuote) {
      jateQuote.textContent = jateActive ? 'jesse made the beet' : jateQuoteOriginal;
    }
    jateImages.forEach(function (img) {
      var original = img.getAttribute('data-jate-original') || img.getAttribute('src');
      img.setAttribute('data-jate-original', original);
      img.style.opacity = '0';
      window.setTimeout(function () {
        img.src = jateActive ? jateArt : original;
        img.style.opacity = '1';
      }, 260);
    });
  }

  if (jateButton && jateArt) {
    /* The in-app browser treats target=_blank as a popup, so the button only
       reveals the artwork; the href stays on the button for manual opening. */
    jateButton.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      window.setTimeout(function () { setJate(true); }, 60);
    });
    document.addEventListener('click', function () { if (jateActive) setJate(false); });
    document.addEventListener('keydown', function () { if (jateActive) setJate(false); });
  }

  /* Bootstrap last. The first field paint reads the colour/grid/glow caches
     and the reduced-motion query, so every top-level initialiser above must
     already have run. [Jesse + OpenCode, 2026-12-05] */
  applyEffects();
  applyTrack(activeTrack());
  initField();
})();
