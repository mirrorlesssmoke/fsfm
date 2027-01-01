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

  const isTeb = document.body?.getAttribute('data-page-slug') === 'teb';
  const seekBarIsInput = seekBar.tagName ? seekBar.tagName === 'INPUT' : typeof seekBar.value === 'string';
  const idleGlyph = isTeb ? '....' : '♪';
  let currentIndex = 0;
  let currentLyrics = [];
  let currentLyricIndex = -1;
  let isSeeking = false;
  let lyricRequestId = 0;
  let durationFrame = 0;
  let durationFinished = false;
  let switchingTrack = false;
  let continuingAlbum = false;
  let lastPreviousLyric = '';
  let lyricsAvailableAfter = 0;
  let unavailableTimer = null;
  let countdownMode = false;

  /* Remember the last track and playback position per page so a visitor can
     pick up where they left off (handy on the 9-minute tracks). Stored in
     localStorage, throttled while playing, and cleared when a track finishes. */
  const progressKey = `fsfm_album_progress_${document.body?.getAttribute('data-page-slug') || 'album'}`;
  let savedProgress = {};
  let lastProgressSave = 0;
  const readSavedProgress = () => {
    try { savedProgress = JSON.parse(window.localStorage?.getItem(progressKey) || '{}') || {}; }
    catch { savedProgress = {}; }
    if (!savedProgress || typeof savedProgress !== 'object') savedProgress = {};
    if (!savedProgress.times || typeof savedProgress.times !== 'object') savedProgress.times = {};
  };
  const writeSavedProgress = () => {
    try { window.localStorage?.setItem(progressKey, JSON.stringify(savedProgress)); } catch {}
  };
  const rememberProgress = (force = false) => {
    if (!force && Date.now() - lastProgressSave < 4000) return;
    lastProgressSave = Date.now();
    savedProgress.index = currentIndex;
    const time = Number(audio.currentTime);
    if (Number.isFinite(audio.duration) && audio.duration > 0 && audio.duration - time < 2) {
      delete savedProgress.times[String(currentIndex)];
    } else if (Number.isFinite(time) && time >= 3) {
      savedProgress.times[String(currentIndex)] = Math.floor(time);
    }
    writeSavedProgress();
  };
  const restoreProgress = () => {
    const resumeAt = Number(savedProgress.times?.[String(currentIndex)]) || 0;
    if (resumeAt >= 3 && Number.isFinite(audio.duration) && resumeAt < audio.duration - 3) {
      try { audio.currentTime = resumeAt; } catch {}
      updateClock();
      setDurationProgress();
      syncLyrics();
    }
  };

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
    const whole = Math.floor(seconds);
    return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
  };
  const formatCountdown = (seconds) => {
    const whole = Math.max(0, Math.floor(Number(seconds) || 0));
    return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
  };
  /* Clicking the elapsed-time readout flips it to a [-mm:ss] remaining countdown
     (and back again). Only Early Bird exposes this readout as a toggle. */
  function updateClock(secondsOverride) {
    const elapsed = Number.isFinite(secondsOverride) ? secondsOverride : (audio.currentTime || 0);
    if (countdownMode && Number.isFinite(audio.duration) && audio.duration > 0) {
      currentTimeLabel.textContent = `-${formatCountdown(audio.duration - elapsed)}`;
    } else {
      currentTimeLabel.textContent = formatTime(elapsed);
    }
  }
  if (isTeb) {
    currentTimeLabel.classList.add('clock-toggle');
    currentTimeLabel.setAttribute('title', 'Click to switch between elapsed and remaining time');
    currentTimeLabel.setAttribute('aria-label', 'Elapsed time; click to show remaining time');
    currentTimeLabel.addEventListener('click', () => {
      countdownMode = !countdownMode;
      currentTimeLabel.setAttribute('aria-pressed', String(countdownMode));
      currentTimeLabel.setAttribute('title', countdownMode ? 'Click to show elapsed time' : 'Click to show remaining time');
      updateClock();
    });
  }
  /* Early Bird keeps the player quiet: no "PLAYING · ..." / "READY · ..." ticker,
     but real load and playback errors still surface. [Jesse + OpenCode, 2026-12-27] */
  const setStatus = (message) => {
    if (isTeb && /^(?:PLAYING · |READY · )/.test(message)) { playerStatus.textContent = ''; return; }
    playerStatus.textContent = message;
  };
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
    if (!receiptPlayer && !isTeb) return;
    const progressVar = isTeb ? '--teb-progress' : '--tkt-duration-progress';
    if (durationFinished) {
      root.style.setProperty(progressVar, '100.000%');
      return;
    }
    const elapsed = Number.isFinite(timeOverride) ? timeOverride : (audio.currentTime || 0);
    const ratio = Number.isFinite(audio.duration) && audio.duration > 0
      ? Math.min(0.999, Math.max(0, elapsed / audio.duration))
      : 0;
    root.style.setProperty(progressVar, `${(ratio * 100).toFixed(3)}%`);
  };
  function stopDurationLoop() {
    if (!durationFrame) return;
    window.cancelAnimationFrame?.(durationFrame);
    durationFrame = 0;
  }
  /* timeupdate fires only ~4x/sec, which made the clock, countdown and lyrics
     jump in 2-3s groups once real CD-quality WAVs replaced the short loop.
     Early Bird advances those on the same once-per-frame loop as the bar.
     [Jesse + OpenCode, 2026-12-28] */
  function startDurationLoop() {
    if ((!receiptPlayer && !isTeb) || durationFrame) return;
    const advance = () => {
      durationFrame = 0;
      if (audio.paused || durationFinished) return;
      setDurationProgress();
      if (isTeb) {
        updateClock();
        syncLyrics();
      }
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
  /* On Early Bird, played lines that would wrap past one line are cut with the
     album's signature "...." instead of a browser ellipsis. */
  function setPreviousLyric(value) {
    lastPreviousLyric = value || '';
    lyricPrevious.textContent = lastPreviousLyric;
    if (!isTeb || !lastPreviousLyric || !lyricPrevious.clientWidth) return;
    if (lyricPrevious.scrollWidth <= lyricPrevious.clientWidth) return;
    let low = 0, high = lastPreviousLyric.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      lyricPrevious.textContent = `${lastPreviousLyric.slice(0, mid).trimEnd()}....`;
      if (lyricPrevious.scrollWidth <= lyricPrevious.clientWidth) low = mid;
      else high = mid - 1;
    }
    lyricPrevious.textContent = low > 0 ? `${lastPreviousLyric.slice(0, low).trimEnd()}....` : '....';
  }
  window.addEventListener?.('resize', () => { if (isTeb) setPreviousLyric(lastPreviousLyric); }, { passive: true });
  /* Early Bird's [-mm:ss] countdown dims as it approaches -00:00. */
  function setCountdownFade(remaining) {
    if (!isTeb) return;
    const fade = Math.max(.12, Math.min(1, (Number(remaining) || 0) / 10));
    lyricStatus.style.setProperty('--teb-countdown-fade', fade.toFixed(2));
  }
  function animateLyricLine() {
    // Early Bird disables the line-enter animation in CSS; skipping the forced
    // reflow here keeps the per-frame lyric clock off the layout path.
    if (isTeb || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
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
    setCountdownFade(10);
    const track = tracks[currentIndex];
    const instrumental = Boolean(track?.instrumental);
    // Instrumental tracks may still have an LRC for the ♪ screen, but their
    // status never changes to a lyric-loading error or a long-gap message.
    // [Jesse + OpenCode, 2026-11-26]
    if (!currentLyrics.length) {
      const waiting = Date.now() < lyricsAvailableAfter;
      setPreviousLyric('');
      setLyricText(lyricCurrent, instrumental ? idleGlyph : (waiting ? (isTeb ? idleGlyph : ' ') : 'LYRICS UNAVAILABLE'));
      setLyricText(lyricNext, '');
      lyricCurrent.classList.remove('line-enter');
      lyricStatus.classList.toggle('instrumental', instrumental);
      lyricStatus.textContent = instrumental ? 'INSTRUMENTAL TRACK' : (waiting ? ' ' : 'LYRIC FILE COULD NOT BE LOADED');
      return;
    }

    const found = findLyricIndex(time);
    const next = found + 1 < currentLyrics.length ? currentLyrics[found + 1] : null;
    const changed = found !== currentLyricIndex;
    if (changed) currentLyricIndex = found;

    if (found < 0) {
      setPreviousLyric('');
      setLyricText(lyricCurrent, idleGlyph);
      setLyricText(lyricNext, currentLyrics[0].text);
      if (changed) animateLyricLine();
      const introIsLong = currentLyrics[0].time >= 15 && time >= 15;
      lyricStatus.classList.toggle('instrumental', instrumental || introIsLong);
      const introRemaining = Math.max(0, currentLyrics[0].time - time);
      const introNote = isTeb
        ? `[-${formatCountdown(introRemaining)}]`
        : `[${formatTime(time)}]`;
      lyricStatus.textContent = instrumental ? 'INSTRUMENTAL TRACK' : (introIsLong ? introNote : ' ');
      setCountdownFade(introRemaining);
      return;
    }

    const active = currentLyrics[found];
    const nextTime = next ? next.time : (Number.isFinite(audio.duration) ? audio.duration : active.time + 5);
    const span = Math.max(0.001, nextTime - active.time);
    const elapsed = Math.max(0, time - active.time);
    const instrumentalGap = span >= 15 && elapsed >= 15 && time < nextTime;

    if (changed) {
      setPreviousLyric(found > 0 ? currentLyrics[found - 1].text : '');
      setLyricText(lyricCurrent, active.text);
      setLyricText(lyricNext, next ? next.text : '');
      animateLyricLine();
    }
    // The active line is fully lit. Only a line change triggers the short glow;
    // there is no per-frame fill width to animate. [Jesse + OpenCode, 2026-11-25]
    lyricStatus.classList.toggle('instrumental', instrumental || instrumentalGap);
    const gapRemaining = Math.max(0, nextTime - time);
    const gapNote = isTeb
      ? `[-${formatCountdown(gapRemaining)}]`
      : `[${formatTime(time)}]`;
    lyricStatus.textContent = instrumental ? 'INSTRUMENTAL TRACK' : (instrumentalGap ? gapNote : ' ');
    setCountdownFade(instrumentalGap ? gapRemaining : 10);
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
      button.addEventListener('click', () => {
        const keepPlaying = !audio.paused;
        selectTrack(index, keepPlaying, keepPlaying);
      });
      return button;
    });
    /* Keep the receipt's column header above the rows even though the client
       rebuilds track buttons on every selection. */
    const header = receiptExtras.find((child) => child.classList?.contains('track-list-head'));
    const footer = receiptExtras.filter((child) => child !== header);
    trackList.replaceChildren(...(header ? [header] : []), ...buttons, ...footer);
  }
  function updateTrackDisplay() {
    const track = tracks[currentIndex];
    currentTitle.textContent = track.title;
    publishMediaMetadata();
    trackCount.textContent = `TRACK ${String(currentIndex + 1).padStart(2, '0')} / ${String(tracks.length).padStart(2, '0')}`;
    durationLabel.textContent = formatTime(audio.duration);
    updateClock(0);
    if (seekBarIsInput) seekBar.value = '0';
    stopDurationLoop();
    durationFinished = false;
    setDurationProgress(0);
    currentLyricIndex = -1;
    setPreviousLyric('');
    syncLyrics();
    renderTrackList();
  }
  function armUnavailableNotice(requestId) {
    /* A slow fetch or a track swap used to flash "LYRICS UNAVAILABLE" for a
       frame. Wait 5 seconds before admitting the lyrics are truly missing. */
    lyricsAvailableAfter = Date.now() + 5000;
    window.clearTimeout?.(unavailableTimer);
    unavailableTimer = window.setTimeout?.(() => {
      if (requestId === lyricRequestId) syncLyrics();
    }, 5000);
  }
  async function loadTrackLyrics(track) {
    const requestId = ++lyricRequestId;
    window.clearTimeout?.(unavailableTimer);
    lyricsAvailableAfter = Date.now() + 5000;
    currentLyrics = [];
    currentLyricIndex = -1;
    if (!track.lyrics) {
      armUnavailableNotice(requestId);
      syncLyrics();
      return;
    }
    lyricStatus.textContent = track.instrumental ? 'INSTRUMENTAL TRACK' : (isTeb ? idleGlyph : ' ');
    try {
      const response = await fetch(track.lyrics, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      if (requestId !== lyricRequestId) return;
      currentLyrics = parseLrc(text);
      lyricsAvailableAfter = 0;
      syncLyrics();
    } catch {
      if (requestId !== lyricRequestId) return;
      currentLyrics = [];
      if (track.instrumental) { lyricsAvailableAfter = 0; syncLyrics(); return; }
      armUnavailableNotice(requestId);
      syncLyrics();
    }
  }
  function finishTrackSwitch() { switchingTrack = false; continuingAlbum = false; }
  function startPlayback() {
    if (audio.ended) { durationFinished = false; setDurationProgress(0); }
    const attempt = audio.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => { finishTrackSwitch(); setStatus(`PLAYING · ${tracks[currentIndex].title}`); publishPlaybackState(true); })
        .catch(() => { finishTrackSwitch(); setStatus('PLAYBACK FAILED · CHECK THE AUDIO FILE URL OR FORMAT'); publishPlaybackState(false); });
    }
  }
  /* The `continuing` flag marks album playback crossing a track boundary. The
     page keeps its playing state through the swap instead of treating it as a
     stop and restart, so the Early Bird vignette never flickers between songs.
     [Jesse + OpenCode, 2026-12-27] */
  function selectTrack(index, autoPlay, continuing = false) {
    rememberProgress(true);
    currentIndex = (index + tracks.length) % tracks.length;
    savedProgress.index = currentIndex;
    writeSavedProgress();
    const track = tracks[currentIndex];
    switchingTrack = true;
    continuingAlbum = Boolean(continuing);
    /* Arm the 5s grace before updateTrackDisplay() calls syncLyrics(), otherwise
       the very first frame of a track swap can flash "LYRICS UNAVAILABLE". */
    lyricRequestId += 1;
    window.clearTimeout?.(unavailableTimer);
    lyricsAvailableAfter = Date.now() + 5000;
    audio.pause();
    if (!continuingAlbum) publishPlaybackState(false);
    currentLyrics = [];
    currentLyricIndex = -1;
    audio.src = track.src;
    audio.load();
    root.setAttribute('data-track-index', String(currentIndex));
    document.dispatchEvent(new CustomEvent('album:trackchange', {
      detail: { index: currentIndex, title: track.title, continuing: continuingAlbum }
    }));
    updateTrackDisplay();
    loadTrackLyrics(track);
    setStatus(`READY · ${track.title}`);
    if (autoPlay) startPlayback();
    else finishTrackSwitch();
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
    const keepPlaying = !audio.paused;
    selectTrack(currentIndex - 1, keepPlaying, keepPlaying);
  });
  nextButton.addEventListener('click', () => {
    const keepPlaying = !audio.paused;
    selectTrack(currentIndex + 1, keepPlaying, keepPlaying);
  });
  audio.addEventListener('play', () => {
    publishPlaybackState(true); updatePlayButton(); startDurationLoop();
    if (mediaSession) mediaSession.playbackState = 'playing';
    publishMediaMetadata();
  });
  audio.addEventListener('pause', () => {
    stopDurationLoop(); updatePlayButton(); setDurationProgress();
    rememberProgress(true);
    if (mediaSession) mediaSession.playbackState = 'paused';
    if (!switchingTrack) publishPlaybackState(false);
  });
  audio.addEventListener('ended', () => {
    stopDurationLoop();
    delete savedProgress.times[String(currentIndex)];
    writeSavedProgress();
    if (config.autoAdvance !== false && currentIndex < tracks.length - 1) selectTrack(currentIndex + 1, true, true);
    else { durationFinished = true; setDurationProgress(); updatePlayButton(); setStatus('ALBUM PLAYBACK COMPLETE'); }
  });
  audio.addEventListener('loadedmetadata', () => {
    durationLabel.textContent = formatTime(audio.duration);
    updateDurationsFromAudio();
    restoreProgress();
    setDurationProgress();
    syncLyrics();
  });
  audio.addEventListener('timeupdate', () => {
    updateClock();
    if (seekBarIsInput && !isSeeking && Number.isFinite(audio.duration) && audio.duration > 0) seekBar.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    setDurationProgress();
    syncLyrics();
    rememberProgress();
    publishMediaPosition();
  });
  audio.addEventListener('error', () => { finishTrackSwitch(); setStatus('AUDIO COULD NOT LOAD · CHECK THE REPOSITORY URL'); publishPlaybackState(false); });
  if (seekBarIsInput) {
    seekBar.addEventListener('input', () => {
      isSeeking = true;
      durationFinished = false;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const seconds = (Number(seekBar.value) / 1000) * audio.duration;
        updateClock(seconds);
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
  }

  /* #1 Media Session: OS notification bar / lockscreen / Bluetooth controls
     with real album art and metadata. Only this shared album player registers
     it; header sound effects and tags never appear in media controls. */
  const mediaSession = typeof navigator !== 'undefined' ? navigator.mediaSession : null;
  const artworkNode = root.querySelector('.player-artwork');
  const artworkUrl = (() => {
    const raw = artworkNode?.getAttribute?.('src') || document.querySelector?.('meta[property="og:image"]')?.content || '';
    if (!raw) return '';
    try { return new URL(raw, window.location?.href || 'https://fsfm.port82.net/').href; }
    catch { return raw; }
  })();
  const publishMediaMetadata = () => {
    if (!mediaSession || typeof window.MediaMetadata !== 'function') return;
    const track = tracks[currentIndex];
    try {
      mediaSession.metadata = new window.MediaMetadata({
        title: track.title,
        artist: 'Fake Space Fog Machine',
        album: isTeb ? 'The Early Bird....' : 'The Kebab Tape',
        ...(artworkUrl ? { artwork: [{ src: artworkUrl, sizes: '512x512', type: 'image/webp' }] } : {})
      });
    } catch {}
  };
  const publishMediaPosition = () => {
    if (!mediaSession?.setPositionState) return;
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    try {
      mediaSession.setPositionState({
        duration: audio.duration,
        playbackRate: 1,
        position: Math.min(audio.duration, Math.max(0, audio.currentTime || 0))
      });
    } catch {}
  };
  if (mediaSession) {
    const handlers = {
      play: () => { if (!audio.paused) return; startPlayback(); },
      pause: () => { if (audio.paused) return; audio.pause(); },
      previoustrack: () => previousButton.click(),
      nexttrack: () => nextButton.click(),
      seekto: (event) => {
        if (!Number.isFinite(event?.seekTime)) return;
        audio.currentTime = Math.max(0, Math.min(audio.duration || event.seekTime, event.seekTime));
        updateClock(); setDurationProgress(); syncLyrics();
      },
      seekbackward: (event) => { audio.currentTime = Math.max(0, (audio.currentTime || 0) - (event.seekOffset || 10)); },
      seekforward: (event) => { audio.currentTime = Math.min(audio.duration || Infinity, (audio.currentTime || 0) + (event.seekOffset || 10)); }
    };
    for (const [action, handler] of Object.entries(handlers)) {
      try { mediaSession.setActionHandler(action, handler); } catch {}
    }
  }

  /* #2 Keyboard shortcuts on album pages only. Focused controls keep their
     native keys so Space on a button doesn't double-fire. */
  document.addEventListener?.('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
    if (event.key === ' ' || event.code === 'Space') {
      event.preventDefault();
      if (audio.paused) startPlayback(); else audio.pause();
    } else if (event.key === 'ArrowLeft' && Number.isFinite(audio.duration)) {
      event.preventDefault();
      audio.currentTime = Math.max(0, (audio.currentTime || 0) - 10);
      updateClock(); setDurationProgress(); syncLyrics(); rememberProgress(true);
    } else if (event.key === 'ArrowRight' && Number.isFinite(audio.duration)) {
      event.preventDefault();
      audio.currentTime = Math.min(audio.duration, (audio.currentTime || 0) + 10);
      updateClock(); setDurationProgress(); syncLyrics(); rememberProgress(true);
    } else if (event.key === 'n' || event.key === 'N') {
      nextButton.click();
    } else if (event.key === 'p' || event.key === 'P') {
      previousButton.click();
    } else if (isTeb && (event.key === 'c' || event.key === 'C')) {
      currentTimeLabel.click();
    }
  });

  window.addEventListener?.('beforeunload', () => rememberProgress(true));
  readSavedProgress();
  const savedIndex = Number(savedProgress.index);
  const initialIndex = Number.isInteger(savedIndex) && savedIndex >= 0 && savedIndex < tracks.length ? savedIndex : 0;
  selectTrack(initialIndex, false);
})();
