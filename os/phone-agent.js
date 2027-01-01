/* WARMTH OS：讓 TA 操作／鎖住手機（外殼頁載入，掛在 top 的 window.YWPhoneAgent 與 window.YWPhoneActions）
   ──────────────────────────────────────────────────────────────
   誠實的範圍：餘溫是網頁，瀏覽器不能控制、鎖住你真的 iPhone／Android。
   這裡控制的是「餘溫裡的手機」（WARMTH OS 這支虛擬手機）：打開裡面的 App、寫備忘、設鬧鐘與計時、放歌、換主題、跳提醒、鎖住虛擬手機。
   唯一碰到真手機系統鎖的是 Android App 版的「鎖機時也鎖住真的手機螢幕」（見下面「真的手機螢幕」一節）：
   她自己打開、自己在系統畫面授權裝置管理員之後，餘溫的鎖屏出現時順便叫 DevicePolicyManager.lockNow() 關掉螢幕。
   系統鎖只是關螢幕、要她自己的密碼才回得來，擋不住她；餘溫裡的鎖屏與緊急解鎖照舊。iPhone 不允許 App 鎖手機。
   （phone-harness 那種從電腦用 adb／iPhone 鏡像輸出操作手機的做法，在手機上的 App 裡用不了，不走那條路。）

   全部預設關閉，每位角色分開授權：
     - 允許 TA 操作手機：AI 的系統提示才會加上可用動作清單；TA 在回覆最後加 [[手機 鬧鐘=07:30 備註=起床]] 這種標記
     - 允許 TA 鎖手機：同上，多一個 [[手機 鎖機=15 條件=跟我說晚安 留言=…]]
   前端收到 TA 的訊息時解析標記，只執行「白名單內、這位角色已授權、這類動作有開」的動作；
   執行前在畫面上跳一張「TA 想幫你……」小卡（每次問我／直接執行），執行後顯示結果，全部記在本機紀錄。
   鎖機：全螢幕鎖屏（TA 頭像＋留言＋解鎖時間或條件），永遠有「緊急解鎖」（長按 3 秒或輸入確認文字）；
         鎖住時來電、鬧鐘、通話照常（通話畫面打開時鎖屏自動讓開）；單次時長與每天次數有上限。
   夜間門禁（參考 Operit 的 night-curfew）：使用者自己設時段，到點由 TA 提醒，可以「再五分鐘」一次，之後鎖機；
         有 60 秒測試鎖機；紀錄存本機、可清除。

   動作執行層 window.YWPhoneActions（為之後做成原生 App 留的介面）：
     每個動作有統一描述 { id, key（標記用的中文字）, name, params（參數 schema）, perm（operate｜lock）, cat（設定裡的分類）, web, native }
     native：false＝只有網頁做（操作虛擬手機）；true＝App 版也會碰真的手機；["android"]＝只有這些平台的 App 版會多做一步。
     執行時先問 adapter：網頁版 adapter 操作 WARMTH OS 虛擬手機；原生 adapter 目前沒有動作（YWPhoneActions.useNative 留著），之後原生版要接的東西：
       Android：
         - 鎖螢幕：DevicePolicyManager.lockNow()——已做（原生外掛 WarmthPhone＋裝置管理員 WarmthAdminReceiver，她在系統畫面授權）。
           不走 adapter：鎖機一律由網頁版鎖住虛擬手機（誰鎖的、條件、解鎖時間、緊急解鎖），鎖屏出現後才另外關掉真的螢幕。
         - 讀 App 使用時間：UsageStatsManager（PACKAGE_USAGE_STATS，要使用者到「使用情況存取權」手動開）
         - 開別的 App：PackageManager.getLaunchIntentForPackage → startActivity（Android 11 起要在 manifest 宣告 <queries>）
         - 藏／限制 App：只有 Device Owner（DevicePolicyManager.setApplicationHidden / setPackagesSuspended）或 Shizuku 一類 shell 權限做得到
         - 鬧鐘：AlarmClock.ACTION_SET_ALARM／ACTION_SET_TIMER 的 Intent（系統時鐘 App 接手）
         - 通知：Capacitor Local Notifications 外掛
       iOS：
         - 系統「不允許」一般 App 鎖手機，也不能打開或操作其他 App（除了 URL scheme 跳轉，且要使用者確認）
         - 限制 App 只能用 Screen Time API（FamilyControls／ManagedSettings／DeviceActivity），需要 Apple 核准的特別授權，且只能「擋」不能「操作」
         - 鬧鐘：iOS 26 的 AlarmKit，或引導使用者用「捷徑」；計時與提醒可用本機通知
     權限開關、每次詢問的設計網頁與原生共用；原生版第一次用某項系統權限時，要先在 App 裡說明用途再跳系統授權。 */
