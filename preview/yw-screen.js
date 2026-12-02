/* 餘溫：螢幕感知（window.YWScreen）——讓 TA 看得到你在手機上做什麼
   ──────────────────────────────────────────────────────────────
   由 yw-native-runtime.js 的 YWNative.screen() 按需載入（網站要用時才載；App 一開就載，好恢復「TA 正在看」）。

   能做到什麼（照實）：
     Android App：MediaProjection 擷取整個螢幕或你選的單一 App（每次開始系統都會問你）＋選用的無障礙服務讀畫面文字與目前 App。
     iPhone／iPad App：ReplayKit 螢幕廣播（你從系統選單按「開始廣播」），在裝置上用 Vision 辨識畫面上的字。
                       iOS 不能讀別的 App 的介面或文字——TA 拿到的是畫面，再辨識上面的字。
     網頁版：網頁不能自己看螢幕。手機／平板請先截圖再選那張截圖；電腦的 Chrome／Edge 可以分享一個視窗或分頁。

   隱私規則（寫死在這裡，不是設定）：
     - 第一次使用先講清楚、按「我了解」才開始；之後每次開始，Android／iOS 系統還會再問一次。
     - 看的時候畫面上一直有「TA 正在看」與停止鍵（外殼最上層，任何畫面都看得到）。
     - 畫面只在記憶體裡；不寫檔、不存相簿、不上雲。文字辨識在這台裝置上做（Vision／Tesseract／無障礙文字），不經過餘溫的伺服器。
     - 傳出去的那一則只送到你在「AI 與語音」設定的模型；預設 TA 回完就從聊天拿掉。
     - 排除名單（銀行、支付、密碼管理、驗證器…）的 App 一律不看；看起來像驗證碼、卡號的數字自動遮住。
     - 戀愛／親密內容的 18+ 門檻與記憶規則照舊（由後端原本的規則處理，這裡不放寬任何東西）。

   API：
     YWScreen.status                         → { platform, native, mode: 'idle'|'starting'|'live', source, since, glance }
     YWScreen.can()                          → Promise<{ native, live, display, file, text, vision }>
     YWScreen.start() / stop(reason)         開始／停止持續擷取（App 或電腦瀏覽器）
     YWScreen.snapshot({ when: 'beforeApp'|'latest' })  → Promise<畫面>（{ blob, url, width, height, at, text, textSource, app }）
     YWScreen.pickImage()                    網頁退路：選一張截圖 → Promise<畫面>
     YWScreen.recognize(blob)                只在這台裝置上辨識文字 → Promise<{ text, engine }>
     YWScreen.release(畫面)                   用完釋放記憶體
     YWScreen.on('state'|'glance'|'error', fn) → 取消函式；另外會發 window 事件 'yw:screen'
     YWScreen.openShare({ characterId, conversationId, name })   聊天「給 TA 看畫面」的面板
     YWScreen.openSettings(ctx)              排除名單、讀文字（Android）、陪我做事（隔一段時間看一眼，預設關）
     YWScreen.glance.get() / set({ on, minutes, withImage, conversationId, characterId, name })
   本機設定 localStorage「yw.screen.v1」（只有開關與排除名單，沒有畫面）。 */
