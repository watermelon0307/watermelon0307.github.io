/* WARMTH OS 外殼（只在 /preview/ 版載入）
   ------------------------------------------------------------
   新介面＝設計稿的 23 個畫面（os/*.dc.html），放在一個全螢幕 iframe 裡蓋在原本的 React App 上面；
   畫面之間用一般連結切換（Android 返回鍵＝上一頁）。原本的 App 照常在底下跑：資料庫、AI、排程、來電都在。
   iframe 與 App 同源，畫面透過 window.parent.WarmthOS 取得：
     fetch(path, init)  直接打到 App 內建的 /api 後端（資料存在這個瀏覽器）
     subscribe(fn)      後端即時事件（新訊息、正在輸入、刷新…）
     openApp(route)     收起桌面、跳到舊介面的某個路由（例：'#/chat/c_xxx'）
     classic() / show() 切換舊介面／WARMTH OS
   ------------------------------------------------------------ */
(() => {
  "use strict";
  if (window.WarmthOS) return;

  const MODE_KEY = "wos_mode";          // "os"（預設）｜"classic"
  const NOTE_KEY = "wos_note_seen";
  const OS_BASE = new URL("os/", document.baseURI).href;
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>';

  let layer = null, frame = null, pill = null, note = null;
  let visible = false, booted = false, current = "Home";
  const subs = new Set();
  let es = null, esTimer = 0, esRetry = 0;

  const readMode = () => { try { return localStorage.getItem(MODE_KEY) === "classic" ? "classic" : "os"; } catch { return "os"; } };
  const writeMode = (m) => { try { localStorage.setItem(MODE_KEY, m); } catch { /* 無法保存就只影響這次 */ } };

  function build() {
    if (layer) return;
    layer = document.createElement("div");
    layer.id = "wos-layer";
    layer.hidden = true;
    frame = document.createElement("iframe");
    frame.id = "wos-frame";
    frame.title = "WARMTH OS";
    frame.allow = "autoplay; clipboard-read; clipboard-write; fullscreen; picture-in-picture";
    frame.addEventListener("load", () => {
      try {
        const p = frame.contentWindow.location.pathname.split("/").pop() || "";
        current = p.replace(/\.dc\.html$/, "") || current;
      } catch { /* 不同源（不該發生）就略過 */ }
      // bridge 掛好畫面會呼叫 screenReady；保險起見 1.2 秒後一定顯示
      setTimeout(() => layer.classList.remove("wos-busy"), 1200);
    });
    layer.appendChild(frame);

    pill = document.createElement("button");
    pill.type = "button";
    pill.className = "wos-pill";
    pill.hidden = true;
    pill.title = "回到 WARMTH OS";
    pill.setAttribute("aria-label", "回到 WARMTH OS 主畫面");
    pill.innerHTML = ICON;
    pill.addEventListener("click", () => show());

    note = document.createElement("div");
    note.className = "wos-note";
    note.hidden = true;
    note.setAttribute("role", "status");
    note.innerHTML = "這是<b>舊版介面</b>，功能都還在。右下角的按鈕可以隨時回到 <b>WARMTH OS</b> 新桌面。<br><button type=\"button\">知道了</button>";
    note.querySelector("button").addEventListener("click", () => {
      note.hidden = true;
      try { localStorage.setItem(NOTE_KEY, "1"); } catch { /* 略過 */ }
    });

    document.body.append(layer, pill, note);
  }

  /** 顯示 WARMTH OS；page 給了就跳到那個畫面（例："Main"） */
  function show(page) {
    build();
    writeMode("os");
    const target = page ? OS_BASE + page + ".dc.html" : (frame.getAttribute("src") ? null : OS_BASE + "Home.dc.html");
    if (target) { layer.classList.add("wos-busy"); frame.src = target; }
    layer.hidden = false;
    pill.hidden = true;
    note.hidden = true;
    visible = true;
    document.documentElement.classList.add("wos-on");
  }

  /** 收起 WARMTH OS（不改偏好），顯示舊介面與回桌面按鈕 */
  function hide() {
    build();
    layer.hidden = true;
    pill.hidden = false;
    visible = false;
    document.documentElement.classList.remove("wos-on");
    let seen = false;
    try { seen = localStorage.getItem(NOTE_KEY) === "1"; } catch { seen = true; }
    note.hidden = seen;
  }

  /** 從新介面跳去舊介面的某個路由 */
  function openApp(route) {
    hide();
    if (typeof route === "string" && route.startsWith("#")) {
      if (location.hash === route) window.dispatchEvent(new HashChangeEvent("hashchange"));
      else location.hash = route;
    }
  }

  /** 使用者選擇長期使用舊介面 */
  function classic() { writeMode("classic"); hide(); }

  // ---------- 後端即時事件（整個外殼只開一條，分給每個畫面） ----------
  function openEvents() {
    if (es || !subs.size) return;
    try {
      es = new EventSource("/api/events");
    } catch { es = null; return; }
    es.addEventListener("ev", (e) => {
      let ev = null;
      try { ev = JSON.parse(e.data); } catch { return; }
      esRetry = 0;
      for (const fn of [...subs]) { try { fn(ev); } catch (err) { console.warn("[WarmthOS] subscriber", err); } }
      maybeSurfaceCall(ev);
    });
    es.addEventListener("error", () => {
      try { es.close(); } catch { /* 已關 */ }
      es = null;
      clearTimeout(esTimer);
      esTimer = setTimeout(openEvents, Math.min(30000, 1500 * 2 ** esRetry++));
    });
  }
  function subscribe(fn) {
    if (typeof fn !== "function") return () => {};
    subs.add(fn);
    openEvents();
    return () => {
      subs.delete(fn);
      if (!subs.size && es) { try { es.close(); } catch { /* 已關 */ } es = null; }
    };
  }

  // 有人打電話來：舊介面負責接聽畫面，先把桌面收起來讓來電畫面露出
  function maybeSurfaceCall(ev) {
    if (!visible || !ev || ev.type !== "call") return;
    const st = ev.call && (ev.call.state || ev.call.status);
    if (!st || /ring|incoming|invit/i.test(String(st))) openApp();
  }

  // ---------- 開機：等原本的 App 起好、登入完成、走完開場 ----------
  async function onboarded() {
    try {
      const res = await window.fetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) return true;
      const data = await res.json();
      // onboarded 在資料庫是 0／1；讀不到使用者資料就不擋
      return !data || !data.user || !!data.user.onboarded;
    } catch { return true; }
  }
  const appReady = () => !document.querySelector(".cy-boot, .ui-boot, .yid-gate") && !!document.getElementById("root")?.children.length && !!window.EventSource;

  async function boot() {
    if (booted) return;
    if (!appReady()) { setTimeout(boot, 400); return; }
    booted = true;
    build();
    if (readMode() === "classic") { hide(); return; }
    if (!(await onboarded())) {
      // 還在開場教學：先讓舊介面帶完，完成後再進桌面
      hide();
      note.hidden = true;
      pill.hidden = true;
      const wait = setInterval(async () => {
        if (document.querySelector(".yid-gate")) return;
        if (await onboarded()) { clearInterval(wait); if (readMode() === "os") show(); }
      }, 5000);
      return;
    }
    show();
  }

  // ---------- 網易雲雲端播放器（music-mcp-netease）：全域面板，換畫面也不會停 ----------
  const MUSIC_KEY = "warmth.ncm.cloud";
  const music = (() => {
    let panel = null, frame2 = null, mpill = null, open = false, origin = "";
    let state = { song: null, at: 0, duration: 0, playing: false };
    const listeners = new Set();
    let shareTo = null, lastShared = "";
    // 雲端用 https；自己電腦／手機（Termux）上跑的可以用 http://127.0.0.1 或 localhost
    const okBase = (b) => /^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(b) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[^\s]*)?$/.test(b);
    const readCfg = () => {
      try {
        const o = JSON.parse(localStorage.getItem(MUSIC_KEY) || "null");
        if (o && typeof o.base === "string" && okBase(o.base) && typeof o.token === "string") return { base: o.base.replace(/\/+$/, ""), token: o.token };
      } catch { /* 讀不到就當沒設定 */ }
      return null;
    };
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const emit = () => { for (const fn of [...listeners]) { try { fn(state); } catch { /* 略過 */ } } renderPill(); };

    function css() {
      if (document.getElementById("wosMusicCss")) return;
      const st = document.createElement("style");
      st.id = "wosMusicCss";
      st.textContent = `
#wos-music{position:fixed;inset:0;z-index:10012;display:flex;flex-direction:column;background:#0B0E22;color:#EAF1FF;font:500 14px/1.45 -apple-system,"PingFang TC","Noto Sans TC",sans-serif}
#wos-music[hidden]{display:none}
.wosm-bar{flex:none;display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 8px) 12px 8px;background:linear-gradient(180deg,#141a3a,#0B0E22)}
.wosm-bar b{flex:1;min-width:0;font-size:15px;letter-spacing:.04em}
.wosm-bar button,.wosm-btn{min-height:40px;padding:0 14px;border:0;border-radius:20px;font:inherit;font-weight:700;color:#EAF1FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(200,215,255,.18);cursor:pointer}
.wosm-btn.p{color:#0B0A24;background:linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF);box-shadow:0 10px 24px -10px rgba(170,150,255,.8)}
.wosm-frame{flex:1;min-height:0;width:100%;border:0;background:#0B0E22}
.wosm-setup{flex:1;overflow:auto;padding:18px 18px calc(env(safe-area-inset-bottom,0px) + 30px)}
.wosm-card{max-width:440px;margin:0 auto 14px;padding:16px;border-radius:20px;background:rgba(24,30,66,.6);box-shadow:inset 0 0 0 1px rgba(200,215,255,.14)}
.wosm-card h3{margin:0 0 6px;font-size:16px}
.wosm-card p,.wosm-card li{color:#AEBCDC;font-size:13px}
.wosm-card label{display:block;margin:12px 0 6px;font-size:12px;font-weight:700;color:#AEBCDC}
.wosm-card input{width:100%;box-sizing:border-box;height:44px;padding:0 14px;border:0;border-radius:14px;font:inherit;color:#EAF1FF;background:rgba(0,0,0,.3);box-shadow:inset 0 0 0 1px rgba(200,215,255,.18)}
.wosm-row{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap}
.wosm-msg{margin-top:10px;font-size:12.5px;min-height:18px}
.wosm-card a{color:#BFD3FF}
#wos-mpill{position:fixed;z-index:10011;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 132px);max-width:min(70vw,280px);height:52px;padding:0 8px 0 6px;border:0;border-radius:26px;display:flex;align-items:center;gap:8px;color:#EAF1FF;background:rgba(16,20,48,.86);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 12px 30px -10px rgba(0,0,0,.7),inset 0 0 0 1px rgba(200,215,255,.2);font:600 12.5px/1.3 -apple-system,"PingFang TC","Noto Sans TC",sans-serif;cursor:pointer}
#wos-mpill[hidden]{display:none}
#wos-mpill img,#wos-mpill .cv{width:40px;height:40px;border-radius:20px;object-fit:cover;flex:none;background:linear-gradient(135deg,#8FB8FF,#FF9FCF)}
#wos-mpill.pl img{animation:wosspin 9s linear infinite}
@keyframes wosspin{to{transform:rotate(360deg)}}
#wos-mpill span{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left}
#wos-mpill small{display:block;color:#9FB0D6;font-weight:500}
.wosm-pick{flex:none;padding:12px 14px 14px;background:#141a3a;box-shadow:inset 0 -1px 0 rgba(200,215,255,.14)}
.wosm-pick p{margin:0;color:#AEBCDC;font-size:13px}
.wosm-toast{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 64px);transform:translateX(-50%);max-width:80vw;padding:9px 16px;border-radius:16px;background:rgba(14,18,44,.95);box-shadow:0 10px 30px rgba(0,0,0,.5),inset 0 0 0 1px rgba(200,215,255,.2);font-size:13px;pointer-events:none}
.wosm-toast[hidden]{display:none}`;
      document.head.appendChild(st);
    }
    function build() {
      if (panel) return;
      css();
      panel = document.createElement("section");
      panel.id = "wos-music";
      panel.hidden = true;
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "網易雲 · 一起聽");
      document.body.appendChild(panel);
      mpill = document.createElement("button");
      mpill.id = "wos-mpill";
      mpill.type = "button";
      mpill.hidden = true;
      mpill.addEventListener("click", () => show());
      document.body.appendChild(mpill);
    }
    function renderPill() {
      if (!mpill) return;
      const s = state.song;
      mpill.hidden = open || !s || !frame2;
      if (!s) return;
      mpill.classList.toggle("pl", !!state.playing);
      mpill.setAttribute("aria-label", `打開播放器：${s.name || ""}`);
      mpill.innerHTML = (s.cover ? `<img alt="" src="${esc(s.cover)}">` : '<span class="cv"></span>') + `<span>${esc(s.name || "")}<small>${esc(s.artist || "")}${shareTo ? " · 和 " + esc(shareTo.name) + " 一起聽" : ""}</small></span>`;
    }
    function setupHtml(cfg, msg) {
      return `<div class="wosm-bar"><b>網易雲 · 雲端播放器</b><button type="button" data-m="close">關閉</button></div>
<div class="wosm-setup"><div class="wosm-card"><h3>連接你的播放器</h3>
<p>播放器跑在你自己的雲端主機（Render、Zeabur…），網易雲帳號只存在那台主機上，WARMTH 只記得網址和鑰匙。</p>
<label for="wosm-base">播放器網址</label><input id="wosm-base" inputmode="url" autocomplete="off" placeholder="https://warmth-music.onrender.com" value="${esc(cfg ? cfg.base : "")}">
<label for="wosm-token">鑰匙（部署時設定的 MUSIC_SECRET）</label><input id="wosm-token" type="password" autocomplete="off" placeholder="16 字以上的英數字" value="${esc(cfg ? cfg.token : "")}">
<div class="wosm-row"><button type="button" class="wosm-btn p" data-m="save">連線並儲存</button>${cfg ? '<button type="button" class="wosm-btn" data-m="forget">刪除設定</button>' : ""}</div>
<div class="wosm-msg" role="status">${esc(msg || "")}</div></div>
<div class="wosm-card"><h3>還沒有播放器？</h3><p>用 Render 免費方案一鍵部署：按下面的連結 → 用 GitHub 登入 → 填 <b>MUSIC_U</b>（網易雲 Cookie）和 <b>MUSIC_SECRET</b>（自己設一組鑰匙）→ 部署完成後把網址貼回來。</p>
<div class="wosm-row"><a class="wosm-btn p" style="display:inline-flex;align-items:center;text-decoration:none" href="https://render.com/deploy?repo=https://github.com/watermelon0307/watermelon0307.github.io" target="_blank" rel="noopener">部署到 Render</a><a class="wosm-btn" style="display:inline-flex;align-items:center;text-decoration:none" href="https://github.com/watermelon0307/watermelon0307.github.io/tree/main/music-server" target="_blank" rel="noopener">看部署說明</a></div>
<p style="margin-top:10px">免費方案閒置 15 分鐘會休眠，第一次打開要等 30–60 秒；重啟後播放器裡的歌單與批注會清空（網易雲帳號裡的歌單不受影響）。</p></div></div>`;
    }
    function playerHtml() {
      return `<div class="wosm-bar"><b>網易雲 · 一起聽</b><button type="button" data-m="share" title="把正在聽的歌傳給 TA">♡ 傳給 TA</button><button type="button" data-m="min">⌄ 收合</button><button type="button" data-m="setup" aria-label="播放器設定">⚙</button></div>`;
    }
    function show(page) {
      build();
      const cfg = readCfg();
      open = true;
      panel.hidden = false;
      renderPill();
      if (!cfg || page === "setup") {
        if (frame2 && page === "setup") { frame2.remove(); frame2 = null; }
        panel.innerHTML = setupHtml(cfg);
        return;
      }
      if (!frame2) {
        origin = new URL(cfg.base).origin;
        panel.innerHTML = playerHtml();
        frame2 = document.createElement("iframe");
        frame2.className = "wosm-frame";
        frame2.title = "網易雲播放器";
        frame2.allow = "autoplay; picture-in-picture; fullscreen; clipboard-write";
        frame2.referrerPolicy = "origin";
        frame2.src = cfg.base + "/?token=" + encodeURIComponent(cfg.token);
        frame2.addEventListener("load", () => { try { frame2.contentWindow.postMessage({ type: "music:ask" }, origin); } catch { /* 略過 */ } });
        panel.appendChild(frame2);
        emit();
      } else {
        try { frame2.contentWindow.postMessage({ type: "music:ask" }, origin); } catch { /* 略過 */ }
      }
    }
    function minimize() { if (!panel) return; open = false; panel.hidden = true; emit(); }
    function quit() { if (frame2) { frame2.remove(); frame2 = null; } state = { song: null, at: 0, duration: 0, playing: false }; minimize(); emit(); }
    async function save() {
      const base = (document.getElementById("wosm-base")?.value || "").trim().replace(/\/+$/, "");
      const token = (document.getElementById("wosm-token")?.value || "").trim();
      const msg = panel.querySelector(".wosm-msg");
      if (!okBase(base)) { msg.textContent = "網址要以 https:// 開頭（自己電腦上跑的可用 http://127.0.0.1:埠號）"; return; }
      if (!/^[A-Za-z0-9_-]{16,128}$/.test(token)) { msg.textContent = "鑰匙是 16 字以上的英數字（可含 - 或 _）"; return; }
      msg.textContent = "連線中…（免費主機剛醒來可能要等一分鐘）";
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 75000);
        const h = await window.fetch(base + "/health", { signal: ctl.signal, cache: "no-store" }); clearTimeout(t);
        if (!h.ok) throw new Error("health " + h.status);
        const a = await window.fetch(base + "/music/playlists", { headers: { "X-Auth-Token": token }, cache: "no-store" });
        if (a.status === 403) { msg.textContent = "連得到主機，但鑰匙不對"; return; }
      } catch (e) {
        msg.textContent = "連不到這個網址：" + (e && e.name === "AbortError" ? "等太久了，稍後再試" : "請確認部署已完成");
        return;
      }
      try { localStorage.setItem(MUSIC_KEY, JSON.stringify({ base, token })); } catch { msg.textContent = "這台裝置沒辦法儲存設定"; return; }
      if (frame2) { frame2.remove(); frame2 = null; }
      show();
      emit();
    }
    async function pickCompanion() {
      try {
        const [chars, convs] = await Promise.all([window.fetch("/api/characters").then((r) => r.json()), window.fetch("/api/conversations").then((r) => r.json())]);
        const byId = Object.fromEntries(chars.map((c) => [c.id, c]));
        return convs.filter((c) => c.type === "direct" && byId[c.members?.[0]]).map((c) => ({ conv: c.id, name: byId[c.members[0]].name }));
      } catch { return []; }
    }
    async function share(to) {
      const s = state.song;
      if (!s || !s.name) { toast("播放器還沒在放歌"); return false; }
      const target = to || shareTo;
      if (!target) return false;
      const res = await window.fetch(`/api/conversations/${encodeURIComponent(target.conv)}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "music", title: s.name, artist: s.artist || "" }) }).catch(() => null);
      if (!res || !res.ok) { toast("沒有傳出去，稍後再試"); return false; }
      lastShared = String(s.songId || s.name);
      toast(`已把《${s.name}》傳給 ${target.name}`);
      return true;
    }
    let pickList = [];
    async function shareFlow() {
      if (!panel || panel.hidden) show();
      pickList = await pickCompanion();
      if (!pickList.length) { toast("還沒有可以一起聽的角色"); return; }
      panel.querySelector(".wosm-pick")?.remove();
      const box = document.createElement("div");
      box.className = "wosm-pick";
      box.innerHTML = `<p>和誰一起聽？換歌時也會自動告訴 TA（TA 會用自己的個性回你）。</p><div class="wosm-row">${pickList.map((x, i) => `<button type="button" class="wosm-btn${shareTo && shareTo.conv === x.conv ? " p" : ""}" data-m="pick:${i}">${esc(x.name)}</button>`).join("")}${shareTo ? '<button type="button" class="wosm-btn" data-m="pick:stop">停止一起聽</button>' : ""}<button type="button" class="wosm-btn" data-m="pick:x">取消</button></div>`;
      panel.insertBefore(box, panel.children[1] || null);
    }
    async function pick(v) {
      panel.querySelector(".wosm-pick")?.remove();
      if (v === "x") return;
      if (v === "stop") { shareTo = null; renderPill(); toast("已停止一起聽"); return; }
      const p = pickList[Number(v)];
      if (!p) return;
      shareTo = p;
      renderPill();
      await share(p);
    }
    let toastTimer = 0;
    function toast(t) {
      if (panel && !panel.hidden) {
        const m = panel.querySelector(".wosm-msg");
        if (m) { m.textContent = t; return; }
        let el = panel.querySelector(".wosm-toast");
        if (!el) { el = document.createElement("div"); el.className = "wosm-toast"; el.setAttribute("role", "status"); panel.appendChild(el); }
        el.textContent = t; el.hidden = false;
        clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
        return;
      }
      try { frame?.contentWindow?.WOS?.toast(t); } catch { /* 略過 */ }
    }
    window.addEventListener("message", (ev) => {
      if (!frame2 || ev.source !== frame2.contentWindow || ev.origin !== origin) return;
      const d = ev.data;
      if (!d || typeof d !== "object") return;
      if (d.type === "music:song" && d.song) {
        const prevId = state.song && (state.song.songId || state.song.name);
        state = { ...state, song: { songId: d.song.songId, name: String(d.song.name || ""), artist: String(d.song.artist || ""), album: String(d.song.album || ""), cover: /^https?:\/\//.test(String(d.song.cover || "")) ? String(d.song.cover) : "" }, playing: !!d.song.playing };
        const id = state.song.songId || state.song.name;
        if (shareTo && id && id !== prevId && id !== lastShared && state.playing) share();
        if (state.playing) { const a = window.__ywAudio && window.__ywAudio.audioEl; if (a && !a.paused) a.pause(); }
        emit();
      } else if (d.type === "music:tick") {
        state = { ...state, at: Number(d.at) || 0, duration: Number(d.duration) || 0, playing: !!d.playing };
        emit();
      }
    });
    document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("#wos-music [data-m]");
      if (!b) return;
      const m = b.getAttribute("data-m");
      if (m === "close") { if (frame2) minimize(); else { open = false; panel.hidden = true; renderPill(); } }
      else if (m === "min") minimize();
      else if (m === "setup") show("setup");
      else if (m === "save") save();
      else if (m === "forget") { try { localStorage.removeItem(MUSIC_KEY); } catch { /* 略過 */ } quit(); show("setup"); }
      else if (m === "share") shareFlow();
      else if (m.startsWith("pick:")) pick(m.slice(5));
    });
    return {
      get configured() { return !!readCfg(); },
      get state() { return { ...state, open, together: shareTo ? shareTo.name : "" }; },
      open: show, setup: () => show("setup"), minimize, quit, share: shareFlow,
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    };
  })();

  window.WarmthOS = Object.freeze({
    version: "1.0.0",
    music,
    fetch: (input, init) => window.fetch(input, init),
    subscribe,
    openApp,
    show,
    hide,
    classic,
    get visible() { return visible; },
    get current() { return current; },
    mode: readMode,
    screenReady(page) { current = page || current; layer?.classList.remove("wos-busy"); },
    navStart() { layer?.classList.add("wos-busy"); },
    toast(msg) { try { frame?.contentWindow?.WOS?.toast(msg); } catch { /* 略過 */ } },
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 300), { once: true });
  else setTimeout(boot, 300);
})();
