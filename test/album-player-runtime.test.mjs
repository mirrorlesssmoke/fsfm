import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const playerSource = fs.readFileSync(path.join(rootDir, 'src/client/album-player.js'), 'utf8');

class FakeElement {
  constructor(id = '') {
    this.id = id;
    this.textContent = '';
    this.value = '0';
    this.title = '';
    this.paused = true;
    this.ended = false;
    this.currentTime = 0;
    this.duration = 60;
    this.src = '';
    this.children = [];
    this.attributes = {};
    this.handlers = {};
    this.style = { values: {}, setProperty: (key, value) => { this.style.values[key] = value; } };
    this.classList = {
      values: new Set(),
      add: (name) => this.classList.values.add(name),
      remove: (name) => this.classList.values.delete(name),
      toggle: (name, force) => {
        const enabled = force === undefined ? !this.classList.values.has(name) : Boolean(force);
        if (enabled) this.classList.values.add(name); else this.classList.values.delete(name);
        return enabled;
      }
    };
  }
  addEventListener(type, callback) { (this.handlers[type] ||= []).push(callback); }
  dispatch(type) { for (const callback of this.handlers[type] || []) callback({ target: this }); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  querySelector(selector) {
    if (selector.startsWith('#')) return this.children.find((child) => child.id === selector.slice(1)) || null;
    if (selector.startsWith('.')) return this.children.find((child) => child.className === selector.slice(1)) || null;
    return null;
  }
  querySelectorAll(selector) {
    return selector.startsWith('.') ? this.children.filter((child) => child.className === selector.slice(1)) : [];
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  load() { this.currentTime = 0; this.ended = false; }
  pause() { const wasPlaying = !this.paused; this.paused = true; if (wasPlaying) this.dispatch('pause'); }
  play() { this.paused = false; this.dispatch('play'); return Promise.resolve(); }
  click() { this.dispatch('click'); }
}

class FakeCustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
}

function makePlayer({ tracks, lrcText = '[00:00.00]FIRST LINE\n[00:05.00]SECOND LINE', pageSlug = 'tkt', storage = null, mediaSession = null, MediaMetadataCtor = null }) {
  const root = new FakeElement('root');
  const ids = ['albumAudio','trackList','playPause','seekBar','currentTrackTitle','playerTrackCount','currentTime','trackDuration','playerStatus','lyricPrevious','lyricCurrent','lyricNext','lyricStatus','previousTrack','nextTrack','albumPlayerData'];
  const elements = Object.fromEntries(ids.map((id) => [id, new FakeElement(id)]));
  elements.albumPlayerData.textContent = JSON.stringify({ tracks, autoAdvance: true, lineWideLyricHighlight: true });
  root.querySelector = (selector) => elements[selector.replace(/^#/, '')] || null;
  elements.albumAudio.paused = true;
  const docHandlers = {};
  const document = {
    body: { getAttribute: (name) => name === 'data-page-slug' ? pageSlug : null },
    querySelector: (selector) => selector === '[data-album-player]' ? root : null,
    createElement: (tag) => new FakeElement(tag),
    dispatchEvent: () => true,
    addEventListener: (type, callback) => { (docHandlers[type] ||= []).push(callback); }
  };
  let rafId = 0;
  const frames = new Map();
  const cancelled = new Set();
  const window = {
    matchMedia: () => ({ matches: true }),
    requestAnimationFrame: (callback) => { const id = ++rafId; frames.set(id, callback); return id; },
    cancelAnimationFrame: (id) => { cancelled.add(id); frames.delete(id); },
    location: { href: 'https://fsfm.port82.net/albums/teb/' },
    MediaMetadata: MediaMetadataCtor,
    localStorage: storage || {
      getItem: () => null,
      setItem: () => {}
    }
  };
  const fetchCalls = [];
  const fetch = async (url) => {
    fetchCalls.push(url);
    return { ok: true, text: async () => lrcText };
  };
  vm.runInNewContext(playerSource, {
    document, window, fetch, Promise, Number, String, Math, JSON,
    navigator: mediaSession ? { mediaSession } : undefined,
    CustomEvent: FakeCustomEvent
  });
  return { root, elements, fetchCalls, frames, cancelled, docHandlers };
}

const tracks = [
  { id: 'one', title: 'FIRST TRACK', src: 'https://audio.example/one.ogg', lyrics: 'lyrics/one.lrc', instrumental: false },
  { id: 'two', title: 'SECOND TRACK', src: 'https://audio.example/two.ogg', lyrics: 'lyrics/two.lrc', instrumental: false },
  { id: 'three', title: 'INSTRUMENTAL', src: 'https://audio.example/three.ogg', lyrics: 'lyrics/instrumental.lrc', instrumental: true }
];
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('player initialises the first track and builds accessible track buttons', async () => {
  const { elements, fetchCalls } = makePlayer({ tracks });
  await tick();
  assert.equal(elements.albumAudio.src, tracks[0].src);
  assert.equal(elements.currentTrackTitle.textContent, 'FIRST TRACK');
  assert.equal(elements.playerTrackCount.textContent, 'TRACK 01 / 03');
  assert.equal(elements.trackList.children.length, 3);
  assert.equal(elements.trackList.children[0].attributes['aria-pressed'], 'true');
  assert.deepEqual(fetchCalls, ['lyrics/one.lrc']);
  assert.equal(elements.lyricCurrent.textContent, 'FIRST LINE');
});

test('receipt rows take their durations from audio metadata, never from content', async () => {
  const { elements } = makePlayer({ tracks });
  await tick();
  const firstRow = elements.trackList.children[0];
  assert.equal(firstRow.querySelector('.track-number').textContent, '01');
  assert.equal(firstRow.querySelector('.track-name').textContent, 'FIRST TRACK');
  assert.equal(firstRow.querySelector('.track-duration').textContent, '--:--');
  elements.albumAudio.duration = 95.6;
  elements.albumAudio.dispatch('loadedmetadata');
  assert.equal(firstRow.querySelector('.track-duration').textContent, '01:35');
  assert.equal(elements.trackList.children[1].querySelector('.track-duration').textContent, '01:35');
});

test('non-Tkt players keep plain number and title rows with no duration marker', async () => {
  const withDurations = tracks.map((track) => ({ ...track, duration: '4:40' }));
  const { elements } = makePlayer({ tracks: withDurations, pageSlug: 'the-early-bird' });
  await tick();
  assert.equal(elements.trackList.children.length, 3);
  assert.deepEqual(elements.trackList.children.map((row) => row.children.map((cell) => cell.className)), [
    ['track-number', 'track-name'],
    ['track-number', 'track-name'],
    ['track-number', 'track-name']
  ]);
  assert.equal(elements.trackList.children.every((row) => row.querySelector('.track-duration') === null), true);
});

test('seeking time updates the active synchronised lyric line', async () => {
  const { elements } = makePlayer({ tracks });
  await tick();
  elements.albumAudio.currentTime = 5.1;
  elements.albumAudio.dispatch('timeupdate');
  assert.equal(elements.lyricCurrent.textContent, 'SECOND LINE');
  assert.equal(elements.lyricPrevious.textContent, 'FIRST LINE');
});

test('the Tkt duration strip fills with elapsed time and resets per track', async () => {
  const { root, elements } = makePlayer({ tracks });
  await tick();
  assert.equal(root.style.values['--tkt-duration-progress'], '0.000%');

  elements.albumAudio.duration = 60;
  elements.albumAudio.currentTime = 15;
  elements.albumAudio.dispatch('timeupdate');
  assert.equal(root.style.values['--tkt-duration-progress'], '25.000%');

  elements.seekBar.value = '500';
  elements.seekBar.dispatch('input');
  assert.equal(root.style.values['--tkt-duration-progress'], '50.000%');
  elements.seekBar.dispatch('change');
  assert.equal(root.style.values['--tkt-duration-progress'], '50.000%');

  elements.trackList.children[1].dispatch('click');
  await tick();
  assert.equal(root.style.values['--tkt-duration-progress'], '0.000%');

  const earlyBird = makePlayer({ tracks, pageSlug: 'the-early-bird' });
  await tick();
  assert.equal(earlyBird.root.style.values['--tkt-duration-progress'], undefined);
});

test('the duration fill advances frame-by-frame and only completes on ended', async () => {
  const { root, elements, frames, cancelled } = makePlayer({ tracks });
  await tick();
  elements.trackList.children[2].dispatch('click');
  await tick();
  elements.albumAudio.duration = 60;
  elements.albumAudio.currentTime = 15;
  elements.playPause.dispatch('click');
  await tick();
  assert.equal(frames.size, 1);

  const runFrame = () => {
    const [id, callback] = frames.entries().next().value;
    frames.delete(id);
    callback();
  };
  runFrame();
  assert.equal(root.style.values['--tkt-duration-progress'], '25.000%');
  assert.equal(frames.size, 1);

  elements.albumAudio.currentTime = 45;
  runFrame();
  assert.equal(root.style.values['--tkt-duration-progress'], '75.000%');

  elements.albumAudio.currentTime = 60;
  runFrame();
  assert.equal(root.style.values['--tkt-duration-progress'], '99.900%');

  elements.albumAudio.dispatch('ended');
  await tick();
  assert.equal(root.style.values['--tkt-duration-progress'], '100.000%');
  assert.equal(frames.size, 0);
  assert.ok(cancelled.size >= 1);
});

test('track selection changes the audio and associated lyric file', async () => {
  const { elements, fetchCalls } = makePlayer({ tracks });
  await tick();
  elements.trackList.children[1].dispatch('click');
  await tick();
  assert.equal(elements.albumAudio.src, tracks[1].src);
  assert.equal(elements.currentTrackTitle.textContent, 'SECOND TRACK');
  assert.equal(elements.trackList.children[1].attributes['aria-pressed'], 'true');
  assert.deepEqual(fetchCalls, ['lyrics/one.lrc','lyrics/two.lrc']);
});

test('instrumental tracks fetch their LRC but keep the instrumental status', async () => {
  const { elements, fetchCalls } = makePlayer({ tracks, lrcText: '[00:00.00]' });
  await tick();
  elements.trackList.children[2].dispatch('click');
  await tick();
  assert.equal(elements.albumAudio.src, tracks[2].src);
  assert.equal(elements.lyricCurrent.textContent, '♪');
  assert.equal(elements.lyricStatus.textContent, 'INSTRUMENTAL TRACK');
  assert.deepEqual(fetchCalls, ['lyrics/one.lrc','lyrics/instrumental.lrc']);
});

test('an instrumental track with lyric lines still reports instrumental status', async () => {
  const { elements } = makePlayer({ tracks });
  await tick();
  elements.trackList.children[2].dispatch('click');
  await tick();
  assert.equal(elements.lyricCurrent.textContent, 'FIRST LINE');
  assert.equal(elements.lyricStatus.textContent, 'INSTRUMENTAL TRACK');
});

test('play, next and automatic progression update player state', async () => {
  const { elements } = makePlayer({ tracks });
  await tick();
  elements.playPause.dispatch('click');
  await tick();
  assert.equal(elements.albumAudio.paused, false);
  assert.equal(elements.playPause.attributes['aria-label'], 'Pause');
  elements.nextTrack.dispatch('click');
  await tick();
  assert.equal(elements.currentTrackTitle.textContent, 'SECOND TRACK');
  assert.equal(elements.albumAudio.paused, false);
  elements.albumAudio.dispatch('ended');
  await tick();
  assert.equal(elements.currentTrackTitle.textContent, 'INSTRUMENTAL');
});

test('lyric lines glow once per line change without a karaoke frame loop', () => {
  const css = fs.readFileSync(path.join(rootDir, 'src/styles/site.css'), 'utf8');
  assert.match(playerSource, /function startDurationLoop/);
  assert.doesNotMatch(playerSource, /karaokeFrame|lyricFrame|--fill/);
  assert.doesNotMatch(css, /var\(--fill|background-clip:\s*text|@keyframes lyric-arrive/);
  assert.match(css, /\.lyrics-line\.current \{ color: #fef5de;/);
  assert.match(css, /\.lyrics-line\.current\.line-enter \{ animation: lyric-glow \.72s ease-out both/);
  assert.match(css, /@keyframes lyric-glow/);
});

test('album player remembers the track and playback position and resumes on reload', async () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, value)
  };
  const first = makePlayer({ tracks, pageSlug: 'teb', storage });
  await tick();
  first.elements.trackList.children[1].dispatch('click');
  await tick();
  first.elements.albumAudio.duration = 240;
  first.elements.albumAudio.currentTime = 73.8;
  first.elements.albumAudio.dispatch('timeupdate');
  first.elements.albumAudio.dispatch('pause');
  const saved = JSON.parse(store.get('fsfm_album_progress_teb'));
  assert.equal(saved.index, 1);
  assert.equal(saved.times['1'], 73);

  const reloaded = makePlayer({ tracks, pageSlug: 'teb', storage });
  await tick();
  assert.equal(reloaded.root.attributes['data-track-index'], '1');
  reloaded.elements.albumAudio.duration = 240;
  reloaded.elements.albumAudio.dispatch('loadedmetadata');
  assert.equal(reloaded.elements.albumAudio.currentTime, 73);
  assert.equal(reloaded.elements.currentTime.textContent, '01:13');

  reloaded.elements.albumAudio.currentTime = 239;
  reloaded.elements.albumAudio.dispatch('ended');
  const afterEnd = JSON.parse(store.get('fsfm_album_progress_teb'));
  assert.equal(afterEnd.times['1'], undefined, 'finished track position is cleared');
});

test('media session publishes album metadata and handlers only from the album player', async () => {
  const handlers = {};
  const mediaSession = {
    setActionHandler: (action, handler) => { handlers[action] = handler; },
    setPositionState: (state) => { mediaSession.position = state; },
    playbackState: 'none',
    metadata: null
  };
  class FakeMediaMetadata { constructor(data) { Object.assign(this, data); } }
  const { elements } = makePlayer({ tracks, pageSlug: 'teb', mediaSession, MediaMetadataCtor: FakeMediaMetadata });
  await tick();
  for (const action of ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto', 'seekbackward', 'seekforward']) {
    assert.equal(typeof handlers[action], 'function', `missing Media Session handler: ${action}`);
  }
  elements.albumAudio.play();
  assert.equal(mediaSession.playbackState, 'playing');
  assert.equal(mediaSession.metadata.title, 'FIRST TRACK');
  assert.equal(mediaSession.metadata.artist, 'Fake Space Fog Machine');
  assert.equal(mediaSession.metadata.album, 'The Early Bird....');
  elements.albumAudio.duration = 120;
  elements.albumAudio.currentTime = 42;
  elements.albumAudio.dispatch('timeupdate');
  assert.equal(mediaSession.position.position, 42);
  elements.albumAudio.pause();
  assert.equal(mediaSession.playbackState, 'paused');
  const headerSound = fs.readFileSync(path.join(rootDir, 'src/client/header-sound-player.js'), 'utf8');
  assert.doesNotMatch(headerSound, /mediaSession|MediaMetadata/);
});

test('keyboard shortcuts control album playback without hijacking focused controls', async () => {
  const { elements, docHandlers } = makePlayer({ tracks, pageSlug: 'teb' });
  await tick();
  const keydown = (key, target = { tagName: 'BODY' }) => {
    const event = { key, target, preventDefault() { this.prevented = true; } };
    for (const cb of docHandlers.keydown || []) cb(event);
    return event;
  };
  assert.ok(keydown(' ').prevented);
  assert.equal(elements.albumAudio.paused, false);
  elements.albumAudio.duration = 120;
  elements.albumAudio.currentTime = 30;
  assert.ok(keydown('ArrowRight').prevented);
  assert.equal(elements.albumAudio.currentTime, 40);
  assert.ok(keydown('ArrowLeft').prevented);
  assert.equal(elements.albumAudio.currentTime, 30);
  assert.equal(keydown(' ', { tagName: 'BUTTON' }).prevented, undefined, 'focused buttons keep native keys');
  const before = elements.currentTime.textContent;
  keydown('c');
  assert.notEqual(elements.currentTime.textContent, before, 'C toggles the countdown');
  keydown('n');
  assert.equal(elements.currentTrackTitle.textContent, 'SECOND TRACK');
  keydown('p');
  assert.equal(elements.currentTrackTitle.textContent, 'FIRST TRACK');
  keydown(' ');
  assert.equal(elements.albumAudio.paused, true);
});
