import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePage } from '../src/core/page-validator.mjs';
import { renderAlbumPlayer } from '../src/render/album-player.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const client = read('src/client/tuhu-pass.js');
const playerRenderer = read('src/render/album-player.mjs');
const sharedPlayer = read('src/client/album-player.js');
const validator = read('src/core/page-validator.mjs');
const studio = read('studio/index.html');
const tina = read('tina/config.js');
const tuhu = readJson('content/site/albums/tuhu.json');
const earlyBird = readJson('content/site/albums/the-early-bird.json');

test('the client reads the same palette, beat and tempo fields the renderer emits', () => {
  assert.match(client, /var base = Number\(track && track\.bpm\)/);
  assert.match(client, /Array\.isArray\(track && track\.flashBeats\) \? track\.flashBeats : \[\]/);
  assert.match(client, /var AT_REST_COLOR = '#ffffff'/);
  assert.match(client, /safeColor\(currentTrack\.color1, AT_REST_COLOR\)/);
  assert.match(client, /safeColor\(currentTrack\.color2, AT_REST_COLOR\)/);
  assert.match(client, /track && track\.modulation/);

  assert.match(playerRenderer, /color1: safeHex\(track\.color1, '#ffffff'\)/);
  assert.match(playerRenderer, /color2: safeHex\(track\.color2, '#ffffff'\)/);
  assert.match(playerRenderer, /bpm: beat\.bpm, flashBeats: beat\.beats/);
  assert.match(playerRenderer, /\.\.\.\(modulations\.length \? \{ modulations \} : \{\}\)/);
  assert.match(playerRenderer, /const TUHU_EFFECT_KEYS = \['stars', 'galaxy', 'rectangles', 'cornerLights', 'impulse', 'cursorSun', 'metronome'\]/);

  for (const track of tuhu.templateData.player.tracks) {
    assert.match(track.color1, /^#[0-9a-f]{6}$/i);
    assert.match(track.color2, /^#[0-9a-f]{6}$/i);
    if (track.title === 'ODE TO BAKED') {
      assert.equal(track.bpm, undefined);
      assert.equal(track.flashBeats, undefined);
      assert.equal(track.modulations, undefined);
    } else {
      assert.deepEqual(track.flashBeats, ['1', '3']);
    }
  }
  const loved = tuhu.templateData.player.tracks.find((track) => track.title === 'loved*');
  assert.equal(loved.bpm, 122.486);
  assert.deepEqual(loved.modulations, [{ at: '00:20', bpm: 122.486 }]);
  assert.equal(loved.audioUrl, 'https://github.com/mirrorlesssmoke/fsfm/raw/refs/heads/main/audio/groovy%20loopable.mp3');
  const blood = tuhu.templateData.player.tracks.find((track) => track.title === 'BLOOD ON MY JEANS');
  assert.equal(blood.bpm, 165);
  const others = tuhu.templateData.player.tracks.filter((track) => track.title !== 'loved*' && track.title !== 'ODE TO BAKED');
  assert.ok(others.filter((track) => track.title !== 'BLOOD ON MY JEANS').every((track) => track.bpm === 82));
  assert.ok(others.every((track) => Array.isArray(track.modulations) && track.modulations.length === 0));
});

test('a beatless song keeps its palette but skips every beat flash', () => {
  const ode = tuhu.templateData.player.tracks.find((track) => track.title === 'ODE TO BAKED');
  assert.equal(ode.instrumental, true);
  assert.equal(ode.bpm, undefined);
  assert.equal(ode.flashBeats, undefined);
  assert.equal(ode.modulations, undefined);

  const script = /<script type="application\/json" id="albumPlayerData">([\s\S]*?)<\/script>/.exec(renderAlbumPlayer(structuredClone(tuhu)));
  const config = JSON.parse(script[1]);
  const odeConfig = config.tracks.find((track) => track.title === 'ODE TO BAKED');
  assert.equal(odeConfig.color1, '#ff9d8a');
  assert.equal(odeConfig.bpm, undefined);
  assert.equal(odeConfig.flashBeats, undefined);

  assert.match(client, /function hasBeatLighting\(track\)/);
  assert.match(client, /Number\.isFinite\(bpm\) && bpm >= 40 && bpm <= 240 && flashBeats\(track\)\.length > 0/);
  assert.match(client, /if \(!hasBeatLighting\(track\)\) \{[\s\S]*?clearBeat\(\);[\s\S]*?return;/);
  assert.match(client, /var bpm = bpmAt\(track, time\);\s*if \(!hasBeatLighting\(track\)\) \{\s*return \{ track: track, index: -1, rawIndex: -1, phase: 0, bpm: bpm, selected: false, valid: false \};/);
});

test('track identity follows the selected row even when audio URLs repeat', () => {
  assert.match(sharedPlayer, /root\.setAttribute\('data-track-index', String\(currentIndex\)\)/);
  assert.match(sharedPlayer, /new CustomEvent\('album:trackchange'/);
  assert.match(client, /function trackForIndex\(index\)/);
  assert.match(client, /getAttribute\('data-track-index'\)/);
  assert.match(client, /document\.addEventListener\('album:trackchange'/);
  assert.match(client, /function activeTrack\(\) \{\s*return trackForIndex\(selectedTrackIndex\) \|\| currentTrack \|\| trackForSource\(sourceNow\(\)\);/);
});

test('the page is white at rest and adopts the playing track colours on playback', () => {
  assert.match(client, /function setPalette\(color1, color2\)/);
  assert.match(client, /body\.style\.setProperty\('--tuhu-c1', color1\)/);
  assert.match(client, /body\.style\.setProperty\('--tuhu-c2', color2\)/);
  assert.match(client, /body\.setAttribute\('data-tuhu-palette', color1 \+ '\|' \+ color2\)/);
  assert.match(client, /function applyTrack\(track\)/);
  assert.match(client, /if \(!playing \|\| !currentTrack\) \{\s*setPalette\(AT_REST_COLOR, AT_REST_COLOR\)/);
  assert.match(client, /function trackForSource\(src\)/);
  assert.match(client, /albumAudio\.addEventListener\('loadedmetadata', function \(\) \{[\s\S]*?applyTrack\(activeTrack\(\)\)/);
  assert.match(client, /applyEffects\(\);\s*applyTrack\(activeTrack\(\)\);/);
});

test('playback start and stop are published on the body and as an event', () => {
  assert.match(client, /function setPlaybackState\(next\)/);
  assert.match(client, /body\.setAttribute\('data-tuhu-playing', 'true'\)/);
  assert.match(client, /body\.removeAttribute\('data-tuhu-playing'\)/);
  assert.match(client, /new CustomEvent\('tuhu:playback'/);
  assert.match(client, /albumAudio\.addEventListener\('play', function \(\) \{\s*setPlaybackState\(true\)/);
  assert.match(client, /albumAudio\.addEventListener\('playing', function \(\) \{\s*setPlaybackState\(true\)/);
  assert.match(client, /albumAudio\.addEventListener\('pause', function \(\) \{\s*setPlaybackState\(false\)/);
  assert.match(client, /albumAudio\.addEventListener\('ended', function \(\) \{\s*setPlaybackState\(false\)/);
});

test('an ordered tempo list changes the BPM after each clock mark', () => {
  assert.match(client, /function clockValue\(value\)/);
  assert.match(client, /var match = \/\^\(\\d\{1,3\}\):\(\[0-5\]\\d\)/);
  assert.match(client, /return Number\(match\[1\]\) \* 60 \+ Number\(match\[2\]\)/);
  assert.match(client, /function modulationList\(track\)/);
  assert.match(client, /function bpmAt\(track, time\)/);
  assert.match(client, /if \(time < list\[i\]\.at\) break;\s*bpm = list\[i\]\.bpm;/);

  const draft = structuredClone(tuhu);
  draft.templateData.player.tracks[0].modulations = [{ at: '2:14', bpm: 96 }];
  assert.match(renderAlbumPlayer(draft), /"modulations":\[\{"at":"2:14","bpm":96\}\]/);

  const decimal = structuredClone(tuhu);
  decimal.templateData.player.tracks[0].modulations = [{ at: '2:14', bpm: 122.486 }];
  assert.match(renderAlbumPlayer(decimal), /"modulations":\[\{"at":"2:14","bpm":122\.486\}\]/);

  // More than one change per track survives rendering in order.
  const multiple = structuredClone(tuhu);
  multiple.templateData.player.tracks[0].modulations = [
    { at: '1:00', bpm: 96 },
    { at: '3:30', bpm: 140 }
  ];
  const multipleHtml = renderAlbumPlayer(multiple);
  assert.match(multipleHtml, /"modulations":\[\{"at":"1:00","bpm":96\},\{"at":"3:30","bpm":140\}\]/);
  assert.deepEqual(validatePage(multiple, { root }), []);

  const configFor = (page) => {
    const script = /<script type="application\/json" id="albumPlayerData">([\s\S]*?)<\/script>/.exec(renderAlbumPlayer(page));
    assert.ok(script, 'albumPlayerData JSON must be present');
    return JSON.parse(script[1]);
  };

  const badBpm = structuredClone(tuhu);
  badBpm.templateData.player.tracks[0].modulations = [{ at: '2:14', bpm: 5 }];
  assert.equal(configFor(badBpm).tracks[0].modulations, undefined);

  const noClock = structuredClone(tuhu);
  noClock.templateData.player.tracks[0].modulations = [{ at: '', bpm: 96 }];
  assert.equal(configFor(noClock).tracks[0].modulations, undefined);

  // The legacy single-modulation shape still renders for old content.
  const legacy = structuredClone(tuhu);
  delete legacy.templateData.player.tracks[0].modulations;
  legacy.templateData.player.tracks[0].modulation = { at: '2:14', bpm: 96 };
  assert.match(renderAlbumPlayer(legacy), /"modulations":\[\{"at":"2:14","bpm":96\}\]/);
});

test('a same-tempo mark anchors beat 1 and keeps the intro dark', () => {
  assert.match(client, /function clockFor\(track\)/);
  assert.match(client, /if \(Math\.abs\(list\[i\]\.bpm - walk\) <= 0\.0005\) \{ anchor = list\[i\]\.at; break; \}/);
  assert.match(client, /function beatAnchor\(track\) \{\s*return clockFor\(track\)\.anchor;/);
  assert.match(client, /function beatFloatAt\(track, time\)/);
  assert.match(client, /if \(time < anchor\) return -1;/);
  assert.match(client, /function beatIndexAt\(track, time\)/);
  assert.match(client, /return beat < 0 \? -1 : Math\.floor\(beat\)/);
  assert.match(client, /var beatFloat = beatFloatAt\(track, time\);[\s\S]*?if \(beatFloat < 0\) \{[\s\S]*?lastBeatIndex = -1;\s*clearBeat\(\);/);
});

test('a real tempo change keeps the beat clock continuous instead of jumping', () => {
  assert.match(client, /function modulationList\(track\)/);
  assert.match(client, /beats \+= \(change\.at - cursor\) \/ \(60 \/ bpm\)/);
  assert.match(client, /return beats \+ \(time - cursor\) \/ \(60 \/ bpm\);/);
  assert.match(client, /var rawIndex = Math\.floor\(beatFloat\);/);
  assert.match(client, /phase: beatFloat - rawIndex/);
});

test('colours are sanitised before they reach the page', () => {
  const draft = structuredClone(tuhu);
  draft.templateData.player.tracks[0].color1 = 'javascript:alert(1)';
  draft.templateData.player.tracks[0].color2 = 'red';
  const html = renderAlbumPlayer(draft);
  assert.match(html, /"color1":"#ffffff"/);
  assert.match(html, /"color2":"#ffffff"/);
  assert.doesNotMatch(html, /javascript:alert/);
});

test('effects serialize from the player and Tuhu enables the full electric set', () => {
  assert.match(client, /var effects = albumConfig\.effects && typeof albumConfig\.effects === 'object' \? albumConfig\.effects : \{\}/);
  assert.match(client, /return name === 'cornerLights' \|\| name === 'impulse'/);
  assert.match(client, /body\.classList\.toggle\(EFFECT_CLASSES\[name\], effectOn\(name\)\)/);
  for (const key of ['stars', 'galaxy', 'rectangles', 'cornerLights', 'impulse', 'cursorSun', 'metronome']) {
    assert.match(client, new RegExp(`${key}: 'tuhu-fx-`), `missing effect class ${key}`);
  }
  assert.match(playerRenderer, /function tuhuEffectsFor\(player\)/);
  assert.match(playerRenderer, /effects: tuhuEffectsFor\(player\)/);

  assert.deepEqual(tuhu.templateData.player.effects, {
    stars: true,
    galaxy: true,
    rectangles: true,
    cornerLights: true,
    impulse: true,
    cursorSun: true,
    metronome: true,
    trailLength: 1.8,
    glowIntensity: 1,
    beatPulse: 1,
    flareCount: 4,
    starCount: 900,
    ringCount: 30,
    cursorSize: 0.5,
    metronomeVolume: 100
  });

  const script = /<script type="application\/json" id="albumPlayerData">([\s\S]*?)<\/script>/.exec(renderAlbumPlayer(tuhu));
  assert.ok(script, 'albumPlayerData JSON must be present');
  const config = JSON.parse(script[1]);
  assert.deepEqual(config.effects, tuhu.templateData.player.effects);
});

test('the light tunables clamp to their Studio ranges before reaching the page', () => {
  assert.match(playerRenderer, /const TUHU_EFFECT_NUMBERS = \{/);
  assert.match(playerRenderer, /trailLength: \[0\.4, 3\]/);
  assert.match(playerRenderer, /metronomeVolume: \[0, 100\]/);
  assert.match(playerRenderer, /const value = Number\(configured\[key\]\);[\s\S]*?effects\[key\] = Math\.max\(min, Math\.min\(max, value\)\)/);

  const draft = structuredClone(tuhu);
  Object.assign(draft.templateData.player.effects, {
    trailLength: 99,
    glowIntensity: -5,
    flareCount: 40,
    metronomeVolume: 500,
    starCount: 'lots'
  });
  const script = /<script type="application\/json" id="albumPlayerData">([\s\S]*?)<\/script>/.exec(renderAlbumPlayer(draft));
  const effects = JSON.parse(script[1]).effects;
  assert.equal(effects.trailLength, 3);
  assert.equal(effects.glowIntensity, 0.4);
  assert.equal(effects.flareCount, 12);
  assert.equal(effects.metronomeVolume, 100);
  assert.equal(effects.starCount, undefined, 'non-numeric values are omitted and the client keeps its default');

  assert.match(client, /var FX = \{[\s\S]*?trailLength: effectNumber\('trailLength', 1\.8, \.4, 3\)/);
  assert.match(client, /starCount: Math\.round\(effectNumber\('starCount', 900, 120, 2000\)\)/);
});

test('Tuhu beat lighting is album-player-only and read-only', () => {
  assert.match(client, /getAttribute\('data-page-slug'\) !== 'tuhu'/);
  assert.match(client, /querySelector\('#albumAudio'\)/);
  assert.match(client, /querySelector\('#albumPlayerData'\)/);
  assert.match(client, /albumAudio\.addEventListener\('play', function \(\) \{[\s\S]*?syncBeatLighting\(\)/);
  assert.match(client, /albumAudio\.addEventListener\('pause', function \(\) \{[\s\S]*?stopBeatLighting\(\)/);
  assert.match(client, /albumAudio\.addEventListener\('ended', function \(\) \{[\s\S]*?stopBeatLighting\(\)/);
  assert.match(client, /window\.requestAnimationFrame\(paintBeat\)/);
  assert.match(client, /window\.cancelAnimationFrame\(beatRaf\)/);
  assert.match(client, /var beatFloat = beatFloatAt\(track, time\)/);
  assert.match(client, /var beat = \(index % 4\) \+ 1/);
  assert.match(client, /flashBeats\(track\)\.indexOf\(beat\) !== -1/);
  assert.match(client, /var hold = Math\.max\(120, Math\.min\(900, \(Number\(beatMs\) \|\| 680\) \* \.92\)\)/);
  assert.match(client, /body\.classList\.add\('tuhu-playing'\)/);
  assert.match(client, /body\.setAttribute\('data-tuhu-beat', String\(beat\)\)/);
  assert.match(client, /body\.setAttribute\('data-tuhu-selected', selected \? '1' : '0'\)/);
  assert.match(client, /if \(selected\) body\.classList\.add\('tuhu-beat-on'\)/);
  assert.match(client, /beat % 2 === 0 \? 'tuhu-pair-a' : 'tuhu-pair-b'/);
  assert.match(client, /prefers-reduced-motion: reduce/);

  assert.doesNotMatch(client, /albumAudio\.(load|pause)\(/);
  assert.doesNotMatch(client, /albumAudio\.src\s*=/);
  assert.doesNotMatch(sharedPlayer, /requestAnimationFrame\(paintBeat\)|tuhu-beat|flashBeats|data-tuhu-beat/);
});

test('beat settings validate as paired 40-240 BPM, including decimal BPM, and beats 1-4', () => {
  const draft = structuredClone(tuhu);
  assert.deepEqual(validatePage(draft, { root }), []);

  const badBeat = structuredClone(tuhu);
  badBeat.templateData.player.tracks[0].flashBeats = [5];
  assert.ok(validatePage(badBeat, { root }).some((issue) => /beats 1, 2, 3 or 4/.test(issue)));

  const badBpm = structuredClone(tuhu);
  badBpm.templateData.player.tracks[0].bpm = 2400;
  assert.ok(validatePage(badBpm, { root }).some((issue) => /40 to 240/.test(issue)));

  const unpaired = structuredClone(tuhu);
  delete unpaired.templateData.player.tracks[0].flashBeats;
  assert.ok(validatePage(unpaired, { root }).some((issue) => /set together/.test(issue)));

  const decimal = structuredClone(tuhu);
  decimal.templateData.player.tracks[0].bpm = 122.486;
  assert.deepEqual(validatePage(decimal, { root }), []);

  const notANumber = structuredClone(tuhu);
  notANumber.templateData.player.tracks[0].bpm = 'fast';
  assert.ok(validatePage(notANumber, { root }).some((issue) => /40 to 240/.test(issue)));

  assert.deepEqual(validatePage(structuredClone(earlyBird), { root }), []);
  assert.match(validator, /bpm must be a number from 40 to 240/);
});

test('tempo change lists accept multiple ordered marks and reject bad entries', () => {
  const multiple = structuredClone(tuhu);
  multiple.templateData.player.tracks[0].modulations = [
    { at: '1:00', bpm: 96 },
    { at: '3:30', bpm: 140 }
  ];
  assert.deepEqual(validatePage(multiple, { root }), []);

  const badClock = structuredClone(tuhu);
  badClock.templateData.player.tracks[0].modulations = [{ at: 'later', bpm: 96 }];
  assert.ok(validatePage(badClock, { root }).some((issue) => /tempo change clock must be/.test(issue)));

  const duplicate = structuredClone(tuhu);
  duplicate.templateData.player.tracks[0].modulations = [
    { at: '1:00', bpm: 96 },
    { at: '01:00', bpm: 140 }
  ];
  assert.ok(validatePage(duplicate, { root }).some((issue) => /must not share the same clock position/.test(issue)));

  const badBpm = structuredClone(tuhu);
  badBpm.templateData.player.tracks[0].modulations = [{ at: '1:00', bpm: 5 }];
  assert.ok(validatePage(badBpm, { root }).some((issue) => /tempo change bpm must be a number from 40 to 240/.test(issue)));

  const notAList = structuredClone(tuhu);
  notAList.templateData.player.tracks[0].modulations = { at: '1:00', bpm: 96 };
  assert.ok(validatePage(notAList, { root }).some((issue) => /modulations must be a list/.test(issue)));
});

test('the renderer emits sanitized beat settings and omits invalid ones', () => {
  const html = renderAlbumPlayer(structuredClone(tuhu));
  assert.match(html, /"bpm":82/);
  assert.match(html, /"bpm":122\.486/);
  assert.match(html, /"modulations":\[\{"at":"00:20","bpm":122\.486\}\]/);
  assert.match(html, /"flashBeats":\[1,3\]/);

  const invalid = structuredClone(tuhu);
  for (const track of invalid.templateData.player.tracks) {
    track.bpm = 5;
    track.flashBeats = [1, 9, 1];
  }
  const invalidHtml = renderAlbumPlayer(invalid);
  assert.doesNotMatch(invalidHtml, /"bpm":5/);
  assert.doesNotMatch(invalidHtml, /"flashBeats":\[/);

  assert.doesNotMatch(renderAlbumPlayer(structuredClone(earlyBird)), /"bpm"|"flashBeats"/);
});

test('Studio and Tina expose per-song palette, tempo and effect controls', () => {
  assert.ok(studio.includes(`data-path="'+path+'.color1"`), 'Studio colour 1 control');
  assert.ok(studio.includes(`data-path="'+path+'.color2"`), 'Studio colour 2 control');
  assert.ok(studio.includes(`data-path="'+modPath+'.at"`), 'Studio tempo clock control');
  assert.ok(studio.includes(`data-path="'+modPath+'.bpm"`), 'Studio tempo BPM control');
  assert.ok(studio.includes(`data-add-array="'+path+'.modulations"`), 'Studio add tempo change control');
  assert.ok(studio.includes(`data-remove-array="'+path+'.modulations"`), 'Studio remove tempo change control');
  assert.ok(studio.includes(`data-path="'+path+'.bpm"`), 'Studio base BPM control');
  assert.ok(studio.includes(`step="0.001" data-path="'+path+'.bpm"`), 'Studio base BPM accepts decimals');
  assert.ok(studio.includes(`step="0.001" data-path="'+modPath+'.bpm"`), 'Studio tempo BPM accepts decimals');
  assert.ok(studio.includes(`data-beat-toggle="'+index+'"`), 'Studio beat toggles');
  assert.ok(studio.includes(`data-path="'+fxPath+'.'+key+'"`), 'Studio effect toggle path');
  assert.ok(studio.includes(`data-path="'+path+'.audioUrl"`), 'Studio audio URL control');
  assert.match(studio, /class="player-track-audio"/);
  assert.match(studio, /class="player-fx-grid"/);
  assert.match(studio, /class="toggle-field player-fx-row"/);
  assert.match(studio, /const fxDefault=\{cornerLights:true,impulse:true\}/);
  assert.match(studio, /function toggleTrackBeat\(index,beat,checked\)/);
  assert.match(studio, /if\(event\.target\.closest\('\[data-beat-toggle\]'\)\)return;/);

  assert.match(tina, /name: 'color1'/);
  assert.match(tina, /name: 'color2'/);
  assert.match(tina, /listField\('modulations'/);
  assert.match(tina, /objectField\('effects'/);
  assert.match(tina, /name: 'cornerLights'/);
  assert.match(tina, /name: 'metronome'/);
  assert.match(tina, /name: 'trailLength'/);
  assert.match(tina, /name: 'glowIntensity'/);
  assert.match(tina, /name: 'beatPulse'/);
  assert.match(tina, /name: 'starCount'/);
  assert.match(tina, /name: 'flashBeats'/);
  assert.ok(studio.includes("['trailLength','Light trail length'"), 'Studio trail length control');
  assert.ok(studio.includes("['glowIntensity','Glow intensity'"), 'Studio glow intensity control');
  assert.ok(studio.includes("['beatPulse','Beat pulse strength'"), 'Studio beat pulse control');
  assert.ok(studio.includes("['metronomeVolume','Metronome volume'"), 'Studio metronome volume control');

  assert.doesNotMatch(playerRenderer, /beat-picker|data-beat-picker/);
  assert.doesNotMatch(read('src/styles/site.css'), /beat-picker|beat-toggle/);
});

test('the JETSET rebrand is reverted and Tuhu reads as a receipt', () => {
  assert.equal(tuhu.templateData.player.windowTitle, 'FSFM.FM');
  assert.equal(earlyBird.templateData.player.windowTitle, 'FSFM Media Player');
  assert.doesNotMatch(playerRenderer, /JETSET RADIO/);
  assert.doesNotMatch(client, /JETSET RADIO/);
  assert.match(playerRenderer, /<small>FAKE SPACE FOG MACHINE<\/small>/);
  assert.equal(earlyBird.templateData.player.tracks.every((track) => track.bpm === undefined && track.flashBeats === undefined), true);
  assert.equal(earlyBird.templateData.player.tracks.every((track) => track.color1 === undefined && track.color2 === undefined), true);
});
