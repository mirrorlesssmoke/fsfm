(function(){
  'use strict';

  // Minimize collapses a window to its title bar. Closing the hero exits FSFM
  // by replacing this tab's current history entry with the CMS-configured destination.
  // Browsers block scripts from closing tabs that were not opened by script.
  var shutdown = document.getElementById('fsfmShutdown');
  var homeRuntime = window.__FSFM_HOME_RUNTIME__ || {};
  var labels = homeRuntime.labels || {};
  var gadgetLabels = homeRuntime.gadgetLabels || {};
  var shutdownStarted = false;
  window.__fsfmShutdownRedirectUrl = (window.__FSFM_HOME_RUNTIME__ && window.__FSFM_HOME_RUNTIME__.shutdownRedirectUrl) || 'https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg';
  function shutdownDesktop(){
    if(shutdownStarted) return;
    shutdownStarted = true;
    if(shutdown) shutdown.hidden=false;
    var shutdownTitle = document.getElementById('shutdownTitle');
    var shutdownMessage = document.getElementById('shutdownMessage');
    if(shutdownTitle && labels.shutdownTitle) shutdownTitle.textContent = labels.shutdownTitle;
    if(shutdownMessage && labels.shutdownMessage) shutdownMessage.textContent = labels.shutdownMessage;
    document.body.classList.add('fsfm-shutdown-active');
    document.title='Goodnight | Fake Space Fog Machine';
    window.setTimeout(function(){
      var destination = window.__fsfmShutdownRedirectUrl || 'https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg';
      try {
        var url = new URL(destination, document.baseURI);
        if(url.protocol === 'https:' || url.protocol === 'http:') window.location.replace(url.href);
        else window.location.replace('https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg');
      } catch(e) { window.location.replace('https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg'); }
    }, 650);
  }
  function closeWindow(button){
    var win=button.closest('.aero-window, .content-window, .vista-window');
    if(!win || win.hasAttribute('data-vista-window')) return;
    if(win.classList.contains('hero-window')) { shutdownDesktop(); return; }
    if(win.id==='funWidgetMusic') {
      var player=document.getElementById('homeMusicAudio');
      if(player){player.pause();player.currentTime=0;}
    }
    win.hidden=true;
  }
  document.querySelectorAll('[data-window-action="close"]').forEach(function(button){
    button.addEventListener('click',function(){closeWindow(button);});
  });
  document.querySelectorAll('[data-window-action="minimize"]').forEach(function(button){
    button.addEventListener('click',function(){
      var win=button.closest('.aero-window, .content-window, .vista-window');
      if(!win || win.hasAttribute('data-vista-window')) return;
      var minimized=win.classList.toggle('window-minimized');
      button.textContent=minimized?'□':'−';
      button.setAttribute('aria-label',(minimized?'Restore ':'Minimize ')+(win.getAttribute('aria-label')||'window'));
      button.title=minimized?'Restore':'Minimize';
    });
  });
  // The roll is intentionally a one-click flourish, not an endless animation.
  var rollButton=document.getElementById('barrelRollButton');
  if(rollButton) rollButton.addEventListener('click',function(){
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var root=document.documentElement;
    if(root.classList.contains('fsfm-barrel-roll')) return;
    root.classList.add('fsfm-barrel-roll');
    root.addEventListener('animationend',function handler(){root.classList.remove('fsfm-barrel-roll');root.removeEventListener('animationend',handler);},{once:true});
  });

  // Slider midpoint (50) is the site's original bubble count; 0 turns bubbles off.
  var slider=document.getElementById('bubbleRateSlider');
  var output=document.getElementById('bubbleRateValue');
  function applyBubbleLevel(value){
    var level=Math.max(0,Math.min(100,Number(value)||0));
    if(typeof window.__fsfmSetBubbleFrequency==='function') window.__fsfmSetBubbleFrequency(level);
    if(output){
      if(level===0) output.textContent='OFF · 0';
      else if(level===50) output.textContent='DEFAULT · 1×';
      else output.textContent=(level/50).toFixed(1)+'×';
    }
  }
  if(slider){
    var savedLevel=null;
    try { savedLevel=localStorage.getItem('fsfm_bubble_frequency_v1'); } catch(e) {}
    if(savedLevel!==null && savedLevel!=='' && Number.isFinite(Number(savedLevel))) slider.value=String(Math.max(0,Math.min(100,Number(savedLevel))));
    applyBubbleLevel(slider.value);
    slider.addEventListener('input',function(){
      applyBubbleLevel(slider.value);
      try { localStorage.setItem('fsfm_bubble_frequency_v1',String(slider.value)); } catch(e) {}
    });
  }

  // Homepage easter egg: the taskbar orb is the only music switch. The radio
  // gadget stays in the protected HTML for compatibility, but is retired at
  // runtime and its audio element is reused here. [Jesse + OpenCode, 2026-11-26]
  var radioWidget=document.getElementById('gadget-radio');
  var audio=document.getElementById('homeMusicAudio');
  var orb=document.querySelector('.start-orb');
  if(radioWidget && audio && radioWidget.contains(audio)) document.body.appendChild(audio);
  if(radioWidget && radioWidget.parentNode) radioWidget.parentNode.removeChild(radioWidget);
  // A clean 4/4 loop flashes on beats 2 and 4. Beat phase is derived from
  // audio.currentTime so the glow cannot drift away from the track.
  var bpm=Math.max(40,Math.min(240,Number(homeRuntime.radioBpm)||82));
  var beatSeconds=60/bpm;
  var beatFrame=null;
  function stopBeatFlash(){
    if(beatFrame!==null){window.cancelAnimationFrame(beatFrame);beatFrame=null;}
    if(orb) orb.classList.remove('on-beat');
  }
  function paintBeatFlash(){
    if(!audio||audio.paused||!orb){beatFrame=null;return;}
    var beats=audio.currentTime/beatSeconds;
    var index=Math.floor(beats);
    var phase=beats-index;
    var onTwoOrFour=(index%4===1||index%4===3)&&phase<0.28;
    orb.classList.toggle('on-beat',onTwoOrFour);
    beatFrame=window.requestAnimationFrame(paintBeatFlash);
  }
  function setOrbState(playing){
    if(!orb) return;
    orb.classList.toggle('is-playing',!!playing);
    orb.setAttribute('aria-pressed',playing?'true':'false');
    orb.setAttribute('aria-label',playing?'Stop FSFM song':'Play FSFM song');
    orb.title=playing?'Stop FSFM song':'Play FSFM song';
    if(playing){if(beatFrame===null) beatFrame=window.requestAnimationFrame(paintBeatFlash);}
    else stopBeatFlash();
  }
  function toggleOrbPlayback(){
    if(!audio) return;
    if(audio.paused){
      try{audio.currentTime=0;}catch(e){}
      var promise=audio.play();
      if(promise && typeof promise.then==='function') promise.catch(function(){setOrbState(false);});
      setOrbState(true);
    } else {
      audio.pause();
      try{audio.currentTime=0;}catch(e){}
      setOrbState(false);
    }
  }
  if(orb && audio){
    orb.removeAttribute('aria-hidden');
    orb.setAttribute('role','button');
    orb.setAttribute('tabindex','0');
    orb.addEventListener('click',toggleOrbPlayback);
    orb.addEventListener('keydown',function(event){
      if(event.key==='Enter'||event.key===' '||event.key==='Spacebar'){event.preventDefault();toggleOrbPlayback();}
    });
    audio.loop=true;
    audio.addEventListener('play',function(){setOrbState(true);});
    audio.addEventListener('pause',function(){setOrbState(false);});
    audio.addEventListener('error',function(){setOrbState(false);orb.title='The audio file could not be loaded.';});
    setOrbState(false);
  }

  // Styled scrollbars stay out of the way until the pointer comes back to the
  // right edge, and remain visible for as long as it stays there.
  function showScrollbars(show){
    document.documentElement.classList.toggle('scrollbar-visible',!!show);
  }
  document.addEventListener('pointermove',function(event){
    showScrollbars(event.clientX>=window.innerWidth-64);
  },{passive:true});
  document.addEventListener('pointerleave',function(){showScrollbars(false);});

  // Purble Place opens in a dimmed, dismissible window over the homepage.
  var purbleOverlay=document.getElementById('purbleOverlay');
  var purbleOpen=document.getElementById('purbleOpenButton');
  var purbleClose=document.getElementById('purbleCloseButton');
  var purbleFrame=document.getElementById('purbleFrame');
  function lockPageForPurble(){
    var gutter=Math.max(0,window.innerWidth-document.documentElement.clientWidth);
    document.documentElement.style.setProperty('--purble-scrollbar-gutter',gutter+'px');
    document.body.classList.add('purble-open');
  }
  function unlockPageForPurble(){
    document.body.classList.remove('purble-open');
    document.documentElement.style.removeProperty('--purble-scrollbar-gutter');
  }
  function closePurble(){
    if(purbleOverlay && !purbleOverlay.hidden) purbleOverlay.hidden=true;
    unlockPageForPurble();
    if(purbleFrame) purbleFrame.src='about:blank';
  }
  if(purbleOpen && purbleOverlay) purbleOpen.addEventListener('click',function(){
    if(purbleFrame && purbleFrame.dataset.src) purbleFrame.src=purbleFrame.dataset.src;
    lockPageForPurble();
    purbleOverlay.hidden=false;
    if(purbleClose) purbleClose.focus();
  });
  if(purbleClose) purbleClose.addEventListener('click',closePurble);
  if(purbleOverlay) purbleOverlay.addEventListener('click',function(event){if(event.target===purbleOverlay) closePurble();});
  document.addEventListener('keydown',function(event){if(event.key==='Escape' && purbleOverlay && !purbleOverlay.hidden) closePurble();});

})();
