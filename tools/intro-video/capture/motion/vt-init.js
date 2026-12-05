/* 餘溫介紹影片 · 逐格錄製用的「虛擬時間」
   這段會在每個頁面、每個 iframe 載入前先執行（Playwright addInitScript）。
   它把 Date、performance.now、setTimeout/Interval、requestAnimationFrame、requestIdleCallback 換成只聽 __vt.master.step(dt) 指揮的版本，
   並在每次 step 之後把所有 CSS 動畫／轉場（Web Animations）定位到「虛擬時間」該在的位置。
   → 錄影時每拍一格就 step(1000/60)，畫面永遠剛好前進 1/60 秒，跟這台機器算圖多慢無關。
   同源的 iframe 共用最上層的那個時鐘；跨源 iframe 自己一個（不會被推進）。 */
(function (EPOCH) {
  'use strict';
  if (window.__vt) {
    // 同一個 window 換了文件（iframe 先是空白頁、再載入同源網址時瀏覽器沿用同一個 window）：時鐘照用，計時器清掉重新登記
    try {
      var old = window.__vt.realm, mm = window.__vt.master;
      old.born = mm.now; old.timers.clear(); old.rafs.clear(); old.anims = new Map(); old.shadows = [];
      if (mm.realms.indexOf(old) < 0) mm.realms.push(old);
    } catch (e) { /* 略過 */ }
    return;
  }
  var master = null, isTop = true;
  try { if (window.top !== window && window.top.__vt) { master = window.top.__vt.master; isTop = false; } } catch (e) { master = null; }
  var real = {
    setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window),
    setInterval: window.setInterval.bind(window), clearInterval: window.clearInterval.bind(window),
    raf: window.requestAnimationFrame.bind(window), caf: window.cancelAnimationFrame.bind(window),
    perfNow: performance.now.bind(performance), Date: Date
  };
  if (!master) {
    var base = 0;
    try { base = Number(sessionStorage.getItem('__vt_abs')) || 0; } catch (e) { base = 0; }
    master = { now: 0, dateBase: base, epoch: EPOCH, realms: [], seq: 1, steps: 0, errors: [] };
  }
  var realm = { win: window, get doc() { return this.win.document; }, born: master.now, timers: new Map(), rafs: new Map(), anims: new Map(), pausedSeen: new WeakSet(), shadows: [], real: real, top: isTop };
  master.realms.push(realm);
  window.__vt = { master: master, realm: realm, real: real };

  // ---------- 計時器 ----------
  function addTimer(fn, delay, args, repeat) {
    if (typeof fn !== 'function') { var src = String(fn); fn = function () { (0, eval)(src); }; }
    var id = master.seq++;
    delay = Math.max(1, +delay || 0);
    realm.timers.set(id, { id: id, fn: fn, args: args, at: master.now + delay, every: repeat ? delay : 0 });
    return id;
  }
  window.setTimeout = function (fn, d) { return addTimer(fn, d, Array.prototype.slice.call(arguments, 2), false); };
  window.setInterval = function (fn, d) { return addTimer(fn, d, Array.prototype.slice.call(arguments, 2), true); };
  window.clearTimeout = window.clearInterval = function (id) { realm.timers.delete(id); };
  window.requestAnimationFrame = function (fn) { var id = master.seq++; realm.rafs.set(id, fn); return id; };
  window.cancelAnimationFrame = function (id) { realm.rafs.delete(id); };
  window.requestIdleCallback = function (fn) { return addTimer(function () { fn({ didTimeout: false, timeRemaining: function () { return 8; } }); }, 1, [], false); };
  window.cancelIdleCallback = function (id) { realm.timers.delete(id); };
  try { performance.now = function () { return master.now - realm.born; }; } catch (e) { /* 略過 */ }

  // ---------- Date ----------
  var RD = Date;
  function vnow() { return master.epoch + master.dateBase + master.now; }
  function VDate() {
    if (!new.target) return new RD(vnow()).toString();
    var a = arguments;
    switch (a.length) {
      case 0: return new RD(vnow());
      case 1: return new RD(a[0]);
      case 2: return new RD(a[0], a[1]);
      case 3: return new RD(a[0], a[1], a[2]);
      case 4: return new RD(a[0], a[1], a[2], a[3]);
      case 5: return new RD(a[0], a[1], a[2], a[3], a[4]);
      case 6: return new RD(a[0], a[1], a[2], a[3], a[4], a[5]);
      default: return new RD(a[0], a[1], a[2], a[3], a[4], a[5], a[6]);
    }
  }
  VDate.prototype = RD.prototype; VDate.now = vnow; VDate.parse = RD.parse; VDate.UTC = RD.UTC;
  window.Date = VDate;

  // ---------- <audio>／<video>：播放進度跟著虛擬時間走 ----------
  // 真的元素從不真的播放（不然它的 currentTime 會照真實時間跑，跟畫面對不上）；play() 之後 currentTime 由虛擬時間推算，
  // timeupdate／ended 等事件也照虛擬時間發。<video> 每格把真的 currentTime 設到該在的位置，畫面才會換格。
  var media = realm.media = new Map(), known = realm.known = new Set();
  try {
    var MP = HTMLMediaElement.prototype;
    var dCT = Object.getOwnPropertyDescriptor(MP, 'currentTime'), dPaused = Object.getOwnPropertyDescriptor(MP, 'paused'), dEnded = Object.getOwnPropertyDescriptor(MP, 'ended'),
      dDur = Object.getOwnPropertyDescriptor(MP, 'duration'), dSrc = Object.getOwnPropertyDescriptor(MP, 'src'), dAuto = Object.getOwnPropertyDescriptor(MP, 'autoplay');
    var realPlay = MP.play, realPause = MP.pause, realLoad = MP.load, realAdd = MP.addEventListener, realRemove = MP.removeEventListener;
    var BLOCK = { play: 1, playing: 1, pause: 1, ended: 1, timeupdate: 1 };
    var mstate = function (el) { var s = media.get(el); if (!s) { s = { playing: false, base: 0, t0: master.now, lastTU: -1e9, ended: false }; try { s.base = dCT.get.call(el) || 0; } catch (e) { s.base = 0; } media.set(el, s); known.add(el); } return s; };
    var mdur = function (el) { var d = NaN; try { d = dDur.get.call(el); } catch (e) { d = NaN; } return d; };
    var mraw = function (el, s) { return s.playing ? s.base + (master.now - s.t0) / 1000 * (el.playbackRate || 1) : s.base; };
    var mcur = function (el, s) { var t = mraw(el, s), d = mdur(el); if (isFinite(d) && d > 0 && t >= d) return el.loop ? t % d : d; return Math.max(0, t); };
    var fire = function (el, type) { try { el.dispatchEvent(new Event(type)); } catch (e) { /* 略過 */ } };
    var later = function (fn) { Promise.resolve().then(fn); };
    var vplay = function (el) {
      var s = mstate(el), d = mdur(el);
      if (s.playing) return;
      if (s.ended || (isFinite(d) && d > 0 && s.base >= d)) s.base = 0;
      s.ended = false; s.playing = true; s.t0 = master.now; s.lastTU = master.now;
      try { if (el.readyState === 0 && el.preload !== 'auto') el.preload = 'auto'; } catch (e) { /* 略過 */ }
      later(function () { fire(el, 'play'); fire(el, 'playing'); });
    };
    MP.play = function () { known.add(this); vplay(this); return Promise.resolve(); };
    MP.pause = function () { var s = media.get(this); if (s && s.playing) { s.base = mcur(this, s); s.playing = false; try { dCT.set.call(this, s.base); } catch (e) { /* 略過 */ } var el = this; later(function () { fire(el, 'pause'); }); } };
    MP.load = function () { known.add(this); var s = media.get(this); if (s) { s.playing = false; s.base = 0; s.ended = false; } return realLoad.apply(this, arguments); };
    Object.defineProperty(MP, 'currentTime', { configurable: true, enumerable: true,
      get: function () { var s = media.get(this); return s ? mcur(this, s) : dCT.get.call(this); },
      set: function (v) { var s = mstate(this); s.base = Math.max(0, +v || 0); s.t0 = master.now; s.ended = false; try { dCT.set.call(this, s.base); } catch (e) { /* 略過 */ } var el = this; later(function () { fire(el, 'timeupdate'); }); } });
    Object.defineProperty(MP, 'paused', { configurable: true, enumerable: true, get: function () { var s = media.get(this); return s ? !s.playing : dPaused.get.call(this); } });
    Object.defineProperty(MP, 'ended', { configurable: true, enumerable: true, get: function () { var s = media.get(this); return s ? s.ended : dEnded.get.call(this); } });
    Object.defineProperty(MP, 'src', { configurable: true, enumerable: true, get: function () { return dSrc.get.call(this); },
      set: function (v) { known.add(this); var s = media.get(this); if (s) { s.playing = false; s.base = 0; s.ended = false; } dSrc.set.call(this, v); } });
    Object.defineProperty(MP, 'autoplay', { configurable: true, enumerable: true, get: function () { return dAuto.get.call(this); }, set: function (v) { known.add(this); dAuto.set.call(this, v); } });
    // 真的元素自己發的播放事件（例如被我們暫停時的 pause）不給頁面看到，頁面只看到照虛擬時間發的
    var wraps = new WeakMap();
    MP.addEventListener = function (type, fn, opt) {
      if (!BLOCK[type] || !fn) return realAdd.call(this, type, fn, opt);
      var w = wraps.get(fn);
      if (!w) { w = function (e) { if (e && e.isTrusted) return; return typeof fn === 'function' ? fn.call(this, e) : fn.handleEvent(e); }; wraps.set(fn, w); }
      return realAdd.call(this, type, w, opt);
    };
    MP.removeEventListener = function (type, fn, opt) { return realRemove.call(this, type, (fn && wraps.get(fn)) || fn, opt); };
    Object.keys(BLOCK).forEach(function (type) {
      var key = '__vt_on' + type;
      Object.defineProperty(MP, 'on' + type, { configurable: true, enumerable: true, get: function () { return this[key] || null; },
        set: function (fn) { var old = this[key]; if (old) this.removeEventListener(type, old); this[key] = typeof fn === 'function' ? fn : null; if (this[key]) this.addEventListener(type, this[key]); } });
    });
    realm.tickMedia = function () {
      var waits = [];
      try { realm.doc.querySelectorAll('audio,video').forEach(function (el) { known.add(el); }); } catch (e) { /* 略過 */ }
      known.forEach(function (el) {
        var s = media.get(el);
        try { if (!dPaused.get.call(el)) { realPause.call(el); if (!s || !s.playing) { s = mstate(el); try { s.base = dCT.get.call(el) || 0; } catch (e) { s.base = 0; } vplay(el); } } } catch (e) { /* 略過 */ }   // autoplay 自己播起來的：收編
        if (!s || !s.playing) return;
        var raw = mraw(el, s), d = mdur(el);
        if (isFinite(d) && d > 0 && raw >= d && !el.loop) { s.base = d; s.playing = false; s.ended = true; fire(el, 'timeupdate'); fire(el, 'pause'); fire(el, 'ended'); return; }
        if (master.now - s.lastTU >= 240) { s.lastTU = master.now; fire(el, 'timeupdate'); }
        if (el.tagName === 'VIDEO' && el.readyState >= 1) {
          var t = mcur(el, s);
          try {
            if (Math.abs(dCT.get.call(el) - t) > 0.004) {
              waits.push(new Promise(function (res) { var done = false, fin = function () { if (done) return; done = true; realRemove.call(el, 'seeked', fin); res(); }; realAdd.call(el, 'seeked', fin); real.setTimeout(fin, 400); dCT.set.call(el, t); }));
            }
          } catch (e) { /* 略過 */ }
        }
      });
      return waits;
    };
  } catch (e) { realm.tickMedia = function () { return []; }; }

  // ---------- shadow DOM 裡的動畫也要找得到 ----------
  try {
    var as = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function () { var sr = as.apply(this, arguments); try { realm.shadows.push(sr); } catch (e) { /* 略過 */ } return sr; };
  } catch (e) { /* 略過 */ }

  // ---------- CSS 動畫／轉場：定位到虛擬時間 ----------
  function cssPaused(r, a) {
    try {
      if (!(a instanceof r.win.CSSAnimation)) return false;
      var cs = r.win.getComputedStyle(a.effect.target, a.effect.pseudoElement || null);
      var names = cs.animationName.split(',').map(function (s) { return s.trim(); }), states = cs.animationPlayState.split(',').map(function (s) { return s.trim(); });
      var i = names.indexOf(a.animationName); if (i < 0) i = 0;
      return states[i % states.length] === 'paused';
    } catch (e) { return false; }
  }
  function collect(r) {
    var list = [];
    try { list = r.doc.getAnimations(); } catch (e) { list = []; }
    for (var i = 0; i < r.shadows.length; i++) { try { if (r.shadows[i].isConnected !== false) list = list.concat(r.shadows[i].getAnimations()); } catch (e) { /* 略過 */ } }
    return list;
  }
  function seek(r, dt) {
    var list = collect(r), next = new Map();
    for (var i = 0; i < list.length; i++) {
      var a = list[i], st = r.anims.get(a);
      try {
        if (a.timeline && a.timeline !== r.doc.timeline) continue;       // 捲動驅動的動畫不管
        if (!st) {
          if (cssPaused(r, a)) { r.pausedSeen.add(a); continue; }
          if (a.playState === 'paused' && !a.pending) { r.pausedSeen.add(a); continue; }
          if (a.playState === 'idle' || a.playState === 'finished') continue;
          st = { acc: r.pausedSeen.has(a) ? (Number(a.currentTime) || 0) : 0 };
          a.pause(); a.currentTime = st.acc;
          next.set(a, st);
          continue;
        }
        if (cssPaused(r, a)) { next.set(a, st); continue; }
        var rate = a.playbackRate; if (!rate && rate !== 0) rate = 1;
        st.acc += dt * rate;
        var end = Infinity;
        try { end = Number(a.effect ? a.effect.getComputedTiming().endTime : Infinity); } catch (e) { end = Infinity; }
        if (rate >= 0 && isFinite(end) && st.acc >= end) { try { a.finish(); } catch (e) { a.currentTime = end; } continue; }
        if (rate < 0 && st.acc <= 0) { try { a.finish(); } catch (e) { a.currentTime = 0; } continue; }
        a.currentTime = st.acc;
        next.set(a, st);
      } catch (e) { /* 這個動畫略過 */ }
    }
    r.anims = next;
    // SVG SMIL
    try {
      if (r.doc.querySelector('animate,animateTransform,animateMotion,set')) {
        var svgs = r.doc.querySelectorAll('svg');
        for (var k = 0; k < svgs.length; k++) { try { svgs[k].pauseAnimations(); svgs[k].setCurrentTime((master.now - r.born) / 1000); } catch (e) { /* 略過 */ } }
      }
    } catch (e) { /* 略過 */ }
  }

  function alive(r) { try { return r.top || (r.win && !r.win.closed && !!r.win.document && r.win.document.defaultView === r.win); } catch (e) { return false; } }
  function report(e) { try { master.errors.push(String(e && e.stack || e).slice(0, 400)); if (master.errors.length > 50) master.errors.shift(); } catch (x) { /* 略過 */ } real.setTimeout(function () { throw e; }, 0); }

  if (isTop) {
    // dt：這一步前進幾毫秒；abs：Node 那邊累計的虛擬時間（換頁後 Date 才不會倒退）
    master.step = async function (dt, abs) {
      var target = master.now + dt;
      master.realms = master.realms.filter(alive);
      for (var guard = 0; guard < 4000; guard++) {
        var best = null, br = null;
        for (var i = 0; i < master.realms.length; i++) {
          var r = master.realms[i];
          r.timers.forEach(function (t) { if (t.at <= target && (!best || t.at < best.at || (t.at === best.at && t.id < best.id))) { best = t; br = r; } });
        }
        if (!best) break;
        if (best.at > master.now) master.now = best.at;
        if (best.every) best.at += best.every; else br.timers.delete(best.id);
        try { best.fn.apply(br.win, best.args); } catch (e) { report(e); }
        await null;
      }
      master.now = target;
      if (typeof abs === 'number') { master.dateBase = abs - master.now; try { sessionStorage.setItem('__vt_abs', String(abs)); } catch (e) { /* 略過 */ } }
      var waits = [];
      for (var w = 0; w < master.realms.length; w++) { try { waits = waits.concat(master.realms[w].tickMedia()); } catch (e) { /* 略過 */ } }
      if (waits.length) await Promise.all(waits);
      for (var j = 0; j < master.realms.length; j++) {
        var rr = master.realms[j], q = Array.from(rr.rafs.values()); rr.rafs.clear();
        var ts = master.now - rr.born;
        for (var k = 0; k < q.length; k++) { try { q[k](ts); } catch (e) { report(e); } }
      }
      await null;
      await new Promise(function (res) { real.setTimeout(res, 0); });   // 讓真的事件（圖片載完、fetch 回來）先跑
      for (var m = 0; m < master.realms.length; m++) seek(master.realms[m], dt);
      master.steps++;
      return master.now;
    };
    master.stats = function () {
      var t = 0, f = 0, a = 0; master.realms.forEach(function (r) { t += r.timers.size; f += r.rafs.size; a += r.anims.size; });
      return { now: master.now, realms: master.realms.length, timers: t, rafs: f, anims: a, steps: master.steps, errors: master.errors.slice(-5) };
    };
  }
})(__EPOCH__);
