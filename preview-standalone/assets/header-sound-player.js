(function(){
  'use strict';

  // One sound switch for every template. Each page renders its own orb and
  // config block, so settings stay page-specific instead of following a
  // visitor across a full page load. [Jesse + OpenCode, 2026-11-25]
  var configNode=document.getElementById('fsfmHeaderSoundConfig');
  var sound={};
  if(configNode){
    try{sound=JSON.parse(configNode.textContent||'{}')||{};}catch(error){sound={};}
  }
  if(!Object.keys(sound).length && window.__FSFM_HOME_RUNTIME__){
    sound=window.__FSFM_HOME_RUNTIME__.soundPlayer||{};
  }

  // The retired homepage radio gadget is kept in static HTML for compatibility.
  // Remove it here so only the header orb owns audio.
  var legacyRadio=document.getElementById('gadget-radio');
  if(legacyRadio&&legacyRadio.parentNode) legacyRadio.parentNode.removeChild(legacyRadio);

  var orb=document.querySelector('.header-sound-orb');
  var audio=document.querySelector('.header-sound-audio');
  if(!orb||!audio||sound.enabled===false){
    if(orb){orb.hidden=true;orb.setAttribute('aria-hidden','true');}
    if(audio)audio.pause();
    return;
  }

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
  var prefetchedEffects=[];
  var effectSources={};

  // Sound effects are short WAVs. Warm the browser cache as soon as the page
  // loads and keep a blob URL for each one so the first press is instant,
  // even on a slow connection. Media elements alone can defer the request
  // until play, which is what made the orb feel silent. [OpenCode, 2026-12-10]
  function preloadEffects(){
    effectUrls.forEach(function(url){
      var clip=new Audio(url);
      clip.preload='auto';
      try{clip.load();}catch(error){}
      prefetchedEffects.push(clip);
      // Only pull a blob for same-origin files. Remote effects keep the lighter
      // media-element warm-up instead of eagerly downloading every clip.
      var sameOrigin=false;
      try{sameOrigin=new URL(url,document.baseURI).origin===location.origin;}catch(error){}
      if(sameOrigin) fetch(url,{cache:'force-cache'})
        .then(function(response){return response.ok?response.blob():null;})
        .then(function(blob){if(blob&&blob.size)effectSources[url]=URL.createObjectURL(blob);})
        .catch(function(){});
    });
  }
  if(soundMode==='sound-effect') preloadEffects();

  function stopBeatFlash(){
    if(beatFrame!==null){window.cancelAnimationFrame(beatFrame);beatFrame=null;}
    lastBeatIndex=-1;
    orb.classList.remove('on-beat');
    orb.style.removeProperty('--stab-seconds');
  }
  function stabOrb(){
    orb.style.setProperty('--stab-seconds',(120/bpm)+'s');
    orb.classList.remove('on-beat');
    void orb.offsetWidth;
    orb.classList.add('on-beat');
  }
  function paintBeatFlash(){
    if(audio.paused||soundMode!=='music'){beatFrame=null;return;}
    var index=Math.floor(audio.currentTime/beatSeconds);
    if(index!==lastBeatIndex){
      lastBeatIndex=index;
      if(index%4===1||index%4===3) stabOrb();
    }
    beatFrame=window.requestAnimationFrame(paintBeatFlash);
  }
  function setOrbState(playing,label){
    orb.classList.toggle('is-playing',!!playing);
    orb.setAttribute('aria-pressed',playing?'true':'false');
    orb.setAttribute('aria-label',label);
    orb.title=label;
    if(playing&&soundMode==='music'){
      if(beatFrame===null) beatFrame=window.requestAnimationFrame(paintBeatFlash);
    } else stopBeatFlash();
  }
  function playMusic(){
    if(audio.paused){
      try{audio.currentTime=0;}catch(error){}
      if(sound.musicUrl) audio.src=sound.musicUrl;
      audio.loop=musicLoop;
      var promise=audio.play();
      if(promise&&typeof promise.then==='function') promise.catch(function(){setOrbState(false,'Play FSFM song');});
      setOrbState(true,'Stop FSFM song');
    } else {
      audio.pause();
      try{audio.currentTime=0;}catch(error){}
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
      try{item.currentTime=0;}catch(error){}
    });
    activeEffects=[];
    setOrbState(false,'Play sound effect');
  }
  function playEffect(){
    if(!effectUrls.length) return;
    if(repeat==='do-nothing'&&activeEffects.length) return;
    if(repeat==='cut') stopEffects();
    var url=shuffle?effectUrls[Math.floor(Math.random()*effectUrls.length)]:effectUrls[0];
    var item=new Audio();
    item.preload='auto';
    item.loop=false;
    item.volume=1;
    // Start from the prefetched blob when it exists, then retry the plain
    // network URL if that source cannot decode or play. This covers a fetch
    // that finished after the click and old blob URLs after a cache clear.
    var attempt=0;
    var pending='';
    function forget(){forgetEffect(item);}
    function fail(){
      // One retry: a prefetched blob can finish after the click, and a stale
      // blob URL can outlive its cache. The second failure is real.
      if(attempt>1){forget();orb.title='The sound effect could not be played.';return;}
      playFrom(url);
    }
    function playFrom(source){
      var token=++attempt;
      pending=source;
      item.src=source;
      try{item.load();}catch(error){}
      var promise=item.play();
      if(promise&&typeof promise.then==='function') promise.catch(function(){
        // Ignore the rejection of a superseded source after a fallback.
        if(token===attempt) fail();
      });
    }
    item.addEventListener('ended',forget);
    // A media error can arrive without rejecting play() (bad decode, 404).
    // Only the source currently assigned to the element counts, so a late
    // error from the retried blob cannot abandon the network attempt.
    item.addEventListener('error',function(){
      if(pending&&item.getAttribute('src')===pending){pending='';fail();}
    });
    activeEffects.push(item);
    playFrom(effectSources[url]||url);
    setOrbState(true,'Play sound effect');
  }
  function toggleOrbSound(){
    if(soundMode==='music') playMusic();
    else playEffect();
  }

  audio.loop=soundMode==='music'&&musicLoop;
  audio.addEventListener('play',function(){if(soundMode==='music') setOrbState(true,'Stop FSFM song');});
  audio.addEventListener('pause',function(){if(soundMode==='music') setOrbState(false,'Play FSFM song');});
  audio.addEventListener('error',function(){
    if(soundMode==='music'){
      setOrbState(false,'Play FSFM song');
      orb.title='The audio file could not be loaded.';
    }
  });
  orb.removeAttribute('aria-hidden');
  orb.setAttribute('role','button');
  orb.setAttribute('tabindex','0');
  var idleLabel=soundMode==='music'?'Play FSFM song':'Play sound effect';
  setOrbState(false,idleLabel);
  if(soundMode==='sound-effect'&&!effectUrls.length) orb.title='No sound effect URLs configured.';
  // A real click is the one gesture every browser counts as permission to play
  // audio, including iOS Safari. Pointerdown can reject and then swallow the
  // following click, which made the orb look silent. [Jesse + OpenCode, 2026-12-08]
  orb.addEventListener('click',toggleOrbSound);
  orb.addEventListener('keydown',function(event){
    if(event.key==='Enter'||event.key===' '||event.key==='Spacebar'){
      event.preventDefault();
      toggleOrbSound();
    }
  });
})();
