/* 餘溫通話：我自己導入的形象（window.YWCallAvatar）
   角色在「形象」頁（os/Avatar.html）綁了我導入的 Live2D 或 VRM：電話接通後，通話畫面換成它——
   - 畫在 os/avatar-stage.html 這個 iframe 裡（PixiJS／three.js 關在裡面，不跟外面的版本打架；掛斷就整個拿掉，顯示記憶體全放掉）。
   - 嘴：每一格讀 __ywCallMonitor（drawSource==='out' 時的 level，就是聲波那個音量）→ level；
     讀不到音量（系統朗讀之類）但 TA 正在說話 → 照那句話的字數一開一合（talk）。
   - 表情：TA 在想是思考的樣子；每說一句用那句話換表情（os/l2d-emotion.js，在 iframe 裡）；回到聆聽幾秒後回平常。
   - 通話中可以直接在 TA 身上拖曳移動、兩指縮放；放開就存回綁定（下次通話、形象頁都一樣）。
   - 失敗（裝置畫不動、模型壞了、被刪了）：名字下方的小膠囊說一聲，改回內建的樣子（yw-call-l2d.js 接手）。
   - 版面跟內建 Live2D 一樣（yw-call-l2d.css 的 .ycl 那一套：名字收成一小行、字幕在下面）。
   - 關掉：localStorage yw_call_avatar="off"（照舊用內建）。
   給 yw-call-l2d.js：YWCallAvatar.claims(角色 id) → 這通電話由我負責（內建的 Live2D 就不要掛）。
   除錯：YWCallAvatar.state、YWCallAvatar.stage。 */
