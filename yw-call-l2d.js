/* 餘溫通話：會動的形象（window.YWCallL2D）
   角色有 data.stage.type==='live2d'（現在是大肥魚）、電話接通之後：通話畫面換成她的半身 Live2D——
   - 嘴：每一格讀 __ywCallMonitor（drawSource==='out' 時的 level，就是聲波那個音量）→ speakLevel；不是 TA 在出聲就 speakEnd。
     TA 說話、「嗯」一聲、在電話裡唱歌都會對嘴；只有系統朗讀時是照節奏開合（音量本來就是估的）。
   - 表情：TA 在想（還沒開口）是思考的樣子；每說一句用那句話換表情（emotionFromText）；唱歌開心；回到聆聽幾秒後回平常。
   - 摸得到：點、摸頭都是引擎自己的反應與小氣泡；引擎把「剛剛摸了摸你的頭」記在 warmth.l2d.touch，
     這通電話 TA 下一次回話（/api/calls/:id/say 的 body.touch，消毒與提示詞在後端）會提到。
   - 同意：Live2D 的核心程式沒同意過就不下載，先放她的靜態圖；名字下方一顆小膠囊「讓她動起來」，點了才跳出同一張同意說明（沒同意也會掛上，所以不用 canUse）。
   - 失敗（裝置畫不動、連不上官方、被系統收走）：安靜地留靜態圖，不在通話中跳提示。
   - 引擎 os/l2d.js 第一次需要時才載入，掛在最上層的通話畫面裡（通話畫面就在最上層）；掛斷、離開就 destroy，模型與 WebGL 都放掉。
   - 關掉：localStorage yw_call_l2d="off"（照舊用圓頭像）。
   給 yw-call-monitor.js：YWCallL2D.touch(角色 id, keep) → 這一輪要帶的觸碰情境（三分鐘內；keep＝這句可能還沒說完，先不清，TA 真的開口回話才清）。
   除錯：YWCallL2D.state、YWCallL2D.handle。 */
