/* Click-to-load facades.
 *
 * Third-party widgets (Spotify, Discord, Bandsintown) are static cards in the
 * server HTML. Nothing is requested from their domains until the visitor presses
 * the card's button, so an idle page has no cross-origin timers or polling.
 * [Jesse + OpenCode, 2026-12-10]
 */
(function () {
  'use strict';

  var BANDSINTOWN_SRC = 'https://widgetv3.bandsintown.com/main.min.js';
  var bandsintownRequested = false;
  var HOVER_LOAD_DELAY = 160;
  var HOVER_FREEZE_DELAY = 520;
  var hoverCapable = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  var hoverState = new WeakMap();

  function loadBandsintown() {
    if (bandsintownRequested) return;
    bandsintownRequested = true;
    var script = document.createElement('script');
    script.src = BANDSINTOWN_SRC;
    script.async = true;
    script.charset = 'utf-8';
    document.head.appendChild(script);
  }

  function createFrame(facade) {
    var frame = document.createElement('iframe');
    frame.src = facade.getAttribute('data-embed-src') || '';
    frame.title = facade.getAttribute('data-embed-title') || 'Embedded media';
    var height = Number(facade.getAttribute('data-embed-height'));
    if (height) frame.height = String(height);
    frame.loading = 'lazy';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    var sandbox = facade.getAttribute('data-embed-sandbox');
    if (sandbox) frame.setAttribute('sandbox', sandbox);
    var radius = facade.getAttribute('data-embed-radius');
    if (radius) frame.style.borderRadius = radius;
    frame.setAttribute('allowfullscreen', '');
    frame.setAttribute('allow', 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture');
    return frame;
  }

  function resetBandsintownWidget(container) {
    var original = container.getAttribute('data-bandsintown-original');
    if (!original) return;
    clearHoverTimers(container);
    // Restore the frozen postcard and drop the injected widget DOM. Removing the
    // script lets the next click re-run Bandsintown's scanner against the
    // restored initializer instead of leaving an empty panel.
    container.innerHTML = original;
    container.removeAttribute('data-bandsintown-loaded');
    container.removeAttribute('data-bandsintown-original');
    container.removeAttribute('data-bandsintown-trigger');
    container.removeAttribute('data-bandsintown-bound');
    var script = document.querySelector('script[src="' + BANDSINTOWN_SRC + '"]');
    if (script) script.remove();
    bandsintownRequested = false;
    var facade = container.querySelector('[data-embed-facade]');
    if (facade) bindFacade(facade);
  }

  var boundFacades = new WeakSet();

  function clearHoverTimers(element) {
    var state = hoverState.get(element);
    if (!state) return;
    window.clearTimeout(state.loadTimer);
    window.clearTimeout(state.freezeTimer);
    hoverState.delete(element);
  }

  function restoreFrame(frame) {
    var template = document.createElement('template');
    template.innerHTML = frame.getAttribute('data-embed-facade-html') || '';
    var facade = template.content.firstElementChild;
    if (facade) {
      frame.replaceWith(facade);
      bindFacade(facade);
    } else {
      frame.remove();
    }
  }

  function freezeHoverFrame(frame) {
    if (!frame.isConnected || frame.getAttribute('data-embed-trigger') !== 'hover') return;
    // A click inside the provider frame focuses it. Keep it alive then, so a
    // playing track is not killed the moment the pointer leaves the window.
    if (document.activeElement === frame) return;
    clearHoverTimers(frame);
    restoreFrame(frame);
  }

  function bindFrame(frame) {
    frame.addEventListener('pointerenter', function () {
      var state = hoverState.get(frame);
      if (state) window.clearTimeout(state.freezeTimer);
    });
    frame.addEventListener('pointerleave', function () {
      if (frame.getAttribute('data-embed-trigger') !== 'hover') return;
      var state = hoverState.get(frame) || {};
      window.clearTimeout(state.freezeTimer);
      state.freezeTimer = window.setTimeout(function () { freezeHoverFrame(frame); }, HOVER_FREEZE_DELAY);
      hoverState.set(frame, state);
    });
  }

  function freezeBandsintown(container) {
    if (!container || !container.isConnected) return;
    if (container.getAttribute('data-bandsintown-trigger') !== 'hover') return;
    if (container.contains(document.activeElement)) return;
    clearHoverTimers(container);
    resetBandsintownWidget(container);
  }

  function bindBandsintown(container) {
    if (!container || container.getAttribute('data-bandsintown-bound') === 'true') return;
    container.setAttribute('data-bandsintown-bound', 'true');
    container.addEventListener('pointerenter', function () {
      var state = hoverState.get(container);
      if (state) window.clearTimeout(state.freezeTimer);
    });
    container.addEventListener('pointerleave', function () {
      if (container.getAttribute('data-bandsintown-trigger') !== 'hover') return;
      var state = hoverState.get(container) || {};
      window.clearTimeout(state.freezeTimer);
      state.freezeTimer = window.setTimeout(function () { freezeBandsintown(container); }, HOVER_FREEZE_DELAY);
      hoverState.set(container, state);
    });
  }

  function bindFacade(facade) {
    if (!facade || boundFacades.has(facade)) return;
    boundFacades.add(facade);
    facade.addEventListener('pointerenter', function () {
      // Hover is a trial for Bandsintown too: it loads on hover like other
      // embeds, then freezes back to the poster when the pointer leaves.
      // [Jesse + OpenCode, 2026-12-13]
      if (!hoverCapable) return;
      var state = hoverState.get(facade) || {};
      window.clearTimeout(state.loadTimer);
      window.clearTimeout(state.freezeTimer);
      state.loadTimer = window.setTimeout(function () { loadFacade(facade, 'hover'); }, HOVER_LOAD_DELAY);
      hoverState.set(facade, state);
    });
    facade.addEventListener('pointerleave', function () {
      var state = hoverState.get(facade);
      if (state) window.clearTimeout(state.loadTimer);
    });
  }

  function loadFacade(facade, trigger) {
    if (!facade || facade.getAttribute('data-embed-loaded') === 'true') return;
    clearHoverTimers(facade);
    var kind = facade.getAttribute('data-embed-kind');
    if (kind === 'bandsintown') {
      var container = facade.closest('.bandsintown-widget');
      if (container && !container.getAttribute('data-bandsintown-original')) {
        container.setAttribute('data-bandsintown-original', container.innerHTML);
      }
      facade.setAttribute('data-embed-loaded', 'true');
      facade.remove();
      if (container) {
        container.setAttribute('data-bandsintown-loaded', 'true');
        container.setAttribute('data-bandsintown-trigger', trigger || 'click');
        var initializer = container.querySelector('.bit-widget-initializer');
        if (initializer) initializer.hidden = false;
        bindBandsintown(container);
      }
      loadBandsintown();
      return;
    }
    // Capture the untouched frozen card before marking it loaded, so reset can
    // restore a facade that is still clickable.
    var facadeHtml = facade.outerHTML;
    facade.setAttribute('data-embed-loaded', 'true');
    var frame = createFrame(facade);
    frame.setAttribute('data-embed-live', 'true');
    frame.setAttribute('data-embed-trigger', trigger || 'click');
    frame.setAttribute('data-embed-facade-html', facadeHtml);
    facade.replaceWith(frame);
    bindFrame(frame);
  }

  function resetAllEmbeds() {
    document.querySelectorAll('iframe[data-embed-live]').forEach(function (frame) {
      clearHoverTimers(frame);
      restoreFrame(frame);
    });
    document.querySelectorAll('.bandsintown-widget[data-bandsintown-loaded="true"]').forEach(resetBandsintownWidget);
  }

  document.querySelectorAll('[data-embed-facade]').forEach(bindFacade);

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-embed-load]');
    if (!button) return;
    event.preventDefault();
    loadFacade(button.closest('[data-embed-facade]'), 'click');
  });

  window.addEventListener('fsfm:reset-gadgets', resetAllEmbeds);
})();
