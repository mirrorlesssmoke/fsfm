(() => {
  'use strict';
  const root = document.querySelector('[data-album-player]');
  if (!root) return;

  let config;
  try {
    config = JSON.parse(root.querySelector('#albumPlayerData')?.textContent || '{}');
  } catch {
    const status = root.querySelector('#playerStatus');
    if (status) status.textContent = 'PLAYER CONFIGURATION COULD NOT BE READ';
    return;
  }

  const tracks = Array.isArray(config.tracks) ? config.tracks : [];
  const audio = root.querySelector('#albumAudio');
  const trackList = root.querySelector('#trackList');
  const playButton = root.querySelector('#playPause');
  const seekBar = root.querySelector('#seekBar');
  const currentTitle = root.querySelector('#currentTrackTitle');
  const trackCount = root.querySelector('#playerTrackCount');
  const currentTimeLabel = root.querySelector('#currentTime');
  const durationLabel = root.querySelector('#trackDuration');
  const playerStatus = root.querySelector('#playerStatus');
  const lyricPrevious = root.querySelector('#lyricPrevious');
  const lyricCurrent = root.querySelector('#lyricCurrent');
  const lyricNext = root.querySelector('#lyricNext');
  const lyricStatus = root.querySelector('#lyricStatus');
  const previousButton = root.querySelector('#previousTrack');
  const nextButton = root.querySelector('#nextTrack');
  if (!audio || !trackList || !playButton || !seekBar || !currentTitle || !trackCount || !currentTimeLabel || !durationLabel || !playerStatus || !lyricPrevious || !lyricCurrent || !lyricNext || !lyricStatus || !previousButton || !nextButton || !tracks.length) return;

  let currentIndex = 0;
  let currentLyrics = [];
  let currentLyricIndex = -1;
  let isSeeking = false;
  let lyricRequestId = 0;
  let durationFrame = 0;
  let durationFinished = false;

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  };
  const setStatus = (message) => { playerStatus.textContent = message; };
  /* Publish stops too: a failed play() or a track swap can avoid pause/ended,
     which used to leave the page faded out with nothing playing. */
  const publishPlaybackState = (playing) => document.dispatchEvent(new CustomEvent('album:playbackstate', {
    detail: { playing: Boolean(playing) }
  }));
  /* The duration column belongs to the Tkt receipt only. Other album
     players keep the original number + title rows. */
  const receiptPlayer = Boolean(root.closest?.('.variant-tkt-player') || document.body?.getAttribute('data-page-slug') === 'tkt');
  /* The receipt's bottom strip is a readout only: the same rectangle fills as
     the track plays, with no handle or clickable playback bar. timeupdate is
     too coarse for a smooth fill, so playback advances it once per frame;
     only the real ended event is allowed to reach 100%. */
  const setDurationProgress = (timeOverride) => {
    if (!receiptPlayer) return;
    if (durationFinished) {
      root.style.setProperty('--tkt-duration-progress', '100.000%');
      return;
    }
    const elapsed = Number.isFinite(timeOverride) ? timeOverride : (audio.currentTime || 0);
    const ratio = Number.isFinite(audio.duration) && audio.duration > 0
      ? Math.min(0.999, Math.max(0, elapsed / audio.duration))
      : 0;
    root.style.setProperty('--tkt-duration-progress', `${(ratio * 100).toFixed(3)}%`);
  };
  function stopDurationLoop() {
    if (!durationFrame) return;
    window.cancelAnimationFrame?.(durationFrame);
    durationFrame = 0;
  }
  function startDurationLoop() {
    if (!receiptPlayer || durationFrame) return;
    const advance = () => {
      durationFrame = 0;
      if (audio.paused || durationFinished) return;
      setDurationProgress();
      durationFrame = window.requestAnimationFrame?.(advance) || 0;
    };
    durationFrame = window.requestAnimationFrame?.(advance) || 0;
  }
  /* Authored master lengths win; placeholder audio metadata only fills rows
     that have no authored duration, so shared placeholder files cannot lie
     about the real album. */
  const updateDurationsFromAudio = () => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const label = formatTime(audio.duration);
    trackList.querySelectorAll('.track-link').forEach((row, index) => {
      const cell = row.querySelector('.track-duration');
      if (cell && (!tracks[index]?.duration || cell.textContent === '--:--')) cell.textContent = label;
    });
    const total = trackList.querySelector('.track-total-value');
    if (total && total.textContent === '--:--') {
      const fallback = formatTime(audio.duration * tracks.length);
      total.textContent = fallback;
      trackList.setAttribute('data-track-total', fallback);
    }
  };

  function parseLrc(text) {
    const parsed = [];
    String(text).split(/\r?\n/).forEach((line) => {
      const match = line.match(/^\[(\d+):(\d{2})(?:[.](\d{1,3}))?\](.*)$/);
      if (!match) return;
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = match[3] ? Number(`0.${match[3]}`) : 0;
      const words = (match[4] || '').trim();
      if (words) parsed.push({ time: minutes * 60 + seconds + fraction, text: words });
    });
    return parsed.sort((a, b) => a.time - b.time);
  }

  function setLyricText(element, value) { element.textContent = value || ''; }
  function animateLyricLine() {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    lyricCurrent.classList.remove('line-enter');
    void lyricCurrent.offsetWidth;
    lyricCurrent.classList.add('line-enter');
  }
  function findLyricIndex(time) {
    let low = 0, high = currentLyrics.length - 1, found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (currentLyrics[mid].time <= time) { found = mid; low = mid + 1; }
      else high = mid - 1;
    }
    return found;
  }

  function syncLyrics(timeOverride) {
    const time = Number.isFinite(timeOverride) ? timeOverride : (audio.currentTime || 0);
    const track = tracks[currentIndex];
    const instrumental = Boolean(track?.instrumental);
    // Instrumental tracks may still have an LRC for the ♪ screen, but their
    // status never changes to a lyric-loading error or a long-gap message.
    // [Jesse + OpenCode, 2026-11-26]
    if (!currentLyrics.length) {
      setLyricText(lyricPrevious, '');
      setLyricText(lyricCurrent, instrumental ? '♪' : 'LYRICS UNAVAILABLE');
      setLyricText(lyricNext, '');
      lyricCurrent.classList.remove('line-enter');
      lyricStatus.classList.toggle('instrumental', instrumental);
      lyricStatus.textContent = instrumental ? 'INSTRUMENTAL TRACK' : 'LYRIC FILE COULD NOT BE LOADED';
      return;
    }

    const found = findLyricIndex(time);
    const next = found + 1 < currentLyrics.length ? currentLyrics[found + 1] : null;
    const changed = found !== currentLyricIndex;
    if (changed) currentLyricIndex = found;

    if (found < 0) {
      setLyricText(lyricPrevious, '');
      setLyricText(lyricCurrent, '♪');
      setLyricText(lyricNext, currentLyrics[0].text);
      if (changed) animateLyricLine();
      const introIsLong = currentLyrics[0].time >= 15 && time >= 15;
      lyricStatus.classList.toggle('instrumental', instrumental || introIsLong);
      lyricStatus.textContent = instrumental ? 'INSTRUMENTAL TRACK' : (introIsLong ? `[ ${formatTime(time)} · … ]` : ' ');
      return;
    }

    const active = currentLyrics[found];
    const nextTime = next ? next.time : (Number.isFinite(audio.duration) ? audio.duration : active.time + 5);
    const span = Math.max(0.001, nextTime - active.time);
    const elapsed = Math.max(0, time - active.time);
    const instrumentalGap = span >= 15 && elapsed >= 15 && time < nextTime;

    if (changed) {
      setLyricText(lyricPrevious, found > 0 ? currentLyrics[found - 1].text : '');
      setLyricText(lyricCurrent, active.text);
      setLyricText(lyricNext, next ? next.text : '');
      animateLyricLine();
    }
    // The active line is fully lit. Only a line change triggers the short glow;
    // there is no per-frame fill width to animate. [Jesse + OpenCode, 2026-11-25]
    lyricStatus.classList.toggle('instrumental', instrumental || instrumentalGap);
    lyricStatus.textContent = instrumental ? 'INSTRUMENTAL TRACK' : (instrumentalGap ? `[ ${formatTime(time)} · … ]` : ' ');
  }

  function renderTrackList() {
    /* The Tkt receipt keeps its transport and total row after the track
       buttons. Rebuild only the buttons; the static receipt children survive
       every track change. Other players keep the original empty rebuild. */
    const receiptExtras = receiptPlayer
      ? [...trackList.children].filter((child) => child.className !== 'track-link')
      : [];
    const buttons = tracks.map((track, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'track-link';
      button.setAttribute('aria-pressed', index === currentIndex ? 'true' : 'false');
      const number = document.createElement('span');
      number.className = 'track-number';
      number.textContent = String(index + 1).padStart(2, '0');
      const name = document.createElement('span');
      name.className = 'track-name';
      name.textContent = track.title;
      const cells = [number, name];
      if (receiptPlayer) {
        const duration = document.createElement('span');
        duration.className = 'track-duration';
        duration.textContent = track.duration || '--:--';
        cells.push(duration);
      }
      button.append(...cells);
      button.addEventListener('click', () => selectTrack(index, !audio.paused));
      return button;
    });
    trackList.replaceChildren(...buttons, ...receiptExtras);
  }
  function updateTrackDisplay() {
    const track = tracks[currentIndex];
    currentTitle.textContent = track.title;
    trackCount.textContent = `TRACK ${String(currentIndex + 1).padStart(2, '0')} / ${String(tracks.length).padStart(2, '0')}`;
    durationLabel.textContent = formatTime(audio.duration);
    currentTimeLabel.textContent = '0:00';
    seekBar.value = '0';
    stopDurationLoop();
    durationFinished = false;
    setDurationProgress(0);
    currentLyricIndex = -1;
    syncLyrics();
    renderTrackList();
  }
  async function loadTrackLyrics(track) {
    const requestId = ++lyricRequestId;
    currentLyrics = [];
    currentLyricIndex = -1;
    if (!track.lyrics) {
      syncLyrics();
      return;
    }
    lyricStatus.textContent = track.instrumental ? 'INSTRUMENTAL TRACK' : 'LOADING LYRIC TIMINGS';
    try {
      const response = await fetch(track.lyrics, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      if (requestId !== lyricRequestId) return;
      currentLyrics = parseLrc(text);
      syncLyrics();
    } catch {
      if (requestId !== lyricRequestId) return;
      currentLyrics = [];
      if (track.instrumental) { syncLyrics(); return; }
      setLyricText(lyricCurrent, 'LYRICS UNAVAILABLE');
      lyricStatus.textContent = 'CHECK THAT THE LRC FILE IS DEPLOYED';
    }
  }
  function startPlayback() {
    if (audio.ended) { durationFinished = false; setDurationProgress(0); }
    const attempt = audio.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => { setStatus(`PLAYING · ${tracks[currentIndex].title}`); publishPlaybackState(true); })
        .catch(() => { setStatus('PLAYBACK FAILED · CHECK THE AUDIO FILE URL OR FORMAT'); publishPlaybackState(false); });
    }
  }
  function selectTrack(index, autoPlay) {
    currentIndex = (index + tracks.length) % tracks.length;
    const track = tracks[currentIndex];
    audio.pause();
    publishPlaybackState(false);
    currentLyrics = [];
    currentLyricIndex = -1;
    audio.src = track.src;
    audio.load();
    root.setAttribute('data-track-index', String(currentIndex));
    document.dispatchEvent(new CustomEvent('album:trackchange', {
      detail: { index: currentIndex, title: track.title }
    }));
    updateTrackDisplay();
    loadTrackLyrics(track);
    setStatus(`READY · ${track.title}`);
    if (autoPlay) startPlayback();
  }
  function updatePlayButton() {
    const playing = !audio.paused;
    playButton.textContent = playing ? '❚❚' : '▶';
    playButton.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    playButton.title = playing ? 'Pause' : 'Play';
  }

  playButton.addEventListener('click', () => { if (audio.paused) startPlayback(); else audio.pause(); });
  previousButton.addEventListener('click', () => {
    if (audio.currentTime > 5) {
      audio.currentTime = 0;
      durationFinished = false;
      setDurationProgress(0);
      return;
    }
    selectTrack(currentIndex - 1, !audio.paused);
  });
  nextButton.addEventListener('click', () => selectTrack(currentIndex + 1, !audio.paused));
  audio.addEventListener('play', () => { updatePlayButton(); startDurationLoop(); });
  audio.addEventListener('pause', () => { stopDurationLoop(); updatePlayButton(); setDurationProgress(); publishPlaybackState(false); });
  audio.addEventListener('ended', () => {
    stopDurationLoop();
    if (config.autoAdvance !== false && currentIndex < tracks.length - 1) selectTrack(currentIndex + 1, true);
    else { durationFinished = true; setDurationProgress(); updatePlayButton(); setStatus('ALBUM PLAYBACK COMPLETE'); }
  });
  audio.addEventListener('loadedmetadata', () => { durationLabel.textContent = formatTime(audio.duration); updateDurationsFromAudio(); setDurationProgress(); syncLyrics(); });
  audio.addEventListener('timeupdate', () => {
    currentTimeLabel.textContent = formatTime(audio.currentTime);
    if (!isSeeking && Number.isFinite(audio.duration) && audio.duration > 0) seekBar.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    setDurationProgress();
    syncLyrics();
  });
  audio.addEventListener('error', () => { setStatus('AUDIO COULD NOT LOAD · CHECK THE REPOSITORY URL'); publishPlaybackState(false); });
  seekBar.addEventListener('input', () => {
    isSeeking = true;
    durationFinished = false;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      const seconds = (Number(seekBar.value) / 1000) * audio.duration;
      currentTimeLabel.textContent = formatTime(seconds);
      setDurationProgress(seconds);
      syncLyrics(seconds);
    }
  });
  seekBar.addEventListener('change', () => {
    durationFinished = false;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = (Number(seekBar.value) / 1000) * audio.duration;
      setDurationProgress(audio.currentTime);
    }
    isSeeking = false;
  });

  selectTrack(0, false);
})();
