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
    frame.setAttribute('allowfullscreen', '');
    frame.setAttribute('allow', 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture');
    var radius = facade.getAttribute('data-embed-radius');
    if (radius) frame.style.borderRadius = radius;
    var sandbox = facade.getAttribute('data-embed-sandbox');
    if (sandbox) frame.setAttribute('sandbox', sandbox);
    return frame;
  }

  function openFacade(facade) {
    if (facade.dataset.embedLoaded === 'true') return;
    facade.dataset.embedLoaded = 'true';
    if (facade.getAttribute('data-embed-kind') === 'bandsintown') {
      var widget = facade.parentNode && facade.parentNode.querySelector('.bit-widget-initializer');
      if (widget) widget.hidden = false;
      facade.parentNode.removeChild(facade);
      loadBandsintown();
      return;
    }
    facade.parentNode.replaceChild(createFrame(facade), facade);
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-embed-load]');
    if (!button) return;
    var facade = button.closest('[data-embed-facade]');
    if (!facade) return;
    event.preventDefault();
    openFacade(facade);
  });
})();
