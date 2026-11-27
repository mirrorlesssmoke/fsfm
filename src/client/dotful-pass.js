/** Dotful-only page behaviour: local-time wallpaper, a quiet manual wallpaper
 *  override, beat-synced night lighting for the album player, and the 🍎
 *  price-sticker easter egg. The shared sound-player click still runs; this
 *  module only layers Dotful-specific paint on top. A visitor press stops the
 *  clock just like the homepage star stops its cycle. Skin changes never read,
 *  pause, reload or replace the audio element. No other page slug is affected.
 *  [Jesse + OpenCode, 2026-11-26]
 */
(function () {
  'use strict';
  var body = document.body;
  if (!body || body.getAttribute('data-page-slug') !== 'dotful') return;

  /* ---------- local-time wallpaper: 08:00-19:59 day, 20:00-07:59 night ---- */
  var wallpaper = body.querySelector('[data-wallpaper-layer]');
  var toggle = body.querySelector('[data-dotful-toggle]');
  var timeTimer = null;
  var manualMode = null;
  var albumAudio = body.querySelector('#albumAudio');
  var albumConfig = {};
  var configNode = body.querySelector('#albumPlayerData');
  var beatRaf = null;
  var beatTimer = null;
  var lastBeatIndex = -1;
  var lastBeatSrc = '';
  if (configNode) {
    try { albumConfig = JSON.parse(configNode.textContent || '{}') || {}; } catch (_) { albumConfig = {}; }
  }

  function reducedMotionNow() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function nextBoundary(now) {
    var y = now.getFullYear();
    var m = now.getMonth();
    var d = now.getDate();
    var day = new Date(y, m, d, 8, 0, 0, 0);
    var night = new Date(y, m, d, 20, 0, 0, 0);
    if (now < day) return day;
    if (now < night) return night;
    return new Date(y, m, d + 1, 8, 0, 0, 0);
  }

  function paintWallpaper(mode, manual) {
    var night = mode === 'night';
    body.setAttribute('data-dotful-time', night ? 'night' : 'day');
    if (manual) {
      body.setAttribute('data-dotful-manual', 'true');
      document.documentElement.dataset.dotfulWallpaperChoice = 'true';
    } else {
      body.removeAttribute('data-dotful-manual');
    }
    if (wallpaper) {
      wallpaper.dataset.activePreset = night ? 'dotful-night-window' : 'dotful-sunny-poster';
      wallpaper.dataset.wallpaperKind = 'css-preset';
      wallpaper.style.backgroundImage = '';
    }
    if (toggle) {
      toggle.setAttribute('aria-pressed', night ? 'true' : 'false');
      toggle.setAttribute('aria-label', night
        ? 'Change wallpaper. Current wallpaper: night window.'
        : 'Change wallpaper. Current wallpaper: sunny poster.');
      toggle.title = night ? 'Wallpaper: night window · click for sunny poster' : 'Wallpaper: sunny poster · click for night window';
      var glyph = toggle.querySelector('[aria-hidden="true"]');
      if (glyph) glyph.textContent = night ? '✧' : '✦';
    }
    syncBeatLighting();
  }

  /* A skin swap is an attribute change only. This safety net restores the old
   * playhead and playback intent if anything ever forces the audio to reload. */
  function withPlaybackSafety(change) {
    var before = albumAudio ? { src: albumAudio.currentSrc || albumAudio.src, time: albumAudio.currentTime, paused: albumAudio.paused } : null;
    change();
    if (!before || !albumAudio) return;
    if ((albumAudio.currentSrc || albumAudio.src) !== before.src) return;
    if (before.paused || albumAudio.currentTime >= before.time - .25) return;
    var restored = false;
    function restore() {
      if (restored) return;
      restored = true;
      albumAudio.removeEventListener('loadedmetadata', restore);
      albumAudio.removeEventListener('canplay', restore);
      try { albumAudio.currentTime = before.time; } catch (_) {}
      if (!before.paused && albumAudio.paused) {
        var attempt = albumAudio.play();
        if (attempt && typeof attempt.catch === 'function') attempt.catch(function () {});
      }
    }
    albumAudio.addEventListener('loadedmetadata', restore);
    albumAudio.addEventListener('canplay', restore);
  }

  /* ---------- beat-synced night lighting: album player only --------------- */
  function beatSettings() {
    if (!albumAudio) return null;
    var src = (albumAudio.src || albumAudio.currentSrc || '').split('#')[0];
    if (src !== lastBeatSrc) {
      lastBeatSrc = src;
      lastBeatIndex = -1;
    }
    var tracks = Array.isArray(albumConfig.tracks) ? albumConfig.tracks : [];
    for (var i = 0; i < tracks.length; i += 1) {
      var track = tracks[i] || {};
      var full = '';
      try { full = new URL(track.src || '', window.location.href).href.split('#')[0]; } catch (_) { full = track.src || ''; }
      if (!full || full !== src) continue;
      var bpm = Number(track.bpm);
      var rawBeats = Array.isArray(track.flashBeats) ? track.flashBeats : [];
      var beats = [];
      for (var j = 0; j < rawBeats.length; j += 1) {
        var beat = Number(rawBeats[j]);
        if (Number.isInteger(beat) && beat >= 1 && beat <= 4 && beats.indexOf(beat) === -1) beats.push(beat);
      }
      if (Number.isInteger(bpm) && bpm >= 40 && bpm <= 240 && beats.length) {
        return { bpm: bpm, beats: beats.sort() };
      }
    }
    return null;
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
    body.classList.remove('dotful-beat-sync', 'dotful-beat-on');
    body.removeAttribute('data-dotful-beat');
    lastBeatIndex = -1;
  }

  function flashBeat(beat) {
    body.setAttribute('data-dotful-beat', String(beat));
    body.classList.add('dotful-beat-on');
    if (beatTimer) window.clearTimeout(beatTimer);
    beatTimer = window.setTimeout(function () {
      body.classList.remove('dotful-beat-on');
      body.removeAttribute('data-dotful-beat');
      beatTimer = null;
    }, 640);
  }

  function paintBeat() {
    if (document.hidden || body.getAttribute('data-dotful-time') !== 'night' || !albumAudio || albumAudio.paused || reducedMotionNow()) {
      stopBeatLighting();
      return;
    }
    var settings = beatSettings();
    if (!settings) {
      stopBeatLighting();
      return;
    }
    body.classList.add('dotful-beat-sync');
    var index = Math.floor(albumAudio.currentTime / (60 / settings.bpm));
    if (index !== lastBeatIndex) {
      lastBeatIndex = index;
      var beat = (index % 4) + 1;
      if (settings.beats.indexOf(beat) !== -1) flashBeat(beat);
    }
    beatRaf = window.requestAnimationFrame(paintBeat);
  }

  function syncBeatLighting() {
    if (document.hidden || body.getAttribute('data-dotful-time') !== 'night' || !albumAudio || albumAudio.paused || reducedMotionNow()) {
      stopBeatLighting();
      return;
    }
    if (!beatSettings()) {
      stopBeatLighting();
      return;
    }
    if (beatRaf === null) {
      lastBeatIndex = -1;
      beatRaf = window.requestAnimationFrame(paintBeat);
    }
  }

  function applyTimeWallpaper() {
    if (manualMode) return;
    var now = new Date();
    var hour = now.getHours();
    var night = hour < 8 || hour >= 20;
    withPlaybackSafety(function () { paintWallpaper(night ? 'night' : 'day', false); });
    if (timeTimer) window.clearTimeout(timeTimer);
    timeTimer = window.setTimeout(applyTimeWallpaper, Math.max(1000, nextBoundary(now).getTime() - Date.now() + 50));
  }

  function applyManualWallpaper() {
    if (timeTimer) window.clearTimeout(timeTimer);
    timeTimer = null;
    manualMode = body.getAttribute('data-dotful-time') === 'night' ? 'day' : 'night';
    withPlaybackSafety(function () { paintWallpaper(manualMode, true); });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopBeatLighting();
    else applyTimeWallpaper();
  });
  if (albumAudio) {
    albumAudio.addEventListener('play', syncBeatLighting);
    albumAudio.addEventListener('pause', stopBeatLighting);
    albumAudio.addEventListener('ended', stopBeatLighting);
    albumAudio.addEventListener('loadedmetadata', syncBeatLighting);
  }
  if (toggle) toggle.addEventListener('click', applyManualWallpaper);

  /* TEMP DEBUG ONLY — remove this whole block when wallpaper work is done.
     Two plain header buttons: one reveals the bare wallpaper, one retriggers
     the existing clipped lightning layer. Neither touches audio or content. */
  var debugHideButton = body.querySelector('[data-dotful-debug-hide]');
  var debugFlashButton = body.querySelector('[data-dotful-debug-flash]');
  var debugFlashTimer = null;
  if (debugHideButton) {
    debugHideButton.addEventListener('click', function () {
      var hidden = body.classList.toggle('dotful-debug-hide-foreground');
      debugHideButton.setAttribute('aria-pressed', hidden ? 'true' : 'false');
      debugHideButton.textContent = hidden ? 'Show foreground' : 'Hide foreground';
    });
  }
  if (debugFlashButton) {
    debugFlashButton.addEventListener('click', function () {
      body.classList.remove('dotful-debug-lightning');
      void body.offsetWidth;
      body.classList.add('dotful-debug-lightning');
      if (debugFlashTimer) window.clearTimeout(debugFlashTimer);
      debugFlashTimer = window.setTimeout(function () {
        body.classList.remove('dotful-debug-lightning');
        debugFlashTimer = null;
      }, 640);
    });
  }

  applyTimeWallpaper();

  /* ---------- 🍎 easter egg: Intertwined carrots.jpg price-sticker reveal -- */
  if (body.getAttribute('data-chrome-paint') !== 'dotful-block') return;

  var orb = body.querySelector('[data-header-sound].brand-mark') || body.querySelector('[data-header-sound]');
  if (!orb) return;

  var priceText = [
    '50¢ OFF',
    '2 FOR 1',
    'FREE JESSE TAG',
    'HOT DEAL',
    'ONE MORE BITE',
    'NO REFUNDS',
    'I LOVED AGAIN?',
    'FRESH!'
  ];

  // Coupon avalanche: peelable stickers land on the rail blocks themselves.
  // They are real buttons so a coupon can be peeled by click, tap or keyboard.
  // [Jesse + OpenCode, 2026-11-27]
  var couponText = ['FREE', 'NO REFUNDS', 'LOVED AGAIN', '50¢ OFF', 'HOT DEAL'];
  var couponSites = [
    { selector: '[data-component="quote"]', x: -12, y: -12, rotate: -8 },
    { selector: '[data-component="spotify-embed"]', x: -24, y: -14, rotate: 6 },
    { selector: '[data-component="divider"]', x: 14, y: -14, rotate: -4 },
    { selector: '[data-component="link-button"]', x: -20, y: -16, rotate: 5 },
    { selector: '.global-footer', x: -34, y: 2, rotate: -6 }
  ];

  function launch() {
    var old = body.querySelector('.dotful-egg');
    if (old) old.remove();

    var egg = document.createElement('div');
    egg.className = 'dotful-egg';

    var rain = document.createElement('div');
    rain.className = 'dotful-egg__rain';
    rain.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 18; i += 1) {
      var price = document.createElement('span');
      price.className = 'dotful-price';
      price.textContent = priceText[i % priceText.length];
      price.style.setProperty('--x', (3 + ((i * 5.6) % 94)).toFixed(1) + 'vw');
      price.style.setProperty('--r', (((i % 2) ? -1 : 1) * (8 + ((i * 3) % 30))) + 'deg');
      price.style.setProperty('--drift', (((i % 3) - 1) * 9) + 'vw');
      price.style.setProperty('--delay', (i * 0.08).toFixed(2) + 's');
      price.style.setProperty('--dur', (1.5 + ((i % 5) * 0.22)).toFixed(2) + 's');
      rain.appendChild(price);
    }

    var sign = document.createElement('div');
    sign.className = 'dotful-shelf-sign';
    sign.setAttribute('aria-hidden', 'true');

    var file = document.createElement('span');
    file.className = 'dotful-shelf-sign__file';
    file.textContent = 'Intertwined carrots.jpg';

    var oldLine = document.createElement('span');
    oldLine.className = 'dotful-shelf-sign__old';
    oldLine.textContent = "I'LL NEVER LOVE AGAIN";

    var newLine = document.createElement('span');
    newLine.className = 'dotful-shelf-sign__now';
    newLine.textContent = 'I LOVED AGAIN';

    var stamp = document.createElement('span');
    stamp.className = 'dotful-shelf-sign__stamp';
    stamp.textContent = 'COUPON REDEEMED';

    sign.appendChild(file);
    sign.appendChild(oldLine);
    sign.appendChild(newLine);
    sign.appendChild(stamp);

    couponSites.forEach(function (site, index) {
      var anchor = body.querySelector('.site-shell ' + site.selector);
      if (!anchor) return;
      var rect = anchor.getBoundingClientRect();
      var coupon = document.createElement('button');
      coupon.type = 'button';
      coupon.className = 'dotful-coupon';
      coupon.textContent = couponText[index % couponText.length];
      coupon.setAttribute('aria-label', 'Peel off ' + coupon.textContent + ' coupon');
      coupon.style.setProperty('--r', site.rotate + 'deg');
      coupon.style.setProperty('--coupon-delay', (0.1 + (index * 0.07)).toFixed(2) + 's');
      coupon.style.left = Math.max(8, Math.min(window.innerWidth - 116, rect.left + site.x)) + 'px';
      coupon.style.top = Math.max(8, Math.min(window.innerHeight - 48, rect.top + site.y)) + 'px';
      coupon.addEventListener('click', function () {
        if (coupon.classList.contains('is-peeled')) return;
        coupon.classList.add('is-peeled');
        coupon.setAttribute('aria-hidden', 'true');
      });
      egg.appendChild(coupon);
    });

    egg.appendChild(rain);
    egg.appendChild(sign);
    body.appendChild(egg);

    function leave() {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        egg.remove();
        return;
      }
      egg.classList.add('is-leaving');
    }

    sign.addEventListener('animationend', function (event) {
      if (event.target !== sign) return;
      if (event.animationName !== 'dotful-sign-drop' && event.animationName !== 'dotful-sign-reduced') return;
      leave();
    });
    egg.addEventListener('animationend', function (event) {
      if (event.target === egg && event.animationName === 'dotful-egg-out') egg.remove();
    });
  }

  orb.addEventListener('click', launch);
  orb.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
    event.preventDefault();
    launch();
  });
})();
