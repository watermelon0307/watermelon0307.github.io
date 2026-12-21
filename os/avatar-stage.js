/* 餘溫 WARMTH · 形象舞台（window.YWAvatarStage，只在 os/avatar-stage.html 這個 iframe 裡）
   把使用者導入的 Live2D 或 VRM 畫出來，讓它活著：待機呼吸、眨眼、講話嘴巴動、照情緒換表情、可以移動縮放、換背景。

   ── 外面怎麼用（同網域，直接拿 iframe.contentWindow.YWAvatarStage）──
     S.open(模型 id, 綁定設定, { inset:{top,bottom}, charId, edit:true })  → Promise（載好或失敗）
     S.config(patch)          位置、大小、鏡頭、背景、表情對應改了（馬上套用）
     S.emotion('happy', { hold: 4000 })   換表情；hold 到了回到平常（0＝一直維持）
     S.react(一句話)           用 l2d-emotion.js 看這句話的情緒，看得出來才換
     S.level(0~1)             照聲音大小開嘴（通話時每一格丟 TTS 的音量）
     S.talk(一句話)            沒有音量可用時：照字數估時間，嘴巴一開一合
     S.quiet()                不講了
     S.pause(true/false)      暫停／繼續（看不到的時候）
     S.snapshot(邊長)         → 縮圖 dataURL（形象頁存縮圖用）
     S.onstate = fn({ state:'loading'|'ready'|'error', message, kind, expressions })
     S.onmove  = fn({ x, y, scale })     使用者在畫面上拖曳、兩指縮放、滾輪之後（edit 開著才會動）
     S.ontap   = fn({ area, did })       點了她一下（area：'head'／'body'／模型的點擊區名字）
     S.info    → { expressions, motions:{組:數量}, hitAreas, parts:[{id,name,depth,n}], params:[{id,name,min,max,def}] }（Live2D）
     S.expression(名字)／S.motion(組, 第幾個)／S.flashPart(部件 id)
     綁定設定（cfg）另外認得：tone{hue,sat,bri}、parts{部件id:{c:'#rrggbb',k:0~1,m:'tint'|'paint'}}、hide{部件id:1}、
       params{參數id:值}、baseExp、touch{head|body|點擊區:'m:組#i'|'e:表情'|'f:情緒'|'none'}、follow、lock
     S.destroy()
   ── 效能 ──
   畫素比最多 1.5（手機）／2（電腦）；手機 30 fps、電腦 60 fps；分頁看不到就整個停（不畫、不算）；
   WebGL 被系統收走時老實說，不硬撐。 */
