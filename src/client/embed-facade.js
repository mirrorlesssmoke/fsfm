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
    // Restore the frozen postcard and drop the injected widget DOM. Removing the
    // script lets the next click re-run Bandsintown's scanner against the
    // restored initializer instead of leaving an empty panel.
    container.innerHTML = original;
    container.removeAttribute('data-bandsintown-loaded');
    container.removeAttribute('data-bandsintown-original');
    var script = document.querySelector('script[src="' + BANDSINTOWN_SRC + '"]');
    if (script) script.remove();
    bandsintownRequested = false;
  }

  function loadFacade(facade) {
    if (!facade || facade.getAttribute('data-embed-loaded') === 'true') return;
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
        var initializer = container.querySelector('.bit-widget-initializer');
        if (initializer) initializer.hidden = false;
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
    frame.setAttribute('data-embed-facade-html', facadeHtml);
    facade.replaceWith(frame);
  }

  function resetAllEmbeds() {
    document.querySelectorAll('iframe[data-embed-live][data-embed-facade-html]').forEach(function (frame) {
      var template = document.createElement('template');
      template.innerHTML = frame.getAttribute('data-embed-facade-html') || '';
      var facade = template.content.firstElementChild;
      if (facade) frame.replaceWith(facade);
      else frame.remove();
    });
    document.querySelectorAll('.bandsintown-widget[data-bandsintown-loaded="true"]').forEach(resetBandsintownWidget);
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-embed-load]');
    if (!button) return;
    event.preventDefault();
    loadFacade(button.closest('[data-embed-facade]'));
  });

  window.addEventListener('fsfm:reset-gadgets', resetAllEmbeds);
})();