(() => {
  "use strict";
  if (window.YWCallL2D) return;
  const $ = (s, el = document) => el.querySelector(s);
  const lsGet = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
  const SITE = new URL(".", (document.currentScript && document.currentScript.src) || location.href).href;
  const TOUCH_KEY = "warmth.l2d.touch", FRESH_MS = 180000;
  let l2dP = null;
  const S = { gen: 0, call: null, id: "", charId: "", name: "", host: null, h: null, chip: null, ov: null, raf: 0, n: 0, speaking: false, phase: "", lastLine: "", idleT: 0, want: false, declined: false, keep: "", keepT: 0 };

  // ---------- 觸碰情境（格式跟 os/l2d.js 的 pushTouchContext 一樣） ----------
  function readTouch() { try { return JSON.parse(localStorage.getItem(TOUCH_KEY) || "{}") || {}; } catch { return {}; } }
  function clearTouch(id) { try { const all = readTouch(); if (all[id]) { delete all[id]; localStorage.setItem(TOUCH_KEY, JSON.stringify(all)); } } catch { /* 略過 */ } }
  function touch(id, keep) {
    if (!id) return "";
    const cur = readTouch()[id];
    const t = cur && cur.text && Date.now() - (Number(cur.at) || 0) < FRESH_MS ? String(cur.text).slice(0, 60) : "";
    if (!t) { if (cur) clearTouch(id); return ""; }
    clearInterval(S.keepT); S.keep = "";
    if (!keep) { clearTouch(id); return t; }
    // 可能只是半句：模型回 [[wait]] 的話下一截還要帶著；TA 真的開口（或電話掛了、一分鐘了）才清
    S.keep = id; const t0 = Date.now();
    S.keepT = setInterval(() => {
      const st = window.YWCall && window.YWCall.state;
      if (!st || !st.id || st.phase === "speak" || st.phase === "sing" || Date.now() - t0 > 60000) { clearInterval(S.keepT); if (S.keep) clearTouch(S.keep); S.keep = ""; }
    }, 400);
    return t;
  }

  // ---------- 載入 ----------
  function loadL2D() {
    if (window.YWLive2D) return Promise.resolve(true);
    if (l2dP) return l2dP;
    if (!$("link[data-ycl-css]")) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = SITE + "os/l2d.css"; l.dataset.yclCss = "1"; document.head.appendChild(l); }
    l2dP = new Promise((res) => {
      const s = document.createElement("script"); s.src = SITE + "os/l2d.js";
      s.onload = () => res(!!window.YWLive2D); s.onerror = () => { l2dP = null; res(false); };
      document.head.appendChild(s);
    });
    return l2dP;
  }
  function stageOf(id, callId) {
    // Resolve each call from its own metadata. A negative result from a
    // previous call must not hide a recently assigned model.
    const source = window.YWCall?.appearance
      ? window.YWCall.appearance(id, callId)
      : fetch("/api/characters/" + encodeURIComponent(id)).then(r => r.ok ? r.json() : null);
    return source.then(d => {
      if (!d) return null;                                     // 讀不到（離線、找不到）：這次不放，下一通再問
      let st = d.data && d.data.stage;
      // 舊存檔裡的齋田綠還指著沒打包的 assets/live2d/midori/：換成打包好的那一份
      if (st && /assets\/live2d\/midori\//.test(String(st.model || ""))) st = { type: "live2d", model: "assets/live2d/saitamidori/saitamidori.model3.json", profile: "assets/live2d/saitamidori/profile.json", poster: "assets/live2d/saitamidori/poster.webp" };
      // 改過設定（所以沒被自動換成新版）的宋知遠也有形象可以用
      if (!st && id === "official_songzhiyuan") st = { type: "live2d", model: "assets/live2d/songzhiyuan/songzhiyuan.model3.json", profile: "assets/live2d/songzhiyuan/profile.json", poster: "assets/live2d/songzhiyuan/poster.webp" };
      return (st && typeof st === "object" && st.type === "live2d" && st.model ? { stage: st, name: String(d.name || "") } : null);
    }, () => null);
  }

  // ---------- 版面 ----------
  // 她的半身擺在名字與字幕之間：上面留給名字、狀態、聲波，下面留給字幕與按鍵
  function insets() {
    const W = innerWidth || 390, H = innerHeight || 844;
    if (W > H * 1.15) return { top: 0.1, bottom: 0.25 };                 // 橫的平板
    if (W >= 700) return { top: 0.11, bottom: 0.27 };                     // 直的平板
    return { top: H < 700 ? 0.15 : 0.135, bottom: 0.29 };                 // 手機
  }
  function relayout() { const h = S.h; if (!h) return; h.opts.inset = insets(); try { h.resize(); } catch { /* 略過 */ } }

  // ---------- 掛上、拿掉 ----------
  function start(call, id, charId) {
    const gen = ++S.gen;
    S.paused = false;
    Object.assign(S, { call, id, charId, name: "", host: null, h: null, speaking: false, phase: "", lastLine: "", want: false, declined: false });
    stageOf(charId,id).then((info) => {
      if (gen !== S.gen || !info) return;
      S.name = info.name;
      return loadL2D().then((ok) => {
        if (gen !== S.gen || !ok) return;
        const L = window.YWLive2D;
        // 不用 canUse（它還要求已經同意過）：沒同意也掛上，先放靜態圖＋「讓她動起來」
        try { if (!L.supported() || (L.isLive2D && !L.isLive2D(info.stage))) return; } catch { return; }
        mount(info.stage);
      });
    });
  }
  function mount(stage) {
    const call = S.call; if (!call || !call.isConnected) return;
    const host = document.createElement("div"); host.className = "ycl-stage"; host.setAttribute("aria-hidden", "true");
    const bg = $(".blur-bg", call);
    call.insertBefore(host, bg && bg.parentNode === call ? bg.nextSibling : call.firstChild);
    S.host = host;
    call.classList.add("ycl"); document.documentElement.classList.add("ycl-call");
    requestAnimationFrame(() => requestAnimationFrame(() => { if (S.host === host) call.classList.add("ycl-in"); }));
    const gen = S.gen;
    S.h = window.YWLive2D.mount(host, {
      characterId: S.charId, stage, name: S.name || "她",
      framing: "half", inset: insets(), quality: "auto", interactive: true, bubbles: true, idle: true, ui: false,
      maxFps: 60, idleFps: 30, maxDpr: 2,
      onState: (d) => { if (gen === S.gen) onState(d); },
      onProgress: (p) => { if (gen === S.gen && S.h && S.h.state === "loading") chip({ state: "loading", progress: p }); },
    });
    syncVisual();
  }
  function stop() {
    S.gen++;
    clearTimeout(rz);
    cancelAnimationFrame(S.raf); S.raf = 0; clearTimeout(S.idleT);
    const call = S.call, host = S.host, h = S.h, ch = S.chip, ov = S.ov;
    Object.assign(S, { call: null, id: "", charId: "", host: null, h: null, chip: null, ov: null, speaking: false, phase: "", lastLine: "" });
    S.request?.abort(); S.request = null;
    if (ov) ov.remove();
    clearTimeout(S.chipTimer);
    if (ch) ch.remove();
    if (call) call.classList.remove("ycl-in", "ycl-live");
    document.documentElement.classList.remove("ycl-call");
    try { h?.destroy(); } catch { /* already disposed */ }
    host?.remove();
    if (call && !call.querySelector(".ycl-stage")) call.classList.remove("ycl");
  }

  // ---------- 引擎狀態 ----------
  function onState(d) {
    const call = S.call; if (!call) return;
    const st = d.state;
    if (st === "ready") {
      call.classList.add("ycl-live"); chip(null);
      try { S.h.setBaseEmotion("neutral"); } catch { /* 略過 */ }
      S.phase = ""; S.lastLine = ""; syncVisual();
    } else {
      call.classList.remove("ycl-live");
      if (st === "consent") { if (S.want) { S.want = false; ask(); } else chip(d); }
      else if (st === "loading") chip(d);
      else chip(null);
    }
  }
  // 名字下方的小膠囊：沒同意過 → 「讓她動起來」；載入中 → 進度；其他時候收起來
  function chip(d) {
    const call = S.call; if (!call) return;
    let b = S.chip;
    // _want：最後一次是要顯示還是收起（顯示要等下一格才加 on，收起可能在那之前就來了）
    clearTimeout(S.chipTimer);
    if (!d) {
      if (b) {
        b._want = false; b.classList.remove("on");
        S.chipTimer = setTimeout(() => { if (!b._want) b.hidden = true; }, 400);
      }
      return;
    }
    if (!b) {
      b = S.chip = document.createElement("button"); b.type = "button"; b.className = "ycl-chip"; b.hidden = true;
      b.addEventListener("click", (e) => { e.stopPropagation(); if (S.chip === b && !b.disabled) ask(); });
      call.appendChild(b);
    }
    const name = S.name || "她";
    const show = (t, btn) => { b.textContent = t; b.disabled = !btn; b.hidden = false; b._want = true; requestAnimationFrame(() => { if (b._want) b.classList.add("on"); }); };
    if (d.state === "consent") show("讓" + name + "動起來", true);
    else if (d.state === "loading") {
      const p = d.progress;
      if (p && p.total && p.net > 0 && p.loaded < p.total) show("正在把" + name + "接過來　" + Math.round(p.loaded / p.total * 100) + "%", false);
      else if (b.hidden || b.disabled) show("正在叫醒" + name + "…", false);
    }
  }
  // 同意載入 Live2D 核心：跟形象頁、視覺小說同一張說明（條款連結、從官方載入），鋪在通話畫面上
  function ask() {
    const h = S.h, L = window.YWLive2D, call = S.call;
    if (!h || !L || !call) return;
    if (h.state !== "consent") { S.want = true; try { h.retry(); } catch { /* 略過 */ } return; }
    if (S.ov) return;
    const ov = S.ov = document.createElement("div"); ov.className = "ycl-consent l2d-host";
    call.appendChild(ov);
    if (S.chip) { S.chip._want = false; S.chip.classList.remove("on"); }
    const gen = S.gen;
    S.request = new AbortController();
    L.consent.ask(ov, { name: S.name || "她", signal: S.request.signal }).then((ok) => {
      if (gen !== S.gen) return;
      S.request = null; S.ov = null;
      ov.remove();
      if (!ok) { S.declined = true; chip(null); }
      try { S.h && S.h.answerConsent(ok); } catch { /* 略過 */ }
    });
  }

  // ---------- 每一格：嘴、表情 ----------
  function syncVisual() {
    const h = S.h;
    if (!h) return;
    const hidden = document.hidden || !!window.YWCall?.viewHidden;
    if (hidden !== S.paused) {
      S.paused = hidden;
      if (hidden) { cancelAnimationFrame(S.raf); S.raf = 0; h.pause?.(); }
      else h.resume?.();
    }
    if (!hidden) loop();
  }
  function loop() { if (!S.raf && S.h && !S.paused && !document.hidden && S.h._visible !== false) S.raf = requestAnimationFrame(tick); }
  function tick(at) {
    S.raf = 0;
    if (document.hidden || S.paused || S.h?._visible === false) return;
    const hz = window.WarmthFluid?.policy?.lowQuality ? 30 : 60;
    if (S.frame && at - S.frame < 1000 / hz - 1) return loop();
    S.frame = at;
    const h = S.h; if (!h || !S.call || !S.call.isConnected || h.state !== "ready") { if (h && S.speaking) { S.speaking = false; try { h.speakEnd(); } catch { /* 略過 */ } } return; }
    const M = window.__ywCallMonitor;
    if (M && M.drawSource === "out") { S.speaking = true; h.speakLevel(Math.min(1, (+M.level || 0) * 1.15)); }
    else if (S.speaking) { S.speaking = false; h.speakEnd(); }
    if (++S.n % 6 === 0) poll(h);
    loop();
  }
  function poll(h) {
    const C = window.YWCall; if (!C) return;
    const st = C.state;
    if (st.phase !== S.phase) { const prev = S.phase; S.phase = st.phase; phase(h, st.phase, prev); }
    const said = st.said || [], last = said.length ? String(said[said.length - 1] || "") : "";
    if (last && last !== S.lastLine) { S.lastLine = last; try { h.react(last, { hold: 0 }); } catch { /* 略過 */ } }
  }
  function phase(h, p, prev) {
    clearTimeout(S.idleT);
    try {
      if (p === "think") h.setEmotion("think", { hold: 0 });
      else if (p === "sing") h.setEmotion(h.profile && h.profile.emotions && h.profile.emotions.sing ? "sing" : "happy", { hold: 0 });   // 有「唱歌」表情的（宋知遠會拿起麥克風）就用它
      else if (p === "speak") { if (prev === "think") h.setEmotion("neutral", { hold: 0 }); }
      else if (p === "idle") S.idleT = setTimeout(() => { if (S.h === h && S.phase === "idle") { try { h.setEmotion("neutral", { hold: 0 }); } catch { /* 略過 */ } } }, prev === "speak" || prev === "sing" ? 2600 : 400);
    } catch { /* 略過 */ }
  }

  // ---------- 通話畫面出現、消失 ----------
  function check() {
    const C = window.YWCall, call = C?.viewNode, st = C?.state;
    const id = st?.id, charId = st?.charId;
    // 角色綁了我自己導入的形象（yw-call-avatar.js）：這通電話交給它
    if (!call || !id || !charId || lsGet("yw_call_l2d") === "off" || (window.YWCallAvatar && window.YWCallAvatar.claims(charId))) { if (S.call) stop(); return; }
    if (S.call === call && S.id === id && S.charId === charId) {
      if (S.host && !S.host.isConnected) { const bg = $(".blur-bg", call); call.insertBefore(S.host, bg && bg.parentNode === call ? bg.nextSibling : call.firstChild); }
      return;
    }
    if (S.call) stop();
    start(call, id, charId);
  }
  let rz = 0;
  document.addEventListener("yw:call-view", check);
  document.addEventListener("yw:call-end", () => {
    if (S.call) stop();
    clearInterval(S.keepT);
    if (S.keep && window.YWIdn?.isCurrent?.() !== false) clearTouch(S.keep);
    S.keepT = 0; S.keep = "";
  });
  for (const event of ["yw:call-visibility","visibilitychange","wos:shown","wos:uncovered"])
    document.addEventListener(event, () => queueMicrotask(syncVisual));
  addEventListener("resize", () => {
    if (S.h) { clearTimeout(rz); rz = setTimeout(relayout, 160); }
  });
  addEventListener("pagehide", () => { if (S.call) stop(); });

  window.YWCallL2D = {
    touch,
    get handle() { return S.h; },
    get state() { return { on: !!S.h, charId: S.charId, l2d: S.h ? S.h.state : "", reason: S.h ? S.h.reason || "" : "", speaking: S.speaking, phase: S.phase, emotion: S.h && S.h.state === "ready" ? S.h.emotion() : "", keep: S.keep }; },
  };
  if (window.YWCall?.state?.id) check();
})();