(function () {
  'use strict';
  if (window.YWAvatarStage) return;
  var A = window.YWAvatars, EMO = window.YWL2DEmotion;
  var stageEl = document.getElementById('stage'), bgEl = document.getElementById('bg'), msgEl = document.getElementById('msg');
  var SITE = new URL('../', location.href).href;
  var MOBILE = (function () { try { return matchMedia('(pointer: coarse)').matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent); } catch (e) { return false; } })();
  var REDUCED = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  var LOWPOW = (function () { try { return (window.top || window).localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { return false; } })();
  var MAX_DPR = MOBILE ? 1.5 : 2, FPS = MOBILE || LOWPOW ? 30 : 60;

  // 情緒：l2d-emotion.js 的 15 種收成 8 種（VRM 的五種表情＋害羞、思考、平常）
  var EMO_FOLD = { neutral: 'neutral', happy: 'happy', smug: 'happy', done: 'happy', eat: 'happy', angry: 'angry', bug: 'angry', sad: 'sad', surprised: 'surprised', overload: 'surprised', confused: 'think', think: 'think', shy: 'shy', sleepy: 'relaxed', slack: 'relaxed', relaxed: 'relaxed', joy: 'happy', fun: 'happy', sorrow: 'sad' };
  var BGS = {
    none: '',
    warm: 'radial-gradient(70% 50% at 50% 38%, rgba(255,214,170,.55), rgba(255,214,170,0) 70%), linear-gradient(180deg, #3B2A25 0%, #1C1412 100%)',
    night: 'radial-gradient(60% 40% at 50% 30%, rgba(140,170,255,.35), rgba(140,170,255,0) 70%), linear-gradient(180deg, #172042 0%, #070B1C 100%)',
    pink: 'radial-gradient(70% 50% at 50% 40%, rgba(255,200,220,.7), rgba(255,200,220,0) 72%), linear-gradient(180deg, #F3D6E2 0%, #C9A9C8 100%)',
    mint: 'radial-gradient(70% 50% at 50% 40%, rgba(220,255,240,.75), rgba(220,255,240,0) 72%), linear-gradient(180deg, #D3EDE4 0%, #9FC6BC 100%)',
    room: 'linear-gradient(180deg, rgba(0,0,0,0) 62%, rgba(60,40,30,.55) 62.4%, rgba(40,28,22,.9) 100%), radial-gradient(40% 30% at 78% 22%, rgba(255,236,200,.65), rgba(255,236,200,0) 70%), linear-gradient(180deg, #E9DCCB 0%, #CDB9A3 62%)',
    black: 'linear-gradient(180deg, #0B0B0E, #000)'
  };

  var S = {
    gen: 0, id: '', kind: '', cfg: null, inset: { top: 0, bottom: 0 }, charId: '', edit: false,
    r: null, state: 'idle', paused: false, raf: 0, last: 0, t0: performance.now(),
    emo: 'neutral', emoTo: 0, emoUntil: 0, emoW: 0, prevEmo: 'neutral', prevW: 0,
    lvl: 0, lvlAt: 0, talkUntil: 0, talkStart: 0, mouth: 0, vowel: 'aa', vowelAt: 0, syl: 0, sylAt: 0,
    blink: 0, nextBlink: 0, blinkAt: 0, dbl: false,
    bgURL: '', bgVersion: 0, urls: [], access: null
  };

  function setMsg(t, spin) { msgEl.innerHTML = ''; if (!t) { msgEl.classList.remove('on'); return; } if (spin) msgEl.appendChild(document.createElement('i')); msgEl.appendChild(document.createTextNode(t)); msgEl.classList.add('on'); }
  function report(st, extra) {
    S.state = st;
    var d = Object.assign({ state: st, kind: S.kind, id: S.id }, extra || {});
    if (st === 'error') setMsg(d.message || '形象載不起來'); else if (st === 'loading') setMsg(d.message || '正在載入形象…', true); else setMsg('');
    if (typeof api.onstate === 'function') try { api.onstate(d); } catch (e) { /* 外面的問題 */ }
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(cur, to, k, dt) { return cur + (to - cur) * (1 - Math.exp(-k * dt)); }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.async = false;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('載不下來：' + src.split('/').pop())); };
      document.head.appendChild(s);
    });
  }
  function webgl() {
    try { var c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return false; var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return true; } catch (e) { return false; }
  }
  function size() { return { w: Math.max(1, stageEl.clientWidth || innerWidth || 1), h: Math.max(1, stageEl.clientHeight || innerHeight || 1), dpr: Math.min(window.devicePixelRatio || 1, MAX_DPR) }; }

  // ───────── 共用的「活著」：眨眼、嘴、情緒權重 ─────────
  function drive(now, dt) {
    // 眨眼：2.5～6 秒一次，偶爾連眨兩下；閉眼 60ms、張開 90ms
    if (!S.nextBlink) S.nextBlink = now + 1200 + Math.random() * 2500;
    if (now >= S.nextBlink && !S.blinkAt) { S.blinkAt = now; S.dbl = Math.random() < 0.18; }
    if (S.blinkAt) {
      var bt = now - S.blinkAt, b = bt < 60 ? bt / 60 : bt < 150 ? 1 - (bt - 60) / 90 : 0;
      S.blink = clamp(b, 0, 1);
      if (bt >= 150) {
        S.blink = 0; S.blinkAt = 0;
        S.nextBlink = S.dbl ? now + 140 : now + 2500 + Math.random() * 3500; S.dbl = false;
      }
    }
    // 嘴：有音量（最近 250ms 內丟過）就照音量；沒有就照字數做的節奏；都沒有就闔上
    var target = 0;
    if (now - S.lvlAt < 250) target = clamp(S.lvl * 1.25, 0, 1);
    else if (now < S.talkUntil) {
      if (now >= S.sylAt) { S.syl = Math.random() < 0.16 ? 0.08 : 0.45 + Math.random() * 0.55; S.sylAt = now + 85 + Math.random() * 90; }
      target = S.syl * (REDUCED ? 0.7 : 1);
    }
    S.mouth = ease(S.mouth, target, target > S.mouth ? 28 : 16, dt);
    if (S.mouth < 0.01) S.mouth = 0;
    if (S.mouth > 0.12 && now >= S.vowelAt) {
      var r = Math.random(); S.vowel = r < 0.42 ? 'aa' : r < 0.6 ? 'oh' : r < 0.76 ? 'ee' : r < 0.9 ? 'ih' : 'ou';
      S.vowelAt = now + 110 + Math.random() * 80;
    }
    // 情緒：hold 到了回平常；權重 0.35 秒淡入淡出
    if (S.emoUntil && now > S.emoUntil) { setEmo('neutral'); S.emoUntil = 0; }
    S.emoW = ease(S.emoW, S.emo === 'neutral' ? 0 : 1, 7, dt);
    S.prevW = ease(S.prevW, 0, 7, dt);
  }
  function setEmo(e) {
    e = EMO_FOLD[e] || (A && A.EMO_KEYS.indexOf(e) >= 0 ? e : 'neutral');
    if (e === S.emo) return;
    S.prevEmo = S.emo; S.prevW = S.emoW; S.emo = e; S.emoW = 0;
    if (S.r && S.r.onEmotion) try { S.r.onEmotion(e); } catch (er) { /* 略過 */ }
  }

  // ───────── 迴圈：限張數、看不到就停 ─────────
  function loop() {
    if (S.raf || !S.r || S.paused || document.hidden || S.state !== 'ready') return;
    S.last = performance.now();
    S.raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    S.raf = 0;
    if (!S.r || S.paused || document.hidden || S.state !== 'ready') return;
    var gap = now - S.last;
    if (gap < 1000 / FPS - 3) { S.raf = requestAnimationFrame(tick); return; }
    var dt = Math.min(0.1, gap / 1000); S.last = now;
    drive(now, dt);
    try { S.r.frame(dt, now); } catch (e) { console.warn('[形象]', e); }
    S.raf = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { cancelAnimationFrame(S.raf); S.raf = 0; } else loop(); });

  // ───────── 背景 ─────────
  function clearBg() {
    S.bgVersion++;
    if (S.bgURL) { URL.revokeObjectURL(S.bgURL); S.bgURL = ''; }
    bgEl.style.backgroundImage = ''; bgEl.style.background = '';
  }
  function applyBg() {
    clearBg();
    var b = (S.cfg && S.cfg.bg) || 'none';
    if (b === 'image' && S.charId && A) {
      var g = S.gen, version = S.bgVersion;
      A.bgImage(S.charId).then(function (blob) {
        if (!blob || version !== S.bgVersion || !active(g)) return;
        S.bgURL = URL.createObjectURL(blob);
        bgEl.style.background = 'center / cover no-repeat url("' + S.bgURL + '")';
      }).catch(function () { /* a missing picture leaves the background blank */ });
      return;
    }
    if (BGS[b]) bgEl.style.background = BGS[b];
  }

  // ───────── 拖曳、兩指縮放、滾輪（edit 開著才動） ─────────
  var ptr = {}, g0 = null, moveT = 0;
  function pts() { return Object.keys(ptr).map(function (k) { return ptr[k]; }); }
  function startGesture() {
    var p = pts(), c = S.cfg || {};
    if (!p.length) { g0 = null; return; }
    var cx = 0, cy = 0; p.forEach(function (q) { cx += q.x; cy += q.y; }); cx /= p.length; cy /= p.length;
    g0 = { cx: cx, cy: cy, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, x: c.x || 0, y: c.y || 0, s: c.scale || 1 };
  }
  function moved() { var g = S.gen; clearTimeout(moveT); moveT = setTimeout(function () { if (active(g) && typeof api.onmove === 'function') try { api.onmove({ x: S.cfg.x, y: S.cfg.y, scale: S.cfg.scale }); } catch (e) { /* 略過 */ } }, 220); }
  // 點一下（沒拖）＝摸她；固定位置（cfg.lock）時拖曳改成讓她的視線跟著手指；滑鼠移過去她也會看過來
  var tapD = null, hoverT = 0;
  stageEl.addEventListener('pointerdown', function (e) {
    tapD = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), n: Object.keys(ptr).length };
    if (!S.cfg) return;
    if (S.cfg.lock || !S.edit) { if (S.r && S.r.lookAt && S.cfg.follow !== false) S.r.lookAt(e.clientX, e.clientY); return; }
    ptr[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { stageEl.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    startGesture();
  });
  stageEl.addEventListener('pointermove', function (e) {
    if (S.r && S.r.lookAt && S.cfg && S.cfg.follow !== false && S.state === 'ready') {
      var follow = (S.cfg.lock || !S.edit) ? (e.buttons || e.pointerType === 'mouse') : (e.pointerType === 'mouse' && !e.buttons);
      if (follow) { clearTimeout(hoverT); hoverT = setTimeout(function () { S.r.lookAt(e.clientX, e.clientY); }, 0); }
    }
    if (!ptr[e.pointerId] || !g0) return;
    ptr[e.pointerId] = { x: e.clientX, y: e.clientY };
    var p = pts(), z = size(), cx = 0, cy = 0;
    p.forEach(function (q) { cx += q.x; cy += q.y; }); cx /= p.length; cy /= p.length;
    var c = S.cfg;
    c.x = clamp(g0.x + (cx - g0.cx) / z.w, -0.6, 0.6);
    c.y = clamp(g0.y + (cy - g0.cy) / z.h, -0.6, 0.6);
    if (p.length > 1 && g0.d > 10) c.scale = clamp(g0.s * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / g0.d, 0.4, 3);
    if (S.r) S.r.layout();
    moved();
  });
  function up(e) {
    var d = tapD; tapD = null;
    if (d && d.id === e.pointerId && !d.n && e.type === 'pointerup' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9 && performance.now() - d.t < 450 && S.state === 'ready') touch(e.clientX, e.clientY);
    if (!ptr[e.pointerId]) return; delete ptr[e.pointerId]; startGesture();
  }
  function touch(x, y) {
    var r = null;
    if (S.r && S.r.tap) r = S.r.tap(x, y);
    else if (S.r) { r = { area: 'body', did: 'emotion' }; api.emotion('happy', { hold: 2400 }); }
    if (r && typeof api.ontap === 'function') try { api.ontap(r); } catch (e) { /* 略過 */ }
  }
  stageEl.addEventListener('pointerup', up); stageEl.addEventListener('pointercancel', up);
  stageEl.addEventListener('wheel', function (e) {
    if (!S.edit || !S.cfg) return;
    e.preventDefault();
    S.cfg.scale = clamp((S.cfg.scale || 1) * Math.exp(-e.deltaY * 0.0015), 0.4, 3);
    if (S.r) S.r.layout();
    moved();
  }, { passive: false });

  // ───────── 版面共用：鏡頭要看「人」的哪一段，放在上下留白之間 ─────────
  // 回傳：可用區（像素）＋這段的高度比例
  var CUT = { face: 0.24, half: 0.47, full: 1 };
  function region(z) {
    var t = clamp(+S.inset.top || 0, 0, 0.45), b = clamp(+S.inset.bottom || 0, 0, 0.45);
    return { top: t * z.h, h: z.h * Math.max(0.2, 1 - t - b) };
  }

  // ───────── Live2D ─────────
  var l2dP = null;
  function l2dRuntime() {
    if (window.PIXI && window.PIXI.live2d && window.Live2DCubismCore) return Promise.resolve();
    if (l2dP) return l2dP;
    l2dP = ['vendor/live2d/live2dcubismcore.min.js', 'vendor/live2d/pixi.min.js', 'vendor/live2d/cubism4.min.js'].reduce(function (p, f) {
      return p.then(function () { return loadScript(SITE + f); });
    }, Promise.resolve()).then(function () {
      if (!window.PIXI || !window.PIXI.live2d || !window.Live2DCubismCore) throw new Error('Live2D 的程式沒載完整');
      // 模型的檔案都是 blob: 網址：函式庫拿它去跟 model3.json 的位置「相對解析」會把 blob:http:// 弄壞，這種網址原樣用
      var MS = window.PIXI.live2d.ModelSettings, orig = MS && MS.prototype.resolveURL;
      if (orig && !orig.__yw) { MS.prototype.resolveURL = function (p) { return /^(blob|data):/.test(String(p)) ? p : orig.call(this, p); }; MS.prototype.resolveURL.__yw = 1; }
    }, function (e) { l2dP = null; throw e; });
    return l2dP;
  }
  function mountLive2D(dat, gen) {
    return l2dRuntime().then(function () {
      if (!active(gen)) return null;
      var P = window.PIXI, urls = {};
      dat.files.forEach(function (f) { var u = URL.createObjectURL(new Blob([f.b], { type: f.t })); urls[f.p] = u; S.urls.push(u); });
      var st = JSON.parse(JSON.stringify(dat.settings)), FR = st.FileReferences, U = function (p) { return urls[p] || p; };
      FR.Moc = U(FR.Moc); FR.Textures = FR.Textures.map(U);
      ['Physics', 'Pose', 'DisplayInfo', 'UserData'].forEach(function (k) { if (FR[k]) FR[k] = U(FR[k]); });
      if (FR.Expressions) FR.Expressions.forEach(function (x) { x.File = U(x.File); });
      if (FR.Motions) Object.keys(FR.Motions).forEach(function (g) { FR.Motions[g].forEach(function (m) { m.File = U(m.File); }); });
      st.url = new URL('user-avatar/model.model3.json', location.href).href;   // 只是名字；裡面的檔案都已經是 blob: 網址

      var z = size(), canvas = document.createElement('canvas');
      stageEl.appendChild(canvas);
      var app = new P.Application({ view: canvas, width: z.w, height: z.h, resolution: z.dpr, autoDensity: true, backgroundAlpha: 0, antialias: z.dpr < 2, autoStart: false, powerPreference: MOBILE ? 'low-power' : 'default' });
      try { app.ticker.stop(); } catch (e) { /* 略過 */ }
      var lost = false;
      canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; if (gen === S.gen && S.state !== 'idle') report('error', { message: '顯示記憶體被系統收走了（可能同時開了太多畫面）。關掉再打開一次就好。' }); });

      return P.live2d.Live2DModel.from(st, { autoUpdate: false, autoHitTest: false, autoFocus: false, motionPreload: 'IDLE' }).then(function (model) {
        if (!active(gen)) { try { model.destroy(); app.destroy(true); } catch (e) { /* 略過 */ } return null; }
        try { model.internalModel.renderer.useHighPrecisionMask(true); } catch (e) { /* 舊版沒有 */ }
        model.anchor.set(0.5, 0.5);
        app.stage.addChild(model);
        var im = model.internalModel, core = im.coreModel, groups = st.Groups || [];
        var idsOf = function (re, def) { var g = groups.filter(function (x) { return x && re.test(x.Name); })[0]; return g && g.Ids && g.Ids.length ? g.Ids : def; };
        var has = function (id) { try { return core.getParameterIndex(id) >= 0; } catch (e) { return false; } };
        var LIP = idsOf(/lipsync/i, ['ParamMouthOpenY']).filter(has), EYE = idsOf(/eyeblink/i, ['ParamEyeLOpen', 'ParamEyeROpen']).filter(has);
        var P_ = {}; ['ParamMouthForm', 'ParamEyeLSmile', 'ParamEyeRSmile', 'ParamBrowLY', 'ParamBrowRY', 'ParamBrowLAngle', 'ParamBrowRAngle', 'ParamBrowLForm', 'ParamBrowRForm', 'ParamCheek', 'ParamAngleX', 'ParamAngleY', 'ParamAngleZ', 'ParamBodyAngleX', 'ParamEyeBallX', 'ParamEyeBallY'].forEach(function (k) { P_[k] = has(k); });
        // 待機動作：名字裡有 idle 的那一組（大小寫不拘）
        try {
          var mg = Object.keys((st.FileReferences && st.FileReferences.Motions) || {}), idle = mg.filter(function (g) { return /idle/i.test(g); })[0];
          if (idle) { im.motionManager.groups.idle = idle; model.motion(idle, undefined, 1); }
        } catch (e) { /* 沒有動作也能活 */ }
        var exps = ((st.FileReferences && st.FileReferences.Expressions) || []).map(function (x) { return x.Name; });
        var curExp = '';
        // ── 模型資訊：部件（含子部件的所有圖層）、參數、動作、點擊區；名字從 cdi3 顯示設定拿 ──
        var cdi = null;
        try {
          var dpath = dat.settings.FileReferences && dat.settings.FileReferences.DisplayInfo, df = dpath && dat.files.filter(function (f) { return f.p === dpath; })[0];
          if (df) cdi = JSON.parse(new TextDecoder('utf-8').decode(df.b).replace(/^\uFEFF/, ''));
        } catch (e) { cdi = null; }
        var nameMap = function (k) { var o = {}; ((cdi && cdi[k]) || []).forEach(function (x) { if (x && x.Id) o[x.Id] = String(x.Name || '').slice(0, 40); }); return o; };
        var partName = nameMap('Parts'), paramName = nameMap('Parameters');
        var raw = core.getModel(), PT = raw.parts, DR = raw.drawables, PR = raw.parameters, NP = PT.count, i;
        var PAR = PT.parentIndices || new Int32Array(NP).fill(-1), kids = [], own = [], subD = {}, partIdx = {};
        for (i = 0; i < NP; i++) { kids.push([]); own.push([]); partIdx[PT.ids[i]] = i; }
        for (i = 0; i < NP; i++) if (PAR[i] >= 0 && PAR[i] < NP) kids[PAR[i]].push(i);
        for (i = 0; i < DR.count; i++) { var pp = DR.parentPartIndices ? DR.parentPartIndices[i] : -1; if (pp >= 0 && pp < NP) own[pp].push(i); }
        function drawsOf(p) { if (subD[p]) return subD[p]; var out = own[p].slice(); kids[p].forEach(function (k) { out = out.concat(drawsOf(k)); }); return (subD[p] = out); }
        function depthOf(p) { var d = 0; while (PAR[p] >= 0 && d < 40) { p = PAR[p]; d++; } return d; }
        var partsInfo = [];
        (function walk(list, d) { list.forEach(function (p) { var n = drawsOf(p).length; if (n) partsInfo.push({ id: PT.ids[p], name: partName[PT.ids[p]] || '', depth: d, n: n }); walk(kids[p], d + 1); }); })(Array.from({ length: NP }, function (_, k) { return k; }).filter(function (k) { return PAR[k] < 0; }), 0);
        var paramsInfo = [];
        for (i = 0; i < PR.count; i++) paramsInfo.push({ id: PR.ids[i], name: paramName[PR.ids[i]] || '', min: PR.minimumValues[i], max: PR.maximumValues[i], def: PR.defaultValues[i] });
        var motionsInfo = {};
        Object.keys((st.FileReferences && st.FileReferences.Motions) || {}).forEach(function (g) { motionsInfo[g] = st.FileReferences.Motions[g].length; });
        var hitInfo = (Array.isArray(st.HitAreas) ? st.HitAreas : []).map(function (h) { return { id: h.Id, name: h.Name || h.Id }; }).filter(function (h) { return h.id; });
        var info = { expressions: exps, motions: motionsInfo, hitAreas: hitInfo, parts: partsInfo, params: paramsInfo, named: !!cdi };

        // ── 顏色：整體（色相、飽和、亮度：濾鏡）＋部位（乘色／濾色，只改那個部件底下的圖層） ──
        var filt = null, painted = [], hidPrev = {}, flash = null;
        function rgbOf(c) { var m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); if (!m) return null; var n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
        function setCol(d, mul, scr) {
          try {
            if (mul) { core.setMultiplyColorByRGBA(d, mul[0], mul[1], mul[2], 1); core.setOverwriteFlagForDrawableMultiplyColors(d, true); } else core.setOverwriteFlagForDrawableMultiplyColors(d, false);
            if (scr) { core.setScreenColorByRGBA(d, scr[0], scr[1], scr[2], 1); core.setOverwriteFlagForDrawableScreenColors(d, true); } else core.setOverwriteFlagForDrawableScreenColors(d, false);
          } catch (e) { /* 舊版框架沒有乘色 */ }
        }
        function applyLook() {
          var c = S.cfg || {}, t = c.tone || {};
          var hue = +t.hue || 0, sat = t.sat == null ? 1 : +t.sat, bri = t.bri == null ? 1 : +t.bri;
          var CMF = P.ColorMatrixFilter || (P.filters && P.filters.ColorMatrixFilter);
          if (CMF && (hue || Math.abs(sat - 1) > 0.01 || Math.abs(bri - 1) > 0.01)) {
            if (!filt) { filt = new CMF(); }
            filt.resolution = app.renderer.resolution;
            filt.reset();
            if (hue) filt.hue(hue, true);
            if (Math.abs(sat - 1) > 0.01) filt.saturate(sat - 1, true);
            if (Math.abs(bri - 1) > 0.01) filt.brightness(bri, true);
            model.filters = [filt];
          } else model.filters = null;
          painted.forEach(function (d) { setCol(d, null, null); }); painted = [];
          var parts = c.parts || {};
          Object.keys(parts).filter(function (id) { return partIdx[id] != null; }).sort(function (a, b) { return depthOf(partIdx[a]) - depthOf(partIdx[b]); }).forEach(function (id) {
            var o = parts[id] || {}, rgb = rgbOf(o.c); if (!rgb) return;
            var k = o.k == null ? 0.85 : clamp(+o.k, 0, 1), paint = o.m === 'paint';
            var mul = [1 + (rgb[0] - 1) * k, 1 + (rgb[1] - 1) * k, 1 + (rgb[2] - 1) * k], scr = paint ? [rgb[0] * k * 0.62, rgb[1] * k * 0.62, rgb[2] * k * 0.62] : null;
            drawsOf(partIdx[id]).forEach(function (d) { setCol(d, mul, scr); painted.push(d); });
          });
          // 藏起來的部件拿掉了：透明度還原
          var hide = c.hide || {};
          Object.keys(hidPrev).forEach(function (id) { if (!hide[id]) try { core.setPartOpacityById(id, 1); } catch (e) { /* 略過 */ } });
          hidPrev = Object.assign({}, hide);
        }
        // 在預覽上閃一下某個部件（形象頁挑部位時，讓人知道是哪一塊）
        function flashPart(id) {
          var p = partIdx[id]; if (p == null) return;
          flash = { d: drawsOf(p), until: performance.now() + 1100 };
        }
        // ── 表情：情緒對應 > 手動選的 > 平常就帶著的 ──
        var manExp = '', tmpExp = '', tmpT = 0;
        function setExp(want) {
          if (want && exps.indexOf(want) < 0) want = '';
          if (want === curExp) return;
          curExp = want;
          try {
            var em = im.motionManager.expressionManager;
            if (!em) return;
            if (want) model.expression(want); else if (em.resetExpression) em.resetExpression();
          } catch (er) { /* 略過 */ }
        }
        function wantExp(e) { var c = S.cfg || {}; return tmpExp || (e !== 'neutral' && c.map ? c.map[e] || '' : '') || manExp || c.baseExp || ''; }
        function playMotion(g, idx) {
          if (!motionsInfo[g]) return false;
          try { model.motion(g, idx == null || idx < 0 ? undefined : idx, 3); return true; } catch (e) { return false; }
        }
        // ── 點她：點擊區（模型有設 HitAreas）或用上下位置分「頭」「身體」 ──
        var focusT = 0;
        function lookAt(x, y) { try { model.focus(x, y); } catch (e) { /* 略過 */ } clearTimeout(focusT); focusT = setTimeout(function () { try { im.focusController.focus(0, 0); } catch (e) { /* 略過 */ } }, 1600); }
        function boxOnScreen() {
          var b = BOX || { x0: 0, y0: 0, x1: im.originalWidth, y1: im.originalHeight }, s = model.scale.x, mw = im.originalWidth, mh = im.originalHeight;
          return { l: model.x + (b.x0 - mw / 2) * s, r: model.x + (b.x1 - mw / 2) * s, t: model.y + (b.y0 - mh / 2) * s, b: model.y + (b.y1 - mh / 2) * s };
        }
        function findGroup(re) { return Object.keys(motionsInfo).filter(function (g) { return re.test(g) && !/idle/i.test(g); })[0] || ''; }
        function tap(x, y) {
          var c = S.cfg || {}, rule, area = '', hits = [];
          try { hits = model.hitTest(x, y) || []; } catch (e) { hits = []; }
          if (hits.length) area = hits[0];
          else {
            var bx = boxOnScreen();
            if (x < bx.l || x > bx.r || y < bx.t || y > bx.b) return null;
            area = y < bx.t + (bx.b - bx.t) * 0.24 ? 'head' : 'body';
          }
          lookAt(x, y);
          rule = (c.touch || {})[area];
          if (rule == null && hits.length) rule = (c.touch || {})[/head|face|頭|脸|臉/i.test(area) ? 'head' : 'body'];
          var head = area === 'head' || /head|face|hair|頭|脸|臉|髮|发/i.test(area);
          if (rule === 'none') return { area: area, did: 'none' };
          if (rule && rule.indexOf('m:') === 0) { var mm = rule.slice(2).split('#'); playMotion(mm[0], mm[1] != null ? +mm[1] : -1); return { area: area, did: 'motion' }; }
          if (rule && rule.indexOf('e:') === 0) { clearTimeout(tmpT); tmpExp = rule.slice(2); setExp(wantExp(S.emo)); tmpT = setTimeout(function () { tmpExp = ''; setExp(wantExp(S.emo)); }, 3200); return { area: area, did: 'expression' }; }
          if (rule && rule.indexOf('f:') === 0) { api.emotion(rule.slice(2), { hold: 2800 }); return { area: area, did: 'emotion' }; }
          // 自動：先找名字對得上的動作，沒有就換表情
          var g = hits.length ? findGroup(new RegExp('tap.?' + String(area).replace(/[^\w]/g, ''), 'i')) : '';
          if (!g) g = head ? findGroup(/tap.?head|head|頭/i) : findGroup(/tap.?body|body|tap|touch/i);
          if (g) { playMotion(g, -1); return { area: area, did: 'motion' }; }
          api.emotion(head ? 'shy' : 'happy', { hold: 2600 });
          return { area: area, did: 'emotion' };
        }
        function add(id, v, w) { if (P_[id] !== false && v) try { core.addParameterValueById(id, v, w == null ? 1 : w); } catch (e) { /* 略過 */ } }
        // 物理算完之後：眼睛、嘴、說話時點頭、沒有表情檔時用參數做出情緒（這裡改的值下一幀會被還原，所以不會累加）
        im.on('beforeModelUpdate', function () {
          var t = (performance.now() - S.t0) / 1000, m = S.mouth, cf = S.cfg || {};
          // 固定的參數（形象頁「參數」）、藏起來的部件
          if (cf.params) Object.keys(cf.params).forEach(function (id) { var v = +cf.params[id]; if (isFinite(v)) try { core.setParameterValueById(id, v); } catch (e) { /* 略過 */ } });
          if (cf.hide) Object.keys(cf.hide).forEach(function (id) { if (cf.hide[id]) try { core.setPartOpacityById(id, 0); } catch (e) { /* 略過 */ } });
          if (flash) {
            var left = flash.until - performance.now();
            if (left <= 0) { flash = null; applyLook(); }
            else { var a = 0.55 * Math.abs(Math.sin((1100 - left) / 1100 * Math.PI * 3)); flash.d.forEach(function (d) { setCol(d, null, [a, a * 0.55, a * 0.8]); }); }
          }
          if (S.blink > 0) EYE.forEach(function (id) { try { core.setParameterValueById(id, core.getParameterValueById(id) * (1 - S.blink)); } catch (e) { /* 略過 */ } });
          if (m > 0) LIP.forEach(function (id) { try { core.setParameterValueById(id, Math.max(core.getParameterValueById(id), m)); } catch (e) { /* 略過 */ } });
          if (m > 0.1) { add('ParamMouthForm', S.vowel === 'ee' || S.vowel === 'ih' ? 0.35 * m : S.vowel === 'ou' || S.vowel === 'oh' ? -0.3 * m : 0); add('ParamAngleY', Math.sin(t * 9) * 2.2 * m); add('ParamAngleX', Math.sin(t * 3.1) * 1.5 * m); }
          if (!REDUCED) { add('ParamAngleZ', Math.sin(t * 0.55) * 1.6); add('ParamBodyAngleX', Math.sin(t * 0.42) * 1.2); }
          var e = S.emo, w = S.emoW;
          if (w > 0.01 && !(S.cfg.map && S.cfg.map[e] && exps.indexOf(S.cfg.map[e]) >= 0)) {
            if (e === 'happy') { add('ParamMouthForm', 0.9, w); add('ParamEyeLSmile', 0.7, w); add('ParamEyeRSmile', 0.7, w); add('ParamBrowLY', 0.25, w); add('ParamBrowRY', 0.25, w); }
            else if (e === 'sad') { add('ParamMouthForm', -0.7, w); add('ParamBrowLY', -0.5, w); add('ParamBrowRY', -0.5, w); add('ParamBrowLAngle', 0.5, w); add('ParamBrowRAngle', 0.5, w); add('ParamAngleY', -6, w); }
            else if (e === 'angry') { add('ParamMouthForm', -0.5, w); add('ParamBrowLAngle', -0.7, w); add('ParamBrowRAngle', -0.7, w); add('ParamBrowLForm', -0.7, w); add('ParamBrowRForm', -0.7, w); }
            else if (e === 'surprised') { add('ParamBrowLY', 0.8, w); add('ParamBrowRY', 0.8, w); add('ParamAngleY', 4, w); }
            else if (e === 'shy') { add('ParamCheek', 1, w); add('ParamMouthForm', 0.4, w); add('ParamAngleZ', 6, w); add('ParamEyeBallY', -0.4, w); }
            else if (e === 'relaxed') { add('ParamEyeLSmile', 0.5, w); add('ParamEyeRSmile', 0.5, w); add('ParamMouthForm', 0.4, w); }
            else if (e === 'think') { add('ParamEyeBallX', 0.5, w); add('ParamEyeBallY', 0.5, w); add('ParamAngleX', 8, w); add('ParamAngleZ', -5, w); }
          }
        });
        function onEmotion(e) { setExp(wantExp(e)); }
        // 人實際畫在畫布的哪一塊：很多模型的畫布比人大一圈（上下左右都是空的），量看得見的部件頂點才框得準
        var BOX = null;
        function measure() {
          try {
            var cm = core.getModel(), ci = cm.canvasinfo, d = cm.drawables, ppu = ci.PixelsPerUnit, ox = ci.CanvasOriginX, oy = ci.CanvasOriginY;
            var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            for (var i = 0; i < d.count; i++) {
              if (d.opacities[i] < 0.05 || (d.dynamicFlags && !(d.dynamicFlags[i] & 1))) continue;
              var v = d.vertexPositions[i];
              for (var j = 0; j < v.length; j += 2) { var px = ox + v[j] * ppu, py = oy - v[j + 1] * ppu; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
            }
            if (x1 - x0 > 10 && y1 - y0 > 10) return { x0: x0, y0: y0, x1: x1, y1: y1 };
          } catch (e) { /* 量不到就用整張畫布 */ }
          return null;
        }
        function layout() {
          var z2 = size(), c = S.cfg || {}, mw = im.originalWidth, mh = im.originalHeight, cut = CUT[c.framing] || CUT.half, rg = region(z2);
          var b = BOX || { x0: 0, y0: 0, x1: mw, y1: mh }, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
          var wfrac = cut >= 1 ? 1 : cut >= 0.5 ? 0.5 : 0.3, sliceH = bh * cut;
          var s = Math.min(z2.w * 0.96 / (bw * wfrac), rg.h * 0.97 / sliceH) * (c.scale || 1);
          model.scale.set(s);
          model.x = z2.w / 2 + (c.x || 0) * z2.w - ((b.x0 + b.x1) / 2 - mw / 2) * s;
          model.y = rg.top + rg.h / 2 + (c.y || 0) * z2.h - (b.y0 + sliceH / 2 - mh / 2) * s;
        }
        function resize() { var z2 = size(); app.renderer.resolution = z2.dpr; app.renderer.resize(z2.w, z2.h); layout(); }
        try { model.update(16); app.renderer.render(app.stage); BOX = measure(); } catch (e) { BOX = null; }
        layout();
        applyLook();
        setExp(wantExp('neutral'));
        return {
          kind: 'live2d', expressions: exps, info: info, layout: layout, resize: resize, onEmotion: onEmotion,
          look: function () { applyLook(); setExp(wantExp(S.emo)); },
          expression: function (n) { manExp = n && exps.indexOf(n) >= 0 ? n : ''; setExp(wantExp(S.emo)); return manExp; },
          motion: playMotion, tap: tap, lookAt: lookAt, flashPart: flashPart,
          lookReset: function () { try { im.focusController.focus(0, 0); } catch (e) { /* 略過 */ } },
          frame: function (dt) { if (lost) return; model.update(dt * 1000); if (filt) filt.resolution = app.renderer.resolution; app.renderer.render(app.stage); },
          snapshot: function () { app.renderer.render(app.stage); return canvas; },
          destroy: function () { try { app.stage.removeChild(model); model.destroy({ children: true, texture: true, baseTexture: true }); } catch (e) { /* 略過 */ } try { app.destroy(true, { children: true, texture: true, baseTexture: true }); } catch (e) { /* 略過 */ } if (canvas.parentNode) canvas.remove(); }
        };
      }, function (e) {
        try { app.destroy(true); } catch (er) { /* 略過 */ }
        if (canvas.parentNode) canvas.remove();
        throw e;
      });
    });
  }

  // ───────── VRM ─────────
  var vrmP = null;
  function vrmRuntime() {
    if (vrmP) return vrmP;
    vrmP = import(SITE + 'vendor/three-vrm/three-vrm.bundle.min.js').catch(function (e) { vrmP = null; throw e; });
    return vrmP;
  }
  var VRM_EMO = { happy: [['happy', 1]], angry: [['angry', 1]], sad: [['sad', 1]], surprised: [['surprised', 1]], relaxed: [['relaxed', 1]], shy: [['happy', 0.45], ['relaxed', 0.3]], think: [['relaxed', 0.15]] };
  function mountVRM(dat, gen) {
    return vrmRuntime().then(function (T) {
      if (!active(gen)) return null;
      var z = size(), canvas = document.createElement('canvas');
      stageEl.appendChild(canvas);
      var renderer = new T.WebGLRenderer({ canvas: canvas, alpha: true, antialias: z.dpr < 2, powerPreference: MOBILE ? 'low-power' : 'default', preserveDrawingBuffer: false });
      renderer.setPixelRatio(z.dpr); renderer.setSize(z.w, z.h, false);
      renderer.outputColorSpace = T.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
      var lost = false;
      canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; if (gen === S.gen && S.state !== 'idle') report('error', { message: '顯示記憶體被系統收走了（可能同時開了太多畫面）。關掉再打開一次就好。' }); });
      var scene = new T.Scene(), camera = new T.PerspectiveCamera(28, z.w / z.h, 0.05, 50);
      var key = new T.DirectionalLight(0xffffff, Math.PI * 0.85); key.position.set(0.6, 1.6, 1.4); scene.add(key);
      scene.add(new T.AmbientLight(0xffffff, Math.PI * 0.42));
      var loader = new T.GLTFLoader();
      // Isolate the manager. Existing imports can predate URI validation.
      loader.manager = new loader.manager.constructor();
      loader.manager.setURLModifier(function (url) {
        if (!/^(?:blob:|data:)/i.test(String(url))) throw new Error('模型含外部連結，無法載入。');
        return url;
      });
      loader.register(function (parser) { return new T.VRMLoaderPlugin(parser); });
      return loader.parseAsync(dat.buf, '').then(function (gltf) {
        var vrm = gltf.userData.vrm;
        if (!vrm) throw new Error('檔案裡讀不到 VRM 設定');
        if (!active(gen)) { T.VRMUtils.deepDispose(gltf.scene); renderer.dispose(); return null; }
        try { T.VRMUtils.removeUnnecessaryVertices(gltf.scene); } catch (e) { /* 舊模型可能不行，沒關係 */ }
        try { (T.VRMUtils.combineSkeletons || T.VRMUtils.removeUnnecessaryJoints)(gltf.scene); } catch (e) { /* 同上 */ }
        T.VRMUtils.rotateVRM0(vrm);
        vrm.scene.traverse(function (o) { o.frustumCulled = false; });
        scene.add(vrm.scene);
        var H = vrm.humanoid, bone = function (n) { try { return H.getNormalizedBoneNode(n); } catch (e) { return null; } };
        var B = { hips: bone('hips'), spine: bone('spine'), chest: bone('chest'), upperChest: bone('upperChest'), neck: bone('neck'), head: bone('head'), lUA: bone('leftUpperArm'), rUA: bone('rightUpperArm'), lLA: bone('leftLowerArm'), rLA: bone('rightLowerArm'), lH: bone('leftHand'), rH: bone('rightHand') };
        // 從 T 字站姿把手放下來，手肘微彎
        if (B.lUA) B.lUA.rotation.z = -1.2; if (B.rUA) B.rUA.rotation.z = 1.2;
        if (B.lLA) B.lLA.rotation.z = -0.15; if (B.rLA) B.rLA.rotation.z = 0.15;
        var EM = vrm.expressionManager, names = EM ? Object.keys(EM.expressionMap || {}) : [];
        var hasE = function (n) { return names.indexOf(n) >= 0; };
        var lookT = new T.Object3D(); scene.add(lookT);
        if (vrm.lookAt) { vrm.lookAt.target = lookT; try { vrm.lookAt.autoUpdate = true; } catch (e) { /* 略過 */ } }
        vrm.update(0);
        // 量身高：頭頂（頭骨＋一點）、腳底
        var headW = new T.Vector3(), hipsW = new T.Vector3();
        if (B.head) B.head.getWorldPosition(headW); else headW.set(0, 1.45, 0);
        if (B.hips) B.hips.getWorldPosition(hipsW); else hipsW.set(0, 0.9, 0);
        var box = new T.Box3().setFromObject(vrm.scene), topY = Math.max(box.max.y, headW.y + 0.12), footY = Math.min(box.min.y, 0);
        var tgt = new T.Vector3();
        function layout() {
          var z2 = size(), c = S.cfg || {}, rg = region(z2), fr = c.framing || 'half';
          var spanTop = topY + 0.03, spanBot = fr === 'face' ? headW.y - 0.2 : fr === 'half' ? hipsW.y - 0.04 : footY - 0.03;
          var spanH = Math.max(0.2, spanTop - spanBot), visH = spanH / (rg.h / z2.h);
          var fov = camera.fov * Math.PI / 180, dist = visH / 2 / Math.tan(fov / 2) / (c.scale || 1);
          var midY = (spanTop + spanBot) / 2, shift = ((rg.top + rg.h / 2) / z2.h - 0.5) * visH / (c.scale || 1);
          var visW = visH * (z2.w / z2.h) / (c.scale || 1);
          tgt.set(-(c.x || 0) * visW, midY + shift + (c.y || 0) * visH / (c.scale || 1), 0);
          camera.aspect = z2.w / z2.h; camera.position.set(tgt.x, tgt.y, dist); camera.lookAt(tgt); camera.updateProjectionMatrix();
          lookT.position.set(tgt.x * 0.5, headW.y, dist);
        }
        function resize() { var z2 = size(); renderer.setPixelRatio(z2.dpr); renderer.setSize(z2.w, z2.h, false); layout(); }
        layout();
        var cur = {}, lookOff = 0;
        function frame(dt, now) {
          if (lost) return;
          var t = (now - S.t0) / 1000, k = REDUCED ? 0.4 : 1, m = S.mouth;
          // 呼吸、身體輕輕晃、說話時點頭
          if (B.spine) B.spine.rotation.x = Math.sin(t * 1.5) * 0.012 * k;
          if (B.chest) B.chest.rotation.x = Math.sin(t * 1.5 + 0.6) * 0.018 * k;
          if (B.upperChest) B.upperChest.rotation.x = Math.sin(t * 1.5 + 1) * 0.01 * k;
          if (B.hips) B.hips.rotation.z = Math.sin(t * 0.45) * 0.012 * k;
          if (B.neck) { B.neck.rotation.y = Math.sin(t * 0.37) * 0.05 * k; B.neck.rotation.z = Math.sin(t * 0.51) * 0.03 * k; }
          if (B.head) {
            var nod = m > 0.08 ? Math.sin(t * 8.5) * 0.035 * m : 0;
            var th = S.emo === 'think' ? S.emoW : 0, sd = S.emo === 'sad' ? S.emoW : 0;
            B.head.rotation.x = Math.sin(t * 0.7) * 0.02 * k + nod + 0.12 * sd - 0.06 * th;
            B.head.rotation.z = 0.1 * th + (S.emo === 'shy' ? 0.08 * S.emoW : 0);
          }
          if (B.lUA) B.lUA.rotation.z = -1.2 + Math.sin(t * 1.5) * 0.015 * k;
          if (B.rUA) B.rUA.rotation.z = 1.2 - Math.sin(t * 1.5) * 0.015 * k;
          // 想事情時眼睛往上飄
          lookOff = ease(lookOff, S.emo === 'think' ? 1 : 0, 4, dt);
          lookT.position.y = headW.y + 0.35 * lookOff; lookT.position.x = tgt.x * 0.5 + 0.25 * lookOff;
          if (EM) {
            var want = {};
            (VRM_EMO[S.emo] || []).forEach(function (p) { want[p[0]] = (want[p[0]] || 0) + p[1] * S.emoW; });
            (VRM_EMO[S.prevEmo] || []).forEach(function (p) { want[p[0]] = (want[p[0]] || 0) + p[1] * S.prevW; });
            var smile = (want.happy || 0) + (want.relaxed || 0);
            want.blink = S.blink * (1 - Math.min(0.9, smile));   // 笑的時候眼睛本來就瞇著，眨眼小一點
            ['aa', 'ih', 'ou', 'ee', 'oh'].forEach(function (v) { want[v] = 0; });
            if (m > 0) { want[S.vowel] = m; if (S.vowel !== 'aa') want.aa = m * 0.35; }
            ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'blink', 'aa', 'ih', 'ou', 'ee', 'oh'].forEach(function (n) {
              if (!hasE(n)) return;
              var to = clamp(want[n] || 0, 0, 1), sp = n === 'blink' ? 60 : n.length === 2 ? 22 : 8;
              cur[n] = n === 'blink' ? to : ease(cur[n] || 0, to, sp, dt);
              EM.setValue(n, cur[n]);
            });
          }
          vrm.update(dt);
          renderer.render(scene, camera);
        }
        return {
          kind: 'vrm', expressions: names, layout: layout, resize: resize, frame: frame,
          snapshot: function () { renderer.render(scene, camera); return canvas; },
          destroy: function () {
            try { scene.remove(vrm.scene); T.VRMUtils.deepDispose(vrm.scene); } catch (e) { /* 略過 */ }
            try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) { /* 略過 */ }
            if (canvas.parentNode) canvas.remove();
          }
        };
      }, function (e) {
        try { renderer.dispose(); renderer.forceContextLoss(); } catch (er) { /* 略過 */ }
        if (canvas.parentNode) canvas.remove();
        throw e;
      });
    });
  }

  // ───────── 對外 ─────────
  // Verify ownership at asynchronous boundaries, never in the render loop.
  function unavailable() {
    api.destroy();
    report('error', { message: '角色已變更，請重新選擇形象。' });
    return false;
  }
  function active(gen) {
    if (gen !== S.gen) return false;
    return !S.charId || S.access?.current() || unavailable();
  }
  function teardown() {
    clearTimeout(moveT); clearTimeout(hoverT);
    g0 = null; tapD = null; ptr = {};
    cancelAnimationFrame(S.raf); S.raf = 0;
    if (S.r) { try { S.r.destroy(); } catch (e) { /* 略過 */ } S.r = null; }
    S.urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } }); S.urls = [];
    Array.prototype.slice.call(stageEl.querySelectorAll('canvas')).forEach(function (c) { c.remove(); });
  }
  function human(e, kind) {
    var m = String((e && e.message) || e || '');
    if (e && e.human) return m;
    if (/WebGL|context/i.test(m)) return '這台裝置畫不出 3D／Live2D（WebGL 開不起來）。';
    if (/載不下來|Failed to fetch|import|dynamically/i.test(m)) return (kind === 'vrm' ? 'VRM' : 'Live2D') + ' 的程式載不下來，檢查一下網路再試。';
    if (/moc|Moc|MOC/.test(m) || /Unknown|unsupported/i.test(m)) return '這個 Live2D 模型讀不起來：可能是太新的 Cubism 版本或加密過的模型。（' + m.slice(0, 80) + '）';
    if (kind === 'vrm') return '這個 VRM 讀不起來：' + m.slice(0, 100);
    return '形象載不起來：' + m.slice(0, 100);
  }
  function open(id, cfg, opts) {
    opts = opts || {};
    var gen = ++S.gen;
    teardown();
    S.id = id || ''; S.cfg = Object.assign({ framing: 'half', x: 0, y: 0, scale: 1, bg: 'none', map: {} }, cfg || {});
    S.inset = opts.inset || S.inset; S.charId = opts.charId || ''; S.edit = !!opts.edit;
    S.emo = 'neutral'; S.emoW = 0; S.prevW = 0; S.emoUntil = 0; S.mouth = 0; S.talkUntil = 0;
    clearBg();
    S.access = S.charId && A ? A.ticket(S.charId, cfg) : null;
    if (S.charId && !S.access) return Promise.resolve(unavailable());
    applyBg();
    if (!A) { report('error', { message: '缺少形象資料模組' }); return Promise.resolve(false); }
    if (!webgl()) { report('error', { message: '這台裝置畫不出 3D／Live2D（WebGL 開不起來）。' }); return Promise.resolve(false); }
    report('loading', { message: '正在叫醒形象…' });
    return Promise.all([A.get(id), A.data(id)]).then(function (r) {
      if (!active(gen)) return false;
      var meta = r[0], dat = r[1];
      if (!meta || !dat) throw A.AvatarError('gone', '這個形象已經被刪掉了。到「形象」重新選一個。');
      S.kind = meta.kind;
      report('loading', { message: meta.kind === 'vrm' ? '正在載入 VRM…' : '正在載入 Live2D…' });
      return (meta.kind === 'vrm' ? mountVRM(dat, gen) : mountLive2D(dat, gen)).then(function (r2) {
        if (!active(gen) || !r2) { if (r2) r2.destroy(); return false; }
        S.r = r2; S.t0 = performance.now(); S.nextBlink = 0;
        // A stage cue may have a specific first expression. Consumers of the
        // ready event must see it immediately, including during an offline restore.
        if (typeof opts.initialEmotion === 'string' && Object.hasOwn(EMO_FOLD,opts.initialEmotion)) {
          setEmo(opts.initialEmotion);
        }
        report('ready', { expressions: r2.expressions || [], name: meta.name, info: r2.info || null });
        loop();
        return true;
      });
    }).catch(function (e) {
      if (gen !== S.gen) return false;
      console.warn('[形象]', e);
      teardown();
      report('error', { message: human(e, S.kind) });
      return false;
    });
  }
  var rz = 0;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (S.r) try { S.r.resize(); } catch (e) { /* 略過 */ } }, 120); });

  var api = window.YWAvatarStage = {
    open: open,
    config: function (patch) {
      if (!S.cfg || !active(S.gen)) return;
      if (patch?.roleStamp && !A.ticket(S.charId,patch)) return unavailable();
      var bgChanged = patch && ('bg' in patch || patch.bgRev);
      Object.assign(S.cfg, patch || {});
      if (patch && patch.inset) S.inset = patch.inset;
      if (bgChanged) applyBg();
      if (S.r && S.r.look && patch && ('tone' in patch || 'parts' in patch || 'hide' in patch || 'baseExp' in patch || 'params' in patch)) S.r.look();
      if (S.r && patch && 'follow' in patch && patch.follow === false && S.r.lookReset) S.r.lookReset();
      if (S.r) { S.r.layout(); if (patch && patch.map && S.r.onEmotion) { var e = S.emo; S.emo = 'neutral'; try { S.r.onEmotion('neutral'); } catch (er) { /* 略過 */ } setEmo(e); } }
    },
    inset: function (o) { S.inset = o || { top: 0, bottom: 0 }; if (S.r) S.r.layout(); },
    edit: function (on) { S.edit = !!on; },
    emotion: function (e, o) { setEmo(e || 'neutral'); var hold = o && o.hold != null ? +o.hold : 5000; S.emoUntil = hold > 0 && S.emo !== 'neutral' ? performance.now() + hold : 0; return S.emo; },
    react: function (text, o) {
      if (!EMO || !text) return null;
      var r = null; try { r = EMO.emotionFromText(String(text)); } catch (e) { r = null; }
      if (r && r.emotion) { api.emotion(r.emotion, o); return EMO_FOLD[r.emotion] || r.emotion; }
      return null;
    },
    level: function (v) { S.lvl = clamp(+v || 0, 0, 1); S.lvlAt = performance.now(); },
    talk: function (text, ms) {
      var n = EMO && EMO.spoken ? EMO.spoken(String(text || '')).length : String(text || '').length;
      var d = ms || clamp(n * 190, 600, 20000);
      S.talkStart = performance.now(); S.talkUntil = S.talkStart + d;
      return d;
    },
    quiet: function () { S.talkUntil = 0; S.lvlAt = 0; },
    pause: function (on) { S.paused = !!on; if (on) { cancelAnimationFrame(S.raf); S.raf = 0; } else loop(); },
    snapshot: function (px) {
      if (!S.r || !active(S.gen)) return '';
      try {
        var src = S.r.snapshot(), w = src.width, h = src.height, side = px || 192;
        // 取人在畫面的中間偏上那一塊，做成正方形
        var sq = Math.min(w, h), sx = (w - sq) / 2, sy = Math.max(0, (h - sq) * 0.25);
        var c = document.createElement('canvas'); c.width = c.height = side;
        var g = c.getContext('2d');
        var bgc = getComputedStyle(bgEl).backgroundImage;
        if (!bgc || bgc === 'none') { g.fillStyle = '#1b2236'; g.fillRect(0, 0, side, side); }
        else { g.fillStyle = '#2a2433'; g.fillRect(0, 0, side, side); }
        g.drawImage(src, sx, sy, sq, sq, 0, 0, side, side);
        return c.toDataURL('image/webp', 0.82);
      } catch (e) { return ''; }
    },
    get state() { return { state: S.state, kind: S.kind, id: S.id, emotion: S.emo, mouth: +S.mouth.toFixed(2), blink: +S.blink.toFixed(2), paused: S.paused, fps: FPS, dpr: size().dpr, cfg: S.cfg }; },
    get expressions() { return S.r ? S.r.expressions || [] : []; },
    get info() { return S.r && S.r.info ? S.r.info : { expressions: S.r ? S.r.expressions || [] : [], motions: {}, hitAreas: [], parts: [], params: [] }; },
    expression: function (n) { return S.r && S.r.expression ? S.r.expression(n || '') : ''; },   // 手動換成模型的某個表情（'' ＝回到平常）
    motion: function (g, i) { return S.r && S.r.motion ? S.r.motion(g, i) : false; },          // 播一個動作（組名、第幾個；不給＝隨機）
    flashPart: function (id) { if (S.r && S.r.flashPart) S.r.flashPart(id); },
    tap: function (x, y) { touch(x, y); },
    destroy: function () {
      S.gen++; teardown(); clearBg(); setMsg('');
      S.access = S.cfg = null;
      S.charId = S.id = S.kind = '';
      S.state = 'idle';
    },
    onstate: null, onmove: null, ontap: null
  };
  function removed(event) {
    if (S.charId && S.charId === event.detail?.id) unavailable();
  }
  try { window.top.addEventListener('yw-char-gone', removed); } catch {}
  window.addEventListener('pagehide', function (event) {
    api.destroy();
    if (!event.persisted) try { window.top.removeEventListener('yw-char-gone', removed); } catch {}
  });
  // 單獨打開這一頁（不在通話畫面、形象頁的 iframe 裡）時說明這是什麼，不要留一片空白
  try { if (window.top === window) setMsg('這裡是形象舞台：你導入的 Live2D／VRM 形象會在視訊通話和形象頁裡出現。'); } catch (e) { /* 跨網域讀不到 top：一定是在 iframe 裡 */ }
})();