(() => {
  "use strict";
  if (window.YWPhoneAgent) return;

  const LS = "yw_phone_v1";
  const html = document.documentElement;
  const OS = () => window.WarmthOS || null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeImg = (u) => (typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : "");
  const p2 = (n) => String(n).padStart(2, "0");
  const hm = (ts) => { const d = new Date(ts); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };
  const dayKey = (d = new Date()) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const toast = (t) => { try { OS() && OS().toast(t); } catch { /* 略過 */ } };

  /* ---------- 設定與紀錄（全部在這台裝置） ---------- */
  const DEF = {
    chars: {},                       // { [characterId]: { operate, lock } }
    confirm: "ask",                  // ask＝每次問我；auto＝直接執行
    cats: { open: true, note: true, alarm: true, music: true, theme: true, notify: true },
    lockMax: 30, lockPerDay: 3,
    curfew: { on: false, from: "01:00", to: "07:00", by: "", night: "", state: "", snoozeUntil: 0 },
    lock: null,                      // { until, by, note, cond, kind:'ta'|'curfew'|'test', at }
    lockCount: { day: "", n: 0 },
    alarms: [],                      // TA 設的鬧鐘 [{ id, at, label, by }]
    log: [],                         // [{ at, by, kind, text, ok }]
  };
  function load() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(LS) || "null"); } catch { o = null; }
    const s = Object.assign({}, DEF, o && typeof o === "object" ? o : {});
    s.chars = s.chars && typeof s.chars === "object" ? s.chars : {};
    s.cats = Object.assign({}, DEF.cats, s.cats || {});
    s.curfew = Object.assign({}, DEF.curfew, s.curfew || {});
    s.lockCount = Object.assign({}, DEF.lockCount, s.lockCount || {});
    s.alarms = Array.isArray(s.alarms) ? s.alarms : [];
    s.log = Array.isArray(s.log) ? s.log : [];
    s.lockMax = Math.max(1, Math.min(120, Number(s.lockMax) || 30));
    s.lockPerDay = Math.max(1, Math.min(10, Number(s.lockPerDay) || 3));
    return s;
  }
  let S = load();
  const listeners = new Set();
  function persist() {
    try { localStorage.setItem(LS, JSON.stringify(S.lock?.auto ? { ...S, lock: null } : S)); } catch { /* 空間不夠就只影響這次 */ }
    for (const fn of listeners) { try { fn(); } catch { /* 略過 */ } }
    try { window.dispatchEvent(new CustomEvent("yw-phone-change")); } catch { /* 略過 */ }
  }
  function log(kind, by, text, ok) {
    S.log.unshift({ at: Date.now(), by: by || "", kind, text: String(text || "").slice(0, 120), ok: ok !== false });
    if (S.log.length > 120) S.log.length = 120;
    persist();
  }
  // Physical-device grants must not follow a cloud save, a character export or a different login.
  function account() {
    try {
      const user = JSON.parse(localStorage.getItem("yowen_supabase_auth_v1"))?.user?.id;
      return user || "local:" + (JSON.parse(localStorage.getItem("yowen_session"))?.id || "guest");
    } catch { return ""; }
  }
  const initialAccount = account();
  const grantKey = "warmth.local.remote-grants." + initialAccount;
  function grants() {
    try {
      const list = JSON.parse(localStorage.getItem(grantKey));
      return initialAccount && initialAccount === account() && Array.isArray(list) ? list : [];
    } catch { return []; }
  }
  // This opt-in belongs only to the current account on this device. It never
  // enables automatic execution of other actions, or the Android screen lock.
  const breakKey = "warmth.local.ai-lock.v1." + encodeURIComponent(initialAccount) + ".";
  const grantFor = id => breakKey + "role." + encodeURIComponent(id);
  const ownerHere = () => !!initialAccount && initialAccount !== "local:guest" &&
    account() === initialAccount && window.WarmthExtras?.current() === true;
  function breakGrant(id) {
    if (!id || !ownerHere()) return null;
    try {
      const g = JSON.parse(localStorage.getItem(grantFor(id)));
      if (g?.token && Number.isInteger(g.minutes) && g.minutes >= 1 && g.minutes <= 30) return g;
    } catch { /* no access */ }
    return null;
  }
  const nonce = () => crypto.getRandomValues(new Uint32Array(4)).join("-");
  function breakInfo(id) {
    const g = breakGrant(id);
    const used = S.lockCount.day === dayKey() ? S.lockCount.n : 0;
    return { enabled: !!g, minutes: Math.min(g?.minutes || 5, S.lockMax), max: Math.min(30, S.lockMax),
      remaining: Math.max(0, S.lockPerDay - used), perDay: S.lockPerDay, legacy: !!S.chars[id]?.lock };
  }
  async function setBreak(id, minutes, signal) {
    if (!ownerHere() || !id) throw Error("請登入後重新開啟餘溫。");
    if (minutes !== 0) {
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > Math.min(30,S.lockMax)) throw Error("請檢查休息時間。");
      const roles = await window.WarmthExtras.local("/api/characters?view=duo");
      if (signal?.aborted) return;
      if (!ownerHere() || !roles.some(c => c.id === id && c.kind !== "npc" && !c.data?.sandbox && !c.data?.blocked))
        throw Error("無法授權這個角色。");
      localStorage.setItem(grantFor(id), JSON.stringify({ token: nonce(), minutes }));
      if (S.chars[id]?.lock) S.chars[id].lock = false;
    } else localStorage.removeItem(grantFor(id));
    if (S.lock?.auto && S.lock.by === id) unlock("cancel", "已變更休息授權");
    log("perm", id, minutes ? "允許在餘溫內發起休息，最多 " + minutes + " 分鐘" : "已撤銷自動休息授權", true);
  }
  let lockEpoch = 0;
  const mayRest = () => !S.lock && !document.hidden && !inCall() && !dev()?.privacy?.paused &&
    !window.WarmthNotify?.isOpen?.() && !window.WarmthSwitcher?.isOpen?.() &&
    !html.classList.contains("wos-legacy") && !document.querySelector("dialog[open]") &&
    (S.lockCount.day !== dayKey() || S.lockCount.n < S.lockPerDay);
  // Capture consent before generation. Only the final, successful, private chat
  // generation can consume it. OS notifications and imported messages cannot.
  function prepareBreak(chat, by) {
    const g = breakGrant(by);
    if (!g || !window.WarmthExtras.sameRole(chat, by) || !mayRest()) return null;
    const max = Math.min(S.lockMax, g.minutes), epoch = lockEpoch;
    let used = false;
    return {
      prompt: "\n【餘溫休息】你可以在對方想休息或已約好休息時，主動在回覆末尾附上 [[手機 休息=" + Math.min(5,max) +
        "]]，分鐘填 1 到 " + max + " 的整數。只暫停餘溫，對方隨時可以退出或申請提早結束。不設條件、不施壓、不索取資料。對方拒絕、需要幫助或有緊急情況時禁止發起。",
      finish(text) {
        if (used || epoch !== lockEpoch) return;
        used = true;
        const marks = parseMarks(text);
        const match = marks.length === 1 && marks[0].raw.match(/^\[\[\s*手機\s+休息\s*=\s*([1-9]\d{0,2})\s*\]\]$/);
        if (!match || !String(text).trimEnd().endsWith(marks[0].raw) || !mayRest() || breakGrant(by)?.token !== g.token) return;
        const minutes = Math.min(max, Number(match[1]));
        const result = lockStart({ by, minutes, kind: "ta", auto: g.token, chat: chat.id });
        if (result.ok) log("lock", by, "餘溫休息 " + minutes + " 分鐘", true);
      }
    };
  }
  const validBreak = L => L?.auto && L.auto === breakGrant(L.by)?.token &&
    Number.isFinite(L.at) && Number.isFinite(L.until) && L.until > Date.now() &&
    L.kind === "ta" && !L.real && L.at <= Date.now() && L.until <= L.at + 30 * 60000;
  // Keep only the timer in this tab on reload. Never sync an active break,
  // a pending request or an answer with the general phone preferences.
  function restoreBreak() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(breakKey + "active"));
      if (!S.lock && validBreak(saved)) S.lock = saved;
      else sessionStorage.removeItem(breakKey + "active");
    } catch { /* session storage disabled */ }
  }

  const perm = (id) => Object.assign({ operate: false, lock: false }, S.chars[id] || {}, { device: grants().includes(id) });
  /* 她真的這台裝置（WARMTH Remote）：工具登記表、權限閘門、一步一步的執行迴圈都在 yw-phone-tools.js；這裡只負責標記、小卡與每位角色的授權 */
  const tools = () => window.YWPhoneTools || null;

  /* ---------- 角色（名字、頭像、對話） ---------- */
  const chars = new Map();
  let charsAt = 0, charsP = null;
  function loadChars(force) {
    if (charsP) return charsP;
    if (!force && chars.size && Date.now() - charsAt < 60000) return Promise.resolve(chars);
    charsP = window.fetch("/api/characters?view=duo", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((list) => {
      if (Array.isArray(list)) { chars.clear(); for (const c of list) if (c && c.id && c.kind !== "npc") chars.set(c.id, { id: c.id, name: String(c.name || "TA"), avatar: safeImg(c.avatar) }); charsAt = Date.now(); }
      return chars;
    }).catch(() => chars).finally(() => { charsP = null; });
    return charsP;
  }
  const who = (id) => chars.get(id) || { id: id || "", name: "TA", avatar: "" };
  const av = (c, cls) => c.avatar ? `<span class="${cls || "ywp-av"}"><img alt="" src="${esc(c.avatar)}"></span>` : `<span class="${cls || "ywp-av"}" aria-hidden="true">${esc(Array.from(c.name || "T").slice(-1)[0])}</span>`;
  const rooms = () => window.fetch("/api/conversations", { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])).then((list) => (Array.isArray(list) ? list : []));
  const roomOf = (cid) => rooms().then((list) => list.find((c) => c.id === cid) || null).catch(() => null);
  function convOf(id) {
    return rooms().then((list) => list.find((c) => c.type === "direct" && c.members && c.members[0] === id) || null).catch(() => null);
  }

  /* ============================================================
     動作描述與執行層（YWPhoneActions）
     ============================================================ */
  const APPS = {   // 允許打開的 App（只限 WARMTH OS 裡的畫面）
    "音樂": "Music", "備忘錄": "Notes", "備忘": "Notes", "時鐘": "Clock", "鬧鐘": "Clock", "手帳": "Diary", "相簿": "Photos", "心情日曆": "Mood",
    "信箱": "Letters", "錢包": "Wallet", "朋友圈": "Moments", "相機": "Camera", "桌寵": "Pet", "聊天": "Main", "設定": "Settings", "一起看書": "Read",
  };
  const PLAIN = new Set(["Camera", "Pet", "Read", "Voice", "PhoneAgent"]);
  const pageURL = (p) => new URL("os/" + p + (PLAIN.has(p) ? ".html" : ".dc.html"), document.baseURI).href;
  const THEMES = { "深藍夢境": "abyss", "蒸汽夢境": "vapor", "冬日奇蹟之樹": "christmas", "聖誕": "christmas", "巧克力情書": "valentine", "情人節": "valentine", "薔薇夜宴": "gothic", "紫晶之心": "amethyst", "紫晶": "amethyst", "跟著節日": "auto" };
  const CATS = [
    ["open", "打開 App", "TA 可以幫你打開音樂、備忘錄、時鐘、手帳…"],
    ["note", "寫備忘", "在備忘錄寫一條（標明是 TA 寫的）"],
    ["alarm", "鬧鐘與計時", "幫你設鬧鐘、開始計時"],
    ["music", "放一首歌", "從「一起聽」的歌單裡挑一首播放"],
    ["theme", "換主題", "換手機的桌布與主題"],
    ["notify", "提醒通知", "在靈動島跳一則提醒"],
  ];
  const ACTIONS = [
    { id: "openApp", key: "打開", name: "打開 App", cat: "open", perm: "operate", params: { app: { type: "enum", of: Object.keys(APPS) } }, web: true, native: false },
    { id: "addNote", key: "備忘", name: "寫備忘", cat: "note", perm: "operate", params: { text: { type: "string", max: 200 } }, web: true, native: false },
    { id: "setAlarm", key: "鬧鐘", name: "設鬧鐘", cat: "alarm", perm: "operate", params: { time: { type: "time" }, label: { type: "string", max: 24 } }, web: true, native: false },
    { id: "setTimer", key: "計時", name: "計時", cat: "alarm", perm: "operate", params: { minutes: { type: "number", min: 1, max: 180 }, label: { type: "string", max: 24 } }, web: true, native: false },
    { id: "playMusic", key: "放歌", name: "放歌", cat: "music", perm: "operate", params: { title: { type: "string", max: 60 } }, web: true, native: false },
    { id: "setTheme", key: "主題", name: "換主題", cat: "theme", perm: "operate", params: { theme: { type: "enum", of: Object.keys(THEMES) } }, web: true, native: false },
    { id: "notify", key: "通知", name: "提醒通知", cat: "notify", perm: "operate", params: { text: { type: "string", max: 80 } }, web: true, native: false },
    // 鎖機：一律鎖住虛擬手機；Android App 版她打開「鎖機時也鎖住真的手機螢幕」並授權後，鎖屏出現時另外關掉真的螢幕（iPhone 做不到）
    { id: "lockPhone", key: "鎖機", name: "鎖手機", cat: "lock", perm: "lock", params: { minutes: { type: "number", min: 1, max: 120 }, cond: { type: "string", max: 30 }, note: { type: "string", max: 80 } }, web: true, native: ["android"] },
    // 解鎖只解開虛擬手機：真的手機的系統鎖只有她自己的密碼解得開，App 不能替她解
    { id: "unlockPhone", key: "解鎖", name: "解鎖手機", cat: "lock", perm: "lock", params: {}, web: true, native: false },
    // 打開她手機上真的 App（抖音、小紅書…）：一律跳卡片讓她自己按「打開」（iPhone 要在她點的那一下裡開），經過 YWDevice（「幫妳打開別的 App」開關）
    { id: "openRealApp", key: "開啟", name: "打開手機上的 App", cat: "open", perm: "operate", params: { app: { type: "realapp" } }, web: true, native: true },
  ];
  const BY_KEY = new Map(ACTIONS.map((a) => [a.key, a]));
  const BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));
  /* 她手機上真的 App（YWDevice 的對照表）：名字或代號都認得 */
  const dev = () => window.YWDevice || null;
  const REAL_TOP = ["douyin", "xhs", "bilibili", "youtube", "tiktok", "instagram", "threads", "weibo", "netflix", "spotify", "netease", "line"];
  function realApp(v) {
    const D = dev(), k = String(v || "").trim().toLowerCase();
    if (!D || !k) return null;
    const list = D.apps.catalog || [];
    return list.find((x) => x.id === k || String(x.name).toLowerCase() === k) || list.find((x) => String(x.name).toLowerCase().replace(/\s+/g, "") === k.replace(/\s+/g, "")) || null;
  }
  const realAppsOn = () => { try { const D = dev(); return !!(D && D.privacy.enabled("apps.open")); } catch { return false; } };
  const realAppNames = () => { const D = dev(); const list = D ? D.apps.catalog : []; return REAL_TOP.map((id) => list.find((x) => x.id === id)).filter(Boolean).map((x) => x.name); };

  /** 解析 [[手機 鬧鐘=07:30 備註=起床]] → { action, params, raw }；不是手機標記回 null */
  const MARK_RE = /\[\[\s*手機\s+([^\]]*?)\s*\]\]/g;
  function parseMarks(text) {
    const out = [];
    String(text || "").replace(MARK_RE, (raw, body) => {
      const paired = /^跨機\s+/.test(body);
      if (paired) body = body.replace(/^跨機\s+/, "");
      const plain = body.match(/^(複製|文字檔)\s*=\s*([\s\S]*)$/);
      if (plain) { out.push({ raw, paired, kv: [[plain[1], plain[2]]] }); return ""; }
      const kv = [];
      // 只有「已知的鍵」才當作分隔點，其他的「=」都屬於值（例如留言裡寫了 a=b）
      const keys = ["備註", "標籤", "條件", "留言"].concat(tools() ? tools().markKeys : []);
      const first = body.match(/^\s*([^\s=]+)\s*=\s*/);
      if (first) {
        const rest = body.slice(first[0].length);
        const re = new RegExp("(?:^|\\s+)(" + keys.join("|") + ")\\s*=\\s*", "g");
        const marks = []; let m;
        while ((m = re.exec(rest))) marks.push({ k: m[1], at: m.index, end: re.lastIndex });
        kv.push([first[1].trim(), (marks.length ? rest.slice(0, marks[0].at) : rest).trim()]);
        marks.forEach((mk, i) => kv.push([mk.k, rest.slice(mk.end, marks[i + 1] ? marks[i + 1].at : rest.length).trim()]));
      }
      if (!kv.length && body.trim()) kv.push([body.trim(), ""]);
      out.push({ raw, kv, paired });
      return "";
    });
    return out.map(toCall);
  }
  function toCall(m) {
    const first = m.kv[0] || ["", ""], rest = Object.fromEntries(m.kv.slice(1));
    if (m.paired) {
      const tc = tools()?.fromMark(first[0], first[1], rest);
      return { raw: m.raw, paired: true, tool: tc?.tool || "", key: first[0], params: tc?.params || {} };
    }
    let a = BY_KEY.get(first[0]);
    if (a && a.id === "openApp" && !APPS[first[1]] && realApp(first[1])) a = BY_ID.get("openRealApp");
    if (!a) {
      // 不是虛擬手機的動作：看是不是真裝置的工具（[[手機 手電筒=開]]、[[手機 電量]]…）
      const tc = tools() ? tools().fromMark(first[0], first[1], rest) : null;
      if (tc) return { raw: m.raw, action: null, key: first[0], params: tc.params, tool: tc.tool, toolError: tc.error || "" };
      return { raw: m.raw, action: null, key: first[0], params: {} };
    }
    const v = first[1], p = {};
    if (a.id === "openApp" || a.id === "openRealApp") p.app = v;
    else if (a.id === "addNote") p.text = v;
    else if (a.id === "setAlarm") { p.time = v; p.label = rest["備註"] || rest["標籤"] || ""; }
    else if (a.id === "setTimer") { p.minutes = v; p.label = rest["備註"] || ""; }
    else if (a.id === "playMusic") p.title = v.replace(/^《|》$/g, "");
    else if (a.id === "setTheme") p.theme = v;
    else if (a.id === "notify") p.text = v;
    else if (a.id === "lockPhone") { p.minutes = v; p.cond = rest["條件"] || ""; p.note = rest["留言"] || ""; }
    return { raw: m.raw, action: a, key: first[0], params: p };
  }
  const stripMarks = (t) => String(t || "").replace(MARK_RE, "").replace(/[ \t]+\n/g, "\n").trim();

  /** 依 schema 驗證參數；錯了回 { error } */
  function validate(a, p) {
    const o = {};
    for (const [k, sc] of Object.entries(a.params)) {
      let v = p[k];
      if (sc.type === "string") { v = String(v || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, sc.max || 80); if (!v && (k === "text" || k === "title")) return { error: "內容是空的" }; }
      else if (sc.type === "number") { v = Math.round(Number(String(v || "").replace(/[^\d.]/g, ""))); if (!(v >= sc.min)) return { error: "時間不對" }; v = Math.min(v, sc.max); }
      else if (sc.type === "time") { const m = String(v || "").replace("：", ":").match(/^(\d{1,2}):(\d{2})$/); if (!m || +m[1] > 23 || +m[2] > 59) return { error: "時間格式不對" }; v = p2(+m[1]) + ":" + m[2]; }
      else if (sc.type === "enum") { v = String(v || "").trim(); if (sc.of.indexOf(v) < 0) return { error: "「" + v + "」不在可以用的清單裡" }; }
      else if (sc.type === "realapp") { const ra = realApp(v); if (!ra) return { error: "「" + String(v || "").trim() + "」不在可以打開的 App 清單裡" }; v = ra.id; }
      o[k] = v;
    }
    return { params: o };
  }
  /** 人看的描述：「設一個 07:30 的鬧鐘（起床）」 */
  function describe(a, p) {
    switch (a.id) {
      case "openApp": return "打開「" + p.app + "」";
      case "openRealApp": { const ra = realApp(p.app); return "打開「" + (ra ? ra.name : p.app) + "」"; }
      case "addNote": return "在備忘錄寫下「" + p.text + "」";
      case "setAlarm": return "設一個 " + p.time + " 的鬧鐘" + (p.label ? "（" + p.label + "）" : "");
      case "setTimer": return "開始 " + p.minutes + " 分鐘的計時" + (p.label ? "（" + p.label + "）" : "");
      case "playMusic": return "放《" + p.title + "》";
      case "setTheme": return "把手機換成「" + p.theme + "」";
      case "notify": return "提醒你：" + p.text;
      case "lockPhone": return "把手機鎖 " + Math.min(p.minutes, S.lockMax) + " 分鐘" + (p.cond ? "，解鎖條件：" + p.cond : "");
      case "unlockPhone": return "把手機解鎖";
      default: return a.name;
    }
  }

  /* ---------- 網頁版 adapter：操作 WARMTH OS 虛擬手機 ---------- */
  const webAdapter = {
    id: "web",
    supports: (id) => !!(BY_ID.get(id) && BY_ID.get(id).web),
    run(id, p, ctx) {
      const by = ctx.by, nm = who(by).name;
      switch (id) {
        case "openRealApp": {
          const D = dev(), ra = realApp(p.app);
          if (!D || !ra) return { ok: false, text: "打不開「" + p.app + "」" };
          return D.apps.open(ra.id, { by, byName: nm }).then((r) => {
            if (r && r.ok && r.via === "web") return { ok: true, title: "打開「" + ra.name + "」的網頁版了", text: "在新的分頁；回到這一頁，" + nm + " 還在" };
            if (r && r.ok) return { ok: true, title: "打開「" + ra.name + "」了", text: "回來的時候，" + nm + " 還在這裡" };
            if (r && r.code === "off") return { ok: false, title: "還沒打開這個功能", text: "到「我的 › 帳號與安全 › 這台手機」打開「幫妳打開別的 App」，" + nm + " 才能幫妳開", tap: () => { const O = OS(); if (O) O.nav(new URL("os/Device.html", document.baseURI).href, {}); } };
            const link = (r && (r.store || r.web)) || "";
            return { ok: false, title: "沒有打開「" + ra.name + "」", text: (r && r.code === "not-opened" ? "這支手機可能沒裝，或剛剛按了取消。" : (r && r.text) || "打不開。") + (link ? "「去看看」會打開" + (r.store ? " App Store" : "網頁版") : ""), tap: link ? () => { try { window.open(link, "_blank", "noopener"); } catch { /* 略過 */ } } : null };
          });
        }
        case "openApp": {
          const O = OS(), pg = APPS[p.app];
          if (!O || !pg) return { ok: false, text: "打不開「" + p.app + "」" };
          O.nav(pageURL(pg), {});
          return { ok: true, text: "已打開「" + p.app + "」" };
        }
        case "addNote": {
          const id2 = addNote(p.text, nm);
          if (!id2) return { ok: false, text: "沒有寫入，請確認備忘錄能開啟，並檢查裝置空間與權限" };
          return { ok: true, text: "已寫進備忘錄", tap: () => {
            if (window.YWIdn?.isCurrent?.() === false) return;
            // 只讓這個分頁接手，其他已開啟的備忘錄可以繼續編輯。
            try { sessionStorage.setItem("warmth.notes.open", JSON.stringify({ id: id2, at: Date.now() })); } catch { /* 仍可從清單開啟 */ }
            const O = OS(); if (O) O.nav(pageURL("Notes"), {});
          } };
        }
        case "setAlarm": {
          const [h, m] = p.time.split(":").map(Number), d = new Date();
          d.setHours(h, m, 0, 0);
          if (d.getTime() <= Date.now() + 15000) d.setDate(d.getDate() + 1);
          S.alarms = S.alarms.filter((x) => x.at > Date.now()).concat([{ id: "al" + Date.now().toString(36), at: d.getTime(), label: p.label || "鬧鐘", by, name: nm }]).slice(-12);
          persist();
          const same = dayKey(d) === dayKey();
          return { ok: true, text: (same ? "今天 " : "明天 ") + p.time + " 會響" + (p.label ? "（" + p.label + "）" : "") };
        }
        case "setTimer": {
          const isl = window.WarmthIsland;
          const ms = p.minutes * 60000;
          if (isl && isl.timer && isl.timer.sync) { isl.timer.sync({ run: true, paused: false, total: ms, endAt: Date.now() + ms, left: ms }); return { ok: true, text: p.minutes + " 分鐘計時開始了，靈動島看得到" }; }
          return { ok: false, text: "計時器還沒準備好" };
        }
        case "playMusic": {
          const A = window.__ywAudio;
          const list = A && A.tracks ? A.tracks : [];
          const q = p.title.toLowerCase();
          const t = list.find((x) => String(x.name || "").toLowerCase() === q) || list.find((x) => String(x.name || "").toLowerCase().indexOf(q) >= 0 || q.indexOf(String(x.name || "").toLowerCase()) >= 0);
          if (!t) return { ok: false, text: "歌單裡找不到《" + p.title + "》" };
          try { A.playTrack(t.id); } catch { return { ok: false, text: "這首歌放不出來" }; }
          return { ok: true, text: "正在放《" + t.name + "》" };
        }
        case "setTheme": {
          const O = OS();
          if (!O || !O.setTheme) return { ok: false, text: "換不了主題" };
          O.setTheme(THEMES[p.theme]);
          return { ok: true, text: "已換成「" + p.theme + "」" };
        }
        case "notify": {
          const isl = window.WarmthIsland;
          if (isl && isl.note) isl.note(nm + "：" + p.text); else toast(nm + "：" + p.text);
          return { ok: true, text: "已跳出提醒" };
        }
        case "lockPhone": {
          if (!perm(by).lock || breakGrant(by)) return { ok: false, text: "鎖手機授權已變更" };
          const r = lockStart({ by, minutes: p.minutes, cond: p.cond, note: p.note, kind: "ta" });
          return r.ok ? { ok: true, text: "手機鎖到 " + hm(S.lock.until) } : r;
        }
        case "unlockPhone": {
          if (!S.lock) return { ok: true, text: "手機本來就沒鎖" };
          if (S.lock.auto || S.lock.by !== by || S.lock.kind !== "ta") return { ok: false, text: "不能解開這次鎖定" };
          unlock("ta", nm + " 解開了");
          return { ok: true, text: "已解鎖" };
        }
      }
      return { ok: false, text: "不支援這個動作" };
    },
  };
  /* ---------- 原生 adapter（佔位）：現在沒有動作交給它，一律回「尚未支援」，見檔頭說明。
     鎖機不走這裡：虛擬手機的鎖屏一律由網頁版做，Android App 版另外關掉真的螢幕（下面「真的手機螢幕」）。 ---------- */
  let nativeAdapter = {
    id: "native",
    supports: () => false,
    run: (id) => ({ ok: false, text: "原生版還沒支援「" + ((BY_ID.get(id) || {}).name || id) + "」" }),
  };
  const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch { return false; } };
  function adapterFor(id) { return isNative() && nativeAdapter.supports(id) ? nativeAdapter : webAdapter; }

  /** 檢查這個動作能不能做：白名單、這位角色的授權、這類動作有沒有開、每天鎖機次數 */
  function gate(call, by) {
    if (!call.action) return { ok: false, text: "「" + (call.key || "未知") + "」不在允許的動作清單裡" };
    const a = call.action, pm = perm(by);
    if (a.perm === "lock" ? !pm.lock : !pm.operate) return { ok: false, text: who(by).name + " 沒有" + (a.perm === "lock" ? "鎖手機" : "操作手機") + "的權限" };
    if (a.cat !== "lock" && !S.cats[a.cat]) return { ok: false, text: "「" + (CATS.find((c) => c[0] === a.cat) || [0, a.name])[1] + "」這類動作已關閉" };
    const v = validate(a, call.params);
    if (v.error) return { ok: false, text: v.error };
    if (a.id === "openRealApp" && tools()) {
      if (tools().stopped) return { ok: false, text: "已經按了「停止所有操作」，到 WARMTH Remote 按「恢復」才可以" };
      if (!tools().apps.allowed(v.params.app)) return { ok: false, text: "這個 App 沒有在「可以打開的 App」裡打勾" };
    }
    if (a.id === "lockPhone") {
      if (S.lock) return { ok: false, text: "手機已經鎖著了" };
      if (S.lockCount.day === dayKey() && S.lockCount.n >= S.lockPerDay) return { ok: false, text: "今天的鎖機次數（" + S.lockPerDay + " 次）已經用完" };
    }
    return { ok: true, params: v.params };
  }
  function run(id, params, ctx) {
    const a = BY_ID.get(id);
    if (!a) return Promise.resolve({ ok: false, text: "不支援這個動作" });
    return Promise.resolve().then(() => adapterFor(id).run(id, params, ctx || {})).catch((e) => ({ ok: false, text: (e && e.message) || "沒有做成" }));
  }

  /* ---------- 備忘錄：直接寫進 warmth.notes（備忘錄 App 的資料） ---------- */
  function addNote(text, by) {
    let db;
    try {
      const raw = localStorage.getItem("warmth.notes");
      db = raw === null
        ? { v: 2, folders: [], tags: [], notes: [], tpls: [], sort: {}, view: "grid", pass: "", budget: 6000 }
        : JSON.parse(raw);
    } catch { return ""; }
    // 格式不明或舊版待轉換時，不能以空白備忘錄覆寫。
    if (db?.v !== 2 || !Array.isArray(db.notes) || db.notes.some(n => !n || !n.id || !Array.isArray(n.blocks))) return "";
    const now = Date.now(), id = "ta" + (crypto.randomUUID?.() || crypto.getRandomValues(new Uint32Array(4)).join("-"));
    const order = db.notes.reduce((m, n) => Math.min(m, Number(n.order) || 0), 1) - 1;
    db.notes.unshift({ id, title: by + " 幫你記的", folder: "", smart: "", pin: false, arch: false, lock: false, del: 0, tags: [], at: now, made: now, order, paper: "cream", remind: 0,
      blocks: [{ id: "b" + now.toString(36), t: "p", v: String(text) }, { id: "b" + now.toString(36) + "q", t: "quote", v: "—— " + by + "，" + hm(now) }], decos: [], share: {}, cmts: [], sugs: [] });
    try { localStorage.setItem("warmth.notes", JSON.stringify(db)); return id; } catch { return ""; }
  }

  /* ============================================================
     畫面層：放在手機的範圍裡（平板上是置中的手機卡片），在 OS 視窗之上、靈動島之下
     ============================================================ */
  let root = null, stage = null;
  function geom() {
    const W = window.innerWidth || 390, H = window.innerHeight || 844;
    if (W < 600) return { x: 0, y: 0, w: W, h: H, s: W / 390, r: 0 };
    const m = Math.round(Math.min(22, Math.max(10, H * 0.022))), h = H - m * 2, w = Math.min(W - m * 2, h * 390 / 844);
    return { x: (W - w) / 2, y: m, w, h, s: w / 390, r: Math.round(30 * w / 390) };
  }
  function place() {
    if (!root) return;
    const g = geom();
    Object.assign(root.style, { left: g.x + "px", top: g.y + "px", width: g.w + "px", height: g.h + "px", borderRadius: g.r + "px" });
    Object.assign(stage.style, { width: "390px", height: (g.h / g.s) + "px", transform: "scale(" + g.s + ")" });
    if(g.s>0)stage.style.setProperty('--break-touch',Math.ceil(44/g.s)+'px');
  }
  function themeSync() {
    if (!root) return;
    let t = "abyss";
    try { t = (OS() && OS().dreamTheme) || "abyss"; } catch { t = "abyss"; }
    root.setAttribute("data-t", t);
  }
  function build() {
    if (root || !document.body) return;
    const st = document.createElement("style");
    st.id = "ywp-agent-css";
    st.textContent = CSS;
    document.head.appendChild(st);
    root = document.createElement("div");
    root.id = "ywp-root";
    themeSync();
    window.addEventListener("storage", (e) => { if (e.key === "warmth.intro.settings") themeSync(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Tab" || e.key.indexOf("Arrow") === 0) root.removeAttribute("data-ptr"); }, true);
    root.addEventListener("pointerdown", () => root.setAttribute("data-ptr", "1"), true);
    root.setAttribute("data-ptr", "1");
    stage = document.createElement("div");
    stage.className = "ywp-stage";
    root.appendChild(stage);
    document.body.appendChild(root);
    place();
    window.addEventListener("resize", place);
  }
  function layer(cls) {
    build();
    const el = document.createElement("div");
    el.className = cls;
    stage.appendChild(el);
    return el;
  }
  const IC = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z" fill="currentColor" stroke="none"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  };

  /* ---------- 「TA 想幫你……」小卡（一次一張，排隊） ---------- */
  const cardQ = [];
  let cardEl = null, cardCur = null;
  /** 「停止所有操作」：還在問她的小卡收起來、排隊中的也不問了 */
  function dropAskCards() {
    for (let i = cardQ.length - 1; i >= 0; i--) if (cardQ[i].ask && cardQ[i].remote) cardQ.splice(i, 1)[0].onNo?.();
    if (cardCur && cardCur.ask && cardCur.remote && !cardCur.result) { cardCur.onNo?.(); cardCur.close?.(); }
  }
  function showCard(o) {   // { by, title, line, ask:bool, onYes, onNo, result:{ok,text,tap}, kind }
    cardQ.push(o);
    if (!cardEl && !cardCur) nextCard();
  }
  function nextCard() {
    const o = cardQ.shift();
    cardCur = o || null;
    if (!o) { cardEl = null; return; }
    loadChars().then(() => {
      if (o.signal?.aborted || (o.ask && o.remote && tools()?.stopped)) { o.onNo?.(); nextCard(); }
      else paintCard(o);
    });
  }
  /** 要你決定的小卡：新訊息的橫幅展開時讓到它下面，「誰想做什麼」才看得到。只往下讓、不縮回去，免得按鈕在手指下面跑掉 */
  function belowIsland(el) {
    const t = setInterval(() => {
      if (!el.isConnected || el.inert) return clearInterval(t);
      const isl = document.querySelector("#wos-island:not([hidden]) .isl.big:not(.gone)");
      if (!isl || !el.offsetWidth) return;
      const k = el.getBoundingClientRect().width / el.offsetWidth || 1, had = parseFloat(el.style.marginTop) || 0;
      const need = Math.ceil((isl.getBoundingClientRect().bottom + 8 - el.offsetParent.getBoundingClientRect().top) / k - (el.offsetTop - had));
      if (need > had && need < 220) el.style.marginTop = need + "px";
    }, 160);
  }
  function paintCard(o) {
    const c = o.actor || who(o.by);
    const el = layer("ywp-card" + (o.kind === "deny" ? " deny" : ""));
    cardEl = el; cardCur = o;
    el.setAttribute("role", o.ask ? "alertdialog" : "status");
    el.setAttribute("aria-label", c.name + (o.ask ? " 想幫你" : ""));
    const body = () => {
      if (o.result) {
        el.innerHTML = `<div class="ywp-cin">${av(c)}<div class="ywp-ct"><b>${esc(o.result.title || (o.result.ok ? c.name + " 做好了" : "沒有做成"))}</b><p>${esc(o.result.text)}</p></div>` +
          `<span class="ywp-cst ${o.result.ok ? "ok" : "bad"}">${o.result.ok ? IC.check : IC.x}</span></div>` +
          (o.result.tap ? `<div class="ywp-cact"><button type="button" class="ywp-b ghost" data-k="tap">去看看</button><button type="button" class="ywp-b" data-k="close">知道了</button></div>` : "");
        clearTimeout(el._t);
        el._t = setTimeout(close, o.result.tap ? 7000 : 3800);
        return;
      }
      el.innerHTML = `<div class="ywp-cin">${av(c)}<div class="ywp-ct"><small>${esc(o.title || c.name + " 想幫你")}</small><b>${esc(o.line)}</b>` +
        (o.preview ? '<pre class="ywp-preview">' + esc(o.preview) + '</pre>' : "") +
        (o.sub ? `<p>${esc(o.sub)}</p>` : "") + `</div></div>` +
        (o.ask ? `<div class="ywp-cact"><button type="button" class="ywp-b ghost" data-k="no">${esc(o.noText || "不用了")}</button><button type="button" class="ywp-b p" data-k="yes">${esc(o.yesText || "好，麻煩你")}</button></div>` : "");
      if (!o.ask) { clearTimeout(el._t); el._t = setTimeout(close, 4200); }
    };
    const close = () => {
      if (el.inert) return;
      el.inert = true;
      clearTimeout(el._t);
      el.classList.remove("on");
      setTimeout(() => { el.remove(); if (cardEl === el) { cardEl = null; nextCard(); } }, reduced() ? 0 : 260);
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-k]");
      if (!b || el.inert || (o.remote && o.ask && !e.isTrusted)) return;
      const k = b.getAttribute("data-k");
      if (k === "close") close();
      else if (k === "tap") { close(); try { o.result.tap(); } catch { /* 略過 */ } }
      else if (k === "no") { close(); o.onNo && o.onNo(); }
      else if (k === "yes") {
        b.disabled = true;
        Promise.resolve(o.onYes && o.onYes()).then((res) => {
          if (res && typeof res === "object") { o.result = res; body(); } else close();
        });
      }
    });
    o.close = close;
    o.rerender = body;
    body();
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
    if (o.ask) belowIsland(el);
    if (o.ask) setTimeout(() => { const f = el.querySelector(o.remote ? '[data-k="no"]' : '[data-k="yes"]'); if (f) try { f.focus({ preventScroll: true, focusVisible: false }); } catch { /* 略過 */ } }, 60);
  }

  const link = window.YWRemoteLink && tools() ? window.YWRemoteLink.browser({
    ask({ actor, title, line, preview, sub, signal, button }) {
      return new Promise((resolve) => {
        const card = { actor, by: actor.id, ask: true, remote: true, signal, title: actor.name + " · " + title,
          line, preview, sub, yesText: button, noText: "拒絕", onYes: () => resolve(true), onNo: () => resolve(false) };
        signal.addEventListener("abort", () => { card.close?.(); resolve(false); }, { once: true });
        showCard(card);
      });
    },
    notify(actor, r, tool) {
      showCard({ actor, by: actor.id, result: { ok: r.ok, title: actor.name + " · " + tools().get(tool).name, text: r.text } });
    },
  }) : null;
  async function pairedTool(call, by, m) {
    const reject = () => showCard({ by, kind: "deny", result: { ok: false, title: "未送出跨裝置請求", text: "請檢查配對角色、私聊及接收裝置可用的工具。" } });
    if (!link?.active(by) || !chars.has(by) || !call.tool || !m.id) return reject();
    const room = await convOf(by);
    if (!room || room.id !== (m.conversationId || m.conversation_id)) return reject();
    const result = await link.send(by, call.tool, call.params);
    if (result.code === "blocked") return reject();
    if (result.code === "unknown" && !link.active(by)) return toast(result.text);
    if (!link.active(by) || result.code === "unknown" || result.code === "declined") return;
    const name = tools().get(call.tool).name;
    await window.fetch("/api/conversations/" + encodeURIComponent(room.id) + "/action", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "phone_result", ok: result.ok, text: "跨裝置操作「" + name + "」的回報為「" + result.text + "」。請如實說明，勿重試或再加動作。" }),
    });
  }

  /* ---------- 收到 TA 的訊息：解析標記 → 檢查 → 問／直接做 → 結果 ---------- */
  const seen = new Set();
  function handleMessage(m, opts) {
    opts = opts || {};
    if (!m || !m.sender || m.sender === "user" || m.sender === "system") return false;
    if (!/^(text|voice)$/.test(String(m.kind || "text"))) return false;
    const txt = String((m.meta && m.meta.transcript) || "") + " " + String(m.content || "");
    const calls = txt.indexOf("手機") < 0 ? [] : parseMarks(txt);
    if (m.id) { if (seen.has(m.id)) return false; if (seen.size > 400) seen.clear(); seen.add(m.id); }
    const by = m.sender;
    // 這位角色說話了、沒有帶真裝置的動作：進行中的那件事算做完
    try { if (tools() && !opts.sim) tools().spoke(by, calls.some((c) => c.tool)); } catch { /* 略過 */ }
    if (!calls.length || calls[0].key === "休息") return false;
    // Automatic breaks are handled by the completed generation, never this generic event bus.
    if (calls[0].action?.cat === "lock" && (breakGrant(by) || S.lock?.auto)) return false;
    if (calls.some((c) => c.paired)) {
      if (calls.length !== 1 || opts.sim) return false;
      loadChars(true).then(() => pairedTool(calls[0], by, m)).catch(() => toast("跨裝置結果未能回報，請查看操作紀錄"));
      return true;
    }
    if (calls[0].tool !== undefined) { loadChars().then(() => handleTool(calls[0], by, m)); return true; }
    loadChars().then(() => calls.slice(0, 1).forEach((call) => {   // 一則回覆最多一個動作
      const g = gate(call, by);
      if (!g.ok) {
        log("deny", by, (call.action ? "想" + describe(call.action, call.params) : "想「" + (call.key || "？") + "」") + "，已擋下：" + g.text, false);
        showCard({ by, kind: "deny", result: { ok: false, title: "擋下了 " + who(by).name + " 的一個動作", text: g.text } });
        return;
      }
      const a = call.action, line = describe(a, g.params);
      const doIt = () => run(a.id, g.params, { by }).then((res) => { log(a.cat === "lock" ? "lock" : "act", by, line + (res.ok ? "" : "（" + res.text + "）"), res.ok); return res; });
      if (S.confirm === "auto" && !opts.ask && canAutoAct() && a.id !== "openRealApp") {   // 一鍵暫停中一律先問你
        doIt().then((res) => showCard({ by, result: res }));
      } else {
        showCard({ by, ask: true, line, title: who(by).name + (a.cat === "lock" ? " 想先幫你把手機收起來" : a.id === "openRealApp" ? " 想幫妳" : " 想幫你"),
          sub: a.id === "lockPhone" ? (g.params.note ? "「" + String(g.params.note).replace(/[。！!]+$/, "") + "」　" : "") + "隨時都能緊急解鎖" : "",
          yesText: a.id === "lockPhone" ? "好，鎖吧" : a.id === "openRealApp" ? "打開" : "好，麻煩你", noText: a.id === "lockPhone" ? "現在不要" : "不用了",
          onYes: doIt, onNo: () => log("skip", by, line + "（你婉拒了）", false) });
      }
    }));
    return true;
  }

  /* ---------- 真裝置的工具：過閘門 → 問她 → 真的做 → 把真的結果交回 TA（yw-phone-tools.js 的 propose） ---------- */
  function handleTool(call, by, m) {
    const T = tools(), nm = who(by).name;
    if (!T) return;
    if (!call.tool) { log("deny", by, "想「" + (call.key || "？") + "」，已擋下：" + (call.toolError || "看不懂"), false); showCard({ by, kind: "deny", result: { ok: false, title: "擋下了 " + nm + " 的一個動作", text: call.toolError || "看不懂這個動作" } }); return; }
    const goRemote = () => { const O = OS(); if (O) O.nav(pageURL("PhoneAgent") + "#remote", {}); };
    const ui = {
      confirm: (o) => new Promise((resolve) => showCard({ by, ask: true, remote: true, line: o.line, title: nm + " 想在這台" + (T.device.os === "desktop" ? "電腦" : "行動裝置") + "上",
        preview: o.tool.params.text?.type === "plain" ? o.params.text : "",
        sub: o.status && o.status.reason ? o.status.reason : "", yesText: "允許一次", noText: "不用了",
        onYes: () => { resolve(true); }, onNo: () => resolve(false) })),
      result: (res) => showCard({ by, result: { ok: !!res.ok, title: res.ok ? (res.verified === false ? "交給系統了" : nm + " 做好了") : "沒有做成", text: res.text, tap: goRemote } }),
      deny: (res) => showCard({ by, kind: "deny", result: { ok: false, title: "擋下了 " + nm + " 的一個動作", text: res.text, tap: goRemote } }),
      handover: (res) => showCard({ by, kind: "deny", result: { ok: false, title: "交給妳來", text: res.text, tap: goRemote } }),
    };
    const conv = m && (m.conversationId || m.conversation_id);
    // 完全隔離的聊天室（或查不到是哪個聊天室）不沿用已開放的城市，照舊先問
    const room = conv ? roomOf(conv) : convOf(by);
    room.then((c) =>
      T.propose({ tool: call.tool, params: call.params, by, byName: nm, conv: conv || (c ? c.id : ""), shared: !!c && c.type === "direct" && !!c.settings && c.settings.noRecall !== true, authorized: perm(by).device, stillAllowed: (done) => perm(by).device && (done || !document.hidden), ui })
    ).catch((e) => console.warn("[phone-tools]", e));
  }

  /* ---------- 給 AI 的動作清單（只有授權了才加進系統提示） ---------- */
  let noteCalls = 0, lastNote = { id: "", text: "" };
  function note(character, opt) {
    const id = character && (character.id || character);
    noteCalls++;
    const pm = perm(id);
    let t = "";
    if (pm.operate || pm.lock) {
      const L = [];
      if (pm.operate) {
        if (S.cats.open) L.push("打開 App：[[手機 打開=音樂]]（可以打開：" + Object.keys(APPS).filter((k) => k !== "備忘" && k !== "鬧鐘").join("、") + "）");
        if (S.cats.open && realAppsOn()) L.push("幫對方打開他手機上真的 App（會跳出一個按鈕，對方自己按才打開；只在對方想去、或你們聊到要一起看時用）：[[手機 開啟=抖音]]（可以開：" + realAppNames().join("、") + "）");
        if (S.cats.note) L.push("在備忘錄寫一條：[[手機 備忘=明天記得帶傘]]");
        if (S.cats.alarm) { L.push("設鬧鐘：[[手機 鬧鐘=07:30 備註=起床]]"); L.push("開始計時（分鐘）：[[手機 計時=15 備註=讓眼睛休息]]"); }
        if (S.cats.music) L.push("放對方歌單裡的一首歌：[[手機 放歌=歌名]]");
        if (S.cats.theme) L.push("換手機主題：[[手機 主題=薔薇夜宴]]（深藍夢境、蒸汽夢境、冬日奇蹟之樹、巧克力情書、薔薇夜宴、紫晶之心）");
        if (S.cats.notify) L.push("跳一則提醒：[[手機 通知=該喝水了]]");
      }
      if (pm.lock && !breakGrant(id)) L.push("把手機鎖起來（分鐘，最多 " + S.lockMax + "）：[[手機 鎖機=15 條件=跟我說晚安 留言=去睡覺，明天見]]——只在對方說好要休息卻還在滑、或真的需要停下來時用；語氣要溫柔，不能威脅、不能羞辱，也不能因為對方沒回訊息或不在線就鎖" +
        (realActive() ? "（對方在 App 裡另外打開了「也鎖住真的手機螢幕」：鎖機時他真的手機螢幕也會關掉，他用自己的密碼隨時解得開，不要說成能把他關在手機外面）" : ""));
      if (L.length) t = " 【手機】對方允許你操作他在餘溫裡的手機（WARMTH OS 虛擬手機，不是他真實的手機）。需要時可以在回覆最後加一個手機標記，一則回覆最多一個，系統會照設定先問過他再做：" + L.join("；") + "。只在真的有幫助、符合情境時才用，不要每次都用，也不要解釋標記本身。";
    }
    // 她真的這台裝置：另外授權（WARMTH Remote 的「真機」），只列這台現在真的做得到的工具
    if (pm.device && tools()) {
      let D = [];
      try { D = tools().noteLines({ by: id, shared: !(opt && opt.isolated) }); } catch { D = []; }
      if (D.length) {
        const where = String(D.shift()).replace(/^__/, "");
        t += " 【目前裝置】對方另外允許你用工具操作他真的這台裝置（現在是" + where + "）。做法跟上面一樣：回覆最後加一個手機標記，一則最多一個；系統會先問過他（標明已開放的除外）、真的去做，再把真實結果告訴你，你再決定下一步或告訴他結果。可以用的只有：" + D.join("；") +
          "。規則：只在他要你幫忙、或真的有幫助時才用；沒有拿到真實結果之前不能說已經做好；結果寫「看不到」的就照實說看不到；付款、驗證碼、密碼、登入、年齡確認、系統安全設定一律請他自己來，不要嘗試；清單以外的事（在別的 App 裡點按、打字、傳訊息、刪東西）你做不到，照實說。";
      }
    }
    if (link) t += link.note(id);
    lastNote = { id: id || "", text: t };
    return t;
  }

  /* ============================================================
     真的手機螢幕（只有 Android App 版）：TA 鎖機、夜間門禁、60 秒測試鎖機時，餘溫的鎖屏出現之後順便把螢幕關掉
     ============================================================
     原生外掛 WarmthPhone（native/android/…/device/WarmthPhonePlugin.java）：status／requestAdmin／lockNow／removeAdmin，
     跟其他外掛一樣從 yw-native-runtime.js 的 YWNative.plugin 拿。三件事都成立才呼叫 lockNow：
       1. 是 Android App 版（YWNative.native、platform 是 android、外掛在）——網站、iPhone 一律不呼叫
       2. 她在這台裝置打開了「鎖機時也鎖住真的手機螢幕」（預設關閉；只存在這台裝置，不進雲端存檔）
       3. 她在系統畫面授權餘溫成為裝置管理員（只有 force-lock 一項）
     誠實的範圍：系統鎖只是關螢幕、鎖上，她用自己的密碼就回得來，擋不住她。所以餘溫裡的鎖屏照舊（誰鎖的、條件、解鎖時間、
     緊急解鎖），她解開手機就回到那裡。一次鎖機只關一次螢幕；通話中、她不在餘溫（看不到鎖屏）時先等，回來看得到鎖屏才關。 */
  const LS_REAL = "warmth.local.reallock";
  const REAL_KINDS = { ta: 1, curfew: 1, test: 1 };
  let realOn = (() => { try { return localStorage.getItem(LS_REAL) === "1"; } catch { return false; } })();
  let realLast = null, realBusy = false, lockShownAt = 0;   // realLast：上一次問原生的結果 { supported, adminActive }
  const nativeRT = () => { try { return window.YWNative || null; } catch { return null; } };
  function realPlugin() {
    const N = nativeRT();
    try { return N && N.native && N.platform === "android" && N.hasPlugin("WarmthPhone") ? N.plugin("WarmthPhone") : null; } catch { return null; }
  }
  /** 這台是哪一種：android-app｜android-app-old（App 版太舊，沒有這個外掛）｜ios｜android-web｜web */
  function realWhere() {
    const N = nativeRT();
    if (N && N.native) return N.platform === "android" ? (realPlugin() ? "android-app" : "android-app-old") : N.platform === "ios" ? "ios" : "web";
    let os = "";
    try { const D = dev(); os = (D && D.info && D.info.os) || ""; } catch { os = ""; }
    if (!os) { const ua = String(navigator.userAgent || ""); os = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "ios" : /Android/.test(ua) ? "android" : "desktop"; }
    return os === "ios" ? "ios" : os === "android" ? "android-web" : "web";
  }
  const REAL_WHY = {
    "ios": "iPhone 不允許 App 鎖手機；系統唯一的路是「螢幕使用時間」，餘溫沒有支援。",
    "android-web": "這是瀏覽器：網頁碰不到手機的系統鎖，要用餘溫的 Android App 版。",
    "web": "這是瀏覽器：網頁碰不到手機的系統鎖，只有餘溫的 Android App 版做得到。",
    "android-app-old": "這個 App 版本還沒有這項功能，更新餘溫之後就有。",
  };
  // 從 GitHub 下載安裝的 App：Android 13 起系統可能把裝置管理員當成「受限制的設定」擋下來，畫面一閃就回來
  const REAL_DENIED = "沒有授權。如果系統說這是「受限制的設定」：先到「設定 › 應用程式 › 餘溫 › ⋮ › 允許受限制的設定」，再按一次「授權」。";
  const REAL_ASK = "餘溫只用「鎖定螢幕」這一項：你允許的角色鎖機、或夜間門禁到點時，餘溫的鎖屏出現後順便把螢幕關掉。回來用你自己的密碼；餘溫不能清除資料、不能改密碼，也看不到手機裡的東西。";
  const errText = (e) => String((e && e.message) || e || "沒有做成").replace(/^Error:\s*/, "").slice(0, 80);
  const remember = (r) => { realLast = { supported: !!(r && r.supported), adminActive: !!(r && r.adminActive) }; };
  const realActive = () => !!(realOn && realLast && realLast.adminActive && realPlugin());
  function realState(extra) {
    const where = realWhere(), avail = where === "android-app";
    return Object.assign({ where, available: avail, reason: avail ? "" : REAL_WHY[where] || REAL_WHY.web, on: avail && realOn,
      checked: !!realLast, supported: !!(realLast && realLast.supported), adminActive: !!(realLast && realLast.adminActive) }, extra || {});
  }
  /** 問原生現在的狀態（設定頁打開時、她從系統畫面回來時） */
  function realStatus() {
    const P = realPlugin();
    if (!P) return Promise.resolve(realState());
    return P.status().then((r) => { remember(r); return realState(); }, (e) => realState({ error: errText(e) }));
  }
  function realSave(on) {
    realOn = !!on;
    try { if (realOn) localStorage.setItem(LS_REAL, "1"); else localStorage.removeItem(LS_REAL); } catch { /* 存不了就只在這次有效 */ }
  }
  /** 跳系統的「啟用裝置管理員」畫面；她回來後回報真的狀態 */
  function realAuthorize() {
    const P = realPlugin();
    if (!P) return Promise.resolve(realState({ error: REAL_WHY[realWhere()] || REAL_WHY.web }));
    return P.requestAdmin({ explanation: REAL_ASK }).then((r) => {
      remember(r);
      log("perm", "", realLast.adminActive ? "授權餘溫成為裝置管理員（只用來在鎖機時關掉螢幕）" : "沒有授權裝置管理員", realLast.adminActive);
      return realState(realLast.adminActive ? null : { error: realLast.supported ? REAL_DENIED : "這支手機沒有「裝置管理員」功能" });
    }, (e) => realState({ error: errText(e) }));
  }
  /** 開關：打開時還沒授權就先跳授權畫面，她沒按「啟用」就不打開 */
  function realSet(on) {
    if (!on) {
      if (realOn) { realSave(false); log("perm", "", "關掉了「鎖機時也鎖住真的手機螢幕」", true); }
      return Promise.resolve(realState());
    }
    if (!realPlugin()) return Promise.resolve(realState({ error: REAL_WHY[realWhere()] || REAL_WHY.web }));
    return realStatus().then((st) => (st.adminActive ? st : realAuthorize())).then((st) => {
      if (!st.adminActive) return realState({ error: st.error || REAL_DENIED });
      realSave(true);
      log("perm", "", "打開了「鎖機時也鎖住真的手機螢幕」", true);
      return realState();
    });
  }
  /** 解除授權（要解除安裝餘溫之前一定要先做）；開關也一起關掉 */
  function realRemove() {
    const P = realPlugin();
    if (!P) return Promise.resolve(realState());
    return P.removeAdmin().then((r) => {
      remember(r);
      if (!realLast.adminActive) { realSave(false); log("perm", "", "解除了裝置管理員授權（鎖機時不再關掉真的手機螢幕）", true); }
      return realState(realLast.adminActive ? { error: "系統還沒停用，請到系統設定的「裝置管理應用程式」關掉餘溫" } : null);
    }, (e) => realState({ error: errText(e) }));
  }
  const inCall = () => /^#\/call\//.test(location.hash) || html.classList.contains("wos-oncall");
  /** 鎖屏每秒的 tick 來問：這次鎖機要關真的螢幕、鎖屏已經在畫面上 1.5 秒（先讓她看到是誰鎖的、什麼時候打開）才關 */
  function realLockMaybe(L, el) {
    if (!L || L.real !== "pending" || realBusy || S.lock !== L) return;
    const P = realOn ? realPlugin() : null;
    if (!P) { L.real = ""; persist(); return; }   // 中途把開關關掉了
    if (document.visibilityState === "hidden" || !el.classList.contains("on") || el.classList.contains("away") || inCall()) return;
    if (!lockShownAt || Date.now() - lockShownAt < 1500) return;
    realBusy = true;
    L.real = "doing";
    persist();
    P.lockNow().then((r) => {
      remember(r);
      L.real = "done";
      log("reallock", L.by, "也關掉了真的手機螢幕（用你自己的密碼就能解開）", true);
    }, (e) => {
      L.real = "failed";
      L.realErr = errText(e);
      if (e && e.code === "NEED_SETUP") realLast = { supported: true, adminActive: false };
      log("reallock", L.by, "沒有關掉真的手機螢幕：" + L.realErr, false);
    }).then(() => { realBusy = false; });
  }
  /** 鎖屏最下面那行：照實說真的手機有沒有被鎖 */
  function lockFoot(L) {
    const r = L && L.real;
    if (r === "pending" || r === "doing") return "來電、鬧鐘與通話不會被擋。你打開了「也鎖住真的手機螢幕」：螢幕會關掉，用你自己的密碼解開手機就回到這裡。";
    if (r === "done") return "來電、鬧鐘與通話不會被擋。真的手機螢幕也關掉了；系統鎖擋不住你，用自己的密碼就能回來，這裡的緊急解鎖也一直都在。";
    if (r === "failed") return "來電、鬧鐘與通話不會被擋。真的手機螢幕沒有關掉（" + (L.realErr || "沒有做成") + "），鎖住的只有餘溫裡的手機。";
    return "來電、鬧鐘與通話不會被擋。鎖住的是餘溫裡的手機，不是你真的手機。";
  }

  /* ============================================================
     鎖機
     ============================================================ */
  let lockEl = null, lockTick = 0;
  function lockStart(o) {
    const now = Date.now();
    if (S.lock && S.lock.until > now) return { ok: false, text: "手機已經鎖著了" };
    if (S.lock) unlock("time");
    let mins = Math.max(1, Math.round(Number(o.minutes) || 1));
    if (o.kind === "ta") {
      mins = Math.min(mins, S.lockMax);
      if (S.lockCount.day !== dayKey()) S.lockCount = { day: dayKey(), n: 0 };
      if (S.lockCount.n >= S.lockPerDay) return { ok: false, text: "今天的鎖機次數已經用完" };
      S.lockCount.n++;
    }
    lockEpoch++;
    const until = o.until || now + mins * 60000;
    S.lock = { until, by: o.by || "", note: String(o.note || "").slice(0, 80), cond: String(o.cond || "").slice(0, 30), kind: o.kind || "ta", at: now,
      // 真的手機螢幕：鎖屏出現之後才關（realLockMaybe）；pending → doing → done／failed
      real: !o.auto && realOn && REAL_KINDS[o.kind || "ta"] && realPlugin() ? "pending" : "" };
    if (o.auto) {
      S.lock.auto = o.auto;
      S.lock.chat = o.chat;
      try { sessionStorage.setItem(breakKey + "active", JSON.stringify(S.lock)); } catch { /* no reload */ }
    }
    persist();
    if (o.kind !== "ta") log(o.kind === "test" ? "test" : "curfew", o.by, o.kind === "test" ? "60 秒測試鎖機" : "門禁鎖機到 " + hm(until), true);
    paintLock();
    return { ok: true };
  }
  function unlock(how, text) {
    if (!S.lock) return;
    const L = S.lock;
    if (L.auto) {
      cancelBreakRequest();
      try { sessionStorage.removeItem(breakKey + "active"); } catch { /* storage disabled */ }
    }
    S.lock = null;
    if (L.kind === "curfew" && how === "emergency") { S.curfew.state = "unlocked"; log("violation", L.by, "門禁時段緊急解鎖（" + hm(Date.now()) + "）", false); }
    else log("unlock", L.by, text || (how === "emergency" ? "緊急解鎖" : how === "cond" ? "達成條件，解鎖" : "時間到，自動解鎖"), true);
    persist();
    closeLock();
  }
  /** 鎖屏開著時，後面的畫面（App 視窗、桌面）不能用鍵盤或螢幕閱讀器操作；靈動島、鬧鐘、通話要留著 */
  function trapOutside(on) {
    Array.from(document.body.children).forEach((n) => {
      if (n === root || n.id === "ywp-root" || n.tagName === "SCRIPT" || n.tagName === "STYLE") return;
      const key = (n.id || "") + " " + (n.className && n.className.baseVal === undefined ? n.className : "");
      if (/isl|toast|call|wake/i.test(key)) return;
      if (on) { if (!n.hasAttribute("inert")) { n.setAttribute("inert", ""); n.setAttribute("data-ywp-inert", "1"); } }
      else if (n.getAttribute("data-ywp-inert")) { n.removeAttribute("inert"); n.removeAttribute("data-ywp-inert"); }
    });
  }
  function closeLock() {
    trapOutside(false);
    clearInterval(lockTick); lockTick = 0;
    if (!lockEl) return;
    const el = lockEl; lockEl = null;
    el.classList.remove("on");
    setTimeout(() => el.remove(), reduced() ? 0 : 420);
  }
  function condPhrase(cond) {
    const c = String(cond || "");
    const q = c.match(/[「『"]([^」』"]{1,16})[」』"]/);
    if (q) return q[1];
    const m = c.match(/(?:跟我說|對我說|說)(.{1,10})$/);
    return m ? m[1].replace(/[。！!～~]+$/, "") : "";
  }
  const reasons = ["我已經休息好了。", "有事需要處理。", "想回覆一則訊息。"];
  let pendingBreak = null;
  function cancelBreakRequest() {
    if (!pendingBreak) return;
    clearTimeout(pendingBreak.timer);
    pendingBreak.controller.abort();
    pendingBreak = null;
  }
  // Local API can claim a single ticket only once, for the role on this screen.
  function takeBreakRequest(id, ticket) {
    const p = pendingBreak;
    if (!p || p.claimed || p.ticket !== ticket || p.lock !== S.lock || p.lock.by !== id ||
        !validBreak(p.lock) || dev()?.privacy?.paused || p.controller.signal.aborted) return null;
    p.claimed = true;
    return { chat: p.lock.chat, reason: p.reason, signal: p.controller.signal };
  }
  function paintBreak(el, L, c) {
    el.classList.add("ywp-break");
    el.setAttribute("aria-label", "餘溫休息中");
    el.innerHTML = `
      <div class="ywp-lbg" aria-hidden="true"></div>
      <div class="ywp-break-main">
      <div class="ywp-ltop"><span class="ywp-lic">${IC.lock}</span>餘溫休息中</div>
      <div class="ywp-break-clock">
        <b data-l="left" role="timer" aria-label="剩餘時間"></b>
        <span>${hm(L.until)} 自動解鎖</span>
        <i class="ywp-lbar" aria-hidden="true"><b data-l="bar"></b></i>
      </div>
      <div class="ywp-break-card">
        <div>${av(c,"ywp-lav")}<strong>${esc(c.name)}</strong><small>AI 角色</small></div>
        <p role="status" data-l="answer">想提早結束休息，可以向發起的角色申請解鎖，也可以直接退出。</p>
        <form hidden>
          <label>申請原因<select>${reasons.map(v => `<option>${esc(v)}</option>`).join("")}</select></label>
          <p>只傳送所選原因、角色名稱及簡介給這個角色的模型。可能消耗 AI 額度。</p>
        </form>
        <button type="button" class="ywp-b p" data-k="ask">申請解鎖</button>
      </div>
      </div>
      <div class="ywp-break-exit">
        <button type="button" class="ywp-b ghost" data-k="exit">立即退出</button>
        <button type="button" class="ywp-b" data-k="revoke">退出並撤銷此角色授權</button>
      </div>`;
    const ask = el.querySelector('[data-k="ask"]'), form = el.querySelector("form");
    const select = form.querySelector("select"), answer = el.querySelector('[data-l="answer"]');
    el.querySelector('[data-k="exit"]').onclick = () => {
      if (L === S.lock) unlock("exit", "自行結束餘溫休息");
    };
    el.querySelector('[data-k="revoke"]').onclick = async () => {
      if (L !== S.lock) return;
      try { await setBreak(L.by, 0); toast("已退出並撤銷休息授權"); }
      catch { if (L === S.lock) unlock("exit", "自行結束餘溫休息"); toast("已退出，請到擴充工具確認授權"); }
    };
    ask.onclick = async () => {
      if (L !== S.lock || !validBreak(L) || pendingBreak) return;
      if (form.hidden) {
        form.hidden = false;
        ask.textContent = "送出申請";
        select.focus({ preventScroll: true });
        ask.scrollIntoView({ block: "nearest" });
        return;
      }
      if (dev()?.privacy?.paused) { answer.textContent = "隱私暫停中，未送出申請。"; return; }
      const p = pendingBreak = { ticket: nonce(), controller: new AbortController(), lock: L, reason: reasons[select.selectedIndex] };
      ask.disabled = select.disabled = true;
      ask.textContent = "等待回應中…";
      answer.textContent = "申請已送出。等待時也能直接退出。";
      const reset = text => {
        if (L !== S.lock || p !== pendingBreak) return;
        cancelBreakRequest();
        answer.textContent = text;
        ask.disabled = select.disabled = false;
        ask.textContent = "重新申請";
      };
      p.timer = setTimeout(() => reset("等待逾時。你可以重試或直接退出。"), 25000);
      try {
        const E = window.WarmthExtras;
        const result = await E.local(E.rolePath(L.by) + "/lock-review", { ticket: p.ticket });
        if (pendingBreak !== p || L !== S.lock || !validBreak(L)) return;
        if (!p.claimed || typeof result.approved !== "boolean" || !result.reply) throw Error("未收到有效回應。");
        if (!result.approved) { reset(result.reply); return; }
        unlock("review", "角色同意提前結束餘溫休息");
        toast(c.name + "（AI）「" + result.reply + "」已解鎖");
      } catch (err) {
        reset((err.message || "暫時無法取得回應。") + " 你可以直接退出。");
      }
    };
  }

  function paintPhoneLock(el, L, c, phrase) {
    const msg = L.note || (L.kind === "test" ? "60 秒的小測試。時間一到手機就會自己打開，想提早出來，長按下面的鎖就可以。" : L.kind === "curfew" ? "到休息時間了。手機我先收著，你好好睡。" : "先休息一下，好嗎？我在這裡等你。");
    const day = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][new Date().getDay()];
    el.innerHTML =
      `<div class="ywp-lbg" aria-hidden="true"></div>` +
      `<div class="ywp-ltop"><span class="ywp-lic">${IC.lock}</span><span>${L.kind === "test" ? "測試鎖機" : L.kind === "curfew" ? "夜間門禁" : esc(c.name) + " 鎖住了手機"}</span></div>` +
      `<div class="ywp-lclock" aria-hidden="true"><b data-l="now">${hm(Date.now())}</b><span>${day}</span></div>` +
      `<figure class="ywp-letter"><blockquote>${esc(msg)}</blockquote><figcaption>${av(c, "ywp-lav")}<span>${esc(c.name)}</span></figcaption></figure>` +
      `<div class="ywp-lrule"><p><span data-l="left">—</span><em>後自動解鎖（${hm(L.until)}）</em></p><i class="ywp-lbar" aria-hidden="true"><b data-l="bar"></b></i>` +
      (L.cond ? `<p class="cond"><em>也可以</em>${esc(L.cond)}</p>` : "") + `</div>` +
      (phrase ? `<button type="button" class="ywp-b p ywp-lcond" data-k="cond">跟 ${esc(c.name)} 說「${esc(phrase)}」</button>` : "") +
      `<div class="ywp-lsafe"><button type="button" class="ywp-hold" data-k="hold" aria-label="緊急解鎖：長按 3 秒"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" class="bg"/><circle cx="30" cy="30" r="27" class="fg" pathLength="100"/></svg><span>${IC.lock}</span></button>` +
      `<div class="ywp-lsafe-t"><b>緊急解鎖</b><small>長按左邊的鎖 3 秒</small></div><button type="button" class="ywp-lnk" data-k="type">輸入文字解鎖</button></div>` +
      `<form class="ywp-ltype" hidden><label><span>輸入「我要解鎖」</span><input type="text" autocomplete="off" maxlength="8" placeholder="我要解鎖"></label><button type="submit" class="ywp-b" disabled>解鎖</button></form>` +
      `<p class="ywp-lfoot" data-l="foot">${esc(lockFoot(L))}</p>`;
    wireLock(el, L, c, phrase);
  }
  function paintLock() {
    const L = S.lock;
    if (!L) { closeLock(); return; }
    loadChars().then(() => {
      if (S.lock !== L) return;
      if (L.auto && !validBreak(L)) { unlock("cancel", "休息已結束"); return; }
      const c = who(L.by), phrase = condPhrase(L.cond);
      if (!lockEl) { lockEl = layer("ywp-lock"); lockEl.setAttribute("role", "dialog"); lockEl.setAttribute("aria-modal", "true"); lockEl.setAttribute("aria-label", "手機已鎖定"); }
      const el = lockEl;
      if (L.auto) paintBreak(el, L, c);
      else paintPhoneLock(el, L, c, phrase);
      requestAnimationFrame(() => requestAnimationFrame(() => { if (S.lock === L) { el.classList.add("on"); lockShownAt = Date.now(); } }));
      setTimeout(() => { if (S.lock !== L) return; const f = el.querySelector('[data-k="exit"], .ywp-lcond, .ywp-hold'); if (f && !el.classList.contains("away")) try { f.focus({ preventScroll: true, focusVisible: false }); } catch { /* 略過 */ } }, 120);
      trapOutside(true);
      clearInterval(lockTick);
      const tick = () => {
        if (!S.lock || S.lock !== L) return;
        const left = L.until - Date.now();
        if (left <= 0) { unlock("time"); toast(L.auto ? "休息結束，餘溫已解鎖" : "時間到了，手機已經打開"); return; }
        if (L.auto && !validBreak(L)) { unlock("cancel", "休息授權已失效"); return; }
        const n = el.querySelector('[data-l="now"]'); if (n) n.textContent = hm(Date.now());
        const lf = el.querySelector('[data-l="left"]');
        if (lf) { const s = Math.ceil(left / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; lf.textContent = h ? h + " 小時 " + m + " 分" : m + ":" + p2(ss); }
        const br = el.querySelector('[data-l="bar"]'); if (br) br.style.transform = "scaleX(" + Math.max(0, Math.min(1, left / Math.max(1, L.until - (L.at || L.until - 60000)))).toFixed(3) + ")";
        // 通話中（舊 App 的通話畫面打開時）讓開，不擋電話
        const away = html.classList.contains("wos-legacy");
        el.classList.toggle("away", away);
        trapOutside(!away);
        // 真的手機螢幕：鎖屏真的出現在畫面上之後才關（她不在餘溫、通話中就等）；頁尾照實寫現在的狀態
        if (L.auto) return;
        realLockMaybe(L, el);
        const ft = el.querySelector('[data-l="foot"]'), fw = lockFoot(L);
        if (ft && ft.textContent !== fw) ft.textContent = fw;
      };
      tick();
      if (S.lock === L) lockTick = setInterval(tick, 1000);
    });
  }
  function wireLock(el, L, c, phrase) {
    const hold = el.querySelector('[data-k="hold"]');
    let t0 = 0, raf = 0;
    const fg = hold.querySelector(".fg");
    const reset = () => { cancelAnimationFrame(raf); t0 = 0; fg.style.strokeDashoffset = "100"; hold.classList.remove("down"); };
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 3000);
      fg.style.strokeDashoffset = String(100 - k * 100);
      if (k >= 1) { reset(); unlock("emergency"); toast("已緊急解鎖"); return; }
      raf = requestAnimationFrame(step);
    };
    const down = (e) => { if (e && e.button > 0) return; if (t0) return; t0 = performance.now(); hold.classList.add("down"); raf = requestAnimationFrame(step); try { navigator.vibrate && navigator.vibrate(10); } catch { /* 略過 */ } };
    hold.addEventListener("pointerdown", (e) => { e.preventDefault(); try { hold.setPointerCapture(e.pointerId); } catch { /* 略過 */ } down(e); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => hold.addEventListener(t, reset));
    hold.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); down(); } });
    hold.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") reset(); });
    hold.addEventListener("contextmenu", (e) => e.preventDefault());
    const form = el.querySelector(".ywp-ltype"), inp = form.querySelector("input"), sb = form.querySelector("button");
    el.querySelector('[data-k="type"]').addEventListener("click", () => { form.hidden = false; inp.focus(); });
    inp.addEventListener("input", () => { const ok = inp.value.trim() === "我要解鎖"; sb.disabled = !ok; sb.classList.toggle("p", ok); });
    form.addEventListener("submit", (e) => { e.preventDefault(); if (inp.value.trim() === "我要解鎖") { unlock("emergency"); toast("已緊急解鎖"); } });
    const cb = el.querySelector('[data-k="cond"]');
    if (cb) cb.addEventListener("click", () => {
      cb.disabled = true;
      convOf(L.by).then((conv) => {
        if (!conv) throw new Error("找不到聊天");
        return window.fetch("/api/conversations/" + encodeURIComponent(conv.id) + "/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: phrase }) });
      }).then((r) => {
        if (r && r.ok === false) throw new Error("沒有送出");
        unlock("cond", "跟 " + c.name + " 說了「" + phrase + "」，解鎖");
        toast("已經跟 " + c.name + " 說了「" + phrase + "」");
      }).catch(() => { cb.disabled = false; toast("訊息沒有送出，可以用緊急解鎖"); });
    });
  }

  /* ============================================================
     你自己設的鬧鐘（時鐘 App 的清單）：存在 warmth.clock.alarms.v1
     ──────────────────────────────────────────────────────────────
     跟著身分（yw-idn.js 自動加前綴），會進雲端存檔。TA 設的鬧鐘（上面的 S.alarms）不寫進這裡。
     { v:1, seq, list:[{ id, h, m, label, rep:[0-6], who, snd, snz, on, at, tmp?, src? }], fired:{ [id]: 那一次該響的時間 } }
       who：時鐘畫面上「誰叫你起床」的代號（os/demo-chars.js 的 keyOf）；snd：yw-ring.js 的鈴聲代號
       at：開啟或改時間的那一刻。只有在這之後的那一分才算數，所以 07:30:20 才設的 07:30 不會馬上響（明天才響）
       tmp：「稍後提醒」產生的一次性鬧鐘，響完就拿掉；src：是哪一個鬧鐘的稍後提醒（一個鬧鐘最多一個）
       fired：響過的那一次；同一次只響一次，重新整理、兩個分頁也一樣
     時鐘 App 開在畫面上、而且還在跑（每秒 beat）時由它自己響；其他時候外殼響「你設的鬧鐘」小卡。
     兩邊都用 claimDue() 拿「現在該響的那一個」，拿走就記進 fired，所以不會兩邊都響。
     網頁的限制：餘溫要開在畫面上才會響。錯過的（5 分鐘內沒被拿走）下次打開時說一聲，一次性的順便關掉。 */
  const CK = "warmth.clock.alarms.v1";
  const CK_MAX = 50;                     // 最多 50 個（雲端存檔會上傳整個 localStorage，不讓它無限長）
  const CK_GRACE = 5 * 60000;            // 晚了 5 分鐘內還會響（跟 TA 設的鬧鐘一樣）
  const CK_MISS = 12 * 3600000;          // 每週重複的鬧鐘：12 小時內錯過的才提醒
  const CK_SNDS = ["marimba", "nocturne", "harp", "heartbeat"];
  const WD = ["日", "一", "二", "三", "四", "五", "六"];
  const ckListeners = new Set(), ckMem = {};
  let ckBeat = 0, ckBak = false, ckWarned = false;
  const ckWake = new WeakMap();
  function ckNorm(a) {
    if (!a || typeof a !== "object") return null;
    const id = Math.floor(Number(a.id)), h = Math.floor(Number(a.h)), m = Math.floor(Number(a.m));
    if (!(id > 0) || !(h >= 0 && h <= 23) || !(m >= 0 && m <= 59)) return null;
    const rep = Array.isArray(a.rep) ? [...new Set(a.rep.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((x, y) => x - y) : [];
    const o = { id, h, m, label: String(a.label == null ? "" : a.label).slice(0, 20), rep, who: String(a.who || "sys").slice(0, 40), snd: CK_SNDS.includes(a.snd) ? a.snd : CK_SNDS[0], snz: a.snz !== false, on: !!a.on, at: Math.max(0, Number(a.at) || 0) };
    if (a.tmp) { o.tmp = true; o.src = Math.floor(Number(a.src)) || 0; }
    return o;
  }
  let checkedMinute = null;
  function ckRaw() {
    try { return localStorage.getItem(CK); } catch { return null; }
  }
  function ckRead(raw = ckRaw()) {
    let o = null;
    if (raw) { try { o = JSON.parse(raw); } catch { o = null; } }
    const ok = !!o && typeof o === "object" && Array.isArray(o.list);
    const seen = new Set(), list = [];
    if (ok) for (const x of o.list) { const a = ckNorm(x); if (a && !seen.has(a.id)) { seen.add(a.id); list.push(a); } }
    const fired = {};
    if (ok && o.fired && typeof o.fired === "object") for (const a of list) { const f = Number(o.fired[a.id]); if (f > 0) fired[a.id] = f; }
    const seq = Math.max(1, Math.floor(Number(ok && o.seq)) || 1, ...list.map((a) => a.id + 1));
    // 讀不懂（或有幾個讀不懂）的舊資料：下次寫入前先另存一份 .bak，不默默丟掉
    return { seq, list, fired, bad: raw && (!ok || list.length < o.list.length) ? raw : "" };
  }
  function ckWrite(st) {
    const out = { v: 1, seq: st.seq, list: st.list, fired: {} };
    for (const a of st.list) if (st.fired[a.id]) out.fired[a.id] = st.fired[a.id];
    try {
      if (st.bad && !ckBak) { localStorage.setItem(CK + ".bak", st.bad.slice(0, 20000)); ckBak = true; }
      localStorage.setItem(CK, JSON.stringify(out));
      checkedMinute = null;
    } catch {
      return { ok: false, code: "storage", text: "鬧鐘沒有存起來：裝置空間不足" };
    }
    for (const fn of ckListeners) { try { fn(); } catch { ckListeners.delete(fn); } }   // 時鐘 App 關掉之後留下的不再呼叫
    return { ok: true };
  }
  const ckCopy = (a) => Object.assign({}, a, { rep: a.rep.slice() });
  /** 這個鬧鐘最近一次「該響」的時間（現在或之前；一次性的只看今天、昨天） */
  function ckOcc(a, now) {
    const d = new Date(now);
    for (let k = 0; k < (a.rep.length ? 8 : 2); k++) {
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() - k, a.h, a.m, 0, 0);
      if (t.getTime() > now) continue;
      if (!a.rep.length || a.rep.includes(t.getDay())) return t.getTime();
    }
    return 0;
  }
  function repTxt(rep) {
    if (!rep.length) return "只響一次";
    if (rep.length === 7) return "每天";
    const r = rep.join();
    if (r === "1,2,3,4,5") return "平日";
    if (r === "0,6") return "週末";
    return "週" + rep.map((i) => WD[i]).join("、");
  }
  function ckAdd(a) {
    const st = ckRead();
    if (st.list.filter((x) => !x.tmp).length >= CK_MAX) return { ok: false, code: "cap", text: "鬧鐘最多 " + CK_MAX + " 個，先刪掉用不到的" };
    const n = ckNorm(Object.assign({}, a, { id: st.seq, on: !(a && a.on === false), at: Date.now(), tmp: false }));
    if (!n) return { ok: false, code: "bad", text: "時間不對，沒有存" };
    st.seq = n.id + 1;
    st.list.unshift(n);
    const w = ckWrite(st);
    return w.ok ? { ok: true, alarm: ckCopy(n) } : w;
  }
  function ckUpdate(id, patch) {
    const st = ckRead(), i = st.list.findIndex((x) => x.id === Number(id));
    if (i < 0) return { ok: false, code: "gone", text: "這個鬧鐘已經不在了" };
    const old = st.list[i], p = Object.assign({}, patch || {});
    delete p.id; delete p.at; delete p.tmp; delete p.src;
    const n = ckNorm(Object.assign({}, old, p));
    if (!n) return { ok: false, code: "bad", text: "時間不對，沒有存" };
    // 打開、改時間、改重複：從現在起算（剛剛那一分不補響）；你動手改過的稍後提醒就變成一般鬧鐘
    if (n.on && (!old.on || n.h !== old.h || n.m !== old.m || n.rep.join() !== old.rep.join())) n.at = Date.now();
    if (old.tmp && ("h" in p || "m" in p || "rep" in p || "label" in p)) { delete n.tmp; delete n.src; }
    st.list[i] = n;
    const w = ckWrite(st);
    return w.ok ? { ok: true, alarm: ckCopy(n) } : w;
  }
  function ckRemove(id) {
    const st = ckRead(), n = st.list.length;
    st.list = st.list.filter((x) => x.id !== Number(id));
    if (st.list.length === n) return { ok: true };
    const w = ckWrite(st);
    return w.ok ? { ok: true } : w;
  }
  /** 稍後提醒：TA 設的照舊放回 TA 的清單；你設的變成一個一次性的 tmp 鬧鐘（同一個鬧鐘只留最新的那一個） */
  function snooze(a, mins) {
    if (!a) return { ok: false, text: "" };
    const at = Date.now() + mins * 60000;
    if (a.kind === "ta") {
      S.alarms.push({ id: String(a.id) + "z", at, label: a.label, by: a.by, name: a.name || "" });
      persist();
      return { ok: true, text: mins + " 分鐘後再叫你" };
    }
    const st = ckRead(), t = new Date(at), src = a.src || a.id;
    st.list = st.list.filter((x) => !(x.tmp && x.src === src));
    const n = ckNorm({ id: st.seq, h: t.getHours(), m: t.getMinutes(), label: a.label, rep: [], who: a.who, snd: a.snd, snz: a.snz, on: true, at: Date.now(), tmp: true, src });
    if (!n) return { ok: false, text: "沒有設好稍後提醒" };
    st.seq = n.id + 1;
    st.list.unshift(n);
    const w = ckWrite(st);
    return w.ok ? { ok: true, alarm: ckCopy(n), text: "稍後提醒：" + p2(n.h) + ":" + p2(n.m) + " 再響" } : w;
  }
  /* ---------- 一鍵暫停所有自主活動（os/Proactive.html；後端 GET /api/autonomy/pause，存在這個身分的資料庫）----------
     暫停中：TA 設的鬧鐘到點不響、之後也不補響（只跟你說一聲沒響）；TA 回覆裡的手機動作一律先問你（不照「直接執行」）。
     你自己在時鐘設的鬧鐘、夜間門禁照常。狀態在開機、後端發 autonomy 事件、TA 的鬧鐘快到的時候重讀。 */
  // Only confirmed, current state may release an automatic action. The
  // database publishes the new value after a successful write. An older
  // request (even a fetch adapter that ignores abort) must not undo it.
  let autoPaused = false, pauseAsk = null, pauseReadAt = 0, retryPauseAt = 0;
  const expiredDuringPause = new WeakSet();
  let pauseEpoch = 0, pauseLeft = false;
  function pauseOwner() {
    if (pauseLeft) return false;
    if (window.YWIdn?.isCurrent) return window.YWIdn.isCurrent() === true;
    return !!initialAccount && account() === initialAccount;
  }
  function pauseKnown() {
    const age = Date.now() - pauseReadAt;
    return !pauseAsk && !!pauseReadAt && age >= 0 && age < 60000 && pauseOwner();
  }
  function cancelPause() {
    const ask = pauseAsk;
    if (!ask) return;
    pauseAsk = null;
    clearTimeout(ask.timer);
    ask.ctrl.abort();
    ask.finish(autoPaused);
  }
  function setPauseState(value) {
    if (value) pauseEpoch++;
    if (autoPaused && !value) {
      // A page can sleep through the whole pause. Don't release a missed
      // reminder when the user resumes just before the next clock tick.
      const now = Date.now();
      for (const a of S.alarms) if (a.at <= now) expiredDuringPause.add(a);
    }
    autoPaused = value;
    pauseReadAt = Date.now();
    retryPauseAt = 0;
  }
  function resetPause() {
    pauseEpoch++;
    pauseReadAt = retryPauseAt = 0;
    cancelPause();
  }
  function readPause() {
    if (pauseAsk) return pauseAsk.promise;
    if (!pauseOwner()) return Promise.resolve(autoPaused);
    const ask = { ctrl: new AbortController() };
    ask.promise = new Promise(done => { ask.finish = done; });
    pauseAsk = ask;
    const failed = () => {
      if (pauseAsk !== ask) return;
      pauseReadAt = 0;
      retryPauseAt = Date.now() + 10000;
      cancelPause();
    };
    ask.timer = setTimeout(failed, 8000);
    (async () => {
      const r = await window.fetch("/api/autonomy/pause", { cache: "no-store", signal: ask.ctrl.signal });
      if (pauseAsk !== ask) return;
      const j = r.ok && await r.json();
      if (pauseAsk !== ask) return;
      if (!pauseOwner() || typeof j?.paused !== "boolean") return failed();
      setPauseState(j.paused);
      clearTimeout(ask.timer);
      pauseAsk = null;
      ask.finish(autoPaused);
    })().catch(failed);
    return ask.promise;
  }
  function syncPause(ev) {
    if (!pauseOwner()) { resetPause(); return; }
    if (ev?.type === "autonomy" && typeof ev.paused === "boolean") {
      setPauseState(ev.paused);
      cancelPause();
    } else {
      resetPause();
      readPause();
    }
  }
  function canAutoAct() {
    if (pauseKnown()) return !autoPaused;
    if (Date.now() >= retryPauseAt) readPause();
    return false;
  }
  // The foreground clock calls claim() synchronously. An unavailable pause
  // check must neither start nor discard a role alarm, nor block a personal one.
  function alarmsReady(now) {
    if (!S.alarms.some(a => !a.off && a.at - now < 120000)) return true;
    if (pauseKnown()) return true;
    if (!pauseAsk && Date.now() >= retryPauseAt && pauseOwner()) readPause();
    if (pauseAsk && !pauseAsk.forAlarm) {
      pauseAsk.forAlarm = true;
      pauseAsk.promise.then(() => { if (pauseKnown()) alarmTick(); });
    }
    return false;
  }
  /** 現在該響的那一個（TA 設的先）＋錯過的；拿走就記成響過 */
  function claimDue(now) {
    now = Number(now) || Date.now();
    if (!pauseOwner()) return { hit: null, missed: [], held: [], text: "" };
    let hit = null, changed = false;
    const missed = [], held = [];
    // TA 設的
    const keep = [];
    const ready = alarmsReady(now);
    for (const a of S.alarms) {
      if (!ready && !a.off && a.at <= now) { keep.push(a); continue; }
      if ((autoPaused || expiredDuringPause.has(a)) && a.at <= now) {   // 暫停中到點的：不響、不補響，拿掉並說一聲（關掉的就安靜拿掉）
        changed = true;
        if (!a.off) held.push((a.name || "TA") + " 幫你設的 " + hm(a.at));
        continue;
      }
      if (a.at > now - CK_GRACE) {
        if (a.at <= now && !a.off && !hit) { hit = { kind: "ta", id: a.id, at: a.at, label: a.label || "鬧鐘", by: a.by || "", name: a.name || "" }; changed = true; continue; }
        keep.push(a);
        continue;
      }
      changed = true;   // 過了 5 分鐘：拿掉，沒關掉的就是錯過了
      if (!a.off && now - a.at < CK_MISS) missed.push(hm(a.at));
    }
    if (changed) { S.alarms = keep; persist(); }
    hit = claimPersonal(now, hit, missed);
    const text = [held.length ? (autoPaused ? "所有自主活動暫停中：" : "先前暫停期間：") + held.join("、") + " 鬧鐘沒有響" : "", missed.length ? missTxt(missed) : ""].filter(Boolean).join("。");
    return { hit, missed, held, text };
  }
  function claimPersonal(now, hit, missed) {
    // Times are minute-granular. Compare the actual string on every poll,
    // including same-window imports which don't produce a storage event.
    const raw = ckRaw(), minute = Math.floor(now / 60000), offset = new Date(now).getTimezoneOffset();
    if (checkedMinute && checkedMinute.minute === minute && checkedMinute.offset === offset &&
        checkedMinute.raw === raw) return hit;
    checkedMinute = null;
    if (!raw) return hit;
    const st = ckRead(raw);
    let dirty = false;
    for (const a of st.list.slice()) {
      if (!a.on) continue;
      const t = ckOcc(a, now);
      if (!t || t <= a.at || st.fired[a.id] === t || ckMem[a.id] === t) continue;
      if (now - t < CK_GRACE) {
        if (hit) continue;   // 同一分鐘好幾個：先響一個，關掉之後下一輪再響這個
        hit = { kind: "user", id: a.id, h: a.h, m: a.m, label: a.label, rep: a.rep.slice(), who: a.who, snd: a.snd, snz: a.snz, tmp: !!a.tmp, src: a.src || 0, at: t };
      } else if (!a.rep.length || now - t < CK_MISS) missed.push(p2(a.h) + ":" + p2(a.m));
      else continue;
      st.fired[a.id] = ckMem[a.id] = t;
      if (a.tmp) st.list = st.list.filter((x) => x !== a);
      else if (!a.rep.length) a.on = false;   // 只響一次的：響過（或錯過）就關掉，留在清單上
      dirty = true;
    }
    if (dirty) {
      const w = ckWrite(st);
      if (!w.ok && !ckWarned) { ckWarned = true; toast(w.text); }   // 存不進去也不會一直重響：ckMem 記著
    }
    // Never memoize a tick where another due alarm could still be pending.
    if (!dirty && !hit && raw.length <= 65536) checkedMinute = { minute, offset, raw };
    return hit;
  }
  function missTxt(list) {
    return list.length === 1 ? list[0] + " 的鬧鐘沒響：那時餘溫不在畫面上" : "有 " + list.length + " 個鬧鐘沒響：那時餘溫不在畫面上";
  }
  /** 時鐘 App 是不是就在畫面最上面（鎖機、鎖屏、舊 App 畫面蓋著、桌面收起來的時候都不算） */
  function clockFront() {
    const O = OS();
    if (!O || S.lock || html.classList.contains("wos-legacy") || html.classList.contains("wos-locked")) return false;
    try { return O.visible !== false && O.current === "Clock"; } catch { return false; }
  }
  // 時鐘的「誰叫你起床」代號 → App 裡的角色（跟 os/demo-chars.js 的 keyOf 一樣：沈硯 yan、江逾白 bai、顧聞舟 zhou，其他 c＋角色編號末 12 碼）
  const SLOT = { "沈硯": "yan", "江逾白": "bai", "顧聞舟": "zhou" };
  const keyOf = (c) => (Object.hasOwn(SLOT, c.name) ? SLOT[c.name] : "c" + String(c.id).replace(/[^\w]/g, "").slice(-12));
  function charOfKey(k) {
    if (!k || k === "sys") return null;
    for (const c of chars.values()) if (keyOf(c) === k) return c;
    return null;
  }

  /* ============================================================
     鬧鐘時間到就響（TA 設的＋你設的）；時鐘 App 開在畫面上的話交給它
     ============================================================ */
  let alarmEl = null, alarmRing = null, alarmBusy = false;
  function alarmTick() {
    if (alarmEl || alarmBusy) return;
    // Both foreground and background use the same per-role pause gate.
    const now=Date.now();
    if (clockFront()) {
      if (ckBeat && now>=ckBeat && now-ckBeat<4000) return;
      // After suspension the shell can wake before the visible Clock's
      // one-second timer. Let the live foreground owner claim this instant
      // synchronously. A stopped, covered or unresponsive clock never
      // acknowledges it, so the shell can still deliver the alarm.
      ckBeat=0;
      for (const change of ckListeners) {
        const wake=ckWake.get(change);
        if (!wake) continue;
        try { wake(now); } catch { ckWake.delete(change); }
        if (ckBeat) return;
      }
    }
    const r = claimDue(now);
    if (r.text) toast(r.text);
    if (r.hit) ringAlarm(r.hit);
  }
  function ringAlarm(a) {
    alarmBusy = true;
    const epoch = pauseEpoch;
    // 角色名單最多等 1.5 秒：網路卡住也要響
    Promise.race([loadChars(), new Promise((r) => setTimeout(r, 1500))]).catch(() => null).then(() => {
      alarmBusy = false;
      if (alarmEl) return;
      const mine = a.kind === "user", label = a.label || "鬧鐘";
      if (!pauseOwner() || (!mine && (epoch !== pauseEpoch || autoPaused))) return;
      const c = mine ? charOfKey(a.who) : who(a.by);
      const el = layer("ywp-alarm");
      alarmEl = el;
      el.setAttribute("role", "alertdialog");
      el.setAttribute("aria-label", (mine ? "你設的鬧鐘：" : "鬧鐘：") + label);
      const face = c ? av(c, "ywp-lav") : `<span class="ywp-lav ywp-abell" aria-hidden="true">${IC.bell}</span>`;
      const head = mine ? "你設的鬧鐘" + (c ? " · " + esc(c.name) + " 叫你" : "") : esc(c.name) + " 幫你設的鬧鐘";
      const sub = mine ? (a.tmp ? "稍後提醒" : repTxt(a.rep)) : "";
      const snz = !mine ? `<button type="button" class="ywp-b ghost" data-k="snz">再睡 5 分鐘</button>` : a.snz ? `<button type="button" class="ywp-b ghost" data-k="snz">稍後提醒 · 9 分鐘</button>` : "";
      el.innerHTML = `<div class="ywp-acard">${face}<small>${head}</small><b class="ywp-atime">${mine ? p2(a.h) + ":" + p2(a.m) : hm(a.at)}</b><p>${esc(label)}</p>` +
        (sub ? `<em class="ywp-arep">${esc(sub)}</em>` : "") +
        `<div class="ywp-cact">${snz}<button type="button" class="ywp-b p" data-k="stop">關掉</button></div></div>`;
      // 鬧鐘照舊不管勿擾時段（叫醒用的）；你設的用你在時鐘選的鈴聲
      try { alarmRing = window.YWRing ? window.YWRing.play("in", mine ? "" : a.by, mine ? { bypassDnd: true, tone: a.snd } : { bypassDnd: true }) : null; } catch { alarmRing = null; }
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
      const close = () => { clearTimeout(el._auto); if (alarmRing) { alarmRing.stop(true); alarmRing = null; } el.classList.remove("on"); setTimeout(() => el.remove(), 300); alarmEl = null; };
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-k]"); if (!b) return;
        if (b.getAttribute("data-k") === "snz") { const r = snooze(a, mine ? 9 : 5); if (r.text) toast(r.text); }
        close();
      });
      el._auto = setTimeout(() => { if (alarmEl === el) close(); }, 90000);
    });
  }
  /** TA 設的鬧鐘：在時鐘裡關掉／打開（關掉的到時間不響），或刪掉 */
  function taSet(id, on) {
    const a = S.alarms.find((x) => x.id === id);
    if (!a) return { ok: false, text: "這個鬧鐘已經不在了" };
    if (on) delete a.off; else a.off = true;
    persist();
    return { ok: true };
  }
  function taCancel(id) {
    const n = S.alarms.length;
    S.alarms = S.alarms.filter((x) => x.id !== id);
    if (S.alarms.length !== n) persist();
    return { ok: true };
  }

  /* ============================================================
     夜間門禁
     ============================================================ */
  const toMin = (s) => { const m = String(s || "").match(/^(\d{1,2}):(\d{2})$/); return m ? (+m[1]) * 60 + (+m[2]) : -1; };
  function curfewWindow(now = new Date()) {   // 現在在不在門禁時段；在的話回傳 { key（那一晚）, end（結束時間） }
    const cf = S.curfew, a = toMin(cf.from), b = toMin(cf.to);
    if (a < 0 || b < 0 || a === b) return null;
    const t = now.getHours() * 60 + now.getMinutes();
    const inside = a < b ? t >= a && t < b : t >= a || t < b;
    if (!inside) return null;
    const start = new Date(now); start.setHours(Math.floor(a / 60), a % 60, 0, 0);
    if (start > now) start.setDate(start.getDate() - 1);
    const end = new Date(start); end.setHours(Math.floor(b / 60), b % 60, 0, 0);
    if (end <= start) end.setDate(end.getDate() + 1);
    return { key: dayKey(start), end: end.getTime() };
  }
  let curfewCard = null;
  function curfewTick() {
    const cf = S.curfew;
    if (!cf.on) return;
    const w = curfewWindow();
    if (!w) { if (cf.state && cf.state !== "") { cf.state = ""; persist(); } return; }
    if (S.lock) return;
    if (cf.night !== w.key) { cf.night = w.key; cf.state = "prompt"; cf.snoozeUntil = 0; persist(); promptCurfew(w); return; }
    if (cf.state === "prompt" && !curfewCard) { promptCurfew(w); return; }
    if (cf.state === "snooze" && Date.now() >= cf.snoozeUntil) { cf.state = "locked"; persist(); lockStart({ by: cf.by || firstChar(), kind: "curfew", until: w.end }); }
  }
  function firstChar() { for (const id of chars.keys()) return id; return ""; }
  function promptCurfew(w) {
    const cf = S.curfew;
    loadChars().then(() => {
      const by = cf.by || firstChar(), c = who(by);
      const o = { by, ask: true, title: c.name + " 來提醒你", line: "到你說好的休息時間了（" + cf.from + "–" + cf.to + "）。手機我先幫你收起來，好嗎？",
        sub: cf.state === "prompt" ? "可以「再五分鐘」一次。不理我的話，一分鐘後我就先鎖了。" : "",
        yesText: "好，鎖吧", noText: "再五分鐘",
        onYes: () => { cf.state = "locked"; persist(); lockStart({ by, kind: "curfew", until: w.end }); return null; },
        onNo: () => { cf.state = "snooze"; cf.snoozeUntil = Date.now() + 5 * 60000; persist(); log("snooze", by, "門禁延後 5 分鐘", true); toast("好，五分鐘後再收"); } };
      curfewCard = o;
      showCard(o);
      setTimeout(() => {
        if (curfewCard !== o) return;
        curfewCard = null;
        if (S.curfew.state === "prompt" && !S.lock) { if (o.close) o.close(); cf.state = "locked"; persist(); lockStart({ by, kind: "curfew", until: w.end }); }
      }, 60000);
    });
  }

  /* ============================================================
     單一角色的「鈴聲與手機」小抽屜（聊天室的工具列打開）
     ============================================================ */
  let sheetEl = null;
  function openCharSheet(id) {
    if (sheetEl) closeSheet();
    loadChars(true).then(() => {
      const c = who(id), R = window.YWRing;
      const el = layer("ywp-sheet");
      sheetEl = el;
      el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", c.name + " 的鈴聲與手機");
      const paint = () => {
        const pm = perm(id), rs = R ? R.settings() : null, cs = rs && rs.chars[id] || {};
        const opts = (kind) => {
          const def = R ? R.toneName(kind === "out" ? rs.outTone : rs.inTone) : "";
          const sys = R ? R.tones.map((t) => `<option value="${t.id}"${cs[kind] === t.id ? " selected" : ""}>${esc(t.name)}</option>`).join("") : "";
          const cu = R ? R.custom.cached.map((t) => `<option value="${t.id}"${cs[kind] === t.id ? " selected" : ""}>${esc(t.name)}（自訂）</option>`).join("") : "";
          return `<option value="">預設：${esc(def)}</option>${sys}${cu}`;
        };
        el.innerHTML = `<div class="ywp-scrim" data-k="close"></div><div class="ywp-panel"><div class="ywp-grab" aria-hidden="true"></div>` +
          `<div class="ywp-sh">${av(c)}<h3>${esc(c.name)}</h3><button type="button" class="ywp-x" data-k="close" aria-label="關閉">${IC.x}</button></div>` +
          `<h4>專屬鈴聲</h4><div class="ywp-grp">` +
          `<div class="ywp-row"><span><b>TA 打來時</b><small>來電鈴聲</small></span><select data-r="in" aria-label="${esc(c.name)} 的來電鈴聲">${opts("in")}</select><button type="button" class="ywp-pv" data-pv="in" aria-label="試聽來電鈴聲">${IC.play}</button></div>` +
          `<div class="ywp-row"><span><b>你打給 TA 時</b><small>回鈴音</small></span><select data-r="out" aria-label="打給 ${esc(c.name)} 時的回鈴音">${opts("out")}</select><button type="button" class="ywp-pv" data-pv="out" aria-label="試聽回鈴音">${IC.play}</button></div></div>` +
          `<h4>TA 與裝置</h4><div class="ywp-grp">` +
          `<label class="ywp-row"><span><b>允許 TA 操作這台${tools()?.device.os === "desktop" ? "電腦" : "行動裝置"}</b><small>可在裝置設定逐項關閉。配對另一台裝置需另外授權。</small></span><input type="checkbox" class="ywp-sw" data-p="device"${pm.device ? " checked" : ""}></label>` +
          `<label class="ywp-row"><span><b>允許 TA 操作虛擬手機</b><small>開 App、寫備忘、設鬧鐘、放歌…${S.confirm === "ask" ? "每次都會先問你" : "會直接執行"}</small></span><input type="checkbox" class="ywp-sw" data-p="operate"${pm.operate ? " checked" : ""}></label>` +
          `<label class="ywp-row"><span><b>允許 TA 鎖手機</b><small>${breakGrant(id) ? "僅在餘溫內自動休息。可在擴充工具調整。" : "一次最多 " + S.lockMax + " 分鐘、一天最多 " + S.lockPerDay + " 次，永遠可以緊急解鎖"}</small></span><input type="checkbox" class="ywp-sw" data-p="lock"${pm.lock || breakGrant(id) ? " checked" : ""}></label></div>` +
          `<p class="ywp-note">虛擬手機有兩項操作涉及真實裝置，都要你自己打開：「打開手機上的 App」（在「我的 › 帳號與安全 › 這台手機」，每次都要你按「打開」），和 Android App 版的「鎖機時也鎖住真的手機螢幕」（在「TA 與裝置設定」${realActive() ? "，現在是開著的" : ""}）。</p>` +
          `<div class="ywp-two"><button type="button" class="ywp-b ghost" data-k="ring">全部鈴聲</button><button type="button" class="ywp-b ghost" data-k="more">配對與裝置設定</button></div></div>`;
      };
      paint();
      el.addEventListener("change", (e) => {
        const s = e.target;
        if (s.matches("[data-r]") && R) { const o = {}; o[s.getAttribute("data-r")] = s.value; R.setChar(id, o); toast(s.value ? "已設定專屬鈴聲：" + R.toneName(s.value) : "改回跟著預設"); }
        if (s.matches("[data-p]")) { if (setPerm(id, s.getAttribute("data-p"), s.checked) === false) { paint(); toast("無法儲存權限"); return; } toast(s.checked ? "已允許" : "已關閉"); }
      });
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-k],[data-pv]"); if (!b) return;
        if (b.hasAttribute("data-pv")) { if (R) { const k = b.getAttribute("data-pv"); R.preview(R.toneFor(k, id)); } return; }
        const k = b.getAttribute("data-k");
        if (k === "close") closeSheet();
        else if (k === "more") { closeSheet(); OS() && OS().nav(pageURL("PhoneAgent"), {}); }
        else if (k === "ring") { closeSheet(); OS() && OS().nav(pageURL("Voice") + "#ring", {}); }
      });
      el.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
      setTimeout(() => { const f = el.querySelector(".ywp-x"); if (f) try { f.focus({ preventScroll: true, focusVisible: false }); } catch { /* 略過 */ } }, 80);
    });
  }
  function closeSheet() {
    if (!sheetEl) return;
    const el = sheetEl; sheetEl = null;
    try { window.YWRing && window.YWRing.state().kind === "preview" && window.YWRing.stop(false); } catch { /* 略過 */ }
    el.classList.remove("on");
    setTimeout(() => el.remove(), reduced() ? 0 : 300);
  }
  function setPerm(id, k, on) {
    if (!id || (k !== "operate" && k !== "lock" && k !== "device")) return;
    if (k === "lock" && breakGrant(id)) {
      if (on) return false;
      try { localStorage.removeItem(grantFor(id)); } catch { return false; }
      if (S.lock?.auto && S.lock.by === id) unlock("cancel", "休息授權已撤銷");
    }
    if (k === "device") {
      if (!initialAccount || initialAccount !== account()) return false;
      const ids = grants().filter((v) => v !== id);
      if (on) ids.push(id);
      try { localStorage.setItem(grantKey, JSON.stringify(ids)); } catch { return false; }
      if (!on && link?.active(id)) link.close("角色授權已撤銷");
      if (!on && cardCur?.by === id) dropAskCards();
      for (const fn of listeners) { try { fn(); } catch {} }
      return true;
    }
    const o = Object.assign({ operate: false, lock: false, device: false }, S.chars[id] || {});
    o[k] = !!on;
    if (!o.operate && !o.lock && !o.device) delete S.chars[id]; else S.chars[id] = o;
    log("perm", "", (on ? "允許 " : "關閉了 ") + who(id).name + (k === "lock" ? " 鎖手機" : k === "device" ? " 操作這台真的裝置" : " 操作手機"), true);
  }

  /* ---------- 示範：不需要 AI 金鑰，模擬 TA 傳來一個動作 ---------- */
  const SAMPLES = {
    timer: "好，我幫你計時，時間到就起來動一動。[[手機 計時=1 備註=起來動一動]]",
    note: "我幫你記下來了，別又忘記。[[手機 備忘=明天出門記得帶傘]]",
    alarm: "明天早上我叫你。[[手機 鬧鐘=07:30 備註=起床，早餐要吃]]",
    open: "來，一起看看你今天的心情。[[手機 打開=心情日曆]]",
    lock: "說好要睡了，手機先交給我一下。[[手機 鎖機=1 條件=跟我說晚安 留言=去睡覺，明天見。我在。]]",
    bad: "我想幫你清一下相簿。[[手機 刪除照片=全部]]",
  };
  function simulate(by, kind) {
    const text = SAMPLES[kind] || SAMPLES.timer;
    return handleMessage({ id: "sim_" + Date.now(), sender: by, kind: "text", content: text, createdAt: Date.now() }, { sim: true });
  }

  /* ---------- 啟動 ---------- */
  let started = false;
  function start() {
    const O = OS();
    if (started) return;
    if (!O || !document.body) { setTimeout(start, 400); return; }
    started = true;
    // layer() builds the panel the first time a card actually needs it.
    readPause();
    O.subscribe((ev) => {
      if (ev && (ev.type === "autonomy" || (ev.type === "refresh" &&
          (ev.reconnected || !ev.scope || ev.scope === "all")))) { syncPause(ev); return; }
      if (!ev || ev.type !== "message" || !ev.message) return;
      const m = ev.message;
      if (m.createdAt && Date.now() - Number(m.createdAt) > 120000) return;   // 舊訊息不重跑
      handleMessage(m);
    });
    if (realOn && realPlugin()) realStatus();   // 先問一次有沒有授權（給 TA 的說明、設定頁用）
    // 她從別的 App 回到餘溫：鎖屏重新算「出現了多久」，先讓她看到是誰鎖的，才關真的螢幕
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && lockEl) lockShownAt = Date.now(); });
    try { if (tools()) tools().on((type) => { if (type === "stop") dropAskCards(); }); } catch { /* 略過 */ }
    restoreBreak();
    if (S.lock?.auto) persist();
    const checkBreak = () => {
      if (S.lock?.auto && !validBreak(S.lock)) unlock("cancel", "休息已結束");
    };
    function leaveBreak() {
      lockEpoch++;
      if (S.lock?.auto) unlock("cancel", "已登出");
    }
    const leavePause = () => {
      pauseLeft = true;
      autoPaused = false;
      checkedMinute = null;
      resetPause();
    };
    document.addEventListener("yw:owner-leaving", leavePause);
    document.addEventListener("yowen:logout", leavePause);
    document.addEventListener("yowen:authenticated", () => {
      pauseLeft = false;
      syncPause();
    });
    document.addEventListener("yw:owner-leaving", leaveBreak);
    document.addEventListener("yowen:logout", leaveBreak);
    document.addEventListener("yowen:authenticated", checkBreak);
    document.addEventListener("visibilitychange", checkBreak);
    window.addEventListener("storage", checkBreak);
    if (S.lock) { if (S.lock.until > Date.now()) paintLock(); else { S.lock = null; persist(); } }
    setInterval(() => { try { alarmTick(); curfewTick(); } catch (e) { console.warn("[phone]", e); } }, 15000);
    setTimeout(() => { try { alarmTick(); curfewTick(); } catch { /* 略過 */ } }, 3000);
    // 鬧鐘對準整分：每一分鐘開頭多看一次，不用等下一個 15 秒
    const edge = () => setTimeout(() => { try { alarmTick(); } catch (e) { console.warn("[phone]", e); } edge(); }, 60300 - (Date.now() % 60000));
    edge();
  }

  const CSS = `
#ywp-root{--bg:#081029;--bg2:#040918;--panel:#111D45;--ink:#EAF1FF;--sub:#A9B8DC;--dim:#7F90B8;--acc:#8FB8FF;--acc-ink:#07102B;--line:rgba(190,215,255,.2);--soft:rgba(255,255,255,.06);--ok:#7FE3BD;--bad:#FF8EA2;--serif:"Noto Serif TC","Songti TC","Source Han Serif TC","PMingLiU",Georgia,serif;
  position:fixed;z-index:10036;overflow:hidden;pointer-events:none;color:var(--ink);font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}
#ywp-root[data-t="vapor"]{--bg:#20162F;--bg2:#150E22;--panel:#2D2048;--ink:#FFF4FA;--sub:#DAC5E3;--dim:#AA95BC;--acc:#F0B8DA;--acc-ink:#2A1236;--line:rgba(249,222,235,.22)}
#ywp-root[data-t="christmas"]{--bg:#0E1714;--bg2:#070B0A;--panel:#16271F;--ink:#FCF8F0;--sub:#D2CAB3;--dim:#9C9680;--acc:#D6BE8C;--acc-ink:#211A0C;--line:rgba(245,232,205,.2)}
#ywp-root[data-t="valentine"]{--bg:#251410;--bg2:#160A08;--panel:#3A201C;--ink:#FFFAF4;--sub:#E3CAC4;--dim:#B09690;--acc:#E9C8C5;--acc-ink:#3A1420;--line:rgba(246,232,226,.22)}
#ywp-root[data-t="gothic"]{--bg:#11070D;--bg2:#09040A;--panel:#26111B;--ink:#F6F0EC;--sub:#D0BFBC;--dim:#9C8A8A;--acc:#DDBC7E;--acc-ink:#260B13;--line:rgba(231,223,218,.2)}
#ywp-root[data-t="amethyst"]{--bg:#130E22;--bg2:#0B0816;--panel:#1C1530;--ink:#F3EEFF;--sub:#C9BDE8;--dim:#9A8CC0;--acc:#C3A8FF;--acc-ink:#1C1430;--line:rgba(214,196,255,.2)}
.ywp-stage{position:absolute;left:0;top:0;transform-origin:0 0}
.ywp-stage>*{pointer-events:auto}
:where(#ywp-root button){font:inherit;color:inherit;border:0;margin:0;padding:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#ywp-root :is(button,input,select,[tabindex]):focus{outline:none}
#ywp-root:not([data-ptr]) :is(button,input,select):focus-visible{outline:2px solid var(--acc);outline-offset:2px}
#ywp-root:not([data-ptr]) .ywp-hold:focus-visible{outline-offset:4px}
#ywp-root svg{display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ywp-av,.ywp-lav{flex:none;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-weight:800;color:var(--acc-ink);background:var(--acc)}
.ywp-av{width:44px;height:44px;font-size:18px;box-shadow:0 0 0 1.5px var(--line)}
.ywp-lav{width:40px;height:40px;font-size:16px;box-shadow:0 0 0 1.5px var(--line)}
.ywp-av img,.ywp-lav img{width:100%;height:100%;object-fit:cover;display:block}
.ywp-b{min-height:44px;padding:0 18px;border-radius:22px;font-size:14px;font-weight:750;display:inline-flex;align-items:center;justify-content:center;gap:6px;background:transparent;box-shadow:inset 0 0 0 1px var(--line);transition:transform .15s,background .15s}
.ywp-b:active{transform:scale(.97)}
.ywp-b.p{color:var(--acc-ink);background:var(--acc);box-shadow:none}
.ywp-b.ghost{background:var(--soft)}
.ywp-b[disabled]{opacity:.45;cursor:default}
/* 小卡：靜靜地從靈動島下方落下，不蓋住 Dock */
.ywp-card{position:absolute;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 62px);padding:14px;border-radius:22px;background:var(--panel);
  box-shadow:0 18px 40px -16px rgba(0,0,0,.8),inset 0 0 0 1px var(--line);
  opacity:0;transform:translateY(-14px);transition:opacity .2s ease-out,transform .22s ease-out,margin-top .2s ease-out}
.ywp-card.on{opacity:1;transform:none}
.ywp-card.deny{box-shadow:0 18px 40px -16px rgba(0,0,0,.8),inset 0 0 0 1px rgba(255,142,162,.5)}
.ywp-cin{display:flex;align-items:center;gap:12px}
.ywp-ct{flex:1;min-width:0}
.ywp-preview{margin:7px 0;padding:9px;border-radius:10px;background:rgba(110,165,230,.12);max-height:min(22vh,160px);overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 sans-serif;user-select:text}
.ywp-ct small{display:block;font-size:12px;font-weight:700;color:var(--sub)}
.ywp-ct b{display:block;font-size:15.5px;font-weight:800;line-height:1.4;overflow-wrap:anywhere}
.ywp-ct p{margin:2px 0 0;font-size:12.5px;line-height:1.55;color:var(--sub);overflow-wrap:anywhere}
.ywp-cst{width:34px;height:34px;flex:none;border-radius:50%;display:grid;place-items:center}
.ywp-cst svg{width:18px;height:18px;stroke-width:2.6}
.ywp-cst.ok{background:rgba(127,227,189,.16);color:var(--ok);box-shadow:inset 0 0 0 1px rgba(127,227,189,.4)}
.ywp-cst.bad{background:rgba(255,142,162,.14);color:var(--bad);box-shadow:inset 0 0 0 1px rgba(255,142,162,.4)}
.ywp-cact{display:flex;gap:8px;margin-top:12px}
.ywp-cact .ywp-b{flex:1}
/* 鎖屏：像一封收進信封前的短信，底色跟著目前的主題 */
.ywp-lock{position:absolute;inset:0;display:flex;flex-direction:column;align-items:stretch;padding:calc(env(safe-area-inset-top,0px) + 58px) 28px calc(env(safe-area-inset-bottom,0px) + 22px);
  background:var(--bg2);opacity:0;transition:opacity .4s ease,visibility .4s;overflow-y:auto;overscroll-behavior:contain}
.ywp-lock.ywp-break{padding:calc(env(safe-area-inset-top,0px) + 56px) 24px 0;isolation:isolate}
/* A sticky footer can obscure the focused submit button in mobile WebKit.
   Give the form its own scrollport and keep both exit choices reachable. */
.ywp-break.ywp-lock>.ywp-break-main{flex:1 1 auto;min-height:90px;overflow-y:auto;overscroll-behavior:contain;scroll-padding:8px;scrollbar-width:thin}
.ywp-break .ywp-lbg{background:radial-gradient(90% 54% at 50% 0%,var(--panel),transparent),linear-gradient(var(--bg),var(--bg2))}
.ywp-break-clock{margin:clamp(18px,6vh,58px) 18px 32px;text-align:center;color:var(--sub);letter-spacing:.08em;font-size:13px}
.ywp-break-clock>b{display:block;font:400 clamp(54px,10vh,86px)/1.12 var(--serif);font-variant-numeric:tabular-nums;letter-spacing:.02em;color:var(--ink);margin-bottom:10px}
.ywp-break-clock .ywp-lbar{margin:22px auto 0;max-width:222px;height:3px}
.ywp-break-card{padding:20px;border-radius:24px;background:var(--soft);border:1px solid var(--line);overflow-wrap:anywhere}
.ywp-break-card>div{display:flex;align-items:center;gap:10px}
.ywp-break-card strong{font-size:16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ywp-break-card small{flex:none;color:var(--acc);padding:3px 9px;background:var(--soft);border-radius:12px}
.ywp-break-card p{margin:14px 0 18px;line-height:1.75}
.ywp-break-card form{font-size:13px;color:var(--sub)}
.ywp-break-card select{display:block;box-sizing:border-box;margin:6px 0;width:100%;font-size:16px;padding:11px 12px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:12px}
.ywp-break .ywp-b{width:100%;min-height:max(46px,var(--break-touch,46px))}
.ywp-break .ywp-b:disabled{opacity:.72}
.ywp-break.ywp-lock>.ywp-break-exit{flex:none;padding:18px 0 calc(10px + env(safe-area-inset-bottom,0px))}
.ywp-break-exit button:last-child{font-size:12px;box-shadow:none;color:var(--sub)}
@media(max-height:630px){.ywp-lock.ywp-break{padding-top:calc(36px + env(safe-area-inset-top,0px))}.ywp-break-clock{margin:12px auto}.ywp-break-clock .ywp-lbar{margin-top:8px}.ywp-break-card{padding:14px 18px}}

.ywp-lock.on{opacity:1}
.ywp-lock.away{opacity:0;visibility:hidden;pointer-events:none}
.ywp-lbg{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 70% at 50% 0%,var(--bg),transparent 75%),radial-gradient(90% 60% at 50% 120%,rgba(0,0,0,.55),transparent 70%),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.07'/%3E%3C/svg%3E")}
.ywp-lock>:not(.ywp-lbg){position:relative;flex:none}
.ywp-ltop{display:flex;align-items:center;justify-content:center;gap:8px;font-size:13px;font-weight:700;letter-spacing:.06em;color:var(--sub)}
.ywp-lic{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;box-shadow:inset 0 0 0 1px var(--line)}
.ywp-lic svg{width:13px;height:13px}
.ywp-lclock{margin-top:22px;text-align:center}
.ywp-lclock b{display:block;font-family:var(--serif);font-size:82px;line-height:1;font-weight:400;letter-spacing:.01em;font-variant-numeric:tabular-nums;color:var(--ink)}
.ywp-lclock span{display:block;margin-top:8px;font-size:13.5px;font-weight:600;color:var(--sub);letter-spacing:.2em}
.ywp-letter{margin:34px 0 0;padding:2px 0 2px 18px;border-left:2px solid var(--acc)}
.ywp-letter blockquote{margin:0;font-family:var(--serif);font-size:20px;line-height:1.75;font-weight:500;color:var(--ink);overflow-wrap:anywhere}
.ywp-letter figcaption{display:flex;align-items:center;gap:10px;margin-top:14px;font-size:13px;font-weight:700;color:var(--sub);letter-spacing:.06em}
.ywp-lrule{margin-top:26px}
.ywp-lrule p{margin:0;font-size:14px;color:var(--ink);font-variant-numeric:tabular-nums}
.ywp-lrule p span{font-size:22px;font-weight:700;margin-right:6px}
.ywp-lrule em{font-style:normal;font-size:12.5px;color:var(--sub)}
.ywp-lrule p.cond{margin-top:8px;font-size:13.5px;line-height:1.6}
.ywp-lrule p.cond em{margin-right:8px}
.ywp-lbar{display:block;height:2px;margin-top:10px;border-radius:1px;background:var(--line);overflow:hidden}
.ywp-lbar b{display:block;height:100%;background:var(--acc);transform-origin:0 50%}
.ywp-lcond{width:100%;margin-top:18px;min-height:50px;border-radius:25px}
.ywp-lsafe{display:flex;align-items:center;gap:14px;width:100%;margin-top:auto;padding-top:22px}
.ywp-lsafe-t{flex:1;min-width:0}
.ywp-lsafe-t b{display:block;font-size:14.5px;font-weight:800}
.ywp-lsafe-t small{display:block;font-size:12px;color:var(--sub)}
.ywp-hold{position:relative;width:64px;height:64px;flex:none;border-radius:50%;display:grid;place-items:center;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.ywp-hold svg{position:absolute;inset:2px;width:60px;height:60px;transform:rotate(-90deg)}
.ywp-hold circle{fill:none;stroke-width:2.5}
.ywp-hold .bg{stroke:var(--line);fill:var(--soft)}
.ywp-hold .fg{stroke:var(--acc);stroke-dasharray:100;stroke-dashoffset:100}
.ywp-hold span{position:relative;color:var(--ink)}
.ywp-hold span svg{position:static;width:22px;height:22px;transform:none}
.ywp-hold.down{transform:scale(.95)}
.ywp-lnk{min-height:44px;padding:0 14px;border-radius:22px;font-size:13px;font-weight:700;color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.ywp-ltype{display:flex;align-items:flex-end;gap:8px;width:100%;margin-top:6px}
.ywp-ltype[hidden]{display:none}
.ywp-ltype label{flex:1}
.ywp-ltype span{display:block;margin:0 4px 5px;font-size:12px;font-weight:700;color:var(--sub)}
.ywp-ltype input{width:100%;height:48px;padding:0 14px;border:0;border-radius:14px;background:rgba(0,0,0,.34);box-shadow:inset 0 0 0 1px var(--line);color:var(--ink);font:inherit;font-size:16px;outline:none}
.ywp-lfoot{margin:12px 0 0;font-size:11.5px;line-height:1.6;color:var(--dim);text-align:center}
/* 鬧鐘 */
.ywp-alarm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.62);opacity:0;transition:opacity .25s ease-out}
.ywp-alarm.on{opacity:1}
.ywp-acard{width:100%;padding:26px 20px 18px;border-radius:28px;text-align:center;display:flex;flex-direction:column;align-items:center;background:var(--panel);box-shadow:0 30px 70px -20px rgba(0,0,0,.9),inset 0 0 0 1px var(--line)}
.ywp-acard .ywp-lav{width:52px;height:52px;font-size:20px}
.ywp-acard small{margin-top:12px;font-size:12.5px;font-weight:700;color:var(--sub)}
.ywp-atime{font-family:var(--serif);font-size:60px;line-height:1.1;font-weight:400;font-variant-numeric:tabular-nums}
.ywp-acard p{margin:2px 0 0;font-size:15px;color:var(--ink)}
.ywp-abell{background:var(--soft);color:var(--acc);box-shadow:inset 0 0 0 1px var(--line)}
.ywp-abell svg{width:26px;height:26px;stroke-width:1.8}
.ywp-arep{margin-top:4px;font-style:normal;font-size:12.5px;font-weight:600;color:var(--dim)}
.ywp-acard .ywp-cact{width:100%;margin-top:20px}
/* 抽屜 */
.ywp-sheet{position:absolute;inset:0;display:flex;align-items:flex-end}
.ywp-scrim{position:absolute;inset:0;background:rgba(0,0,0,.55);opacity:0;transition:opacity .22s}
.ywp-sheet.on .ywp-scrim{opacity:1}
.ywp-panel{position:relative;width:100%;max-height:88%;overflow-y:auto;padding:8px 16px calc(env(safe-area-inset-bottom,0px) + 18px);border-radius:26px 26px 0 0;background:var(--panel);box-shadow:0 -20px 50px -20px rgba(0,0,0,.8),inset 0 1px 0 var(--line);transform:translateY(100%);transition:transform .3s ease-out}
.ywp-sheet.on .ywp-panel{transform:none}
.ywp-grab{width:38px;height:5px;margin:0 auto 10px;border-radius:3px;background:var(--line)}
.ywp-sh{display:flex;align-items:center;gap:12px}
.ywp-sh h3{flex:1;margin:0;font-size:18px;font-weight:800}
.ywp-x{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--soft)}
.ywp-x svg{width:16px;height:16px;stroke-width:2.2}
.ywp-panel h4{margin:18px 4px 8px;font-size:13px;font-weight:800;color:var(--sub)}
.ywp-grp{border-radius:18px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line)}
.ywp-row{display:flex;align-items:center;gap:10px;min-height:60px;padding:8px 12px 8px 14px;cursor:default}
.ywp-row+.ywp-row{box-shadow:inset 0 1px 0 var(--line)}
.ywp-row>span{flex:1;min-width:0}
.ywp-row b{display:block;font-size:14.5px;font-weight:750}
.ywp-row small{display:block;font-size:12px;color:var(--sub);line-height:1.45}
label.ywp-row{cursor:pointer}
.ywp-row select{appearance:none;-webkit-appearance:none;max-width:150px;height:44px;padding:0 30px 0 12px;border:0;border-radius:12px;color:var(--ink);font:inherit;font-size:13px;
  background:rgba(0,0,0,.3) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%23aab' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E") no-repeat right 11px center;box-shadow:inset 0 0 0 1px var(--line)}
.ywp-row select option{background:#14132a;color:#fff}
.ywp-pv{width:44px;height:44px;flex:none;border-radius:50%;display:grid;place-items:center;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line)}
.ywp-pv svg{width:14px;height:14px}
.ywp-sw{appearance:none;-webkit-appearance:none;flex:none;position:relative;width:50px;height:30px;margin:0;border-radius:15px;background:rgba(255,255,255,.16);cursor:pointer;transition:background .2s}
.ywp-sw::after{content:"";position:absolute;top:2px;left:2px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.35);transition:transform .2s ease-out}
.ywp-sw:checked{background:var(--acc)}
.ywp-sw:checked::after{transform:translateX(20px)}
.ywp-note{margin:10px 6px 0;font-size:12px;line-height:1.6;color:var(--dim)}
.ywp-two{display:flex;gap:8px;margin-top:14px}
.ywp-two .ywp-b{flex:1}
@media (prefers-reduced-motion:reduce){.ywp-card,.ywp-panel,.ywp-lock,.ywp-alarm,.ywp-scrim,.ywp-sw::after{transition:none}}
`;

  window.YWPhoneActions = Object.freeze({
    /** 全部動作的描述（名稱、參數 schema、權限、能不能在網頁／原生執行） */
    get list() { return ACTIONS.map((a) => JSON.parse(JSON.stringify(a))); },
    describe: (id, params) => { const a = BY_ID.get(id); return a ? describe(a, params || {}) : ""; },
    run,
    parse: parseMarks,
    strip: stripMarks,
    /** 原生 App 的執行出口：{ supports(id) → bool, run(id, params, ctx) → { ok, text } } */
    useNative(a) { if (a && typeof a.run === "function") nativeAdapter = Object.assign({ id: "native", supports: () => true }, a); },
    get adapter() { return isNative() ? "native" : "web"; },
  });
  window.YWPhoneAgent = Object.freeze({
    note, handleMessage, simulate, openCharSheet, closeSheet, setPerm, perm, link,
    breakInfo, setBreak, prepareBreak, takeBreakRequest,
    get settings() {
      const copy = JSON.parse(JSON.stringify(S));
      for (const p of Object.values(copy.chars)) p.device = false;
      for (const id of grants()) copy.chars[id] = perm(id);
      return copy;
    },
    save(patch) {
      if (!patch || typeof patch !== "object") return;
      if (patch.confirm === "ask" || patch.confirm === "auto") S.confirm = patch.confirm;
      if (patch.cats) S.cats = Object.assign({}, S.cats, patch.cats);
      if (patch.lockMax != null) S.lockMax = Math.max(1, Math.min(120, Number(patch.lockMax) || 30));
      if (patch.lockPerDay != null) S.lockPerDay = Math.max(1, Math.min(10, Number(patch.lockPerDay) || 3));
      if (patch.curfew) { S.curfew = Object.assign({}, S.curfew, patch.curfew); if ("on" in patch.curfew || "from" in patch.curfew || "to" in patch.curfew) { S.curfew.night = ""; S.curfew.state = ""; } }
      persist();
    },
    testLock(by) { return lockStart({ by: by || S.curfew.by || firstChar(), minutes: 1, kind: "test" }); },
    unlock: (how) => unlock(how || "emergency"),
    get locked() { return !!S.lock; },
    /** 一鍵暫停所有自主活動中嗎（暫停中 TA 設的鬧鐘不響）；refresh：重讀一次 */
    get paused() { return autoPaused; },
    readPause: () => readPause(),
    clearLog() { S.log = []; persist(); },
    alarms: () => S.alarms.map((a) => Object.assign({}, a)),
    /** 你在時鐘 App 設的鬧鐘（warmth.clock.alarms.v1）＋給時鐘用的「現在該響哪一個」。寫入失敗、滿了都回 { ok:false, code, text } */
    clock: Object.freeze({
      max: CK_MAX,
      sounds: CK_SNDS.slice(),
      list: () => ckRead().list.map(ckCopy),
      add: (a) => ckAdd(a),
      update: (id, patch) => ckUpdate(id, patch),
      remove: (id) => ckRemove(id),
      snooze: (hit, mins) => snooze(hit, Math.max(1, Math.min(60, Number(mins) || 9))),
      /** → { hit, missed, text }：hit.kind 是 'user'（你設的）或 'ta'（TA 設的）；拿走就算響過。text：錯過的鬧鐘要跟你說的話 */
      // 外殼的鬧鐘小卡還開著（或正要開）就先不給：一次只響一個，關掉之後下一秒再拿
      claim: (now) => (alarmEl || alarmBusy ? { hit: null, missed: [], text: "" } : claimDue(now)),
      /** 時鐘 App 在畫面最上面嗎（鎖機、舊 App 畫面蓋著時不算） */
      front: () => clockFront(),
      /** 時鐘 App 開在畫面上時每秒呼叫：外殼就不搶著響 */
      beat: () => { ckBeat = Date.now(); },
      on(fn,wake) {
        if (typeof fn!=="function") return ()=>{};
        ckListeners.add(fn);
        if (typeof wake==="function") ckWake.set(fn,wake);
        return ()=>{
          ckListeners.delete(fn);
          if (ckWake.delete(fn)) ckBeat=0;
        };
      },
      taSet: (id, on) => taSet(String(id), !!on),
      taCancel: (id) => taCancel(String(id)),
    }),
    cats: CATS.map((c) => c.slice()),
    apps: Object.keys(APPS),
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get noteCalls() { return noteCalls; },
    get lastNote() { return Object.assign({}, lastNote); },
    curfewNow: () => curfewTick(),
    /** 立刻檢查一次鬧鐘與門禁（平常每 15 秒檢查一次） */
    tick: () => { alarmTick(); curfewTick(); },
    chars: () => loadChars().then((m) => [...m.values()]),
    /** 真的手機螢幕（Android App 版）：每個方法都回 Promise<{ where, available, reason, on, checked, supported, adminActive, error? }> */
    realLock: Object.freeze({
      status: realStatus, set: realSet, authorize: realAuthorize, remove: realRemove,
      get state() { return realState(); },
    }),
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
})();
