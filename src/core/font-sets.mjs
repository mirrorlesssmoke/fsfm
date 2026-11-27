/** Page-level typography presets.
 *
 *  A font set is content, not a theme file: pages choose one ID and the shared
 *  stylesheet swaps the heading, subheading, body, quote and utility families.
 *  The `Vista` set preserves the current FSFM look; Early Bird and Dotful are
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
    description: 'Roboto Mono for headings, subheadings, body copy and player labels, with Georgia for quotes.',
    glyph: 'EB',
    heading: '"Roboto Mono", Consolas, monospace',
    subheading: '"Roboto Mono", Consolas, monospace',
    body: '"Roboto Mono", Consolas, monospace',
    quote: 'Georgia, "Times New Roman", serif',
    utility: '"Roboto Mono", Consolas, monospace'
  }),
  dotful: Object.freeze({
    id: 'dotful',
    label: 'Dotful',
    description: 'Arial Black posters, Arial Narrow receipts and crisp Consolas labels.',
    glyph: 'Aa',
    heading: '"Arial Black", "Arial", sans-serif',
    subheading: '"Arial Narrow", "Arial", sans-serif',
    body: '"Arial Narrow", "Arial", sans-serif',
    quote: '"Arial Black", "Arial", sans-serif',
    utility: '"Consolas", "Lucida Console", monospace'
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
