
(() => {
  window.BluuPacks?.panels?.();
  DB.init(); Album.init(); BluuModes.init(); Life.init(); BluuSpace.init(); BluuPal.init(); window.BluuRhythm?.init(); Stage.bgm = DB.pref('bgm', false); if (Stage.bgm) Snd.tune = 'home'; const {tab, sub, arg} = UI.hashRoute(); UI.tab = tab; UI.sub = sub; UI.arg=arg; document.body.dataset.tab = tab; UI.initialPosition(tab,sub,arg);
  hud(); UI.render(); DB.subs.push(k => { if (k === 'sync'||BluuCatalog.painted(k)||k?.startsWith('pref/vol_')||k==='pref/recentTools'||k?.startsWith('collect/')&&UI.tab!=='collection') return; if (Sheet.st.length && !Sheet.top().live) { Sheet.dirty = true; return; } UI.soft(); }); addEventListener('pagehide', DB.saveNow); addEventListener('visibilitychange', () => { if (document.hidden) { DB.saveNow(); if (Player.on && Player.phase !== 'pause' && Player.phase !== 'done') Player.toggle(); } });
  BluuBudget.observe();Stage.watch();
  if(DB.pref("cloudOptIn",false)) DB.connect().catch(() => { }); AI.onReady = () => { if (UI.tab === 'kitchen' || UI.tab === 'ask') UI.soft(); }; Photo.init(); Saver.init(); AI.init(); Voice.init(); Mic.onReady = () => { if (Mic.d) UI.soft(); }; Mic.init(); try { if ('speechSynthesis' in window) speechSynthesis.getVoices(); } catch (e) { }
})();
