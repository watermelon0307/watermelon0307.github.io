
(() => {
  DB.init(); Album.init(); BluuModes.init(); Life.init(); if (DB.pref('mute', false)) Snd.on = false; Stage.bgm = DB.pref('bgm', false); if (Stage.bgm) Snd.tune = 'home'; const {tab, sub, arg} = UI.hashRoute(); UI.tab = tab; UI.sub = sub; UI.arg=arg; document.body.dataset.tab = tab; try { history.replaceState({ tab, sub, arg }, ''); } catch (e) { }
  hud(); UI.render(); DB.subs.push(k => { if (k === 'sync'||k?.startsWith('collect/')&&UI.tab!=='collection') return; if (Sheet.st.length && !Sheet.top().live) { Sheet.dirty = true; return; } UI.soft(); }); addEventListener('pagehide', DB.saveNow); addEventListener('visibilitychange', () => { if (document.hidden) { DB.saveNow(); if (Player.on && Player.phase !== 'pause' && Player.phase !== 'done') Player.toggle(); } });
  const fonts = document.fonts ? Promise.race([document.fonts.load('700 40px "Huninn UI"', '動一動舒服就好').catch(() => { }), new Promise(r => setTimeout(r, 1200))]) : Promise.resolve(); fonts.then(() => requestAnimationFrame(() => setTimeout(Stage.boot, 30)));
  if(DB.pref("cloudOptIn",false)) DB.connect().catch(() => { }); AI.onReady = () => { if (UI.tab === 'kitchen' || UI.tab === 'ask') UI.soft(); }; Photo.init(); Saver.init(); AI.init(); Voice.init(); Mic.onReady = () => { if (Mic.d) UI.soft(); }; Mic.init(); try { if ('speechSynthesis' in window) speechSynthesis.getVoices(); } catch (e) { }
})();
