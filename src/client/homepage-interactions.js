(function(){
  'use strict';

  // One-time mobile/tablet desktop note: X, tap outside, or Escape dismisses
  // it and remembers the choice so it never pops up again.
  var desktopPopup = document.getElementById('desktopPopup');
  var desktopPopupClose = document.getElementById('desktopPopupClose');
  var desktopPopupBackdrop = document.getElementById('desktopPopupBackdrop');
  if (desktopPopup && desktopPopupClose) {
    var desktopPopupKey = 'fsfm_desktop_popup_seen_v2';
    var seen = false;
    try { seen = !!(window.localStorage && window.localStorage.getItem(desktopPopupKey) === '1'); } catch (e) {}
    function dismissDesktopPopup() {
      desktopPopup.hidden = true;
      try { if (window.localStorage) window.localStorage.setItem(desktopPopupKey, '1'); } catch (e) {}
    }
    if (!seen) desktopPopup.hidden = false;
    desktopPopupClose.addEventListener('click', dismissDesktopPopup);
    if (desktopPopupBackdrop) desktopPopupBackdrop.addEventListener('click', dismissDesktopPopup);
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && !desktopPopup.hidden) dismissDesktopPopup();
    });
  }

  // Minimize collapses a window to its title bar. Closing the hero exits FSFM
  // by replacing this tab's current history entry with the CMS-configured destination.
  // Browsers block scripts from closing tabs that were not opened by script.
  var shutdown = document.getElementById('fsfmShutdown');
  var shutdownStarted = false;
  window.__fsfmShutdownRedirectUrl = (window.__FSFM_HOME_RUNTIME__ && window.__FSFM_HOME_RUNTIME__.shutdownRedirectUrl) || 'https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg';
  function shutdownDesktop(){
    if(shutdownStarted) return;
    shutdownStarted = true;
    if(shutdown) shutdown.hidden=false;
    document.body.classList.add('fsfm-shutdown-active');
    window.setTimeout(function(){
      var destination = window.__fsfmShutdownRedirectUrl || 'https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg';
      try {
        var url = new URL(destination, document.baseURI);
        if(url.protocol === 'https:' || url.protocol === 'http:') window.location.replace(url.href);
        else window.location.replace('https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg');
      } catch(e) { window.location.replace('https://open.spotify.com/track/2CnrJj6Jz4vSe5E1hsWtpg'); }
    }, 200);
  }
  function closeWindow(button){
    var win=button.closest('.aero-window, .content-window, .vista-window');
    if(!win || win.hasAttribute('data-vista-window')) return;
    if(win.classList.contains('hero-window')) { shutdownDesktop(); return; }
    win.hidden=true;
    win.setAttribute('data-fsfm-user-hidden','true');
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
  // The gadget reset is the desktop-wide undo: reopen windows the visitor closed
  // and restore every window that was minimized. [Jesse + OpenCode, 2026-12-08]
  window.addEventListener('fsfm:reset-gadgets',function(){
    document.querySelectorAll('.window-minimized').forEach(function(win){win.classList.remove('window-minimized');});
    document.querySelectorAll('[data-window-action="minimize"]').forEach(function(button){
      var win=button.closest('.aero-window, .content-window, .vista-window');
      if(!win || win.hasAttribute('data-vista-window')) return;
      button.textContent='−';
      button.setAttribute('aria-label','Minimize '+(win.getAttribute('aria-label')||'window'));
      button.title='Minimize';
    });
    document.querySelectorAll('[data-fsfm-user-hidden]').forEach(function(win){
      win.hidden=false;
      win.removeAttribute('data-fsfm-user-hidden');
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

  // Bubbles default to off. The saved key moved to v2 so the old 50 default
  // does not resurrect bubbles for returning visitors. [Jesse + OpenCode, 2026-12-08]
  var slider=document.getElementById('bubbleRateSlider');
  function applyBubbleLevel(value){
    var level=Math.max(0,Math.min(100,Number(value)||0));
    if(typeof window.__fsfmSetBubbleFrequency==='function') window.__fsfmSetBubbleFrequency(level);
  }
  if(slider){
    var savedLevel=null;
    try { savedLevel=localStorage.getItem('fsfm_bubble_frequency_v2'); } catch(e) {}
    if(savedLevel!==null && savedLevel!=='' && Number.isFinite(Number(savedLevel))) slider.value=String(Math.max(0,Math.min(100,Number(savedLevel))));
    applyBubbleLevel(slider.value);
    slider.addEventListener('input',function(){
      applyBubbleLevel(slider.value);
      try { localStorage.setItem('fsfm_bubble_frequency_v2',String(slider.value)); } catch(e) {}
    });
  }
  // The desktop reset returns the bubbles to their shipped default of zero and
  // clears the saved level so a reload cannot bring them back. [OpenCode, 2026-12-10]
  window.addEventListener('fsfm:reset-gadgets',function(){
    if(!slider) return;
    slider.value='0';
    applyBubbleLevel(0);
    try { localStorage.removeItem('fsfm_bubble_frequency_v2'); } catch(e) {}
  });

  // Header sound is owned by header-sound-player.js so the same control works
  // on the homepage taskbar and every inner-page header.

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
