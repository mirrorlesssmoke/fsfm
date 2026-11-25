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

  // Homepage easter egg: the taskbar orb is the sound switch. The radio
  // gadget stays in the protected HTML for compatibility, but is retired at
  // runtime and its audio element is reused for Music mode.
  // [Jesse + OpenCode, 2026-11-26]
  var radioWidget=document.getElementById('gadget-radio');
  var audio=document.getElementById('homeMusicAudio');
  var orb=document.querySelector('.start-orb');
  if(radioWidget && audio && radioWidget.contains(audio)) document.body.appendChild(audio);
  if(radioWidget && radioWidget.parentNode) radioWidget.parentNode.removeChild(radioWidget);

  var sound=homeRuntime.soundPlayer || {};
  var soundEnabled=sound.enabled!==false;
  var soundMode=sound.mode==='sound-effect'?'sound-effect':'music';
  var musicLoop=sound.musicLoop!==false;
  var bpm=Math.max(40,Math.min(240,Number(sound.bpm)||82));
  var beatSeconds=60/bpm;
  var beatFrame=null;
  var lastBeatIndex=-1;
  var activeEffects=[];
  var effectUrls=Array.isArray(sound.effectUrls)?sound.effectUrls.filter(function(url){return typeof url==='string'&&url;}):[];
  var shuffle=!!sound.shuffle;
  var repeat=['cut','overlap','do-nothing'].indexOf(sound.repeatBehavior)>=0?sound.repeatBehavior:'cut';

  // Each 2 and 4 is a stab; its animation trails for exactly two beats, so the
  // next stab restarts it. Beat index comes from audio.currentTime and wraps
  // naturally with a seamless loop.
  function stopBeatFlash(){
    if(beatFrame!==null){window.cancelAnimationFrame(beatFrame);beatFrame=null;}
    lastBeatIndex=-1;
    if(orb){orb.classList.remove('on-beat');orb.style.removeProperty('--stab-seconds');}
  }
  function stabOrb(){
    if(!orb) return;
    orb.style.setProperty('--stab-seconds',(120/bpm)+'s');
    orb.classList.remove('on-beat');
    void orb.offsetWidth;
    orb.classList.add('on-beat');
  }
  function paintBeatFlash(){
    if(!audio||audio.paused||!orb||soundMode!=='music'){beatFrame=null;return;}
    var index=Math.floor(audio.currentTime/beatSeconds);
    if(index!==lastBeatIndex){
      lastBeatIndex=index;
      if(index%4===1||index%4===3) stabOrb();
    }
    beatFrame=window.requestAnimationFrame(paintBeatFlash);
  }
  function setOrbState(playing,label){
    if(!orb) return;
    orb.classList.toggle('is-playing',!!playing);
    orb.setAttribute('aria-pressed',playing?'true':'false');
    orb.setAttribute('aria-label',label);
    orb.title=label;
    if(playing&&soundMode==='music'){
      if(beatFrame===null) beatFrame=window.requestAnimationFrame(paintBeatFlash);
    } else stopBeatFlash();
  }
  function playMusic(){
    if(!audio) return;
    if(audio.paused){
      try{audio.currentTime=0;}catch(e){}
      if(sound.musicUrl) audio.src=sound.musicUrl;
      audio.loop=musicLoop;
      var promise=audio.play();
      if(promise && typeof promise.then==='function') promise.catch(function(){setOrbState(false,'Play FSFM song');});
      setOrbState(true,'Stop FSFM song');
    } else {
      audio.pause();
      try{audio.currentTime=0;}catch(e){}
      setOrbState(false,'Play FSFM song');
    }
  }
  function forgetEffect(item){
    var position=activeEffects.indexOf(item);
    if(position>=0) activeEffects.splice(position,1);
    if(!activeEffects.length) setOrbState(false,'Play sound effect');
  }
  function stopEffects(){
    activeEffects.forEach(function(item){
      item.pause();
      try{item.currentTime=0;}catch(e){}
    });
    activeEffects=[];
    setOrbState(false,'Play sound effect');
  }
  function playEffect(){
    if(!effectUrls.length) return;
    if(repeat==='do-nothing'&&activeEffects.length) return;
    if(repeat==='cut') stopEffects();
    var url=shuffle?effectUrls[Math.floor(Math.random()*effectUrls.length)]:effectUrls[0];
    var item=new Audio(url);
    item.preload='auto';
    item.loop=false;
    item.addEventListener('ended',function(){forgetEffect(item);});
    item.addEventListener('error',function(){forgetEffect(item);orb.title='The sound effect could not be loaded.';});
    activeEffects.push(item);
    var promise=item.play();
    if(promise && typeof promise.then==='function') promise.catch(function(){forgetEffect(item);orb.title='The sound effect could not be played.';});
    setOrbState(true,'Play sound effect');
  }
  function toggleOrbSound(){
    if(soundMode==='music') playMusic();
    else playEffect();
  }
  if(soundEnabled && orb){
    if(audio){
      audio.loop=soundMode==='music'&&musicLoop;
      audio.addEventListener('play',function(){if(soundMode==='music') setOrbState(true,'Stop FSFM song');});
      audio.addEventListener('pause',function(){if(soundMode==='music') setOrbState(false,'Play FSFM song');});
      audio.addEventListener('error',function(){if(soundMode==='music'){setOrbState(false,'Play FSFM song');orb.title='The audio file could not be loaded.';}});
    }
    orb.removeAttribute('aria-hidden');
    orb.setAttribute('role','button');
    orb.setAttribute('tabindex','0');
    var idleLabel=soundMode==='music'?'Play FSFM song':'Play sound effect';
    setOrbState(false,idleLabel);
    if(soundMode==='sound-effect'&&!effectUrls.length) orb.title='No sound effect URLs configured.';
    orb.addEventListener('click',toggleOrbSound);
    orb.addEventListener('keydown',function(event){
      if(event.key==='Enter'||event.key===' '||event.key==='Spacebar'){event.preventDefault();toggleOrbSound();}
    });
  }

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
