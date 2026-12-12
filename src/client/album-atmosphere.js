'use strict';
(function() {

// Golden Glitter Sky, split across two canvases: the sky, bloom and grain are
// painted once into a static backdrop, while the stars sit on their own layer
// so CSS can breathe their opacity without repainting a single pixel.
// [Jesse + OpenCode, 2026-11-25]
try {
  var canvas = document.getElementById('nebulaCanvas');
  var ctx = canvas && canvas.getContext('2d');
  var starCanvas = document.getElementById('starCanvas');
  var starCtx = starCanvas && starCanvas.getContext('2d');
  if (canvas && ctx) {
    var mode = canvas.getAttribute('data-atmosphere-mode') || 'full';
    var lite = mode === 'lite';
    var seed = 20261125;
    var STAR_SEED = 71934217;
    var GOLD = ['#ffffff', '#fef5de', '#fff3cf', '#ffe6b8', '#ffd9a0', '#bd8b4e'];
    var CLUSTERS = [
      [0.22, 0.26, 0.18],
      [0.72, 0.34, 0.15],
      [0.48, 0.60, 0.20],
      [0.84, 0.76, 0.13],
      [0.14, 0.82, 0.12]
    ];

    function random(min, max) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return min + (seed / 4294967296) * (max - min);
    }

    // Four brightness tiers: faint dust, soft mid-tones, bright glitter, and
    // rare near-white hero stars. Big stars always stay in the upper tiers.
    function starAlpha(big) {
      var roll = random(0, 1);
      if (big) return roll < 0.72 ? random(0.76, 0.92) : random(0.93, 1);
      if (roll < 0.18) return random(0.08, 0.20);
      if (roll < 0.72) return random(0.22, 0.52);
      if (roll < 0.95) return random(0.56, 0.86);
      return random(0.90, 1);
    }

    // A faint deterministic speckle folded in from the old fixed grain layer.
    // Painting it into the static sky keeps the texture without re-blending a
    // full-viewport layer on every scroll. [Jesse + OpenCode, 2026-12-11]
    function paintGrain(g, width, height) {
      var tile = 96;
      var noise = g.createImageData(tile, tile);
      var data = noise.data;
      for (var n = 0; n < data.length; n += 4) {
        var tone = 96 + Math.floor(random(0, 64));
        data[n] = tone;
        data[n + 1] = tone;
        data[n + 2] = tone;
        data[n + 3] = 255;
      }
      var off = document.createElement('canvas');
      off.width = tile;
      off.height = tile;
      var offCtx = off.getContext('2d');
      if (!offCtx) return;
      offCtx.putImageData(noise, 0, 0);
      var pattern = g.createPattern(off, 'repeat');
      if (!pattern) return;
      g.save();
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = 0.055;
      g.fillStyle = pattern;
      g.fillRect(0, 0, width, height);
      g.restore();
    }

    // Backdrop only: sky gradient, warm bloom, dark pockets and grain.
    function paintSky(g, width, height) {
      var reach = Math.max(width, height);
      var sky = g.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#020104');
      sky.addColorStop(0.42, '#0b060a');
      sky.addColorStop(1, '#030104');
      g.fillStyle = sky;
      g.fillRect(0, 0, width, height);

      g.save();
      g.globalCompositeOperation = 'screen';
      var glows = [
        [0.48, 0.46, 0.56, 'rgba(255,236,194,0.26)'],
        [0.22, 0.24, 0.38, 'rgba(189,139,78,0.20)'],
        [0.78, 0.68, 0.42, 'rgba(255,220,165,0.18)'],
        [0.52, 0.90, 0.28, 'rgba(255,214,130,0.10)']
      ];
      for (var i = 0; i < glows.length; i += 1) {
        var glow = glows[i];
        var gx = glow[0] * width;
        var gy = glow[1] * height;
        var gr = glow[2] * reach;
        var wash = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
        wash.addColorStop(0, glow[3]);
        wash.addColorStop(1, 'rgba(189,139,78,0)');
        g.fillStyle = wash;
        g.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      }
      g.restore();

      // Carve dark pockets through the bloom so the glitter has real contrast.
      var voids = [
        [0.08, 0.74, 0.30, 'rgba(2,1,4,0.88)'],
        [0.92, 0.18, 0.26, 'rgba(2,1,4,0.82)'],
        [0.36, 0.10, 0.24, 'rgba(2,1,4,0.66)'],
        [0.62, 0.96, 0.22, 'rgba(2,1,4,0.70)']
      ];
      for (var v = 0; v < voids.length; v += 1) {
        var voidSpot = voids[v];
        var vx = voidSpot[0] * width;
        var vy = voidSpot[1] * height;
        var vr = voidSpot[2] * reach;
        var dark = g.createRadialGradient(vx, vy, 0, vx, vy, vr);
        dark.addColorStop(0, voidSpot[3]);
        dark.addColorStop(1, 'rgba(2,1,4,0)');
        g.fillStyle = dark;
        g.fillRect(vx - vr, vy - vr, vr * 2, vr * 2);
      }

      paintGrain(g, width, height);
    }

    // Stars only. The canvas is transparent, so the CSS opacity animation on
    // this layer fades every star together without touching the sky beneath.
    function paintStars(g, width, height) {
      var reach = Math.max(width, height);
      seed = STAR_SEED;
      var count = lite ? 420 : 900;
      for (var s = 0; s < count; s += 1) {
        var clustered = random(0, 1) < 0.46;
        var sx;
        var sy;
        if (clustered) {
          var cluster = CLUSTERS[s % CLUSTERS.length];
          var angle = random(0, Math.PI * 2);
          var distance = Math.pow(random(0, 1), 0.55) * cluster[2] * reach;
          sx = cluster[0] * width + Math.cos(angle) * distance;
          sy = cluster[1] * height + Math.sin(angle) * distance;
        } else {
          sx = random(0, width);
          sy = random(0, height);
        }

        var big = random(0, 1) > (clustered ? 0.90 : 0.96);
        var radius = big ? random(1.3, 2.8) : random(0.4, 1.25);
        var tint = GOLD[s % GOLD.length];

        if (big) {
          var haloRadius = radius * random(8, 16);
          var halo = g.createRadialGradient(sx, sy, 0, sx, sy, haloRadius);
          halo.addColorStop(0, 'rgba(255,236,194,0.42)');
          halo.addColorStop(1, 'rgba(255,220,165,0)');
          g.save();
          g.globalCompositeOperation = 'screen';
          g.fillStyle = halo;
          g.fillRect(sx - haloRadius, sy - haloRadius, haloRadius * 2, haloRadius * 2);
          g.restore();
        }

        g.globalAlpha = starAlpha(big);
        g.fillStyle = tint;
        g.beginPath();
        g.arc(sx, sy, radius, 0, Math.PI * 2);
        g.fill();

        if (big) {
          g.globalAlpha *= 0.5;
          g.strokeStyle = tint;
          g.lineWidth = 0.8;
          g.beginPath();
          g.moveTo(sx - radius * 4, sy);
          g.lineTo(sx + radius * 4, sy);
          g.moveTo(sx, sy - radius * 4);
          g.lineTo(sx, sy + radius * 4);
          g.stroke();
        }
      }
      g.globalAlpha = 1;
    }

    function paint() {
      var width = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
      var height = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
      var dpr = Math.min(window.devicePixelRatio || 1, lite ? 0.75 : 1);
      seed = 20261125;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintSky(ctx, width, height);
      if (starCanvas && starCtx) {
        starCanvas.width = Math.round(width * dpr);
        starCanvas.height = Math.round(height * dpr);
        starCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        starCtx.clearRect(0, 0, width, height);
        paintStars(starCtx, width, height);
      }
    }

    paint();
    window.addEventListener('resize', paint, { passive: true });
  }
} catch (err) {}

// Reveal content as it enters view; keep it visible when reduced motion is requested.
try {
  var revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var io = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (entry.isIntersecting) { entry.target.classList.add('in-view'); io.unobserve(entry.target); }
      });
    }, { threshold: 0.1 });
    revealEls.forEach(function(el) { io.observe(el); });
  } else {
    revealEls.forEach(function(el) { el.classList.add('in-view'); });
  }
} catch (err) {}

