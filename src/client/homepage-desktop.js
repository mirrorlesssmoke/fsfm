'use strict';

/* ==========================================

   THEME ENGINE (palettes live in <head>)

========================================== */

(function() {
// HOME THEME ENGINE: configured wallpaper assets are warmed before the page is revealed.
var wallFront = document.getElementById('wallA');
var wallBack = document.getElementById('wallB');
var currentTheme = Number.isInteger(window.__themeIdx) ? window.__themeIdx : 0;
var defaultTheme = currentTheme;
var themeImages = [];
var applyToken = 0;
var cycleTimer = null;
var runtimeConfig = {};
try { runtimeConfig = JSON.parse((document.getElementById('fsfmHomeRuntimeConfig') || {}).textContent || '{}'); } catch (e) { runtimeConfig = {}; }
window.__FSFM_HOME_RUNTIME__ = runtimeConfig;

// Theme data normally comes from the theme-engine part in <head>. When that
// part is switched off in content, fall back to an empty set so the rest of
// the desktop still starts cleanly. [OpenCode, 2026-11-22]
var themes = Array.isArray(window.VISTA_THEMES) ? window.VISTA_THEMES : [];
var setPalette = typeof window.paintPalette === 'function' ? window.paintPalette : function() {};

function preloadAllThemes() {
  return Promise.all(themes.map(function(theme, index) {
    return new Promise(function(resolve) {
      var image = new Image();
      var settled = false;
      var failSafe = window.setTimeout(function() { finish(false); }, 12000);
      function finish(ok) {
        if (settled) return;
        settled = true;
        window.clearTimeout(failSafe);
        themeImages[index] = { image: ok ? image : null, ready: ok };
        resolve({ ok: ok, index: index });
      }
      image.onload = function() { finish(true); };
      image.onerror = function() { finish(false); };
      if (theme.background || !theme.img) finish(true); else image.src = theme.img;
    });
  }));
}

function applyTheme(index) {
  if (!themes.length) return;
  var token = ++applyToken;
  currentTheme = (index + themes.length) % themes.length;
  var theme = themes[currentTheme];
  setPalette(theme);

  var url = theme.background || (theme.img ? "url('" + theme.img + "')" : 'none');
  var incoming = wallBack;
  var outgoing = wallFront;
  if (incoming && outgoing) {
    incoming.style.backgroundSize = (runtimeConfig.wallpaper && runtimeConfig.wallpaper.fit === 'contain') ? 'contain' : 'cover';
    incoming.style.backgroundRepeat = 'no-repeat';
    incoming.style.backgroundPosition = (runtimeConfig.wallpaper && runtimeConfig.wallpaper.position) || 'center';
    incoming.style.backgroundImage = url;
    requestAnimationFrame(function() { incoming.classList.add('show'); });
    window.setTimeout(function() { if (token === applyToken) outgoing.classList.remove('show'); }, 950);
    wallFront = incoming;
    wallBack = outgoing;
  }

  var hero = document.getElementById('heroSection');
  if (hero) hero.style.backgroundImage = url;

  document.querySelectorAll('.star-icon').forEach(function(button) {
    button.setAttribute('aria-label', 'Change wallpaper. Current theme: ' + theme.name + '. Activate for the next theme.');
    button.title = 'Wallpaper: ' + theme.name + ' · click to change';
  });
}

function cycleTheme() {
  if (!themes.length) return;
  var settings = runtimeConfig.wallpaper || {}; var cycle = settings.cycle || {};
  if (cycle.mode === 'random' && themes.length > 1) { var choices = themes.map(function(_,i){return i;}).filter(function(i){return i !== currentTheme;}); applyTheme(choices[Math.floor(Math.random()*choices.length)]); }
  else applyTheme(currentTheme + 1);
}

// A visitor-chosen wallpaper is sticky: the first star press ends auto-cycling.
function stopAutomaticCycle() {
  if (cycleTimer !== null) {
    window.clearInterval(cycleTimer);
    cycleTimer = null;
  }
  document.documentElement.dataset.wallpaperChoiceMade = 'true';
}
window.__fsfmStopWallpaperCycle = stopAutomaticCycle;

// Marquee copy is rendered into the static HTML for crawlability. This script
// only enhances the server-rendered wallpaper stars with their click behaviour.
var marqueeTrack = document.getElementById('marqueeTrack');
function renderMarquee(messages) {
  if (!marqueeTrack) return;
  var items = Array.isArray(messages) ? messages.map(function(x){return String(x || '').trim();}).filter(Boolean) : [];
  if (marqueeTrack.parentElement) marqueeTrack.parentElement.hidden = !items.length;
  marqueeTrack.querySelectorAll('.star-icon').forEach(function(star) {
    star.setAttribute('aria-label', 'Change wallpaper theme');
    if (!runtimeConfig.wallpaper || !runtimeConfig.wallpaper.cycle || runtimeConfig.wallpaper.cycle.manualControl !== false) {
      star.addEventListener('click', function(){ stopAutomaticCycle(); cycleTheme(); });
    } else {
      star.disabled = true;
      star.setAttribute('aria-hidden', 'true');
    }
  });
}
window.__fsfmRenderMarquee = renderMarquee;
renderMarquee(runtimeConfig.marqueeMessages || []);

// Hovering the marquee for 5 seconds pins it scrolling indefinitely. A stop
// control (and Escape) turns it off. [Jesse + OpenCode, 2026-12-13]
(function () {
  var marquee = document.getElementById('home-marquee');
  if (!marquee) return;
  var stopBtn = marquee.querySelector('[data-marquee-stop]');
  var timer = 0;
  var pinned = false;
  var stopped = false;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setStopVisible(show) {
    if (!stopBtn) return;
    stopBtn.hidden = !show;
    if (show) stopBtn.removeAttribute('hidden');
  }

  function pin() {
    if (reduced || stopped || pinned) return;
    pinned = true;
    marquee.classList.add('is-marquee-pinned');
    marquee.classList.remove('is-marquee-stopped');
    setStopVisible(true);
  }

  function unpin() {
    window.clearTimeout(timer);
    timer = 0;
    pinned = false;
    stopped = true; // prevents the 5-second auto-pin from re-arming this session
    marquee.classList.remove('is-marquee-pinned');
    marquee.classList.remove('is-marquee-stopped');
    setStopVisible(false);
  }

  function resetMarquee() {
    window.clearTimeout(timer);
    timer = 0;
    pinned = false;
    stopped = false;
    marquee.classList.remove('is-marquee-pinned', 'is-marquee-stopped');
    setStopVisible(false);
  }

  marquee.addEventListener('pointerenter', function () {
    if (reduced || stopped || pinned) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(pin, 5000);
  });
  marquee.addEventListener('pointerleave', function () {
    if (pinned) return;
    window.clearTimeout(timer);
    timer = 0;
  });
  if (stopBtn) stopBtn.addEventListener('click', function (e) { e.preventDefault(); unpin(); });
  marquee.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { unpin(); e.stopPropagation(); }
  });
  window.addEventListener('fsfm:reset-gadgets', resetMarquee);
})();
var cycleSettings = runtimeConfig.wallpaper && runtimeConfig.wallpaper.cycle || {};
function automaticCycleAllowed() {
  return cycleSettings.enabled && themes.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function startAutomaticCycle() {
  if (cycleTimer !== null || !automaticCycleAllowed()) return;
  var cycleSeconds = Math.max(5, Math.min(3600, Number(cycleSettings.intervalSeconds) || 30));
  cycleTimer = window.setInterval(function(){ if (!document.hidden && cycleTimer !== null) cycleTheme(); }, cycleSeconds * 1000);
}
if (automaticCycleAllowed()) startAutomaticCycle();

// The desktop reset also returns the wallpaper to its configured default and
// resumes auto-cycling, so "reset" really means a fresh visit. [Jesse + OpenCode, 2026-12-13]
window.addEventListener('fsfm:reset-gadgets', function() {
  try { sessionStorage.removeItem('fsfm_home_theme'); } catch (e) {}
  if (document.documentElement.dataset.wallpaperChoiceMade) delete document.documentElement.dataset.wallpaperChoiceMade;
  applyTheme(defaultTheme);
  startAutomaticCycle();
});

// The boot splash part is retired in content. Apply the theme as soon as the
// configured wallpapers settle so the desktop is never held behind a screen.
preloadAllThemes().then(function() { applyTheme(currentTheme); });

// Ambient Glass Refraction Canvas

try {

var canvas = document.getElementById('bgCanvas');

if (canvas && runtimeConfig.effects?.backgroundEffects !== false && (runtimeConfig.effects?.respectReducedMotion === false || !window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {

var ctx = canvas.getContext('2d');

var W, H, bgDpr = 1, bubbles = [];
function resizeBg() {
  bgDpr = Math.min(window.devicePixelRatio || 1, 1.35);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * bgDpr); canvas.height = Math.round(H * bgDpr);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  ctx.setTransform(bgDpr, 0, 0, bgDpr, 0, 0);
  bubbles.forEach(function(bubble) { bubble.sprite = createBubbleSprite(bubble); });
}
resizeBg();
window.addEventListener('resize', resizeBg);
var bubbleFrequencyLevel = 0;
var ambientFrame = 0, lastAmbientFrame = 0;
// Ambient bubbles are decoration, not content. Pause them while the page is
// actually moving so trackpad scroll stays smooth, then resume a beat later.
// [Jesse + OpenCode, 2026-12-13]
var lastScrollAt = 0, scrollResumeTimer = 0;
window.addEventListener('scroll', function() {
  lastScrollAt = Date.now();
  if (scrollResumeTimer) window.clearTimeout(scrollResumeTimer);
  scrollResumeTimer = window.setTimeout(function() {
    scrollResumeTimer = 0;
    startAmbientAnimation();
  }, 140);
}, { passive: true });
function createBubbleSprite(bubble) {
  var sprite = document.createElement('canvas');
  var size = Math.ceil((bubble.r * 2 + 4) * bgDpr);
  sprite.width = size; sprite.height = size;
  var sc = sprite.getContext('2d'), radius = bubble.r * bgDpr, center = size / 2;
  sc.beginPath(); sc.arc(center, center, radius, 0, Math.PI * 2);
  sc.strokeStyle = 'rgba(255,255,255,' + (bubble.opacity * 0.7) + ')'; sc.lineWidth = 1.4 * bgDpr; sc.stroke();
  var gradient = sc.createRadialGradient(center-radius*.3,center-radius*.3,bgDpr,center,center,radius);
  gradient.addColorStop(0,'rgba(255,255,255,'+(bubble.opacity*.8)+')');
  gradient.addColorStop(.5,'rgba(255,255,255,'+(bubble.opacity*.2)+')'); gradient.addColorStop(1,'transparent');
  sc.fillStyle=gradient; sc.fill(); return sprite;
}
function makeBubble() {
  var baseSpeed = Math.random() * 0.7 + 0.3;
  var bubble = {x:Math.random()*window.innerWidth,y:Math.random()*window.innerHeight,r:Math.random()*14+4,baseSpeed:baseSpeed,speed:baseSpeed*(bubbleFrequencyLevel/50),opacity:Math.random()*.5+.3};
  bubble.sprite=createBubbleSprite(bubble); return bubble;
}
function setBubbleFrequency(level) {
  bubbleFrequencyLevel = Math.max(0, Math.min(100, Number(level) || 0));
  var target = bubbleFrequencyLevel <= 0 ? 0 : Math.round(bubbleFrequencyLevel * 0.9);
  while (bubbles.length < target) bubbles.push(makeBubble());
  if (bubbles.length > target) bubbles.length = target;
  var multiplier = bubbleFrequencyLevel / 50;
  bubbles.forEach(function(bubble) { bubble.speed = bubble.baseSpeed * multiplier; });
  if (bubbleFrequencyLevel <= 0) stopAmbientAnimation();
  else startAmbientAnimation();
}
window.__fsfmSetBubbleFrequency = setBubbleFrequency;
var configuredBubbleLevel = Number(runtimeConfig.bubbleDefault);
setBubbleFrequency(Number.isFinite(configuredBubbleLevel) ? Math.max(0, Math.min(100, configuredBubbleLevel)) : 0);

function drawAeroScene(timestamp) {
  if (document.hidden) { ambientFrame = 0; lastAmbientFrame = 0; return; }
  if (Date.now() - lastScrollAt < 140) { ambientFrame = 0; return; }
  if (timestamp-lastAmbientFrame < 1000/30) { ambientFrame=requestAnimationFrame(drawAeroScene); return; }
  var frameScale=lastAmbientFrame?Math.min(50,timestamp-lastAmbientFrame)/(1000/60):1;
  lastAmbientFrame=timestamp; ctx.clearRect(0,0,W,H);
  bubbles.forEach(function(bub) {
    bub.y-=bub.speed*frameScale;
    if(bub.y < -bub.r*2){bub.y=H+bub.r*2;bub.x=Math.random()*W;}
    if(bub.sprite)ctx.drawImage(bub.sprite,bub.x-bub.r-2,bub.y-bub.r-2,bub.r*2+4,bub.r*2+4);
  });
  ambientFrame=requestAnimationFrame(drawAeroScene);
}

function startAmbientAnimation() {
  if (bubbleFrequencyLevel > 0 && !document.hidden && !ambientFrame) ambientFrame = requestAnimationFrame(drawAeroScene);
}
function stopAmbientAnimation() {
  if (ambientFrame) { cancelAnimationFrame(ambientFrame); ambientFrame = 0; }
  lastAmbientFrame = 0;
}
document.addEventListener('visibilitychange', function() {
  if (document.hidden) stopAmbientAnimation(); else startAmbientAnimation();
});
startAmbientAnimation();

}

} catch (err) {}

// Intersection Observer Reveal

try {

var revealEls = document.querySelectorAll('.reveal');

if ('IntersectionObserver' in window) {

var io = new IntersectionObserver(function(entries) {

entries.forEach(function(entry) { if (entry.isIntersecting) { entry.target.classList.add('in-view'); io.unobserve(entry.target); } });

}, { threshold: 0.1 });

revealEls.forEach(function(el) { io.observe(el); });

} else {

revealEls.forEach(function(el) { el.classList.add('in-view'); });

}

} catch (err) {}

})();
