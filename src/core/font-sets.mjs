/** Page-level typography presets.
 *
 *  A font set is content, not a theme file: pages choose one ID and the shared
 *  stylesheet swaps the heading, subheading, body, quote and utility families.
 *  The `Vista` set preserves the current FSFM look; Early Bird and Tkt are
 *  named after the albums Jesse associates with those fonts.
 *
 *  [Jesse + OpenCode, 2026-11-26]
 */

export const DEFAULT_FONT_SET = 'vista';

export const FONT_SETS = Object.freeze({
  vista: Object.freeze({
    id: 'vista',
    label: 'Vista',
    description: 'The current homepage look: Segoe UI text with Roboto Mono for small labels.',
    glyph: 'V',
    heading: '"Segoe UI", Tahoma, Arial, sans-serif',
    subheading: '"Segoe UI", Tahoma, Arial, sans-serif',
    body: '"Segoe UI", Tahoma, Arial, sans-serif',
    quote: 'Georgia, "Times New Roman", serif',
    utility: '"Roboto Mono", Consolas, monospace'
  }),
  'early-bird': Object.freeze({
    id: 'early-bird',
    label: 'Early Bird',
    description: 'Roboto Mono for headings, subheadings, body copy, quotes and player labels.',
    glyph: 'EB',
    heading: '"Roboto Mono", Consolas, monospace',
    subheading: '"Roboto Mono", Consolas, monospace',
    body: '"Roboto Mono", Consolas, monospace',
    quote: '"Roboto Mono", Consolas, monospace',
    utility: '"Roboto Mono", Consolas, monospace'
  }),
  tkt: Object.freeze({
    id: 'tkt',
    label: "The Kebab Tape",
    description: 'High-contrast serif display, a warm old-style text face and crisp mono labels.',
    glyph: 'T',
    heading: '"Bodoni MT", Didot, "Times New Roman", serif',
    subheading: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif',
    body: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif',
    quote: '"Bodoni MT", Didot, "Times New Roman", serif',
    utility: '"Roboto Mono", Consolas, monospace'
  })
});

export const FONT_SET_IDS = Object.freeze(Object.keys(FONT_SETS));

export function isFontSet(id) {
  return Object.prototype.hasOwnProperty.call(FONT_SETS, id);
}

export function fontSetForPage(page) {
  const id = page?.appearance?.fontSet;
  return isFontSet(id) ? id : DEFAULT_FONT_SET;
}
