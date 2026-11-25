(() => {
  'use strict';
  document.documentElement.classList.add('js-ready');
  document.querySelectorAll('img').forEach((image) => {
    image.addEventListener('error', () => {
      image.classList.add('media-missing');
      image.closest('.media-frame')?.classList.add('is-missing');
      image.alt = image.alt || 'Image unavailable';
    }, { once: true });
  });
  document.querySelectorAll('a[href^="http"]:not([target])').forEach((link) => {
    if (link.hostname !== location.hostname) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  });

  // Reveal the styled scrollbar only while the pointer is near the right edge.
  const root = document.documentElement;
  const showScrollbars = (show) => root.classList.toggle('scrollbar-visible', !!show);
  document.addEventListener('pointermove', (event) => {
    showScrollbars(event.clientX >= window.innerWidth - 64);
  }, { passive: true });
  document.addEventListener('pointerleave', () => showScrollbars(false));
})();
