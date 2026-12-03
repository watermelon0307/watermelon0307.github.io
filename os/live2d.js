/* WL2D — Live2D 形象的共用播放器
   誰會用：視覺小說模式（vn.js）、之後的通話。
   用法：
     WL2D.ready().then(function () { ... })        先把 vendor 的三個檔案載進來（只載一次）
     var v = WL2D.mount(box, { model: '...model3.json', view: 'head' });
     v.expression('blush'); v.motion('Wave'); v.view('full'); v.destroy();
   設計重點：
   - 沒有 WebGL 就不要硬撐，回傳 null，呼叫的人改用海報圖
   - 看不見的時候（分頁切走、頁面捲出畫面）自動停下來，手機才不會一直發燙
   - 這個模型遮罩很多，一定要開高精度遮罩，不然 Cubism 會畫不出來
*/
(function (W) {
  'use strict';
  if (W.WL2D) return;

  var BASE = (function () {
    // os/live2d.js → 專案根目錄
    var s = document.currentScript && document.currentScript.src;
    if (!s) return '../';
    return s.replace(/[^/]*$/, '').replace(/os\/$/, '');
  })();
  var V = '20261203a';
  var FILES = ['vendor/live2d/live2dcubismcore.min.js', 'vendor/live2d/pixi.min.js', 'vendor/live2d/cubism4.min.js'];

  var loadP = null;
  function load1(src) {
    return new Promise(function (res, rej) {
      var el = document.createElement('script');
      el.src = src; el.async = false;
      el.onload = function () { res(); };
      el.onerror = function () { rej(new Error('load fail ' + src)); };
      document.head.appendChild(el);
    });
  }
  function ready() {
    if (loadP) return loadP;
    loadP = FILES.reduce(function (p, f) {
      return p.then(function () { return load1(BASE + f + '?v=' + V); });
    }, Promise.resolve()).then(function () {
      if (!W.PIXI || !W.PIXI.live2d || !W.Live2DCubismCore) throw new Error('live2d runtime missing');
      return true;
    });
    return loadP;
  }

  var okCache = null;
  function supported() {
    if (okCache !== null) return okCache;
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
      okCache = !!gl;
      if (gl && gl.getExtension) gl.getExtension('WEBGL_lose_context') && gl.getExtension('WEBGL_lose_context').loseContext();
    } catch (e) { okCache = false; }
    return okCache;
  }

  // 使用者說「少一點動態」或我們自己進了省電模式，就把張數壓低
  function lowPower() {
    try {
      if (W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
      var top = W.top || W;
      if (top.localStorage.getItem('warmth.lowpower') === '1') return true;
    } catch (e) { /* 讀不到就當正常 */ }
    return false;
  }

  /* 鏡頭：要看「人」的上面幾成。
     Live2D 的畫布通常比人大一圈（旁邊都是空的），所以先用 frame 把人實際佔的方框框出來
     （四個值都是整張畫布的幾成，可以在 profile.json 給），再把那一塊塞進畫面的安全區。
     cut＝從頭頂往下取幾成：1＝整個人、0.58＝到大腿、0.26＝頭和肩膀。 */
  var VIEWS = { full: 1.0, half: 0.58, head: 0.26 };
  var FRAME = { x0: 0, y0: 0, x1: 1, y1: 1 };

  function mount(box, opts) {
    opts = opts || {};
    if (!box || !supported() || !W.PIXI || !W.PIXI.live2d) return null;

    var canvas = document.createElement('canvas');
    canvas.className = 'wl2d-canvas';
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    box.appendChild(canvas);

    var dpr = Math.min(W.devicePixelRatio || 1, opts.maxDpr || 2);
    var cw = Math.max(1, Math.round(box.clientWidth || 390));
    var ch = Math.max(1, Math.round(box.clientHeight || 520));
    var app = new W.PIXI.Application({
      view: canvas, width: cw, height: ch, resolution: dpr, autoDensity: true,
      backgroundAlpha: 0, antialias: true, powerPreference: 'high-performance'
    });
    app.ticker.maxFPS = opts.fps || (lowPower() ? 24 : 45);

    var model = null, dead = false, io = null, vis = true, onScreen = true;
    var viewName = opts.view || 'full';
    var frame = Object.assign({}, FRAME, opts.frame || {});
    var safe = Object.assign({ t: 0, b: 0 }, opts.safe || {});
    // overlays：名稱 → [{ Id, Value }]，每一幀蓋回去（換裝、變小隻走這裡）
    // touched：被蓋過的參數原本的預設值，拿掉時要還回去
    var overlays = {}, touched = {};
    var sleepAfter = Number(opts.sleepAfter) || 0, sleeping = false, lastPoke = Date.now(), sleepT = 0;
    var api = {
      app: app, canvas: canvas, model: null,
      expression: noop, motion: noop, reset: noop, view: setView,
      resize: resize, look: look, snapshot: snapshot, destroy: destroy, safe: setSafe,
      overlay: overlay, poke: poke, wake: wake, sleep: sleepNow,
      asleep: function () { return sleeping; },
      running: function () { return !dead && vis && onScreen; }
    };
    function noop() { return false; }

    /* 蓋在動作之上的參數：換裝、變小隻這種「一直維持」的狀態。
       不走表情管理員，所以換表情不會把衣服換回去。params 傳 null 就取消。 */
    function overlay(key, params) {
      if (!params) { delete overlays[key]; return true; }
      overlays[key] = params.map(function (p) { return { Id: p.Id || p.id, Value: Number(p.Value != null ? p.Value : p.value) || 0 }; });
      // 第一次碰到這個參數時，先把它原本的預設值記起來；之後拿掉衣服才回得去
      if (model) {
        var core = model.internalModel.coreModel;
        overlays[key].forEach(function (p) {
          if (p.Id in touched) return;
          var d = 0;
          try { var i = core.getParameterIndex(p.Id); d = i >= 0 ? core.getParameterDefaultValue(i) : 0; } catch (e) { d = 0; }
          touched[p.Id] = Number(d) || 0;
        });
      }
      return true;
    }
    // 每一幀：先把碰過的參數放回預設，再蓋上現在生效的那幾組
    // 名稱以 lock: 開頭的最後才蓋，誰都搶不走（藏起來的彩蛋用這個）
    function applyOverlays() {
      if (!model) return;
      var core = model.internalModel.coreModel, id, k;
      for (id in touched) { try { core.setParameterValueById(id, touched[id]); } catch (e) { /* 沒這個參數就跳過 */ } }
      for (k in overlays) if (k.slice(0, 5) !== 'lock:') put(core, overlays[k]);
      for (k in overlays) if (k.slice(0, 5) === 'lock:') put(core, overlays[k]);
    }
    function put(core, list) {
      for (var i = 0; i < list.length; i++) {
        try { core.setParameterValueById(list[i].Id, list[i].Value); } catch (e) { /* 沒這個參數就跳過 */ }
      }
    }

    /* 久沒動就睡著；碰一下就醒 */
    function poke() {
      lastPoke = Date.now();
      if (sleeping) wake();
      return true;
    }
    function sleepNow() {
      if (sleeping || !model) return false;
      sleeping = true;
      api.motion(opts.sleepMotion || 'Sleep', 0, 1);
      if (opts.onSleep) try { opts.onSleep(); } catch (e) { /* 呼叫端自己的問題 */ }
      return true;
    }
    function wake() {
      if (!sleeping) return false;
      sleeping = false;
      lastPoke = Date.now();
      api.motion(opts.wakeMotion || opts.idleMotion || 'Idle', 0, 3);
      if (opts.onWake) try { opts.onWake(); } catch (e) { /* 同上 */ }
      return true;
    }

    var p = W.PIXI.live2d.Live2DModel.from(opts.model, { autoHitTest: false, autoFocus: false, autoUpdate: true })
      .then(function (m) {
        if (dead) { try { m.destroy(); } catch (e) { /* 已經收掉了 */ } return null; }
        model = m; api.model = m;
        // 這個模型的遮罩數量超過一般通道能放的上限，必須走高精度遮罩
        try { m.internalModel.renderer.useHighPrecisionMask(true); } catch (e) { /* 舊版沒有就算了 */ }
        m.anchor.set(0.5, 0.5);
        app.stage.addChild(m);
        layout();
        // 動作算完之後再把「一直維持」的參數蓋回去
        try { m.internalModel.on('afterMotionUpdate', applyOverlays); } catch (e) { /* 沒這個事件就算了 */ }
        if (sleepAfter > 0) {
          sleepT = setInterval(function () {
            if (dead || sleeping || !vis || !onScreen) return;
            if (Date.now() - lastPoke >= sleepAfter * 1000) sleepNow();
          }, 1000);
        }
        api.expression = function (name) {
          try {
            var em = m.internalModel.motionManager.expressionManager;
            if (!em) return false;
            if (!name) { em.resetExpression(); return true; }
            return m.expression(name) !== false;
          } catch (e) { return false; }
        };
        api.reset = function () { return api.expression(''); };
        api.motion = function (group, idx, priority) {
          try { return m.motion(group, idx, priority == null ? 2 : priority); } catch (e) { return false; }
        };
        if (opts.onReady) opts.onReady(api);
        return api;
      })
      .catch(function (e) {
        if (opts.onError) opts.onError(e);
        else console.warn('[WL2D]', e && e.message);
        return null;
      });
    api.whenReady = p;

    // 算出某個鏡頭下該有的縮放與位置
    function place(name) {
      var cut = VIEWS[name] || VIEWS.full;
      var w = app.renderer.width / app.renderer.resolution;
      var h = app.renderer.height / app.renderer.resolution;
      var mw = model.internalModel.originalWidth, mh = model.internalModel.originalHeight;
      var fx = frame.x0 * mw, fy = frame.y0 * mh;
      var fw = (frame.x1 - frame.x0) * mw, fh = (frame.y1 - frame.y0) * mh;
      var sliceH = fh * cut;
      // 拉近時左右也跟著收，臉才會大
      var sliceW = fw * (cut >= 1 ? 1 : Math.max(0.46, cut + 0.18));
      var sy = safe.t * h, sh = h * Math.max(0.2, 1 - safe.t - safe.b);
      var s = Math.min(w / sliceW, sh / sliceH) * 0.98;
      return {
        s: s,
        x: w / 2 - (fx + fw / 2 - mw / 2) * s,
        y: sy + sh / 2 - (fy + sliceH / 2 - mh / 2) * s
      };
    }
    function layout() {
      if (!model) return;
      var t = place(viewName);
      model.scale.set(t.s); model.x = t.x; model.y = t.y;
    }
    function setView(name, instant) {
      if (!VIEWS[name]) return false;
      viewName = name;
      if (!model) return true;
      if (instant) { layout(); return true; }
      // 慢慢推近，不要一下子跳過去
      var t1 = place(name);
      var s0 = model.scale.x, s1 = t1.s, x0 = model.x, x1 = t1.x, y0 = model.y, y1 = t1.y;
      var t0 = performance.now(), ms = 460;
      (function step(now) {
        if (dead || !model || viewName !== name) return;
        var t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        model.scale.set(s0 + (s1 - s0) * e);
        model.x = x0 + (x1 - x0) * e; model.y = y0 + (y1 - y0) * e;
        if (t < 1) requestAnimationFrame(step);
      })(t0);
      return true;
    }
    // 畫面上下要留給別的東西的比例（視覺小說的對話框會跟著鏡頭換）
    function setSafe(o, instant) {
      safe = Object.assign({ t: 0, b: 0 }, o || {});
      if (model) { if (instant) layout(); else setView(viewName); }
      return true;
    }
    function resize() {
      var w = Math.max(1, Math.round(box.clientWidth || 390));
      var h = Math.max(1, Math.round(box.clientHeight || 520));
      app.renderer.resize(w, h);
      layout();
    }
    // 看著手指／滑鼠
    function look(x, y) {
      if (!model) return;
      try {
        var r = canvas.getBoundingClientRect();
        model.focus(x == null ? r.left + r.width / 2 : x, y == null ? r.top + r.height / 2 : y);
      } catch (e) { /* 沒有 focus 就算了 */ }
    }
    function snapshot(type, q) {
      try { app.render(); return canvas.toDataURL(type || 'image/png', q); } catch (e) { return ''; }
    }
    // 看不見就整個停：畫面不畫，模型也不要再算（它掛在 PIXI 的共用 ticker 上，要另外關）
    function tick() {
      var run = !dead && vis && onScreen;
      if (run && !app.ticker.started) app.ticker.start();
      else if (!run && app.ticker.started) app.ticker.stop();
      if (model) try { model.autoUpdate = run; } catch (e) { /* 舊版沒有這個設定就算了 */ }
    }
    function onVis() { vis = !document.hidden; if (vis) lastPoke = Date.now(); tick(); }
    document.addEventListener('visibilitychange', onVis);
    if (W.IntersectionObserver) {
      io = new IntersectionObserver(function (es) {
        onScreen = es.some(function (e) { return e.isIntersecting; });
        if (onScreen) lastPoke = Date.now();
        tick();
      }, { threshold: 0.02 });
      io.observe(box);
    }
    var ro = null;
    if (W.ResizeObserver) { ro = new ResizeObserver(function () { resize(); }); ro.observe(box); }
    else W.addEventListener('resize', resize);

    function destroy() {
      if (dead) return;
      dead = true;
      if (sleepT) clearInterval(sleepT);
      document.removeEventListener('visibilitychange', onVis);
      if (io) io.disconnect();
      if (ro) ro.disconnect(); else W.removeEventListener('resize', resize);
      try { if (model) { model.autoUpdate = false; app.stage.removeChild(model); model.destroy(); } } catch (e) { /* 已經收掉了 */ }
      try { app.destroy(true, { children: true, texture: true, baseTexture: true }); } catch (e) { /* 同上 */ }
      model = null; api.model = null;
    }
    return api;
  }

  W.WL2D = { ready: ready, mount: mount, supported: supported, views: VIEWS, base: BASE };
})(window);