(() => {
  "use strict";
  if (window.YWScreen) return;

  const LS = "yw.screen.v1";
  const CONSENT_V = 1;
  const TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
  const DEFAULT_EXCLUDE = ["bank", "銀行", "pay", "支付", "錢包", "wallet", "password", "密碼", "1password", "bitwarden", "lastpass", "keepass", "dashlane", "authenticator", "驗證器", "otp", "證券", "broker", "crypto", "binance"];
  const GLANCE_MINUTES = [2, 5, 10, 15, 30];
  const GLANCE_PER_HOUR = 12;

  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const native = () => { try { return window.YWNative?.native ? window.YWNative.plugin("WarmthScreen") : null; } catch { return null; } };
  const platform = () => { try { return window.YWNative?.platform || "web"; } catch { return "web"; } };
  const err = (code, message) => Object.assign(new Error(message), { code });
  const reduce = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };

  /* ---------------- 設定 ---------------- */
  function load() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(LS) || "null"); } catch { o = null; }
    o = o && typeof o === "object" ? o : {};
    const g = o.glance && typeof o.glance === "object" ? o.glance : {};
    return {
      consent: Number(o.consent) || 0,
      exclude: Array.isArray(o.exclude) ? o.exclude.map((x) => String(x).trim()).filter(Boolean).slice(0, 60) : DEFAULT_EXCLUDE.slice(),
      readText: o.readText === true,
      sendImage: o.sendImage !== false,
      removeAfter: o.removeAfter !== false,
      glance: {
        on: g.on === true,
        minutes: GLANCE_MINUTES.includes(Number(g.minutes)) ? Number(g.minutes) : 5,
        withImage: g.withImage === true,
        conversationId: String(g.conversationId || ""),
        characterId: String(g.characterId || ""),
        name: String(g.name || "").slice(0, 40),
      },
    };
  }
  let C = load();
  function save(patch) {
    if (patch) C = Object.assign({}, C, patch);
    try { localStorage.setItem(LS, JSON.stringify(C)); } catch { /* 存不了就只在這次有效 */ }
    const n = native();
    if (n && platform() === "android") n.setOptions({ readText: C.readText, exclude: C.exclude }).catch(() => {});
  }

  /* ---------------- 事件 ---------------- */
  const L = new Map();
  function on(type, fn) {
    if (typeof fn !== "function") return () => {};
    if (!L.has(type)) L.set(type, new Set());
    L.get(type).add(fn);
    return () => L.get(type)?.delete(fn);
  }
  function emit(type, detail) {
    for (const fn of [...(L.get(type) || [])]) { try { fn(detail); } catch (e) { console.warn("[YWScreen]", e); } }
    try { window.dispatchEvent(new CustomEvent("yw:screen", { detail: Object.assign({ type }, detail) })); } catch { /* 略過 */ }
  }

  /* ---------------- 狀態 ---------------- */
  const S = { mode: "idle", source: null, since: 0 };
  function status() {
    return { platform: platform(), native: !!native(), mode: S.mode, source: S.source, since: S.since, glance: Object.assign({}, C.glance), readText: C.readText };
  }
  function setMode(mode, source) {
    const was = S.mode;
    S.mode = mode;
    S.source = mode === "idle" ? null : (source || S.source);
    if (mode === "live" && was !== "live") S.since = Date.now();
    if (mode === "idle") S.since = 0;
    pill();
    if (was !== mode) emit("state", status());
    scheduleGlance();
    if (sheet && sheet.__refresh) sheet.__refresh();
  }

  async function can() {
    const n = native();
    const out = { platform: platform(), native: !!n, live: false, display: false, file: true, text: false, vision: false, accessibility: null };
    if (n) {
      out.live = true;
      out.vision = platform() === "ios";
      if (platform() === "android") {
        const st = await n.status().catch(() => null);
        out.text = true;
        out.accessibility = st && st.accessibility ? st.accessibility : { enabled: false, connected: false };
      }
    } else {
      const md = navigator.mediaDevices;
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      out.display = !!(md && typeof md.getDisplayMedia === "function") && !mobile;
      out.live = out.display;
    }
    return out;
  }

  /* ---------------- 開始／停止 ---------------- */
  let disp = null;   // 電腦瀏覽器的 getDisplayMedia
  async function start() {
    await ensureConsent();
    if (S.mode === "live") return status();
    const n = native();
    setMode("starting", n ? "native" : "display");
    try {
      if (n) {
        const r = await n.start();
        if (platform() === "ios") {
          // iOS 只能把系統的廣播選單叫出來；真的開始要等你按「開始廣播」，擴充開始送畫面時會收到 state 事件
          if (r && r.capturing) setMode("live", "native");
          else waitIOS();
        } else if (r && r.capturing) setMode("live", "native");
        else { setMode("idle"); throw err("declined", "這次沒有開始：系統視窗沒有按同意"); }
      } else {
        const md = navigator.mediaDevices;
        if (!md || typeof md.getDisplayMedia !== "function") throw err("unsupported", "這個瀏覽器不能分享螢幕，請改用「選一張截圖」");
        const stream = await md.getDisplayMedia({ video: { frameRate: { ideal: 1, max: 5 } }, audio: false });
        const v = document.createElement("video");
        v.muted = true; v.playsInline = true; v.srcObject = stream;
        await v.play().catch(() => {});
        const t = stream.getVideoTracks()[0];
        if (t) t.addEventListener("ended", () => stop("system"));
        disp = { stream, video: v };
        setMode("live", "display");
      }
    } catch (e) {
      if (S.mode === "starting") setMode("idle");
      if (e && e.name === "NotAllowedError") throw err("declined", "這次沒有開始：你沒有選要分享的畫面");
      throw e;
    }
    return status();
  }
  let iosWait = null;
  function waitIOS() {
    clearInterval(iosWait);
    const until = Date.now() + 120000;
    iosWait = setInterval(() => {
      if (S.mode !== "starting" || Date.now() > until) { clearInterval(iosWait); if (S.mode === "starting") setMode("idle"); return; }
      syncNative();
    }, 1500);
  }
  async function stop(reason) {
    clearInterval(iosWait);
    const n = native();
    if (n) { try { await n.stop(); } catch { /* 原生端已經停了 */ } }
    if (disp) {
      try { disp.stream.getTracks().forEach((t) => t.stop()); } catch { /* 略過 */ }
      try { disp.video.srcObject = null; } catch { /* 略過 */ }
      disp = null;
    }
    if (S.mode !== "idle") { setMode("idle"); if (reason) emit("stopped", { reason }); }
  }
  async function syncNative() {
    const n = native();
    if (!n) return;
    const st = await n.status().catch(() => null);
    if (!st) return;
    if (st.capturing && S.mode !== "live") setMode("live", "native");
    else if (!st.capturing && S.mode === "live" && S.source === "native") setMode("idle");
  }

  /* ---------------- 取一張畫面 ---------------- */
  function b64Blob(b64, type) {
    const bin = atob(String(b64).replace(/^data:[^,]*,/, ""));
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: type || "image/jpeg" });
  }
  function blobB64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  }
  function canvasBlob(c, q) { return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(err("no-frame", "畫面讀不出來"))), "image/jpeg", q || 0.8)); }
  function blank(ctx, w, h) {
    try {
      const d = ctx.getImageData(0, 0, w, h).data;
      let min = 255, max = 0;
      const step = Math.max(4, Math.floor(d.length / 4 / 2000) * 4);
      for (let i = 0; i < d.length; i += step) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; if (l < min) min = l; if (l > max) max = l; }
      return max - min < 6;
    } catch { return false; }
  }
  async function grabDisplay(maxSide) {
    const v = disp && disp.video;
    if (!v || !v.videoWidth) throw err("no-frame", "還沒拿到畫面，請等一秒再試");
    const k = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    const g = c.getContext("2d");
    g.drawImage(v, 0, 0, c.width, c.height);
    const isBlank = blank(g, c.width, c.height);
    return { blob: await canvasBlob(c, 0.8), width: c.width, height: c.height, at: Date.now(), text: "", textSource: "", app: null, blank: isBlank };
  }
  function excluded(app) {
    if (!app) return false;
    const hay = (String(app.id || "") + " " + String(app.label || "")).toLowerCase();
    return C.exclude.some((k) => k && hay.includes(String(k).toLowerCase()));
  }
  /** 看起來像驗證碼（獨立的 4～8 位數字）、卡號（13～19 位）的數字遮起來 */
  function redact(text) {
    return String(text || "")
      .replace(/(?:\d[ -]?){13,19}/g, (m) => (m.replace(/\D/g, "").length >= 13 ? "＊＊＊＊（卡號已遮住）" : m))
      .replace(/(^|[^\d])(\d{4,8})(?!\d)/g, (m, a, d) => (/(驗證|認證|OTP|code|碼|密碼|PIN)/i.test(text) ? a + "＊".repeat(d.length) : m))
      .slice(0, 4000);
  }
  async function snapshot(opts) {
    opts = opts || {};
    const when = opts.when === "latest" ? "latest" : "beforeApp";
    const maxSide = Math.max(480, Math.min(2000, Number(opts.maxSide) || 1280));
    if (S.mode !== "live") throw err("not-live", "還沒有開始讓 TA 看");
    let shot;
    if (S.source === "native") {
      const r = await native().snapshot({ when, maxSide, quality: 72 });
      if (!r) throw err("no-frame", "沒有拿到畫面");
      if (r.excluded || excluded(r.app)) return { excluded: true, app: r.app || null, at: r.at || Date.now() };
      if (!r.image) throw err("no-frame", r.reason || "還沒有拿到畫面：切到你想給 TA 看的 App 停一兩秒，再回來");
      shot = { blob: b64Blob(r.image, "image/jpeg"), width: r.width || 0, height: r.height || 0, at: r.at || Date.now(), text: String(r.text || ""), textSource: String(r.textSource || ""), app: r.app || null, blank: !!r.blank };
    } else {
      shot = await grabDisplay(maxSide);
    }
    if (opts.ocr !== false && !shot.text) {
      const t = await recognize(shot.blob, opts.onProgress).catch(() => ({ text: "", engine: "" }));
      shot.text = t.text; shot.textSource = t.engine;
    }
    shot.text = redact(shot.text);
    shot.url = URL.createObjectURL(shot.blob);
    return shot;
  }
  function pickImage() {
    return new Promise((resolve, reject) => {
      const inp = document.createElement("input");
      inp.type = "file"; inp.accept = "image/*"; inp.style.display = "none";
      document.body.appendChild(inp);
      let done = false;
      const finish = () => { setTimeout(() => inp.remove(), 0); };
      inp.addEventListener("change", () => {
        done = true; finish();
        const f = inp.files && inp.files[0];
        if (!f) { reject(err("cancel", "沒有選圖片")); return; }
        if (!/^image\//.test(f.type || "image/")) { reject(err("type", "請選一張圖片")); return; }
        shrink(f, 1600).then((blob) => resolve({ blob, url: URL.createObjectURL(blob), at: Date.now(), text: "", textSource: "", app: null, picked: true }), reject);
      });
      window.addEventListener("focus", () => setTimeout(() => { if (!done) { finish(); reject(err("cancel", "沒有選圖片")); } }, 1200), { once: true });
      inp.click();
    });
  }
  function shrink(file, max) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        try {
          const k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          canvasBlob(c, 0.85).then(res, rej);
        } catch (e) { URL.revokeObjectURL(url); rej(e); }
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(err("type", "這張圖讀不出來（HEIC 等格式請先轉成 JPG）")); };
      im.src = url;
    });
  }
  function release(shot) { if (shot && shot.url) { try { URL.revokeObjectURL(shot.url); } catch { /* 略過 */ } shot.url = ""; } if (shot) shot.blob = null; }

  /* ---------------- 只在這台裝置上辨識文字 ---------------- */
  let tessP = null, tessW = null, tessIdle = 0;
  function loadTess() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tessP) return tessP;
    tessP = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = TESS; s.async = true; s.crossOrigin = "anonymous";
      s.onload = () => (window.Tesseract ? res(window.Tesseract) : rej(err("ocr", "文字辨識程式沒有載入")));
      s.onerror = () => { tessP = null; rej(err("ocr", "下載不到文字辨識程式（第一次要連得上網路）")); };
      document.head.appendChild(s);
    });
    return tessP;
  }
  async function recognize(blob, onProgress) {
    if (!blob) return { text: "", engine: "" };
    const n = native();
    if (n && platform() === "ios") {
      const r = await n.recognize({ image: await blobB64(blob) });
      return { text: String((r && r.text) || ""), engine: "vision" };
    }
    const T = await loadTess();
    clearTimeout(tessIdle);
    if (!tessW) tessW = T.createWorker(["chi_tra", "eng"], 1, { logger: (m) => { if (onProgress && m && m.status) try { onProgress(m); } catch { /* 略過 */ } } });
    const w = await Promise.resolve(tessW).catch((e) => { tessW = null; throw e; });
    const r = await w.recognize(blob);
    tessIdle = setTimeout(() => { const x = tessW; tessW = null; Promise.resolve(x).then((y) => { try { y.terminate(); } catch { /* 略過 */ } }); }, 90000);
    const d = (r && r.data) || {};
    const conf = typeof d.confidence === "number" ? d.confidence : 60;
    const text = conf < 35 ? "" : String(d.text || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/[ \t　]+/g, " ").trim()).filter(Boolean).join("\n");
    return { text: text.slice(0, 4000), engine: "tesseract" };
  }

  /* ---------------- 傳到聊天（走餘溫原本的圖片訊息＋文字辨識流程） ---------------- */
  async function api(path, init) {
    const r = await window.fetch(path, init);
    const t = await r.text();
    let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
    if (!r.ok) throw err("api", (d && d.error) || "HTTP " + r.status);
    return d;
  }
  async function upload(blob) {
    const fd = new FormData();
    fd.append("file", blob, "screen.jpg");
    const d = await api("/api/upload", { method: "POST", body: fd });
    if (!d || !d.url) throw err("upload", "畫面沒有傳上去");
    return d.url;
  }
  function appName(app) { return app && (app.label || app.id) ? String(app.label || app.id).slice(0, 40) : ""; }
  async function send(o) {
    const conv = String(o.conversationId || "");
    if (!conv) throw err("conv", "這段聊天還沒有接上");
    const shot = o.shot, at = appName(shot.app);
    const withImage = o.withImage !== false;
    const caption = String(o.caption || "").trim().slice(0, 300);
    const text = String(o.text != null ? o.text : shot.text || "").trim().slice(0, 4000);
    const head = o.glance
      ? `（我沒說話，只是讓你看一眼我現在的畫面${at ? "：在用「" + at + "」" : ""}。像陪在旁邊那樣輕輕說一兩句就好，不要追問我在做什麼。）`
      : `（給你看我現在的${shot.picked ? "截圖" : "手機畫面"}${at ? "：在用「" + at + "」" : ""}）`;
    let body;
    if (withImage) {
      const image = await upload(shot.blob);
      body = { image, text: head + (caption ? "\n" + caption : "") };
      if (text) body.ocr = text;
    } else {
      if (!text) throw err("empty", "畫面上沒有讀到字；要傳就連畫面一起傳");
      body = { text: head + "\n畫面上的字：\n「" + text + "」" + (caption ? "\n" + caption : "") };
    }
    const msg = await api("/api/conversations/" + encodeURIComponent(conv) + "/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if ((o.removeAfter !== false) && msg && msg.id) removeAfterReply(conv, msg.id);
    return msg;
  }
  /** TA 回完（或三分鐘後）把那一則畫面從聊天拿掉；之後的對話不會再帶著它 */
  function removeAfterReply(conv, id) {
    let done = false, off = () => {};
    const del = () => {
      if (done) return; done = true; off();
      api("/api/messages/" + encodeURIComponent(id), { method: "DELETE" }).catch(() => {});
    };
    const tm = setTimeout(del, 180000);
    try {
      if (window.WarmthOS && typeof window.WarmthOS.subscribe === "function") {
        off = window.WarmthOS.subscribe((ev) => {
          const m = ev && ev.type === "message" && ev.message;
          if (m && m.conversationId === conv && m.sender !== "user") { clearTimeout(tm); setTimeout(del, 6000); }
        });
      }
    } catch { /* 只靠時間到 */ }
  }

  /* ---------------- 陪我做事：TA 隔一段時間看一眼（預設關） ---------------- */
  let gT = 0, gHour = [];
  function scheduleGlance() {
    clearTimeout(gT);
    const g = C.glance;
    if (!g.on || S.mode !== "live" || !g.conversationId) return;
    const ms = g.minutes * 60000 * (0.85 + Math.random() * 0.3);
    gT = setTimeout(glanceTick, ms);
  }
  async function glanceTick() {
    let shot = null;
    try {
      const g = C.glance;
      if (!g.on || S.mode !== "live") return;
      // App 開在前面＝你正在餘溫裡，TA 不用偷看（看到的只會是餘溫自己）
      if (S.source === "native" && document.visibilityState === "visible") return;
      const now = Date.now();
      gHour = gHour.filter((t) => now - t < 3600000);
      if (gHour.length >= GLANCE_PER_HOUR) return;
      shot = await snapshot({ when: "latest" });
      if (!shot || shot.excluded || shot.blank) { emit("glance", { skipped: shot && shot.excluded ? "excluded" : "blank" }); return; }
      if (!shot.text && !g.withImage) { emit("glance", { skipped: "no-text" }); return; }
      gHour.push(now);
      await send({ conversationId: g.conversationId, shot, withImage: g.withImage, glance: true, removeAfter: true });
      emit("glance", { sent: true, at: now, app: shot.app || null });
    } catch (e) {
      emit("error", { where: "glance", message: String(e && e.message || e) });
    } finally {
      release(shot);
      scheduleGlance();
    }
  }
  const glance = Object.freeze({
    get: () => Object.assign({}, C.glance),
    set(p) {
      if (!p || typeof p !== "object") return Object.assign({}, C.glance);
      const g = Object.assign({}, C.glance);
      if ("on" in p) g.on = p.on === true;
      if ("minutes" in p && GLANCE_MINUTES.includes(Number(p.minutes))) g.minutes = Number(p.minutes);
      if ("withImage" in p) g.withImage = p.withImage === true;
      for (const k of ["conversationId", "characterId", "name"]) if (k in p) g[k] = String(p[k] || "").slice(0, 80);
      save({ glance: g });
      scheduleGlance();
      pill();
      return Object.assign({}, g);
    },
  });

  /* ---------------- 介面：「TA 正在看」指示 ---------------- */
  const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const SCREEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.6"/><path d="M10.2 18.6h3.6M9 9.6s1.2-2 3-2 3 2 3 2-1.2 2-3 2-3-2-3-2z"/></svg>';
  let pillEl = null;
  function pill() {
    const show = S.mode !== "idle";
    if (!show) { if (pillEl) { pillEl.classList.remove("on"); const el = pillEl; setTimeout(() => { if (!el.classList.contains("on")) el.hidden = true; }, 260); } return; }
    if (!pillEl) {
      pillEl = document.createElement("div");
      pillEl.className = "yw-scr-pill";
      pillEl.setAttribute("role", "status");
      pillEl.innerHTML = '<button type="button" class="yw-scr-pill-main" data-a="panel"><span class="yw-scr-dot" aria-hidden="true"></span>' + EYE + '<span class="yw-scr-pill-t"></span></button><button type="button" class="yw-scr-pill-stop" data-a="stop">停止</button>';
      pillEl.addEventListener("click", (e) => {
        const b = e.target.closest("[data-a]"); if (!b) return;
        if (pillEl.__dragged) { pillEl.__dragged = false; return; }
        if (b.dataset.a === "stop") stop("user");
        else openSettings();
      });
      dragPill(pillEl);
      document.body.appendChild(pillEl);
      placePill();
    }
    pillEl.hidden = false;
    const t = pillEl.querySelector(".yw-scr-pill-t");
    t.textContent = S.mode === "starting" ? (platform() === "ios" ? "等你按「開始廣播」" : "等你同意…") : "TA 正在看" + (C.glance.on && C.glance.conversationId ? "・每 " + C.glance.minutes + " 分鐘看一眼" : "");
    pillEl.querySelector(".yw-scr-pill-main").setAttribute("aria-label", t.textContent + "，點一下看設定");
    pillEl.querySelector(".yw-scr-pill-stop").setAttribute("aria-label", "停止讓 TA 看你的畫面");
    requestAnimationFrame(() => pillEl && pillEl.classList.add("on"));
  }

  // 指示可以拖到不擋路的地方（只記在這台裝置）；拖不走、藏不掉，停止鍵永遠跟著
  const PILL_POS = "yw.screen.pill";
  function placePill() {
    if (!pillEl) return;
    let pos = null;
    try { pos = JSON.parse(localStorage.getItem(PILL_POS) || "null"); } catch { pos = null; }
    if (!pos || typeof pos.x !== "number" || typeof pos.y !== "number") { pillEl.style.left = pillEl.style.top = ""; pillEl.classList.remove("moved"); return; }
    const w = pillEl.offsetWidth || 170, h = pillEl.offsetHeight || 32;
    pillEl.classList.add("moved");
    pillEl.style.left = Math.round(Math.max(4, Math.min(innerWidth - w - 4, pos.x * innerWidth))) + "px";
    pillEl.style.top = Math.round(Math.max(4, Math.min(innerHeight - h - 4, pos.y * innerHeight))) + "px";
  }
  function dragPill(el) {
    let st = null;
    const move = (e) => {
      if (!st || e.pointerId !== st.id) return;
      if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) < 8) return;
      st.moved = true;
      el.classList.add("moved");
      el.style.left = Math.round(Math.max(4, Math.min(innerWidth - el.offsetWidth - 4, e.clientX - st.dx))) + "px";
      el.style.top = Math.round(Math.max(4, Math.min(innerHeight - el.offsetHeight - 4, e.clientY - st.dy))) + "px";
      if (e.cancelable) e.preventDefault();
    };
    const end = (e) => {
      if (!st || e.pointerId !== st.id) return;
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", end, true);
      removeEventListener("pointercancel", end, true);
      if (st.moved) {
        el.__dragged = true;   // 拖完那一下的 click 不算（不會誤開設定或誤按停止）
        setTimeout(() => { el.__dragged = false; }, 400);
        try { localStorage.setItem(PILL_POS, JSON.stringify({ x: el.offsetLeft / innerWidth, y: el.offsetTop / innerHeight })); } catch { /* 只在這次有效 */ }
      }
      st = null;
    };
    el.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      const r = el.getBoundingClientRect();
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", end, true);
      addEventListener("pointercancel", end, true);
    });
    addEventListener("resize", placePill);
  }

  /* ---------------- 介面：面板（同意、給 TA 看、設定） ---------------- */
  let sheet = null;
  function openSheet(label, render) {
    closeSheet(true);
    const el = document.createElement("div");
    el.className = "yw-scr-sheet";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", label);
    el.innerHTML = '<div class="yw-scr-scrim" data-x="close"></div><div class="yw-scr-panel" role="document"><div class="yw-scr-grab" aria-hidden="true"></div><div class="yw-scr-body"></div></div>';
    document.body.appendChild(el);
    sheet = el;
    const body = el.querySelector(".yw-scr-body");
    el.__refresh = () => { if (sheet === el) { render(body, el); } };
    el.__refresh();
    el.addEventListener("click", (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); });
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
    setTimeout(() => { const f = el.querySelector("[data-focus]") || el.querySelector(".yw-scr-body button"); if (f) try { f.focus({ preventScroll: true }); } catch { /* 略過 */ } }, 80);
    return el;
  }
  function closeSheet(now) {
    const el = sheet; if (!el) return;
    sheet = null;
    if (el.__close) try { el.__close(); } catch { /* 略過 */ }
    if (now) { el.remove(); return; }
    el.classList.remove("in"); el.classList.add("out");
    setTimeout(() => el.remove(), reduce() ? 10 : 280);
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet) closeSheet(); });

  /** 第一次使用：講清楚再開始 */
  function ensureConsent() {
    if (C.consent >= CONSENT_V) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      let answered = false;
      const pf = platform(), nat = !!native();
      const el = openSheet("讓 TA 看你的畫面", (b) => {
        b.innerHTML =
          '<h3>讓 TA 看你的畫面</h3>' +
          '<ul class="yw-scr-list">' +
          '<li><b>TA 看到什麼</b>' + (nat ? (pf === "android"
            ? "你按下開始之後的手機畫面（系統會問你要分享整個螢幕或單一 App）。開了「讀文字」的話，還有畫面上的字和你正在用的 App 名稱。"
            : "你按「開始廣播」之後的螢幕畫面。iPhone／iPad 不能讀別的 App 裡的文字，TA 拿到的是畫面，再由這台裝置辨識上面的字。")
            : "網頁沒辦法自己看螢幕：請先截圖，再選那張截圖給 TA（電腦版瀏覽器可以分享一個視窗）。") + "</li>" +
          "<li><b>送到哪裡</b>只送到你在「AI 與語音」設定的那個模型。文字辨識在這台裝置上做，不經過餘溫的伺服器。</li>" +
          "<li><b>不保存</b>沒按傳送的畫面只在記憶體裡，停止就丟，不存相簿、不上雲。按了傳送的那一張，跟你傳的照片一樣留在這台裝置的餘溫資料裡；預設 TA 回完就從聊天拿掉。</li>" +
          "<li><b>看得見、停得掉</b>看的時候畫面上一直有「TA 正在看」，按「停止」就結束" + (pf === "android" ? "；通知列與狀態列也能停" : pf === "ios" ? "；狀態列的錄影標示、控制中心也能停" : "") + "。</li>" +
          "<li><b>不看的 App</b>銀行、支付、密碼管理、驗證器預設排除" + (pf === "android" ? "（要開「讀文字」才認得出你在哪個 App；沒開的話，請在系統視窗選「單一 App」）" : "") + "；看起來像驗證碼、卡號的數字會自動遮住。</li>" +
          "</ul>" +
          '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-c="no">先不要</button><button type="button" class="yw-scr-b1" data-c="yes" data-focus>我了解，開始</button></div>';
      });
      el.__close = () => { if (!answered) { answered = true; reject(err("declined", "你還沒有同意")); } };
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-c]"); if (!b) return;
        answered = true;
        if (b.dataset.c === "yes") { save({ consent: CONSENT_V }); closeSheet(); resolve(true); }
        else { closeSheet(); reject(err("declined", "你還沒有同意")); }
      });
    });
  }

  /** 聊天「給 TA 看畫面」 */
  async function openShare(ctx) {
    ctx = Object.assign({ name: "TA" }, ctx || {});
    const nm = String(ctx.name || "TA").slice(0, 20);
    try { await ensureConsent(); } catch { return null; }   // 第一次先講清楚；不同意就什麼都不開
    const caps = await can();
    let shot = null, busy = "", note = "", sendImage = C.sendImage, removeAfter = C.removeAfter, editText = null;
    const setShot = (s) => { release(shot); shot = s; editText = null; };
    const el = openSheet("給 " + nm + " 看你的畫面", (b) => {
      const live = S.mode === "live", starting = S.mode === "starting";
      let h = "<h3>給 " + esc(nm) + " 看你的畫面</h3>";
      if (shot && shot.excluded) {
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>這個畫面不給看</b><small>「" + esc(appName(shot.app) || "這個 App") + "」在排除名單裡，畫面已經丟掉了。</small></div>";
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-s="stop">停止</button><button type="button" class="yw-scr-b1" data-s="again" data-focus>' + (live ? "重新取一張" : "換一張") + "</button></div>";
      } else if (shot) {
        h += '<div class="yw-scr-pv"><img alt="要給 TA 看的畫面" src="' + esc(shot.url) + '"></div>';
        if (shot.app) h += '<p class="yw-scr-meta">正在用：' + esc(appName(shot.app)) + "</p>";
        const txt = editText != null ? editText : shot.text;
        h += '<details class="yw-scr-txt"' + (txt ? "" : " open") + "><summary>" + (txt ? "畫面上的字（" + txt.length + " 字，可以改或刪）" : busy === "ocr" ? "正在這台裝置上辨識畫面上的字…（第一次要下載辨識資料，會久一點）" : shot.ocrError ? "沒辦法辨識畫面上的字：" + esc(shot.ocrError) : "畫面上沒有讀到字") + '</summary><textarea rows="5" maxlength="4000" data-t="text" placeholder="畫面上沒有讀到字">' + esc(txt) + "</textarea></details>";
        h += '<label class="yw-scr-field"><span class="sr">想說的話</span><input data-t="cap" maxlength="300" autocomplete="off" placeholder="想說的話（可以不填，例如：你覺得這件好看嗎）"></label>';
        h += '<label class="yw-scr-sw"><input type="checkbox" data-t="img"' + (sendImage ? " checked" : "") + "><span>連畫面一起傳（關掉就只傳上面的字）</span></label>";
        h += '<label class="yw-scr-sw"><input type="checkbox" data-t="rm"' + (removeAfter ? " checked" : "") + "><span>" + esc(nm) + " 回完就從聊天拿掉這一則</span></label>";
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-s="again">' + (live ? "重新取一張" : "換一張") + '</button><button type="button" class="yw-scr-b1" data-s="send" data-focus' + (busy ? " disabled" : "") + ">" + (busy === "send" ? "傳送中…" : "傳給 " + esc(nm)) + "</button></div>";
      } else if (live) {
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>" + esc(nm) + " 正在看</b><small>" + (caps.native
          ? "現在切到你想給 " + esc(nm) + " 看的 App，看完回到餘溫，這裡會拿你回來之前的那一幕。"
          : "你分享的視窗在另一邊；按下面的「取一張畫面」。") + "</small></div>";
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-s="stop">停止</button><button type="button" class="yw-scr-b1" data-s="grab" data-focus>' + (caps.native ? "用我剛剛的畫面" : "取一張畫面") + "</button></div>";
      } else if (starting) {
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>" + (platform() === "ios" ? "在系統選單選「餘溫」，按「開始廣播」" : "等你在系統視窗按同意") + "</b><small>沒看到選單？按「停止」再試一次。</small></div>";
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-s="stop">停止</button></div>';
      } else {
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>" + (caps.live ? "讓 " + esc(nm) + " 看你的畫面" : "選一張截圖給 " + esc(nm)) + "</b><small>" + (caps.native
          ? (platform() === "ios" ? "按開始後會出現系統的廣播選單；" : "按開始後系統會問你要分享整個螢幕或單一 App；") + "畫面上會一直有「TA 正在看」。"
          : caps.display ? "選一個視窗或分頁分享，或選一張截圖。" : "網頁不能自己看螢幕：先截圖（同時按側邊鍵和音量鍵），再從這裡選那張截圖。") + "</small></div>";
        h += '<div class="yw-scr-row">' + (caps.live ? '<button type="button" class="yw-scr-b2" data-s="pick">選截圖</button><button type="button" class="yw-scr-b1" data-s="start" data-focus>開始讓 ' + esc(nm) + " 看</button>" : '<button type="button" class="yw-scr-b1" data-s="pick" data-focus>選一張截圖</button>') + "</div>";
      }
      h += '<p class="yw-scr-note" aria-live="polite">' + esc(note) + "</p>";
      h += '<p class="yw-scr-foot">只送到你在「AI 與語音」設定的模型・沒按傳送的畫面不會留下<button type="button" class="yw-scr-link" data-s="settings">設定與陪我做事</button></p>';
      b.innerHTML = h;
      const cap = b.querySelector('[data-t="cap"]'); if (cap && ctx.__cap) cap.value = ctx.__cap;
    });
    el.__close = () => { release(shot); shot = null; offState(); };
    const offState = on("state", () => { if (S.mode === "idle" && shot && !shot.picked) setShot(null); });
    const refresh = () => el.__refresh && el.__refresh();
    const ocr = async () => {
      if (!shot || shot.text || shot.excluded) return;
      busy = "ocr"; refresh();
      const s = shot;
      const t = await recognize(s.blob).catch((e) => ({ text: "", error: String((e && e.message) || e || "辨識沒有成功") }));
      if (shot === s) { s.text = redact(t.text); s.ocrError = t.error || ""; busy = ""; refresh(); }
    };
    el.addEventListener("input", (e) => {
      const t = e.target.dataset && e.target.dataset.t;
      if (t === "text") editText = e.target.value;
      else if (t === "cap") ctx.__cap = e.target.value;
    });
    el.addEventListener("change", (e) => {
      const t = e.target.dataset && e.target.dataset.t;
      if (t === "img") { sendImage = !!e.target.checked; save({ sendImage }); }
      else if (t === "rm") { removeAfter = !!e.target.checked; save({ removeAfter }); }
    });
    el.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-s]"); if (!b || b.disabled) return;
      const s = b.dataset.s;
      note = "";
      try {
        if (s === "start") { await start(); }
        else if (s === "stop") { await stop("user"); setShot(null); }
        else if (s === "pick") { const p = await pickImage(); setShot(p); refresh(); await ocr(); return; }
        else if (s === "grab" || (s === "again" && S.mode === "live")) {
          busy = "grab"; refresh();
          const p = await snapshot({ when: caps.native ? "beforeApp" : "latest", ocr: false });
          busy = ""; setShot(p); refresh(); await ocr(); return;
        } else if (s === "again") { setShot(null); }
        else if (s === "settings") { openSettings(ctx); return; }
        else if (s === "send" && shot && !shot.excluded) {
          busy = "send"; refresh();
          await send({ conversationId: ctx.conversationId, shot, caption: ctx.__cap || "", text: editText != null ? editText : shot.text, withImage: sendImage, removeAfter });
          closeSheet();
          if (typeof ctx.onSent === "function") try { ctx.onSent(); } catch { /* 略過 */ }
          return;
        }
      } catch (ex) {
        if (!(ex && ex.code === "cancel")) note = String((ex && ex.message) || ex || "沒有成功");
      }
      busy = ""; refresh();
    });
    // App 版：從別的 App 回來時，如果正在看又還沒有畫面，自動拿「回來之前」的那一幕
    const onVis = () => {
      if (document.visibilityState !== "visible" || sheet !== el || shot || S.mode !== "live" || !caps.native) return;
      setTimeout(() => { if (sheet === el && !shot) el.querySelector('[data-s="grab"]')?.click(); }, 450);
    };
    document.addEventListener("visibilitychange", onVis);
    const prevClose = el.__close;
    el.__close = () => { document.removeEventListener("visibilitychange", onVis); prevClose(); };
    return el;
  }

  /** 設定：排除名單、讀文字（Android）、陪我做事 */
  async function openSettings(ctx) {
    ctx = ctx || {};
    const caps = await can();
    let note = "";
    const el = openSheet("螢幕感知設定", (b) => {
      const g = C.glance, pf = platform();
      const who = ctx.conversationId ? String(ctx.name || "TA") : g.name || "";
      let h = "<h3>螢幕感知</h3>";
      h += '<div class="yw-scr-state"><span class="yw-scr-dot' + (S.mode === "live" ? " live" : "") + '" aria-hidden="true"></span>' + (S.mode === "live" ? "TA 正在看" + (S.since ? "（" + new Date(S.since).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" }) + " 開始）" : "") : S.mode === "starting" ? "正在開始…" : "沒有在看") +
        (S.mode !== "idle" ? '<button type="button" class="yw-scr-b2 sm" data-g="stop">停止</button>' : "") + "</div>";
      h += "<h4>陪我做事：TA 隔一段時間看一眼</h4>";
      h += '<div class="yw-scr-seg" role="radiogroup" aria-label="多久看一眼"><button type="button" role="radio" data-g="min" data-v="0" aria-checked="' + !g.on + '">關</button>' +
        GLANCE_MINUTES.map((m) => '<button type="button" role="radio" data-g="min" data-v="' + m + '" aria-checked="' + (g.on && g.minutes === m) + '">' + m + " 分</button>").join("") + "</div>";
      h += '<p class="yw-scr-hint">' + (who ? "看的人：" + esc(who) + "。" : "要從聊天室打開這裡，才知道是哪位 TA 看。") +
        (caps.live ? (pf === "ios" ? "iPhone／iPad 上，餘溫在背景時不能跑，TA 要等你回到餘溫才看得到。" : "你在餘溫裡的時候 TA 不看；切到別的 App 才會看。") : "網頁版要先在電腦瀏覽器分享一個視窗才有用。") +
        "每一眼 TA 回完就從聊天拿掉；一小時最多 " + GLANCE_PER_HOUR + " 次。</p>";
      h += '<label class="yw-scr-sw"><input type="checkbox" data-g="gimg"' + (g.withImage ? " checked" : "") + "><span>連畫面一起傳（預設只傳辨識出的字）</span></label>";
      if (pf === "android" && caps.native) {
        const a = caps.accessibility || {};
        h += "<h4>讀畫面上的文字（Android 無障礙）</h4>";
        h += '<label class="yw-scr-sw"><input type="checkbox" data-g="text"' + (C.readText ? " checked" : "") + "><span>讓 TA 讀到畫面上的字和你正在用的 App</span></label>";
        h += '<p class="yw-scr-hint">系統設定：' + (a.enabled ? "已開啟" : "還沒開啟") + "。只有你在這裡打開、而且正在讓 TA 看的時候才會讀；密碼欄位一律跳過，不會替你點任何東西。" +
          "自己裝的 APK 第一次要先到「應用程式資訊 → 右上 ⋮ → 允許受限制的設定」。</p>";
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-g="appinfo">應用程式資訊</button><button type="button" class="yw-scr-b2" data-g="a11y">無障礙設定</button></div>';
      }
      h += "<h4>不看的 App（關鍵字）</h4>";
      h += '<div class="yw-scr-chips">' + C.exclude.map((k, i) => '<span class="yw-scr-chip">' + esc(k) + '<button type="button" data-g="del" data-i="' + i + '" aria-label="移除 ' + esc(k) + '">×</button></span>').join("") + "</div>";
      h += '<div class="yw-scr-row"><label class="yw-scr-field grow"><span class="sr">新增排除關鍵字</span><input data-g="kw" maxlength="40" placeholder="例如：國泰、LINE Pay、com.example"></label><button type="button" class="yw-scr-b2 sm" data-g="add">加入</button></div>';
      h += '<p class="yw-scr-hint">比對 App 名稱和套件名稱。' + (pf === "android" ? "要開上面的「讀文字」才知道你在哪個 App；沒開的話，開始時請在系統視窗選「單一 App」。" : pf === "ios" ? "iPhone／iPad 不會告訴 App 你在用哪個 App，所以這份名單在 iOS 上沒辦法自動擋；看銀行或密碼時請先停止廣播。" : "網頁版是你自己選的截圖或視窗。") + '<button type="button" class="yw-scr-link" data-g="reset">恢復預設</button></p>';
      h += '<p class="yw-scr-note" aria-live="polite">' + esc(note) + "</p>";
      h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b1" data-x="close" data-focus>好了</button></div>';
      b.innerHTML = h;
    });
    el.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-g]"); if (!b) return;
      const g = b.dataset.g, n = native();
      note = "";
      try {
        if (g === "stop") await stop("user");
        else if (g === "min") {
          const m = Number(b.dataset.v);
          if (!m) glance.set({ on: false });
          else if (!ctx.conversationId && !C.glance.conversationId) note = "請從聊天室的「給 TA 看畫面 → 設定與陪我做事」打開，才知道是哪位 TA 看。";
          else glance.set(Object.assign({ on: true, minutes: m }, ctx.conversationId ? { conversationId: ctx.conversationId, characterId: ctx.characterId || "", name: ctx.name || "TA" } : {}));
        } else if (g === "del") { const ex = C.exclude.slice(); ex.splice(Number(b.dataset.i), 1); save({ exclude: ex }); }
        else if (g === "add") {
          const inp = el.querySelector('[data-g="kw"]'); const v = String(inp && inp.value || "").trim();
          if (v && !C.exclude.includes(v)) save({ exclude: C.exclude.concat([v]).slice(0, 60) });
        } else if (g === "reset") save({ exclude: DEFAULT_EXCLUDE.slice() });
        else if (g === "a11y" && n) await n.openAccessibilitySettings();
        else if (g === "appinfo" && n) await n.openAppSettings();
      } catch (ex) { note = String((ex && ex.message) || ex); }
      el.__refresh();
    });
    el.addEventListener("change", (e) => {
      const g = e.target.dataset && e.target.dataset.g;
      if (g === "gimg") glance.set({ withImage: !!e.target.checked });
      else if (g === "text") save({ readText: !!e.target.checked });
    });
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset && e.target.dataset.g === "kw") { e.preventDefault(); el.querySelector('[data-g="add"]')?.click(); } });
    return el;
  }

  /* ---------------- 原生事件 ---------------- */
  (function bindNative() {
    const n = native();
    if (!n) return;
    try {
      n.addListener("state", (d) => {
        if (d && d.capturing) setMode("live", "native");
        else if (S.source === "native" || S.mode === "starting") { setMode("idle"); if (d && d.reason) emit("stopped", { reason: d.reason }); }
      });
    } catch { /* 舊版外掛沒有事件，改用 status 輪詢 */ }
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncNative(); });
    syncNative();
    save();   // 把讀字開關與排除名單交給 Android 端
  })();

  window.YWScreen = Object.freeze({
    version: 1,
    get status() { return status(); },
    can, start, stop, snapshot, pickImage, recognize, release, on, send,
    openShare, openSettings, glance,
    /** Android 返回鍵：有面板就先關面板 */
    handleBack() { if (sheet) { closeSheet(); return true; } return false; },
  });
})();
