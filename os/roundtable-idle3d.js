/* WARMTH OS · ROUND TABLE 大廳與空會議室的立體場景（os/roundtable-idle3d.js）
   原本只有開會中才是 3D；大廳的插畫與「此刻沒有進行中的會議」那張空桌，現在也換成同一個立體會議室（roundtable-3d.js）：
   玻璃圓桌、玻璃椅，你的角色坐在桌邊（玻璃頭像），鏡頭慢慢繞桌一圈。手指可以拖著轉（觀察者鏡頭）。
   - 「聲音與動態」裡的立體會議室關掉（P.d3 === false）、不支援 WebGL2、或跑太慢時，維持原本的插畫
   - 減少動態：不繞圈
   - 一次只開一個 3D 畫面：換頁（大廳 → 會議室 → 開會）時先把這個收掉，開會用的 3D 由 roundtable-room.js 負責 */
(function () {
  'use strict';
  var RT = window.RT;
  if (!RT) return;
  var cur = null, mod = null, loading = null, failed = false, seq = 0;

  function enabled() { return RT.P.d3 !== false && !failed && typeof window.WebGL2RenderingContext !== 'undefined'; }
  function load() {
    if (mod) return Promise.resolve(mod);
    if (!loading) {
      try { loading = (new Function('u', 'return import(u)'))('./roundtable-3d.js').then(function (m) { mod = (m && m.default) || window.RT3D; return mod; }); }
      catch (e) { loading = Promise.reject(e); }
      loading.catch(function () { loading = null; });
    }
    return loading;
  }
  function seats() {
    var list = [], all = RT.S.byId || {}, ids = Object.keys(all);
    for (var i = 0; i < ids.length && list.length < 5; i++) {
      var c = all[ids[i]]; if (!c || /^guest_/.test(c.id)) continue;
      list.push({ id: c.id, name: c.name || '', avatar: c.avatar || '', host: list.length === 0 });
    }
    if (!list.length) list = [{ id: 'h', name: '主持', host: true }, { id: 'a', name: '·' }, { id: 'b', name: '·' }, { id: 'c', name: '·' }];
    list.push({ id: 'user', name: '你', you: true });
    return list;
  }
  function stop() {
    seq++;
    if (!cur) return;
    try { clearInterval(cur.orbit); cur.ctl && cur.ctl.dispose(); } catch (e) { /* 略過 */ }
    if (cur.host && cur.host.parentNode) cur.host.parentNode.removeChild(cur.host);
    if (cur.box) cur.box.classList.remove('rt-idle3d-on');
    cur = null;
  }
  function start(box, kind) {
    stop();
    var my = seq, host = document.createElement('div');
    host.className = 'rt-idle3d ' + kind;
    host.setAttribute('aria-hidden', 'true');
    box.appendChild(host);
    cur = { box: box, host: host, ctl: null, orbit: 0 };
    load().then(function (R3) {
      if (my !== seq) return;
      if (!R3 || !R3.supported) { failed = true; stop(); return; }
      var h = new Date().getHours(), light = h >= 5 && h < 10 ? 'dawn' : h >= 10 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'dusk' : 'night';
      var ctl = R3.mount(host, { scene: 'ocean', light: light, weather: 'clear', calm: RT.calm(), seats: seats(), onLayout: function () {}, onSlow: function () { failed = true; stop(); } });
      cur.ctl = ctl;
      return ctl.ready.then(function () {
        if (my !== seq) return;
        try { ctl.view('table'); if (ctl.cam) ctl.cam('top'); } catch (e) { /* 略過 */ }
        ctl.enter(false);
        if (ctl.stage.canvas.style.visibility === 'hidden') return ctl.stage.warm();
      }).then(function () {
        if (my !== seq || !box.isConnected) return;
        host.classList.add('in');
        box.classList.add('rt-idle3d-on');
      });
    }).catch(function (e) {
      try { console.warn('[圓桌會議] 大廳立體場景沒有啟動，維持插畫：' + ((e && e.message) || e)); } catch (x) { /* 略過 */ }
      if (e && e.code === 'W3D_NO_WEBGL') failed = true;
      if (my === seq) stop();
    });
  }
  function check() {
    var box = document.querySelector('.rt-lobby .rt-hero-art') || document.querySelector('.rt-roomempty .rt-emptyroom');
    if (!box || !enabled() || document.hidden) { if (cur && (!box || cur.box !== box || !enabled())) stop(); return; }
    if (cur && cur.box === box) return;
    start(box, box.classList.contains('rt-hero-art') ? 'hero' : 'empty');
  }

  var st = document.createElement('style');
  st.textContent =
    '.rt-idle3d{position:absolute;top:0;right:0;bottom:0;left:0;opacity:0;transition:opacity 1.2s ease;pointer-events:auto;touch-action:none;' +
      '-webkit-mask:radial-gradient(72% 64% at 50% 50%,#000 52%,transparent 100%);mask:radial-gradient(72% 64% at 50% 50%,#000 52%,transparent 100%)}' +
    '.rt-idle3d.in{opacity:1}' +
    '.rt-idle3d canvas{display:block;width:100%!important;height:100%!important}' +
    '.rt-hero-art.rt-idle3d-on{pointer-events:auto}' +
    '.rt-hero-art.rt-idle3d-on > svg,.rt-hero-art.rt-idle3d-on > .rt-orbfx,.rt-hero-art.rt-idle3d-on > .rt-hhalofx{opacity:0;transition:opacity 1s}' +
    '.rt-emptyroom{position:relative}' +
    '.rt-emptyroom.rt-idle3d-on .rt-emptytable{opacity:0;transition:opacity 1s}' +
    '.rt-idle3d.empty{top:-30px;bottom:-40px}';
  (document.head || document.documentElement).appendChild(st);

  var t = 0;
  new MutationObserver(function () { if (!t) t = setTimeout(function () { t = 0; check(); }, 120); })
    .observe(document.getElementById('rt') || document.body, { childList: true, subtree: true });
  document.addEventListener('visibilitychange', check);
  window.addEventListener('wos:cover', stop);        // 被別的 App 蓋住：收掉 3D 省電
  window.addEventListener('wos:uncover', check);
  check();
})();
