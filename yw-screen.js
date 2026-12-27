/* 餘溫：螢幕感知（window.YWScreen）——讓 TA 看得到你在手機上做什麼
   ──────────────────────────────────────────────────────────────
   由 yw-native-runtime.js 的 YWNative.screen() 按需載入（網站要用時才載；App 一開就載，好恢復「TA 正在看」）。

   能做到什麼（照實）：
     Android App：MediaProjection 擷取整個螢幕或你選的單一 App（每次開始系統都會問你）。
                  選用的無障礙服務：認出你在哪個 App（排除名單靠它）＋開了「讀文字」才讀畫面文字。
     iPhone／iPad App：ReplayKit 螢幕廣播（你從系統選單按「開始廣播」），在裝置上用 Vision 辨識畫面上的字。
                       iOS 不能讀別的 App 的介面或文字，也不會告訴 App 你在用哪個 App——TA 拿到的是畫面，再辨識上面的字。
     網頁版：網頁不能自己看螢幕。手機／平板請先截圖再選那張截圖；電腦的 Chrome／Edge 可以分享一個視窗或分頁。

   隱私規則（寫死在這裡，不是設定）：
     - 第一次使用先講清楚（依平台說實話）、按「我了解」才開始；之後每次開始，Android／iOS 系統還會再問一次。
     - 看的時候畫面上一直有「TA 正在看」與停止鍵（外殼最上層，任何畫面都看得到）；Android 要先允許通知，通知列才有停止鍵。
     - 沒按傳送的畫面：Android 與網頁只在記憶體裡；iOS 的廣播擴充是另一個程式，畫面暫存在 App Group（最多 3 張、不備份、停止就刪）。
       文字辨識在這台裝置上做（Vision／Tesseract／無障礙文字），不經過餘溫的伺服器。App 版的 Tesseract 打包在 App 裡，不從網路載。
     - 傳出去一律走「圖片訊息」：畫面上的字放在圖片的辨識文字欄（不是你說的話），不會被當成你親口說的話去觸發危機、提醒、情緒。
       只送到你在「AI 與語音」設定的模型；預設 TA 回完就從聊天拿掉（待辦存在本機，重新整理也會補做；TA 一小時都沒回也會拿掉）。
     - 排除名單（銀行、支付、密碼管理、驗證器…）：Android 認得出 App 時一律不看；iOS／網頁認不出來，照實告訴你。
     - 看起來像卡號、驗證碼的數字：辨識出的文字裡換成＊；畫面上認得出位置的先塗黑；認不出位置就要你看過預覽再傳，陪我做事直接跳過那一眼。
     - 戀愛／親密內容的 18+ 門檻與記憶規則照舊（由後端原本的規則處理，這裡不放寬任何東西）。

   API：
     YWScreen.status                         → { platform, native, mode: 'idle'|'starting'|'live', source, since, glance }
     YWScreen.can()                          → Promise<{ native, live, display, file, text, vision }>
     YWScreen.start() / stop(reason)         開始／停止持續擷取（App 或電腦瀏覽器）
     YWScreen.snapshot({ when: 'beforeApp'|'latest' })  → Promise<畫面>（{ blob, url, width, height, at, text, textSource, app, masked, risk }）
     YWScreen.pickImage()                    網頁退路：選一張截圖 → Promise<畫面>
     YWScreen.recognize(blob)                只在這台裝置上辨識文字 → Promise<{ text, engine, lines }>
     YWScreen.release(畫面)                   用完釋放記憶體
     YWScreen.send({ conversationId, characterId, shot, caption, text, removeAfter, glance, confirmRisk, replyAs })  傳給 TA（圖片訊息）
       replyAs：'text'（TA 打字回）｜'voice'（TA 用說的：回覆變成語音訊息，而且在這裡直接用 TA 的聲音說出來——你在別的 App 也聽得到）；
       沒給就用上次在面板選的（陪我做事的那一眼也照這個）
     YWScreen.on('state'|'glance'|'error'|'stopped', fn) → 取消函式；另外會發 window 事件 'yw:screen'
     YWScreen.openShare({ characterId, conversationId, name, mode, lang })   聊天「給 TA 看畫面」的面板
       （mode：預先選好想請 TA 做什麼——翻譯、解釋、下一步、整理、錯誤、解題、比較、字幕；她在面板上可以改。都是同一張畫面、同一套辨識與塗黑）
       （別的 App 分享進來、捷徑截圖送進來的圖也走這裡：加 shot: { blob | image: dataURL }、caption、head、onClose({ sent })，
        一樣先在裝置上辨識、塗黑、給她看預覽，她按傳送才送）
     「這台手機」的「全部暫停」（window.YWDevice.privacy.paused）開著時：不能開始、面板只說怎麼恢復（暫停那一刻正在看的也會停）。
     YWScreen.openSettings(ctx)              排除名單、讀文字（Android）、陪我做事（隔一段時間看一眼，預設關）
     YWScreen.glance.get() / set({ on, minutes, conversationId, characterId, name })
   本機設定 localStorage「yw.screen.v1」（只有開關與排除名單，沒有畫面）、「yw.screen.pending」（還沒從聊天拿掉的那幾則的 id）。 */