// Early Bird easter egg: the header sparkle paints a single dawn wash over
// the sky. It is event-driven, removed on animationend, and skipped entirely
// when reduced motion is requested. [Jesse + OpenCode, 2026-11-26]
try {
  if (document.body.getAttribute('data-page-slug') === 'the-early-bird') {
    var mark = document.querySelector('.brand-mark');
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mark && !(reduced && reduced.matches)) {
      mark.removeAttribute('aria-hidden');
      mark.setAttribute('role', 'button');
      mark.setAttribute('tabindex', '0');
      mark.setAttribute('aria-label', 'Reveal the early bird dawn');
      function flashDawn(event) {
        if (event) { event.preventDefault(); event.stopPropagation(); }
        var previous = document.querySelector('.dawn-flash');
        if (previous && previous.parentNode) previous.parentNode.removeChild(previous);
        var wash = document.createElement('div');
        wash.className = 'dawn-flash';
        wash.setAttribute('aria-hidden', 'true');
        document.body.appendChild(wash);
        wash.addEventListener('animationend', function() {
          if (wash.parentNode) wash.parentNode.removeChild(wash);
        });
      }
      mark.addEventListener('click', flashDawn);
      mark.addEventListener('keydown', function(event) {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') flashDawn(event);
      });
    }
  }
} catch (err) {}

// The sky is painted once and stays static. No scroll listener, timer, or
// ambient animation loop is attached. [Jesse + OpenCode, 2026-11-25]
})();
