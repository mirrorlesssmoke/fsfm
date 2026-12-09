/** Shared header sound defaults and field vocabulary.
 *
 *  The header icon and sound player are page-level settings. Every template
 *  renders the same control from its own part content, with these site-wide
 *  defaults filling the gaps. [Jesse + OpenCode, 2026-11-25]
 */

/** Initial icon for newly created pages. It is a seed, not a render fallback:
 *  a blank icon field deliberately renders nothing. */
export const DEFAULT_HEADER_ICON = '🎵';

export const DEFAULT_SOUND_PLAYER = Object.freeze({
  enabled: true,
  mode: 'music',
  musicUrl: 'https://github.com/mirrorlesssmoke/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3',
  musicLoop: true,
  bpm: 82,
  effectUrls: [],
  shuffle: false,
  repeatBehavior: 'cut'
});

export function defaultSoundPlayer() {
  return { ...DEFAULT_SOUND_PLAYER, effectUrls: [] };
}

/** A short emoji or glyph, never markup. Four graphemes is plenty for an icon.
 *  An explicitly blank field stays blank; only a missing value gets the seed. */
export function normalizeHeaderIcon(value) {
  if (value === undefined || value === null) return DEFAULT_HEADER_ICON;
  return Array.from(String(value).trim()).slice(0, 4).join('');
}

/** Normalise the editable shape before the renderer sanitises URLs. */
export function normalizeSoundPlayer(value, legacy = {}) {
  const sound = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const old = legacy && typeof legacy === 'object' && !Array.isArray(legacy) ? legacy : {};
  const rawBpm = sound.bpm ?? old.radioBpm ?? DEFAULT_SOUND_PLAYER.bpm;
  const bpm = Math.max(40, Math.min(240, Number.isFinite(Number(rawBpm)) ? Number(rawBpm) : DEFAULT_SOUND_PLAYER.bpm));
  const effectUrls = Array.isArray(sound.effectUrls)
    ? sound.effectUrls.filter((url) => typeof url === 'string' && url.trim())
    : [];
  return {
    enabled: sound.enabled !== false,
    mode: sound.mode === 'sound-effect' ? 'sound-effect' : 'music',
    musicUrl: sound.musicUrl || old.radioAudioUrl || DEFAULT_SOUND_PLAYER.musicUrl,
    musicLoop: sound.musicLoop !== false,
    bpm,
    effectUrls,
    shuffle: sound.shuffle === true,
    repeatBehavior: ['cut', 'overlap', 'do-nothing'].includes(sound.repeatBehavior) ? sound.repeatBehavior : 'cut'
  };
}