(() => {
  "use strict";
  if (window.YWScreen) return;

  const LS = "yw.screen.v1";
  const PENDING = "yw.screen.pending";
  const CONSENT_V = 2;   // 說明改了就加一，讓已經同意過的人再看一次
  // 網頁版：jsDelivr 上的 tesseract.js（加 SRI，被竄改就不執行）；App 版用打包在 App 裡的 vendor/tesseract/（native/scripts/copy-web.mjs 放進去）
  const TESS_CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
  const TESS_SRI = "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F";
  const SELF = (() => {
    try { const s = document.currentScript && document.currentScript.src; if (s) return s.slice(0, s.lastIndexOf("/") + 1); } catch { /* 略過 */ }
    try { return new URL("./", location.href).href; } catch { return "./"; }
  })();
  // 跟 Android 端 ScreenSenseHub.DEFAULT_EXCLUDE 一樣（比對 App 名稱與套件名稱的子字串，不分大小寫）
  const DEFAULT_EXCLUDE = [
    "bank", "銀行", "pay", "支付", "錢包", "wallet", "password", "密碼", "1password", "bitwarden", "lastpass", "keepass", "dashlane",
    "samsungpass", "samsung pass", "proton pass", "keychain", "authenticator", "驗證器", "otp", "證券", "broker", "crypto", "binance",
    "郵局", "chunghwa post", "國泰", "cathay", "富邦", "fubon", "台新", "richart", "永豐", "sinopac", "dawho", "玉山", "esun",
    "中信", "ctbc", "兆豐", "華南", "合庫", "彰銀", "元大", "yuanta", "凱基", "街口", "jko", "悠遊付", "健保", "nhi",
  ];
  const GLANCE_MINUTES = [2, 5, 10, 15, 30];
  const GLANCE_PER_HOUR = 12;
  const REMOVE_FALLBACK_MS = 60 * 60000;   // TA 一直沒回（例如在忙、晚點才回）：最多留一小時就拿掉

  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const native = () => { try { return window.YWNative?.native ? window.YWNative.plugin("WarmthScreen") : null; } catch { return null; } };
  const platform = () => { try { return window.YWNative?.platform || "web"; } catch { return "web"; } };
  const iosNative = () => !!native() && platform() === "ios";
  const err = (code, message) => Object.assign(new Error(message), { code });
  // 「這台手機」的全部暫停：螢幕感知也聽它（沒有 YWDevice 的環境就當作沒暫停）
  const paused = () => { try { const P = window.YWDevice && window.YWDevice.privacy; return !!(P && P.paused); } catch { return false; } };
  const PAUSED = "現在「全部暫停」中：到「我的 → 帳號與安全 → 這台手機」把它關掉，才能讓 TA 看畫面。";
  const reduce = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  /** 只用來挑說明文字（截圖怎麼按） */
  function device() {
    const ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "android";
    if (/iPad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ipad";
    if (/iPhone|iPod/i.test(ua)) return "iphone";
    return "desktop";
  }

  /* ---------------- 設定 ---------------- */
  function load() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(LS) || "null"); } catch { o = null; }
    o = o && typeof o === "object" ? o : {};
    const g = o.glance && typeof o.glance === "object" ? o.glance : {};
    return {
      consent: Number(o.consent) || 0,
      exclude: Array.isArray(o.exclude) ? o.exclude.map((x) => String(x).trim()).filter(Boolean).slice(0, 80) : DEFAULT_EXCLUDE.slice(),
      readText: o.readText === true,
      removeAfter: o.removeAfter !== false,
      replyAs: o.replyAs === "voice" ? "voice" : "text",   // TA 怎麼回你：打字（預設）／說話（TA 用自己的聲音說出來，聊天裡是語音訊息）
      glance: {
        on: g.on === true,
        minutes: GLANCE_MINUTES.includes(Number(g.minutes)) ? Number(g.minutes) : 5,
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
    if (mode === "live" && was !== "live") { S.since = Date.now(); gLast = 0; }
    if (mode === "idle") S.since = 0;
    if (mode !== "starting") hidePicker();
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
      out.display = !!(md && typeof md.getDisplayMedia === "function") && device() === "desktop";
      out.live = out.display;
    }
    return out;
  }

  /* ---------------- 開始／停止 ---------------- */
  let disp = null;   // 電腦瀏覽器的 getDisplayMedia
  async function start() {
    if (paused()) throw err("paused", PAUSED);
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
        else {
          setMode("idle");
          const why = String((r && r.reason) || "");
          if (why === "notifications") throw err("notifications", "要先允許餘溫的通知：離開餘溫之後，通知列上的「停止」是你隨時叫 TA 別看的地方。請到「應用程式資訊 → 通知」打開，再按一次開始。");
          if (why === "denied" || !why) throw err("declined", "這次沒有開始：系統視窗沒有按同意");
          throw err("failed", "螢幕感知沒有開始（" + why + "），請再試一次");
        }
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
    hidePicker();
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

  /* iOS：程式替你按系統廣播鈕的做法哪天失效時的退路——在面板上放一顆真的系統廣播鈕（原生元件疊在網頁那一格上） */
  let pickerOn = false;
  function hidePicker() {
    if (!pickerOn) return;
    pickerOn = false;
    const n = native();
    if (n && typeof n.hidePicker === "function") n.hidePicker().catch(() => {});
  }
  function syncPicker() {
    const n = native();
    const slot = sheet && sheet.querySelector("[data-picker]");
    if (!n || !iosNative() || !slot || S.mode !== "starting" || typeof n.showPicker !== "function") { hidePicker(); return; }
    const r = slot.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) { hidePicker(); return; }
    pickerOn = true;
    n.showPicker({ x: r.left, y: r.top, w: r.width, h: r.height }).catch(() => { pickerOn = false; });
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
  function decode(blob) {
    if (window.createImageBitmap) return createImageBitmap(blob).catch(() => decodeImg(blob));
    return decodeImg(blob);
  }
  function decodeImg(blob) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(blob), im = new Image();
      im.onload = () => { URL.revokeObjectURL(u); res(im); };
      im.onerror = () => { URL.revokeObjectURL(u); rej(err("type", "這張圖讀不出來")); };
      im.src = u;
    });
  }
  const dims = (im) => ({ w: im.naturalWidth || im.width || 0, h: im.naturalHeight || im.height || 0 });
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

  /* ---------------- 卡號、驗證碼：文字換成＊、畫面上塗黑 ---------------- */
  const OTP_CTX = /(驗證|認證|OTP|passcode|code|碼|PIN|CVV|CVC)/i;
  const digitsOf = (s) => String(s || "").replace(/\D/g, "");
  const hasCard = (s) => (String(s || "").match(/(?:\d[ -]?){13,19}/g) || []).some((m) => digitsOf(m).length >= 13);
  const hasOtp = (s) => /(^|[^\d])\d{4,8}(?!\d)/.test(String(s || ""));
  const sensitiveText = (t) => hasCard(t) || (OTP_CTX.test(String(t || "")) && hasOtp(t));
  /** 看起來像驗證碼（獨立的 4～8 位數字，而且畫面上有「驗證／碼／OTP…」字樣）、卡號（13～19 位）的數字遮起來 */
  function redact(text) {
    return String(text || "")
      .replace(/(?:\d[ -]?){13,19}/g, (m) => (digitsOf(m).length >= 13 ? "＊＊＊＊（卡號已遮住）" : m))
      .replace(/(^|[^\d])(\d{4,8})(?!\d)/g, (m, a, d) => (OTP_CTX.test(text) ? a + "＊".repeat(d.length) : m))
      .slice(0, 4000);
  }
  /** 從辨識結果（每一行、每個詞的位置，0～1 的比例）找出要塗黑的方塊 */
  function sensitiveBoxes(lines, allText) {
    const ctx = OTP_CTX.test(String(allText || ""));
    const out = [];
    for (const l of lines || []) {
      if (!l || !l.box) continue;
      const card = hasCard(l.text), otp = ctx && hasOtp(l.text);
      if (!card && !otp) continue;
      const ws = (l.words || []).filter((w) => w && w.box && (card ? /\d/.test(w.text) : /\d{4,8}/.test(digitsOf(w.text))));
      if (ws.length) ws.forEach((w) => out.push(w.box)); else out.push(l.box);
    }
    return out;
  }
  async function maskBlob(blob, boxes) {
    const im = await decode(blob);
    const { w: W, h: H } = dims(im);
    if (!W || !H) throw err("mask", "畫面讀不出來");
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.drawImage(im, 0, 0, W, H);
    try { im.close && im.close(); } catch { /* 略過 */ }
    g.fillStyle = "#000";
    const pad = Math.max(3, Math.round(Math.min(W, H) * 0.006));
    for (const b of boxes) g.fillRect(Math.floor(b[0] * W) - pad, Math.floor(b[1] * H) - pad, Math.ceil(b[2] * W) + pad * 2, Math.ceil(b[3] * H) + pad * 2);
    return canvasBlob(c, 0.85);
  }
  /** 傳之前：找出畫面上的卡號／驗證碼並塗黑。認不出位置（或根本沒辦法辨識）時標成 risk，交給你決定。 */
  async function protect(shot) {
    if (!shot || !shot.blob || shot.excluded || shot.protected) return shot;
    let lines = Array.isArray(shot.lines) ? shot.lines : null;
    const textRisk = sensitiveText(shot.text);
    if ((!lines || !lines.length) && textRisk) {
      // 文字是無障礙讀到的（沒有位置）：再辨識一次畫面拿位置
      const r = await recognize(shot.blob).catch(() => null);
      lines = r ? r.lines : null;
    }
    const all = String(shot.text || "") + "\n" + (lines || []).map((l) => l.text).join("\n");
    const boxes = sensitiveBoxes(lines, all);
    if (boxes.length) {
      const b = await maskBlob(shot.blob, boxes).catch(() => null);
      if (b) {
        if (shot.url) { try { URL.revokeObjectURL(shot.url); } catch { /* 略過 */ } }
        shot.blob = b; shot.url = URL.createObjectURL(b); shot.masked = boxes.length;
      }
    }
    const lineRisk = (lines || []).some((l) => sensitiveText(l.text));
    shot.risk = (textRisk || lineRisk) && !shot.masked ? "unmasked" : shot.ocrError && !shot.text ? "unchecked" : "";
    shot.lines = null;   // 位置用完就丟
    shot.protected = true;
    return shot;
  }
  async function fillText(shot, onProgress) {
    if (!shot || shot.excluded || shot.text || shot.textChecked) return shot;
    try {
      const t = await recognize(shot.blob, onProgress);
      shot.text = t.text; shot.textSource = t.engine; shot.lines = t.lines;
    } catch (e) { shot.ocrError = String((e && e.message) || e || "辨識沒有成功"); }
    shot.textChecked = true;
    return shot;
  }
  function normLines(a) {
    if (!Array.isArray(a)) return null;
    return a.map((l) => {
      const b = [Number(l && l.x), Number(l && l.y), Number(l && l.w), Number(l && l.h)];
      return { text: String((l && l.text) || ""), box: b.every((v) => Number.isFinite(v)) && b[2] > 0 && b[3] > 0 ? b : null, words: [] };
    }).filter((l) => l.box);
  }

  /* 密碼日記本打開的時候（os/Diary.dc.html 在 <html> 標 data-yw-private）一律不截畫面 */
  function privateOpen(win = window, depth = 0) {
    try {
      if (win.document.documentElement.hasAttribute("data-yw-private")) return true;
      if (depth > 3) return false;
      for (const f of win.document.querySelectorAll("iframe")) if (f.contentWindow && privateOpen(f.contentWindow, depth + 1)) return true;
    } catch { /* 別的來源的頁面讀不到，也不是手帳 */ }
    return false;
  }

  async function snapshot(opts) {
    opts = opts || {};
    const when = opts.when === "latest" ? "latest" : "beforeApp";
    const maxSide = Math.max(480, Math.min(2000, Number(opts.maxSide) || 1280));
    if (S.mode !== "live") throw err("not-live", "還沒有開始讓 TA 看");
    if (privateOpen()) return { excluded: true, private: true, app: null, at: Date.now() };
    let shot;
    if (S.source === "native") {
      const r = await native().snapshot({ when, maxSide, quality: 72 });
      if (!r) throw err("no-frame", "沒有拿到畫面");
      if (r.excluded || excluded(r.app)) return { excluded: true, app: r.app || null, at: r.at || Date.now() };
      if (!r.image) throw err("no-frame", r.reason || "還沒有拿到畫面：切到你想給 TA 看的 App 停一兩秒，再回來");
      const app = r.app && (r.app.id || r.app.label) ? r.app : null;
      shot = { blob: b64Blob(r.image, "image/jpeg"), width: r.width || 0, height: r.height || 0, at: r.at || Date.now(), text: String(r.text || ""), textSource: String(r.textSource || ""), app, blank: !!r.blank, lines: normLines(r.lines), textChecked: platform() === "ios" };
    } else {
      shot = await grabDisplay(maxSide);
    }
    if (opts.ocr !== false) await fillText(shot, opts.onProgress);
    // 遮字要等塗黑做完：塗黑要靠原本的數字找位置（protect:false 時交給呼叫的人之後再 protect＋redact）
    if (opts.protect !== false) { await protect(shot); shot.text = redact(shot.text); }
    if (!shot.url) shot.url = URL.createObjectURL(shot.blob);
    return shot;
  }
  function pickImage() {
    return new Promise((resolve, reject) => {
      const inp = document.createElement("input");
      inp.type = "file"; inp.accept = "image/*"; inp.style.display = "none";
      document.body.appendChild(inp);
      let done = false, tm = 0;
      const finish = () => { done = true; clearTimeout(tm); setTimeout(() => inp.remove(), 0); };
      inp.addEventListener("change", () => {
        if (done) return;
        finish();
        const f = inp.files && inp.files[0];
        if (!f) { reject(err("cancel", "沒有選圖片")); return; }
        if (!/^image\//.test(f.type || "image/")) { reject(err("type", "請選一張圖片")); return; }
        shrink(f, 1600).then((blob) => resolve({ blob, url: URL.createObjectURL(blob), at: Date.now(), text: "", textSource: "", app: null, picked: true }), reject);
      });
      // 取消：新的瀏覽器有 cancel 事件；舊的只能靠「回到頁面之後一直沒收到圖」——雲端相簿要下載，等久一點
      inp.addEventListener("cancel", () => { if (!done) { finish(); reject(err("cancel", "沒有選圖片")); } });
      window.addEventListener("focus", () => {
        tm = setTimeout(() => { if (!done) { finish(); reject(err("timeout", "沒有收到圖片。如果是雲端相簿裡的照片，可能還在下載，請再選一次。")); } }, 15000);
      }, { once: true });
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
  function release(shot) { if (shot && shot.url) { try { URL.revokeObjectURL(shot.url); } catch { /* 略過 */ } shot.url = ""; } if (shot) { shot.blob = null; shot.lines = null; } }

  /* ---------------- 只在這台裝置上辨識文字 ---------------- */
  let tessP = null, tessW = null, tessIdle = 0;
  /** App 版：打包在 App 裡的 tesseract（不從網路載任何程式碼）；網站版：jsDelivr＋SRI */
  function tessLocal() { return !!native(); }
  function tessPaths() {
    if (!tessLocal()) return {};
    const base = new URL("vendor/tesseract/", SELF).href;
    return { workerPath: base + "worker.min.js", corePath: base + "core", langPath: base + "lang", cacheMethod: "none" };
  }
  function loadTess() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tessP) return tessP;
    tessP = new Promise((res, rej) => {
      const s = document.createElement("script");
      if (tessLocal()) s.src = new URL("vendor/tesseract/tesseract.min.js", SELF).href;
      else { s.src = TESS_CDN; s.integrity = TESS_SRI; s.crossOrigin = "anonymous"; }
      s.async = true;
      s.onload = () => (window.Tesseract ? res(window.Tesseract) : rej(err("ocr", "文字辨識程式沒有載入")));
      s.onerror = () => { tessP = null; rej(err("ocr", tessLocal() ? "App 裡的文字辨識程式不見了（請重新安裝新版）" : "下載不到文字辨識程式（第一次要連得上網路）")); };
      document.head.appendChild(s);
    });
    return tessP;
  }
  async function imgSize(blob) {
    try { const im = await decode(blob); const d = dims(im); try { im.close && im.close(); } catch { /* 略過 */ } return d.w && d.h ? d : null; } catch { return null; }
  }
  const nbox = (b, s) => {
    if (!b || !s) return null;
    const w = (b.x1 - b.x0) / s.w, h = (b.y1 - b.y0) / s.h;
    return w > 0 && h > 0 ? [b.x0 / s.w, b.y0 / s.h, w, h] : null;
  };
  // 財務收據只能用 App 內建的 Vision 或隨 App 打包的文字辨識，不會退回網頁版下載路徑。
  async function recognizeLocal(blob) {
    if (!native() || !["ios", "android"].includes(platform())) throw err("ocr", "無法使用裝置辨識。");
    if (!blob?.size || blob.size > 25 * 1024 * 1024 || !/^image\/(?:png|jpeg|webp)$/i.test(blob.type)) {
      throw err("type", "請使用可讀取的圖片。");
    }
    // 芝芝在同源子頁面中。不同頁面的 Blob 建構子不相等，辨識引擎會把它當成空陣列。
    const image = blob instanceof Blob ? blob : new Blob([await blob.arrayBuffer()], { type: blob.type });
    return recognize(image, undefined, true);
  }
  async function recognize(blob, onProgress, localOnly = false) {
    if (!blob) return { text: "", engine: "", lines: [] };
    const n = native();
    if (n && platform() === "ios") {
      const r = await n.recognize({ image: await blobB64(blob) });
      return { text: String((r && r.text) || "").slice(0, 4000), engine: "vision", lines: normLines(r && r.lines) || [] };
    }
    if (localOnly && !tessLocal()) throw err("ocr", "無法使用裝置辨識。");
    const T = await loadTess();
    if (localOnly && !tessLocal()) throw err("ocr", "無法使用裝置辨識。");
    clearTimeout(tessIdle);
    if (!tessW) tessW = T.createWorker(["chi_tra", "eng"], 1, Object.assign({ logger: (m) => { if (onProgress && m && m.status) try { onProgress(m); } catch { /* 略過 */ } } }, tessPaths()));
    const w = await Promise.resolve(tessW).catch((e) => { tessW = null; throw e; });
    const [r, size] = await Promise.all([w.recognize(blob), imgSize(blob)]);
    tessIdle = setTimeout(() => { const x = tessW; tessW = null; Promise.resolve(x).then((y) => { try { y.terminate(); } catch { /* 略過 */ } }); }, 90000);
    const d = (r && r.data) || {};
    const conf = typeof d.confidence === "number" ? d.confidence : 60;
    const text = conf < 35 ? "" : String(d.text || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/[ \t　]+/g, " ").trim()).filter(Boolean).join("\n");
    const lines = size ? (d.lines || []).map((l) => ({
      text: String(l.text || "").trim(),
      box: nbox(l.bbox, size),
      words: (l.words || []).map((x) => ({ text: String(x.text || ""), box: nbox(x.bbox, size) })),
    })).filter((l) => l.box) : [];
    return { text: text.slice(0, 4000), engine: "tesseract", lines };
  }

  /* ---------------- 想請 TA 做什麼（同一張畫面、同一套辨識與塗黑，只是開頭那句請求不同） ---------------- */
  const MODES = [["", "聊聊"], ["翻譯", "翻譯"], ["解釋", "解釋這個畫面"], ["下一步", "下一步點哪裡"], ["整理", "整理這篇文章"], ["錯誤", "看懂錯誤訊息"], ["解題", "解題"], ["比較", "比較商品"], ["字幕", "字幕"]];
  const MODE_LANGS = ["繁體中文", "日文", "英文", "韓文"];
  const modeLang = (l) => (MODE_LANGS.indexOf(l) >= 0 ? l : "繁體中文");
  function modeHead(mode, lang) {
    const L = modeLang(lang);
    switch (mode) {
      case "翻譯": return "（給你看我的畫面：幫我把上面的字翻成" + L + "。照畫面的順序一段一段翻；看不清楚的地方直接說看不清楚，不要自己補。）";
      case "解釋": return "（給你看我的畫面：跟我說這個畫面是什麼、現在是什麼狀況、哪些地方重要。只說畫面上看得到的。）";
      case "下一步": return "（給你看我的畫面：告訴我下一步該點哪裡——說出按鈕上的字和它在畫面的哪個位置，一次只說一步；如果那一步是付款、輸入密碼或驗證碼，提醒我自己來。）";
      case "整理": return "（給你看我的畫面：幫我把這篇的重點整理成幾句話，照原文的意思，不要加原文沒有的東西。）";
      case "錯誤": return "（給你看我的畫面：上面有錯誤訊息。用白話告訴我它在說什麼、可能的原因、我可以先試什麼；不確定就說不確定。）";
      case "解題": return "（給你看我的畫面：這是一道題目。帶我一步一步想，先講思路再講答案；題目看不清楚就先問我。）";
      case "比較": return "（給你看我的畫面：幫我比較上面的商品——價格、規格、差在哪裡，只用畫面上看得到的資訊，最後說你會怎麼選、為什麼；不要替我下單。）";
      case "字幕": return "（給你看我的畫面：把畫面上的字幕翻成" + L + "，只翻字幕那幾行，照順序。）";
      default: return "";
    }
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
  async function voiceAllowed(id) {
    if (!id) return false;
    try {
      const data = await api("/api/settings/voice-messages?conversation=" + encodeURIComponent(id));
      return data?.enabled !== false;
    } catch { return true; } // 相容沒有此設定的舊版，實際轉換時由聊天引擎再次確認。
  }
  /**
   * 一律傳「圖片訊息」：畫面上的字放在 ocr（後端存成圖片的辨識文字，給模型看），說明文字只有固定的一句＋你自己打的話。
   * 不能把畫面上的字放進訊息正文：後端會把正文當成你親口說的話，跑危機偵測、提醒解析、情緒——
   * 別的 App 上的新聞、鬧鐘文字就會觸發危機模式、自動排「明天 7 點打電話叫你」。App 名稱也放在 ocr，不放正文。
   */
  async function send(o) {
    const conv = String(o.conversationId || "");
    if (!conv) throw err("conv", "這段聊天還沒有接上");
    const shot = o.shot;
    if (!shot || !shot.blob) throw err("no-frame", "沒有畫面可以傳");
    if (shot.risk && !o.confirmRisk) throw err("risk", shot.risk === "unchecked" ? "沒辦法辨識這張畫面，也就沒辦法自動遮卡號、驗證碼——請先看一下預覽" : "這張畫面上可能有卡號或驗證碼，認不出位置、沒辦法塗黑——請先看一下預覽");
    const at = appName(shot.app);
    const caption = String(o.caption || "").trim().slice(0, 300);
    const text = String(o.text != null ? o.text : shot.text || "").trim().slice(0, 3900);
    const head = o.glance
      ? "（我沒說話，只是讓你看一眼我現在的畫面。像陪在旁邊那樣輕輕說一兩句就好，不要追問我在做什麼。）"
      : modeHead(o.mode, o.lang) || (shot.head ? String(shot.head).slice(0, 80) : `（給你看我現在的${shot.picked ? "截圖" : "畫面"}）`);
    const ocr = [at ? "〔正在用：" + at + "〕" : "", text].filter(Boolean).join("\n").slice(0, 4000);
    const image = await upload(shot.blob);
    const requested = o.replyAs === "voice" || o.replyAs === "text" ? o.replyAs : C.replyAs;
    const replyAs = requested === "voice" && !(await voiceAllowed(conv)) ? "text" : requested;
    const body = { image, text: head + (caption ? "\n" + caption : ""), replyAs };
    if (ocr) body.ocr = ocr;
    if (replyAs === "voice") hearReply(conv, String(o.characterId || C.glance.characterId || ""));
    const msg = await api("/api/conversations/" + encodeURIComponent(conv) + "/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if ((o.removeAfter !== false) && msg && msg.id) removeAfterReply(conv, msg.id);
    return msg;
  }

  /* TA 用說的：後端把這次的回覆變成語音訊息（meta.asked）；這裡在最上層直接用 TA 的聲音唸出來（YWVoiceOut：角色的雲端聲音，
     沒有就用這台裝置的朗讀）。一則接一則唸，4 分鐘內沒回就不等了；同一則不會唸兩次。 */
  const spoken = new Set();
  let sayQ = Promise.resolve();
  function sayAloud(text, cid) {
    return new Promise((done) => {
      const V = window.YWVoiceOut, fallback = () => {
        try {
          const S = window.speechSynthesis;
          if (!S || !window.SpeechSynthesisUtterance) { done(); return; }
          const u = new SpeechSynthesisUtterance(V && V.clean ? V.clean(text) : text);
          u.lang = "zh-TW";
          try { if (window.YWSay && window.YWSay.fit) window.YWSay.fit(u, {}); } catch { /* 略過 */ }
          u.onend = u.onerror = () => done();
          S.speak(u);
          setTimeout(done, 60000);
        } catch { done(); }
      };
      if (!V || typeof V.speak !== "function" || !cid) { fallback(); return; }
      try { V.speak({ text, characterId: cid }).done.then((r) => { if (r === "none") fallback(); else done(); }, fallback); } catch { fallback(); }
    });
  }
  function hearReply(conv, cid) {
    let off = () => {};
    const until = Date.now() + 4 * 60000;
    try {
      if (window.WarmthOS && typeof window.WarmthOS.subscribe === "function") {
        off = window.WarmthOS.subscribe((ev) => {
          const m = ev && (ev.type === "message" || ev.type === "message_update") && ev.message;
          if (Date.now() > until) { off(); return; }
          if (!m || m.conversationId !== conv || m.kind !== "voice" || !m.meta || !m.meta.asked || spoken.has(m.id)) return;
          if (m.sender === "user" || m.sender === "system") return;
          spoken.add(m.id);
          const who = cid || m.sender;
          sayQ = sayQ.then(() => sayAloud(String(m.content || ""), who));
        });
      }
    } catch { /* 沒有事件可聽：TA 的語音訊息照樣在聊天裡，點了就會播 */ }
    setTimeout(() => off(), 4 * 60000 + 1000);
  }

  /* TA 回完把那一則畫面從聊天拿掉（之後的對話不會再帶著它）。待辦存在 localStorage：重新整理、App 被系統收掉也會在下次補做。
     刪除用後端原本的「刪除訊息」（軟刪除）；上傳的那張圖仍在這台裝置的餘溫資料裡，見 docs/app/screen-sense.md。 */
  function pendingLoad() {
    try { const a = JSON.parse(localStorage.getItem(PENDING) || "[]"); return Array.isArray(a) ? a.filter((x) => x && x.id && x.conv) : []; } catch { return []; }
  }
  function pendingSave(a) {
    try { if (a.length) localStorage.setItem(PENDING, JSON.stringify(a.slice(-50))); else localStorage.removeItem(PENDING); } catch { /* 只在這次有效 */ }
  }
  const armed = new Map();
  async function delPending(p) {
    const off = armed.get(p.id); if (off) off();
    await api("/api/messages/" + encodeURIComponent(p.id), { method: "DELETE" });
    pendingSave(pendingLoad().filter((x) => x.id !== p.id));
  }
  function arm(p) {
    if (armed.has(p.id)) return;
    let off = () => {}, tm = 0, tm2 = 0;
    const done = () => { off(); clearTimeout(tm); clearTimeout(tm2); armed.delete(p.id); };
    const go = () => { done(); delPending(p).catch(() => setTimeout(flushPending, 8000)); };
    tm = setTimeout(go, Math.max(1000, p.due - Date.now()));
    try {
      if (window.WarmthOS && typeof window.WarmthOS.subscribe === "function") {
        off = window.WarmthOS.subscribe((ev) => {
          const m = ev && ev.type === "message" && ev.message;
          if (m && m.conversationId === p.conv && m.sender !== "user" && m.sender !== "system") { clearTimeout(tm); clearTimeout(tm2); tm2 = setTimeout(go, 6000); }
        });
      }
    } catch { /* 只靠時間到 */ }
    armed.set(p.id, done);
  }
  function removeAfterReply(conv, id) {
    const p = { conv, id, at: Date.now(), due: Date.now() + REMOVE_FALLBACK_MS };
    pendingSave(pendingLoad().filter((x) => x.id !== id).concat([p]));
    arm(p);
  }
  let flushTries = 0, flushing = false;
  async function flushPending() {
    if (flushing) return;
    const list = pendingLoad().filter((p) => !armed.has(p.id));
    if (!list.length) return;
    flushing = true;
    let failed = false;
    try {
      for (const p of list) {
        try {
          if (Date.now() >= p.due) { await delPending(p); continue; }
          const d = await api("/api/conversations/" + encodeURIComponent(p.conv) + "/messages?limit=60");
          const ms = Array.isArray(d) ? d : (d && (d.messages || d.items)) || [];
          const i = ms.findIndex((m) => m && m.id === p.id);
          const replied = i >= 0 && ms.slice(i + 1).some((m) => m && m.sender !== "user" && m.sender !== "system");
          if (i < 0 || replied) await delPending(p);   // 已經不在最近的聊天裡、或 TA 已經回了：直接拿掉（重複刪除沒有副作用）
          else arm(p);
        } catch { failed = true; }
      }
    } finally { flushing = false; }
    if (failed && ++flushTries < 8) setTimeout(flushPending, 4000 * flushTries);
  }

  /* ---------------- 陪我做事：TA 隔一段時間看一眼（預設關） ---------------- */
  let gT = 0, gHour = [], gLast = 0;
  function scheduleGlance() {
    clearTimeout(gT);
    const g = C.glance;
    if (!g.on || S.mode !== "live" || !g.conversationId) return;
    // iOS：你在別的 App 時餘溫被系統暫停，計時器不會跑——改成你回到餘溫時看一眼（見 onReturn）
    if (iosNative()) return;
    const ms = g.minutes * 60000 * (0.85 + Math.random() * 0.3);
    gT = setTimeout(() => glanceTick("timer"), ms);
  }
  async function glanceTick(why) {
    let shot = null;
    try {
      const g = C.glance;
      if (!g.on || S.mode !== "live" || !g.conversationId) return;
      // Android／電腦：餘溫開在前面＝你正在餘溫裡，TA 不用偷看（看到的只會是餘溫自己）
      if (why === "timer" && S.source === "native" && document.visibilityState === "visible") return;
      const now = Date.now();
      gHour = gHour.filter((t) => now - t < 3600000);
      if (gHour.length >= GLANCE_PER_HOUR) { emit("glance", { skipped: "limit" }); return; }
      shot = await snapshot({ when: why === "return" ? "beforeApp" : "latest" });
      if (!shot || shot.excluded || shot.blank) { emit("glance", { skipped: shot && shot.excluded ? "excluded" : "blank" }); return; }
      // 有卡號／驗證碼卻認不出位置、或根本沒辦法辨識：自動的這一眼不傳（要傳請你自己按）
      if (shot.risk) { emit("glance", { skipped: "risk" }); return; }
      gHour.push(now);
      gLast = now;
      await send({ conversationId: g.conversationId, characterId: g.characterId, shot, glance: true, removeAfter: true });
      emit("glance", { sent: true, at: now, app: shot.app || null });
    } catch (e) {
      emit("error", { where: "glance", message: String(e && e.message || e) });
    } finally {
      release(shot);
      if (why === "timer") scheduleGlance();
    }
  }
  /* iOS：回到餘溫時，如果離上一眼已經超過你設定的時間，看一眼「你回來之前」的那一幕 */
  function onReturn() {
    if (document.visibilityState !== "visible" || !iosNative()) return;
    const g = C.glance;
    if (!g.on || S.mode !== "live" || !g.conversationId || sheet) return;   // 面板開著時，面板自己會拿那一幕
    if (Date.now() < Math.max(gLast, S.since) + g.minutes * 60000) return;
    setTimeout(() => { if (document.visibilityState === "visible") glanceTick("return"); }, 1500);
  }
  document.addEventListener("visibilitychange", onReturn);
  const glance = Object.freeze({
    get: () => Object.assign({}, C.glance),
    set(p) {
      if (!p || typeof p !== "object") return Object.assign({}, C.glance);
      const g = Object.assign({}, C.glance);
      if ("on" in p) g.on = p.on === true;
      if ("minutes" in p && GLANCE_MINUTES.includes(Number(p.minutes))) g.minutes = Number(p.minutes);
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
    }
    pillEl.hidden = false;
    const t = pillEl.querySelector(".yw-scr-pill-t");
    t.textContent = S.mode === "starting" ? (platform() === "ios" ? "等你按「開始廣播」" : "等你同意…") : "TA 正在看" + (C.glance.on && C.glance.conversationId ? (iosNative() ? "・回來時看一眼" : "・每 " + C.glance.minutes + " 分鐘看一眼") : "");
    pillEl.querySelector(".yw-scr-pill-main").setAttribute("aria-label", t.textContent + "，點一下看設定");
    pillEl.querySelector(".yw-scr-pill-stop").setAttribute("aria-label", "停止讓 TA 看你的畫面");
    placePill();
    requestAnimationFrame(() => pillEl && pillEl.classList.add("on"));
  }

  // 指示可以拖到不擋路的地方（只記在這台裝置）；拖不走、藏不掉，停止鍵永遠跟著
  const PILL_POS = "yw.screen.pill";
  /** 平板／電腦：WARMTH OS 是置中的一支手機，預設貼在那支手機的右上，不要飄在整個視窗的邊邊 */
  function phoneFrame() {
    try {
      const lay = document.getElementById("wos-layer");
      if (!lay || lay.hidden || !lay.classList.contains("wos-tab")) return null;
      const cs = getComputedStyle(lay), px = (k) => parseFloat(cs.getPropertyValue(k)) || 0;
      const f = { x: px("--wx"), y: px("--wy"), w: px("--ww"), h: px("--wh") };
      return f.w > 0 && f.h > 0 ? f : null;
    } catch { return null; }
  }
  function placePill() {
    if (!pillEl) return;
    let pos = null;
    try { pos = JSON.parse(localStorage.getItem(PILL_POS) || "null"); } catch { pos = null; }
    const w = pillEl.offsetWidth || 180, h = pillEl.offsetHeight || 40;
    const put = (x, y) => {
      pillEl.classList.add("moved");
      pillEl.style.left = Math.round(Math.max(4, Math.min(innerWidth - w - 4, x))) + "px";
      pillEl.style.top = Math.round(Math.max(4, Math.min(innerHeight - h - 4, y))) + "px";
    };
    if (pos && typeof pos.x === "number" && typeof pos.y === "number") { put(pos.x * innerWidth, pos.y * innerHeight); return; }
    const f = phoneFrame();
    if (f) { put(f.x + f.w - w - 10, f.y + f.h * 0.2); return; }
    pillEl.style.left = pillEl.style.top = ""; pillEl.classList.remove("moved");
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
      // 從停止鍵開始的按壓不拖（停止要一按就停，不能被當成拖動吃掉）
      if (e.target.closest && e.target.closest('[data-a="stop"]')) return;
      const r = el.getBoundingClientRect();
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", end, true);
      addEventListener("pointercancel", end, true);
    });
    addEventListener("resize", () => { placePill(); syncPicker(); });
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
    el.__refresh = () => { if (sheet === el) { render(body, el); setTimeout(syncPicker, reduce() ? 30 : 380); } };
    el.__refresh();
    el.addEventListener("click", (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); });
    el.querySelector(".yw-scr-panel").addEventListener("scroll", () => { if (pickerOn) syncPicker(); }, { passive: true });
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
    setTimeout(() => { const f = el.querySelector("[data-focus]") || el.querySelector(".yw-scr-body button"); if (f) try { f.focus({ preventScroll: true }); } catch { /* 略過 */ } }, 80);
    return el;
  }
  function closeSheet(now) {
    const el = sheet; if (!el) return;
    sheet = null;
    hidePicker();
    if (el.__close) try { el.__close(); } catch { /* 略過 */ }
    if (now) { el.remove(); return; }
    el.classList.remove("in"); el.classList.add("out");
    setTimeout(() => el.remove(), reduce() ? 10 : 280);
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet) closeSheet(); });

  /** 第一次使用：依平台講實話再開始 */
  function ensureConsent() {
    if (C.consent >= CONSENT_V) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      let answered = false;
      const pf = platform(), nat = !!native(), dv = device();
      const android = nat && pf === "android", ios = nat && pf === "ios";
      const share = !nat && dv === "desktop" && !!(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function");
      const el = openSheet("讓 TA 看你的畫面", (b) => {
        b.innerHTML =
          '<h3>讓 TA 看你的畫面</h3>' +
          '<ul class="yw-scr-list">' +
          '<li><b>TA 看到什麼</b>' + (android
            ? "你按下開始之後的手機畫面（系統會問你要分享整個螢幕或單一 App）。開了「讀文字」的話，還有畫面上的字和你正在用的 App 名稱。"
            : ios ? "你按「開始廣播」之後的螢幕畫面。iPhone／iPad 不能讀別的 App 裡的文字，TA 拿到的是畫面，再由這台裝置辨識上面的字。"
            : share ? "你分享的那個視窗或分頁；也可以只選一張截圖。"
            : "網頁沒辦法自己看螢幕：只會看到你自己選的那張截圖。") + "</li>" +
          "<li><b>送到哪裡</b>畫面和辨識出的字一起，只送到你在「AI 與語音」設定的那個模型。文字辨識在這台裝置上做，不經過餘溫的伺服器。</li>" +
          "<li><b>不保存</b>" + (ios
            ? "螢幕廣播是 iOS 另外跑的程式，畫面會暫存在這台裝置（只留最近 3 張、不備份），停止就刪；如果系統把廣播強制結束，會在你下次打開餘溫時刪掉。沒按傳送不會送出。"
            : android ? "沒按傳送的畫面只在記憶體裡（最多 3 張），停止就丟，不存檔、不存相簿、不上雲。"
            : share ? "你選的截圖或分享的畫面只在這個分頁的記憶體裡，沒按傳送不會送出。" : "你選的截圖只在這個分頁的記憶體裡，沒按傳送不會送出。") +
            "按了傳送的那一張，跟你傳的照片一樣留在這台裝置的餘溫資料裡；預設 TA 回完就從聊天拿掉（TA 一小時都沒回也會拿掉）。TA 的回覆和記憶照原本的規則，可以在記憶館刪除。</li>" +
          "<li><b>看得見、停得掉</b>看的時候畫面上一直有「TA 正在看」，按「停止」就結束" + (android ? "；通知列也能停（所以要先允許餘溫的通知），Android 15 起狀態列的標示點一下也能停" : ios ? "；狀態列的錄影標示、控制中心也能停" : share ? "；瀏覽器的「停止分享」也可以" : "") + "。</li>" +
          "<li><b>不看的 App</b>" + (android
            ? "銀行、支付、密碼管理、驗證器預設排除——要在系統的無障礙設定打開餘溫的服務，才認得出你在哪個 App（含鍵盤、分割畫面、子母畫面時）；沒開的話認不出來，開始時請在系統視窗選「單一 App」。"
            : ios ? "iPhone／iPad 不會告訴 App 你在用哪個 App，排除名單在這裡<b class=\"in\">沒辦法自動擋</b>；要看銀行、密碼之前，請先停止（餘溫的停止、控制中心或狀態列的錄影標示）。"
            : share ? "網頁版只會傳你自己選的那張圖或分享的那個視窗，請不要選有銀行、密碼的畫面。" : "網頁版只會傳你自己選的那張截圖，請不要選有銀行、密碼的畫面。") + "</li>" +
          "<li><b>卡號、驗證碼</b>辨識出的字裡會換成＊；畫面上認得出位置的會先塗黑。認不出位置時會提醒你，傳之前請看一下預覽。</li>" +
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
  function shotHint() {
    const d = device();
    if (d === "ipad") return "先截圖：同時按頂端按鈕和任一個音量鍵（有 Home 鍵的 iPad：頂端按鈕＋Home 鍵），再從這裡選那張截圖。";
    if (d === "iphone") return "先截圖：同時按側邊按鈕和調高音量鍵（有 Home 鍵的 iPhone：側邊或頂端按鈕＋Home 鍵），再從這裡選那張截圖。";
    if (d === "android") return "先截圖：同時按電源鍵和調低音量鍵（各家手機可能不一樣），再從這裡選那張截圖。";
    return "網頁不能自己看螢幕：先截圖，再從這裡選那張截圖。";
  }

  /** 聊天「給 TA 看畫面」 */
  async function openShare(ctx) {
    ctx = Object.assign({ name: "TA" }, ctx || {});
    const nm = String(ctx.name || "TA").slice(0, 20);
    // 別的 App 分享進來的圖：她已經自己挑了這張，不用再講螢幕感知的同意；一樣辨識、塗黑、預覽，她按傳送才送
    const given = ctx.shot && (ctx.shot.blob || /^data:image\//.test(String(ctx.shot.image || ""))) ? ctx.shot : null;
    if (!given && !paused()) { try { await ensureConsent(); } catch { return null; } }   // 第一次先講清楚；不同意就什麼都不開
    const [caps, allowVoice] = await Promise.all([can(), voiceAllowed(ctx.conversationId)]);
    let shot = null, busy = "", note = "", noteAct = "", removeAfter = C.removeAfter, replyAs = allowVoice ? C.replyAs : "text", editText = null, okRisk = false, sent = false;
    let mode = MODES.some((x) => x[0] === ctx.mode) ? String(ctx.mode) : "", lang = modeLang(ctx.lang);
    const setShot = (s) => { release(shot); shot = s; editText = null; okRisk = false; };
    if (given) {
      const m = /^data:([\w/+.-]+);base64,(.*)$/.exec(String(given.image || ""));
      const blob = given.blob || (m ? b64Blob(m[2], m[1]) : null);
      if (blob) shot = { blob, url: URL.createObjectURL(blob), at: Number(given.at) || Date.now(), text: "", textSource: "", app: null, picked: true, head: String(ctx.head || "") };
      if (ctx.caption && !ctx.__cap) ctx.__cap = String(ctx.caption).slice(0, 300);
    }
    const el = openSheet("給 " + nm + " 看你的畫面", (b) => {
      const live = S.mode === "live", starting = S.mode === "starting";
      let h = "<h3>給 " + esc(nm) + " 看你的畫面</h3>";
      if (paused()) {
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>全部暫停中</b><small>到「我的 → 帳號與安全 → 這台手機」把「全部暫停」關掉，才能讓 " + esc(nm) + " 看畫面。" + (shot ? "這張圖沒有傳出去。" : "") + "</small></div>";
        h += '<div class="yw-scr-row">' + (window.WarmthOS && typeof window.WarmthOS.nav === "function" ? '<button type="button" class="yw-scr-b2" data-s="device">打開這台手機</button>' : "") + '<button type="button" class="yw-scr-b1" data-x="close" data-focus>好</button></div>';
        b.innerHTML = h;
        return;
      }
      if (shot && shot.excluded) {
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>這個畫面不給看</b><small>" + (shot.private ? "密碼日記本還開著，這時候不會截畫面。先把它鎖上。" : "「" + esc(appName(shot.app) || "這個 App") + "」在排除名單裡，畫面已經丟掉了。") + "</small></div>";
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-s="stop">停止</button><button type="button" class="yw-scr-b1" data-s="again" data-focus>' + (live ? "重新取一張" : "換一張") + "</button></div>";
      } else if (shot) {
        h += '<div class="yw-scr-pv"><img alt="要給 TA 看的畫面（就是要傳出去的樣子）" src="' + esc(shot.url) + '"></div>';
        if (shot.app) h += '<p class="yw-scr-meta">正在用：' + esc(appName(shot.app)) + "</p>";
        if (shot.masked) h += '<p class="yw-scr-ok">已把畫面上 ' + shot.masked + " 處像卡號或驗證碼的數字塗黑，上面的預覽就是要傳出去的樣子。</p>";
        const txt = editText != null ? editText : shot.text;
        h += '<details class="yw-scr-txt"' + (txt ? "" : " open") + "><summary>" + (txt ? "畫面上的字（" + txt.length + " 字，可以改或刪）" : busy === "ocr" ? "正在這台裝置上辨識畫面上的字…（第一次會久一點）" : shot.ocrError ? "沒辦法辨識畫面上的字：" + esc(shot.ocrError) : "畫面上沒有讀到字") + '</summary><textarea rows="5" maxlength="3900" data-t="text" placeholder="畫面上沒有讀到字">' + esc(txt) + "</textarea></details>";
        if (shot.risk) h += '<label class="yw-scr-sw warn"><input type="checkbox" data-t="okRisk"' + (okRisk ? " checked" : "") + "><span>" + (shot.risk === "unchecked"
          ? "沒辦法辨識這張畫面，也就沒辦法自動遮卡號、驗證碼。我看過預覽，還是要傳。"
          : "畫面上可能有卡號或驗證碼，但認不出位置、沒辦法塗黑。我看過預覽，還是要傳。") + "</span></label>";
        h += '<div class="yw-scr-modes" role="group" aria-label="想請 ' + esc(nm) + ' 做什麼">' + MODES.map((x) => '<button type="button" data-m="' + esc(x[0]) + '" aria-pressed="' + (x[0] === mode) + '">' + esc(x[1]) + "</button>").join("") + "</div>";
        if (mode === "翻譯" || mode === "字幕") h += '<div class="yw-scr-modes lang" role="group" aria-label="翻成哪一種語言">' + MODE_LANGS.map((x) => '<button type="button" data-l="' + esc(x) + '" aria-pressed="' + (x === lang) + '">' + esc(x) + "</button>").join("") + "</div>";
        h += '<label class="yw-scr-field"><span class="sr">想說的話</span><input data-t="cap" maxlength="300" autocomplete="off" placeholder="' + (mode === "下一步" ? "我想做的事（例如：我想改通知設定）" : mode ? "想補充的話（可以不填）" : "想說的話（可以不填，例如：你覺得這件好看嗎）") + '"></label>';
        if (!allowVoice) h += '<p class="yw-scr-meta">角色語音條已關閉，這次會用文字回覆。</p>';
        else h += '<div class="yw-scr-reply" role="radiogroup" aria-label="' + esc(nm) + ' 怎麼回你"><span>' + esc(nm) + ' 怎麼回你</span>' +
          [["text", "打字", "M4 6.5h16v11H4zM7.5 10h.01M11 10h.01M14.5 10h.01M8 14h8"], ["voice", "說話", "M12 4a2.6 2.6 0 0 1 2.6 2.6v4.8a2.6 2.6 0 0 1-5.2 0V6.6A2.6 2.6 0 0 1 12 4zM6.5 11.2a5.5 5.5 0 0 0 11 0M12 16.7V20"]].map((x) =>
            '<button type="button" role="radio" data-r="' + x[0] + '" aria-checked="' + (replyAs === x[0]) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + x[2] + '"/></svg>' + x[1] + "</button>").join("") + "</div>";
        if (replyAs === "voice") h += '<p class="yw-scr-meta">' + esc(nm) + " 會用自己的聲音說出來（聊天裡是語音訊息），你在別的 App 也聽得到。</p>";
        h += '<label class="yw-scr-sw"><input type="checkbox" data-t="rm"' + (removeAfter ? " checked" : "") + "><span>" + esc(nm) + " 回完就從聊天拿掉這一則</span></label>";
        const block = busy || (shot.risk && !okRisk);
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-s="again">' + (live ? "重新取一張" : "換一張") + '</button><button type="button" class="yw-scr-b1" data-s="send" data-focus' + (block ? " disabled" : "") + ">" + (busy === "send" ? "傳送中…" : busy === "ocr" ? "正在檢查畫面…" : "傳給 " + esc(nm)) + "</button></div>";
      } else if (live) {
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>" + esc(nm) + " 正在看</b><small>" + (caps.native
          ? "現在切到你想給 " + esc(nm) + " 看的 App，看完回到餘溫，這裡會拿你回來之前的那一幕。"
          : "你分享的視窗在另一邊；按下面的「取一張畫面」。") + "</small></div>";
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-s="stop">停止</button><button type="button" class="yw-scr-b1" data-s="grab" data-focus>' + (caps.native ? "用我剛剛的畫面" : "取一張畫面") + "</button></div>";
      } else if (starting) {
        const ios = iosNative();
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>" + (ios ? "在系統選單選「餘溫」，按「開始廣播」" : "等你在系統視窗按同意") + "</b><small>" + (ios
          ? "沒有跳出選單？按下面的圓鈕；或打開控制中心 → 長按「螢幕錄製」→ 選「餘溫」→ 開始廣播。"
          : "沒看到系統視窗？按「停止」再試一次。") + "</small></div>";
        if (ios) h += '<div class="yw-scr-pickrow"><span class="yw-scr-picker" data-picker aria-hidden="true"></span><span>點這顆圓鈕，打開系統的螢幕廣播選單</span></div>';
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-s="stop">停止</button></div>';
      } else {
        h += '<div class="yw-scr-pv yw-scr-empty">' + SCREEN + "<b>" + (caps.live ? "讓 " + esc(nm) + " 看你的畫面" : "選一張截圖給 " + esc(nm)) + "</b><small>" + (caps.native
          ? (platform() === "ios" ? "按開始後會出現系統的廣播選單；" : "按開始後系統會問你要分享整個螢幕或單一 App；") + "畫面上會一直有「TA 正在看」。"
          : caps.display ? "選一個視窗或分頁分享，或選一張截圖。" : shotHint()) + "</small></div>";
        h += '<div class="yw-scr-row">' + (caps.live ? '<button type="button" class="yw-scr-b2" data-s="pick">選截圖</button><button type="button" class="yw-scr-b1" data-s="start" data-focus>開始讓 ' + esc(nm) + " 看</button>" : '<button type="button" class="yw-scr-b1" data-s="pick" data-focus>選一張截圖</button>') + "</div>";
      }
      h += '<p class="yw-scr-note" aria-live="polite">' + esc(note) + (noteAct === "appinfo" ? '<button type="button" class="yw-scr-link" data-s="appinfo">打開應用程式資訊</button>' : "") + "</p>";
      h += '<p class="yw-scr-foot">只送到你在「AI 與語音」設定的模型・沒按傳送的畫面不會送出<button type="button" class="yw-scr-link" data-s="settings">設定與陪我做事</button></p>';
      b.innerHTML = h;
      const cap = b.querySelector('[data-t="cap"]'); if (cap && ctx.__cap) cap.value = ctx.__cap;
    });
    el.__close = () => {
      release(shot); shot = null; offState();
      if (typeof ctx.onClose === "function") { const f = ctx.onClose; ctx.onClose = null; try { f({ sent }); } catch { /* 略過 */ } }
    };
    const offState = on("state", () => { if (S.mode === "idle" && shot && !shot.picked) setShot(null); });
    const refresh = () => el.__refresh && el.__refresh();
    // 辨識文字＋找卡號／驗證碼塗黑；這段期間不能按傳送
    const ocr = async () => {
      if (!shot || shot.excluded || shot.protected) return;
      const s = shot;
      busy = "ocr"; refresh();
      await fillText(s);
      await protect(s).catch(() => { s.risk = "unmasked"; s.protected = true; });
      s.text = redact(s.text);
      if (shot === s) { busy = ""; refresh(); }
    };
    el.addEventListener("input", (e) => {
      const t = e.target.dataset && e.target.dataset.t;
      if (t === "text") editText = e.target.value;
      else if (t === "cap") ctx.__cap = e.target.value;
    });
    el.addEventListener("change", (e) => {
      const t = e.target.dataset && e.target.dataset.t;
      if (t === "rm") { removeAfter = !!e.target.checked; save({ removeAfter }); }
      else if (t === "okRisk") { okRisk = !!e.target.checked; refresh(); }
    });
    el.addEventListener("click", async (e) => {
      const rb = e.target.closest("[data-r]");
      if (rb) { replyAs = rb.getAttribute("data-r") === "voice" ? "voice" : "text"; save({ replyAs }); refresh(); return; }
      const mb = e.target.closest("[data-m],[data-l]");
      if (mb) { if (mb.hasAttribute("data-m")) mode = mb.getAttribute("data-m"); else lang = modeLang(mb.getAttribute("data-l")); refresh(); return; }
      const b = e.target.closest("[data-s]"); if (!b || b.disabled) return;
      const s = b.dataset.s;
      note = ""; noteAct = "";
      try {
        if (s === "start") { await start(); }
        else if (s === "stop") { await stop("user"); setShot(null); }
        else if (s === "pick") { const p = await pickImage(); setShot(p); refresh(); await ocr(); return; }
        else if (s === "grab" || (s === "again" && S.mode === "live")) {
          busy = "grab"; refresh();
          const p = await snapshot({ when: caps.native ? "beforeApp" : "latest", ocr: false, protect: false });
          busy = ""; setShot(p); refresh(); await ocr(); return;
        } else if (s === "again") { setShot(null); }
        else if (s === "settings") { openSettings(ctx); return; }
        else if (s === "device") { closeSheet(); try { window.WarmthOS.nav(new URL("os/Device.html", document.baseURI).href, {}); } catch { /* 略過 */ } return; }
        else if (s === "appinfo") { const n = native(); if (n) await n.openAppSettings(); }
        else if (s === "send" && shot && !shot.excluded) {
          busy = "send"; refresh();
          await send({ conversationId: ctx.conversationId, characterId: ctx.characterId, shot, caption: ctx.__cap || "", text: editText != null ? editText : shot.text, removeAfter, confirmRisk: okRisk, mode, lang, replyAs });
          sent = true;
          closeSheet();
          if (typeof ctx.onSent === "function") try { ctx.onSent(); } catch { /* 略過 */ }
          return;
        }
      } catch (ex) {
        if (!(ex && ex.code === "cancel")) note = String((ex && ex.message) || ex || "沒有成功");
        if (ex && ex.code === "notifications") noteAct = "appinfo";
      }
      busy = ""; refresh();
    });
    // App 版：從別的 App 回來時，如果正在看又還沒有畫面，自動拿「回來之前」的那一幕
    const onVis = () => {
      if (document.visibilityState !== "visible" || sheet !== el || shot || S.mode !== "live" || !caps.native) return;
      setTimeout(() => { if (sheet === el && !shot) el.querySelector('[data-s="grab"]')?.click(); }, 450);
    };
    document.addEventListener("visibilitychange", onVis);
    if (shot && !paused()) ocr();   // 分享進來的圖：一打開就在裝置上辨識、塗黑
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
      const g = C.glance, pf = platform(), dv = device();
      const who = ctx.conversationId ? String(ctx.name || "TA") : g.name || "";
      let h = "<h3>螢幕感知</h3>";
      h += '<div class="yw-scr-state"><span class="yw-scr-dot' + (S.mode === "live" ? " live" : "") + '" aria-hidden="true"></span>' + (S.mode === "live" ? "TA 正在看" + (S.since ? "（" + new Date(S.since).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" }) + " 開始）" : "") : S.mode === "starting" ? "正在開始…" : "沒有在看") +
        (S.mode !== "idle" ? '<button type="button" class="yw-scr-b2 sm" data-g="stop">停止</button>' : "") + "</div>";
      h += "<h4>陪我做事：TA 隔一段時間看一眼</h4>";
      h += '<div class="yw-scr-seg" role="radiogroup" aria-label="多久看一眼"><button type="button" role="radio" data-g="min" data-v="0" aria-checked="' + !g.on + '">關</button>' +
        GLANCE_MINUTES.map((m) => '<button type="button" role="radio" data-g="min" data-v="' + m + '" aria-checked="' + (g.on && g.minutes === m) + '">' + m + " 分</button>").join("") + "</div>";
      h += '<p class="yw-scr-hint">' + (who ? "看的人：" + esc(who) + "。" : "要從聊天室打開這裡，才知道是哪位 TA 看。") +
        (caps.native
          ? (pf === "ios"
            ? "iPhone／iPad 上，你在別的 App 時餘溫會被系統暫停，TA 沒辦法定時看。改成：你回到餘溫時，如果離上一眼已經超過這裡設定的時間，TA 看一眼你回來之前的畫面。"
            : "你在餘溫裡的時候 TA 不看；切到別的 App 才會看。")
          : caps.display ? "網頁版要先在電腦瀏覽器分享一個視窗才有用。" : "這台裝置的網頁版沒有持續的畫面，用不到這個功能。") +
        "每一眼連畫面和辨識出的字一起傳；有卡號或驗證碼卻認不出位置的那一眼會跳過。TA 回完就從聊天拿掉；一小時最多 " + GLANCE_PER_HOUR + " 次。</p>";
      if (pf === "android" && caps.native) {
        const a = caps.accessibility || {};
        h += "<h4>認出 App、讀畫面上的字（Android 無障礙）</h4>";
        h += '<p class="yw-scr-hint">系統設定裡的餘溫無障礙服務：' + (a.enabled ? "已開啟" : "還沒開啟") + "。打開之後，只有在讓 TA 看的時候，餘溫才會認出你在哪個 App——排除名單靠它（包括鍵盤彈出、分割畫面、子母畫面）。不會替你點任何東西。" +
          "自己裝的 APK 第一次要先到「應用程式資訊 → 右上 ⋮ → 允許受限制的設定」。</p>";
        h += '<label class="yw-scr-sw"><input type="checkbox" data-g="text"' + (C.readText ? " checked" : "") + "><span>讀文字：把畫面上的字和你正在用的 App 名稱交給 TA（密碼欄位一律跳過）</span></label>";
        h += '<div class="yw-scr-row"><button type="button" class="yw-scr-b2" data-g="appinfo">應用程式資訊</button><button type="button" class="yw-scr-b2" data-g="a11y">無障礙設定</button></div>';
      }
      h += "<h4>不看的 App（關鍵字）</h4>";
      h += '<div class="yw-scr-chips">' + C.exclude.map((k, i) => '<span class="yw-scr-chip">' + esc(k) + '<button type="button" data-g="del" data-i="' + i + '" aria-label="移除 ' + esc(k) + '">×</button></span>').join("") + "</div>";
      h += '<div class="yw-scr-row"><label class="yw-scr-field grow"><span class="sr">新增排除關鍵字</span><input data-g="kw" maxlength="40" placeholder="例如：國泰、LINE Pay、com.example"></label><button type="button" class="yw-scr-b2 sm" data-g="add">加入</button></div>';
      h += '<p class="yw-scr-hint">比對 App 名稱和套件名稱。' + (pf === "android" && caps.native
        ? "要在系統設定打開上面的無障礙服務，才認得出你在哪個 App；沒開的話，開始時請在系統視窗選「單一 App」。"
        : pf === "ios" && caps.native ? "iPhone／iPad 不會告訴 App 你在用哪個 App，所以這份名單在 iOS 上沒辦法自動擋；看銀行或密碼前請先停止廣播。"
        : dv === "desktop" ? "網頁版是你自己分享的視窗或選的截圖，名單擋不到；請不要分享有銀行、密碼的視窗。" : "網頁版是你自己選的截圖，名單擋不到；請不要選有銀行、密碼的截圖。") + '<button type="button" class="yw-scr-link" data-g="reset">恢復預設</button></p>';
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
          if (v && !C.exclude.includes(v)) save({ exclude: C.exclude.concat([v]).slice(0, 80) });
        } else if (g === "reset") save({ exclude: DEFAULT_EXCLUDE.slice() });
        else if (g === "a11y" && n) await n.openAccessibilitySettings();
        else if (g === "appinfo" && n) await n.openAppSettings();
      } catch (ex) { note = String((ex && ex.message) || ex); }
      el.__refresh();
    });
    el.addEventListener("change", (e) => {
      const g = e.target.dataset && e.target.dataset.g;
      if (g === "text") save({ readText: !!e.target.checked });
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
  // 上次傳給 TA 的畫面還沒從聊天拿掉（傳完就重新整理、App 被系統收掉）：等後端準備好再補做
  setTimeout(flushPending, 4000);

  window.YWScreen = Object.freeze({
    version: 2,
    get status() { return status(); },
    can, start, stop, snapshot, pickImage, recognize, recognizeLocal, release, on, send,
    openShare, openSettings, glance,
    /** Android 返回鍵：有面板就先關面板 */
    handleBack() { if (sheet) { closeSheet(); return true; } return false; },
  });
})();