(() => {
  "use strict";
  if (window.YWCallAvatar) return;
  const $ = (s, el = document) => el.querySelector(s);
  const SITE = new URL(".", (document.currentScript && document.currentScript.src) || location.href).href;
  const BIND_KEY = "warmth.avatar.bind";
  const S = { gen: 0, call: null, id: "", charId: "", host: null, frame: null, stage: null, chip: null, raf: 0, n: 0, speaking: false, talking: false, phase: "", lastLine: "", idleT: 0, failed: "", cfgSig: "" };

  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch { return ""; } }
  function bindOf(charId) {
    if (!charId || lsGet("yw_call_avatar") === "off") return null;
    let all = {};
    try { all = JSON.parse(lsGet(BIND_KEY) || "{}") || {}; } catch { all = {}; }
    const b = all[charId];
    if (window.YWRoleIdentity) {
      if (!window.YWRoleIdentity.owns(charId,b))return null;
    } else if (window.YWVecMemApp || window.__yuwenLocal || b?.roleStamp) return null;
    return b && b.model && (b.kind === "live2d" || b.kind === "vrm") ? b : null;
  }
  /** 這位角色這通電話由自己導入的形象負責？（載入失敗過的那一通不算，讓內建接手） */
  function claims(charId) {
    if (!bindOf(charId)) return false;
    const st = window.YWCall && window.YWCall.state;
    return !(S.failed && st && S.failed === st.id);
  }

  // ---------- 樣式（只有幾條，跟 yw-call-l2d.css 的 .ycl 版面一起用） ----------
  (function css() {
    if ($("style[data-yca]")) return;
    const st = document.createElement("style"); st.dataset.yca = "1";
    st.textContent = ".call>.yca-stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0;z-index:1;background:transparent;color-scheme:normal}" +
      ".call.yca-in .top,.call.yca-in .subs{pointer-events:none}" +
      // 表情按鍵：右側一顆小鈕，點開是這個模型自己的表情（形象頁取的名字）
      ".call>.yca-ex{position:absolute!important;z-index:7;right:12px;left:auto;bottom:auto;top:30%;margin:0;width:auto;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}" +
      ".yca-ex>*{pointer-events:auto}" +
      ".yca-exb{height:36px;padding:0 13px;border:0;border-radius:18px;font:600 12.5px/1 -apple-system,BlinkMacSystemFont,'PingFang TC','Noto Sans TC',sans-serif;color:#F4F6FB;background:rgba(12,14,24,.42);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}" +
      ".yca-exb[aria-expanded=true]{color:#3A1426;background:#FFD3E2}" +
      ".yca-ext{display:flex;flex-direction:column;gap:6px;max-height:min(46vh,340px);overflow-y:auto;padding:2px;scrollbar-width:none;opacity:0;transform:translateX(8px);transition:opacity .2s,transform .25s;pointer-events:none}" +
      ".yca-ext.on{opacity:1;transform:none;pointer-events:auto}.yca-ext::-webkit-scrollbar{display:none}" +
      ".yca-ext button{flex:none;height:32px;padding:0 12px;border:0;border-radius:16px;font:500 12.5px/1 -apple-system,BlinkMacSystemFont,'PingFang TC','Noto Sans TC',sans-serif;color:#F4F6FB;background:rgba(12,14,24,.5);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);text-align:right;white-space:nowrap}" +
      ".yca-ext button[aria-pressed=true]{color:#3A1426;background:#FFD3E2}";
    document.head.appendChild(st);
  })();

  // 她的半身擺在名字與字幕之間（跟 yw-call-l2d.js 的 insets 一樣）
  function insets() {
    const W = innerWidth || 390, H = innerHeight || 844;
    if (W > H * 1.15) return { top: 0.1, bottom: 0.25 };
    if (W >= 700) return { top: 0.11, bottom: 0.27 };
    return { top: H < 700 ? 0.15 : 0.135, bottom: 0.29 };
  }

  // ---------- 掛上、拿掉 ----------
  function start(call, id, charId) {
    const gen = ++S.gen, b = bindOf(charId), owner = window.YWRoleIdentity;
    const lease = owner?.lease(charId);
    if (!b || (owner && !lease)) return;
    const sameRole = () => owner === window.YWRoleIdentity && (!owner || lease.current());
    S.paused = false; S.ready = false;
    Object.assign(S, { call, id, charId, host: null, frame: null, stage: null, speaking: false, talking: false, phase: "", lastLine: "", cfgSig: JSON.stringify(b) });
    const host = document.createElement("div"); host.className = "ycl-stage yca-stage"; host.setAttribute("aria-hidden", "true");
    const bg = $(".blur-bg", call);
    call.insertBefore(host, bg && bg.parentNode === call ? bg.nextSibling : call.firstChild);
    const f = document.createElement("iframe");
    f.title = "通話形象"; f.setAttribute("allowtransparency", "true"); f.tabIndex = -1;
    f.src = SITE + "os/avatar-stage.html?mode=call";
    host.appendChild(f);
    S.host = host; S.frame = f;
    call.classList.add("ycl"); document.documentElement.classList.add("ycl-call");
    chip("正在叫醒" + nameOf() + "…", false);
    f.addEventListener("load", () => {
      if (gen !== S.gen) return;
      if (!sameRole()) { stop(); return; }
      const w = f.contentWindow, stage = w && w.YWAvatarStage;
      if (!stage) { fail("形象的畫面打不開"); return; }
      S.stage = stage;
      syncVisual();
      const current = () => gen === S.gen && S.stage === stage && S.charId === charId && sameRole();
      const failed = () => { if (current()) fail("形象載入失敗"); };
      stage.onstate = d => {
        if (!current()) return;
        if (d.state === "ready") ready();
        else if (d.state === "error") fail(d.message);
      };
      stage.onmove = p => {
        if (!current()) return;
        try {
          w.YWAvatars?.update(charId, p);
          S.cfgSig = JSON.stringify(bindOf(charId));
        } catch { /* frame removed */ }
      };
      try {
        Promise.resolve(stage.open(b.model, b, { charId, edit: true, inset: insets() }))
          .then(ok => { if (ok === false) failed(); }, failed);
      } catch { failed(); }
    });
  }
  function nameOf() { const h = S.call && $(".top h2", S.call); const t = h ? (h.textContent || "").trim() : ""; return t && t !== "…" ? t : "TA"; }
  function ready() {
    const call = S.call; if (!call) return;
    S.ready = true;
    chip(null);
    const gen = S.gen;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (gen === S.gen && S.call === call) call.classList.add("ycl-in", "ycl-live", "yca-in"); }));
    try { S.stage.emotion("neutral"); } catch { /* 略過 */ }
    S.phase = ""; S.lastLine = ""; syncVisual();
    exTray();
  }
  // 通話中換表情：模型有表情檔才出現
  function exTray() {
    const call = S.call, st = S.stage; if (!call || !st) return;
    let names = [];
    try { names = (st.info && st.info.expressions) || []; } catch { names = []; }
    if (S.ex) { S.ex.remove(); S.ex = null; }
    if (!names.length) return;
    const b = bindOf(S.charId) || {}, lab = b.label || {};
    const box = document.createElement("div"); box.className = "yca-ex";
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "yca-exb"; btn.textContent = "表情"; btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-label", "換表情");
    const tray = document.createElement("div"); tray.className = "yca-ext"; tray.setAttribute("role", "group"); tray.setAttribute("aria-label", "表情");
    let cur = "";
    const paint = () => { tray.innerHTML = ""; [""].concat(names).forEach((n) => { const x = document.createElement("button"); x.type = "button"; x.textContent = n ? (lab[n] || n) : "平常"; x.dataset.n = n; x.setAttribute("aria-pressed", String(cur === n)); tray.appendChild(x); }); };
    paint();
    btn.addEventListener("click", (e) => { e.stopPropagation(); const on = !tray.classList.contains("on"); tray.classList.toggle("on", on); btn.setAttribute("aria-expanded", String(on)); });
    tray.addEventListener("click", (e) => {
      e.stopPropagation();
      const x = e.target.closest("button[data-n]"); if (!x || !S.stage) return;
      try { cur = S.stage.expression(x.dataset.n) || ""; } catch { cur = ""; }
      tray.querySelectorAll("button").forEach((y) => y.setAttribute("aria-pressed", String(y.dataset.n === cur)));
    });
    ["pointerdown", "touchstart"].forEach((ev) => box.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
    box.append(btn, tray);
    call.appendChild(box);
    S.ex = box;
  }
  function clearNotice() {
    clearTimeout(S.noticeTimer);
    S.notice?.remove(); S.notice = null;
  }
  function fail(msg) {
    const id = S.id;
    console.warn("[通話形象]", msg);
    stop();
    S.failed = id;
    // 名字下方說一聲；內建形象（yw-call-l2d.js）下一次檢查就會接手
    const call = window.YWCall?.viewNode;
    if (call) {
      const b = document.createElement("button"); b.type = "button"; b.className = "ycl-chip"; b.disabled = true; b.style.top = "calc(var(--safe-t, 0px) + 14px)";   // 版面已經回到圓頭像：放最上面，不蓋住頭像
      b.textContent = String(msg || "形象載不起來").slice(0, 60);
      clearNotice();
      S.notice = b;
      call.appendChild(b);
      requestAnimationFrame(() => { if (S.notice === b) b.classList.add("on"); });
      S.noticeTimer = setTimeout(() => {
        b.classList.remove("on");
        S.noticeTimer = setTimeout(clearNotice,400);
      },5200);
    }
  }
  function stop() {
    S.gen++;
    clearTimeout(rz);
    S.ready = false; S.cfgSig = "";
    if (S.stage) S.stage.onmove = S.stage.onstate = null;
    cancelAnimationFrame(S.raf); S.raf = 0; clearTimeout(S.idleT);
    const call = S.call, host = S.host, stage = S.stage, ch = S.chip;
    if (S.ex) { S.ex.remove(); S.ex = null; }
    Object.assign(S, { call: null, id: "", charId: "", host: null, frame: null, stage: null, chip: null, speaking: false, talking: false, phase: "", lastLine: "" });
    clearTimeout(S.chipTimer);
    if (ch) ch.remove();
    if (call) call.classList.remove("ycl-in", "ycl-live", "yca-in");
    document.documentElement.classList.remove("ycl-call");
    try { stage?.destroy(); } catch { /* already disposed */ }
    host?.remove();
    if (call && !call.querySelector(".ycl-stage")) call.classList.remove("ycl");
  }
  function chip(text, btn) {
    const call = S.call; if (!call) return;
    let b = S.chip;
    if (!text) {
      if (b) {
        b.classList.remove("on");
        clearTimeout(S.chipTimer);
        S.chipTimer = setTimeout(() => { if (S.chip === b) { b.remove(); S.chip = null; } },400);
      }
      return;
    }
    if (!b) { b = S.chip = document.createElement("button"); b.type = "button"; b.className = "ycl-chip"; call.appendChild(b); }
    b.textContent = text; b.disabled = !btn;
    requestAnimationFrame(() => { if (S.chip === b) b.classList.add("on"); });
  }

  // ---------- 每一格：嘴、表情 ----------
  function syncVisual() {
    if (!S.stage) return;
    const hidden = document.hidden || !!window.YWCall?.viewHidden;
    if (hidden !== S.paused) {
      S.paused = hidden;
      if (hidden) { cancelAnimationFrame(S.raf); S.raf = 0; }
      try { S.stage.pause(hidden); } catch { /* disposed frame */ }
    }
    if (!hidden && S.ready) loop();
  }
  function loop() { if (!S.raf && S.stage && !S.paused && !document.hidden) S.raf = requestAnimationFrame(tick); }
  function tick() {
    S.raf = 0;
    const st = S.stage;
    if (!st || !S.call || !S.call.isConnected) return;
    if (document.hidden || S.paused) return;
    const M = window.__ywCallMonitor;
    if (M && M.drawSource === "out") { S.speaking = true; S.talking = false; try { st.level(Math.min(1, (+M.level || 0) * 1.15)); } catch { /* 略過 */ } }
    else if (S.speaking) { S.speaking = false; try { st.quiet(); } catch { /* 略過 */ } }
    if (++S.n % 6 === 0) poll(st);
    if (!document.hidden) S.raf = requestAnimationFrame(tick);
  }
  function poll(st) {
    const C = window.YWCall; if (!C) return;
    const s = C.state;
    if (s.phase !== S.phase) { const prev = S.phase; S.phase = s.phase; phase(st, s.phase, prev); }
    const said = s.said || [], last = said.length ? String(said[said.length - 1] || "") : "";
    if (last && last !== S.lastLine) {
      S.lastLine = last; S.talking = false;
      try { st.react(last, { hold: 0 }); } catch { /* 略過 */ }
    }
    // 讀不到音量但 TA 在說：照字數開合嘴巴（這句只做一次）
    if ((s.phase === "speak" || s.phase === "sing") && !S.speaking && !S.talking && S.lastLine) { S.talking = true; try { st.talk(S.lastLine); } catch { /* 略過 */ } }
  }
  function phase(st, p, prev) {
    clearTimeout(S.idleT);
    try {
      if (p === "think") st.emotion("think", { hold: 0 });
      else if (p === "sing") st.emotion("happy", { hold: 0 });
      else if (p === "speak") { if (prev === "think") st.emotion("neutral"); }
      else {
        if (S.talking) { S.talking = false; st.quiet(); }
        if (p === "idle") S.idleT = setTimeout(() => { if (S.stage === st && S.phase === "idle") { try { st.emotion("neutral"); } catch { /* 略過 */ } } }, prev === "speak" || prev === "sing" ? 2600 : 400);
      }
    } catch { /* 略過 */ }
  }

  // ---------- 通話畫面出現、消失 ----------
  function check() {
    const C = window.YWCall, call = C?.viewNode, st = C?.state;
    const id = st?.id, charId = st?.charId;
    if (S.failed && (!id || S.failed !== id)) S.failed = "";
    if (!call || !id || !charId || !claims(charId)) { if (S.call) stop(); return; }
    // 內建的 Live2D 先掛上了（綁定是通話中才換的）：讓它下來
    const l2d = call.querySelector(".ycl-stage:not(.yca-stage)");
    if (l2d && window.YWCallL2D && window.YWCallL2D.handle) return;   // yw-call-l2d.js 下一次檢查會自己收掉，收完再換我
    if (S.call === call && S.id === id && S.charId === charId) {
      if (S.host && !S.host.isConnected) { const bg = $(".blur-bg", call); call.insertBefore(S.host, bg && bg.parentNode === call ? bg.nextSibling : call.firstChild); }
      // 通話中在形象頁換了模型或設定
      const sig = JSON.stringify(bindOf(charId));
      if (sig !== S.cfgSig) {
        const b = bindOf(charId), prev = S.cfgSig ? JSON.parse(S.cfgSig) : null;
        S.cfgSig = sig;
        if (!b) { stop(); return; }
        if (!prev || prev.model !== b.model || JSON.stringify(prev.roleStamp)!==JSON.stringify(b.roleStamp)) { stop(); start(call, id, charId); }
        else if (S.stage) { try { S.stage.config(Object.assign({}, b, { bgRev: Date.now() })); } catch { /* 略過 */ } if (JSON.stringify(prev.label || {}) !== JSON.stringify(b.label || {})) exTray(); }
      }
      return;
    }
    if (S.call) stop();
    start(call, id, charId);
  }
  let rz = 0;
  addEventListener("yw-char-gone", event => {
    if (!S.charId || event.detail?.id !== S.charId) return;
    S.failed = S.id;
    stop();
  });
  document.addEventListener("yw:call-view", check);
  document.addEventListener("yw:call-end", () => {
    if (S.call) stop();
    clearNotice();
    S.failed = "";
  });
  document.addEventListener("visibilitychange",syncVisual);
  document.addEventListener("yw:call-visibility",syncVisual);
  addEventListener("resize", () => {
    if (!S.stage) return;
    clearTimeout(rz);
    rz = setTimeout(() => { try { S.stage?.inset(insets()); } catch { /* disposed frame */ } },160);
  });
  addEventListener("pagehide", () => { if (S.call) stop(); });

  window.YWCallAvatar = {
    claims,
    get stage() { return S.stage; },
    get state() { return { on: !!S.stage, charId: S.charId, callId: S.id, failed: S.failed, speaking: S.speaking, talking: S.talking, phase: S.phase, stage: S.stage ? S.stage.state : null }; },
  };
  if (window.YWCall?.state?.id) check();
})();
