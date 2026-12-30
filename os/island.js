/* WARMTH OS 靈動島
   只顯示真的資料，拿不到的就不顯示：
   - 來電與通話：App 後端的來電事件與 /api/calls（接聽、拒絕、掛斷都是真的）
   - 新訊息：後端事件；點一下打開那段聊天
   - 網易雲：雲端播放器回報的歌曲與進度；播放器支援遙控時才出現切歌鍵
   - 計時器：時鐘 App 的計時器，關掉時鐘也會在背景倒數，時間到會響
   - 麥克風／相機：這個網站經由 getUserMedia 正在使用時亮橘燈／綠燈
   - 充電：瀏覽器有提供 Battery API 才顯示（iPhone Safari 沒有）
   AirDrop、地圖導航、外送、航班、比分：網頁拿不到這些資料，所以不做假的。
   造型（跟著聊天主題／開場主題、經典黑、固定一款）：os/island-skins.js；這裡只負責大小、位置、狀態（data-state、data-hw）與內容。
   手勢：點一下＝打開對應的 App；點旁邊的小圓＝切換活動；長按＝展開細節與控制；往上滑＝收合；往下滑＝通知中心（os/notify-center.js）。最多同時 3 個活動。 */
(() => {
  "use strict";
  if (window.WarmthIsland) return;

  const html = document.documentElement;
  const OS = () => window.WarmthOS || null;
  const PAGE_URL = (p) => new URL("os/" + p + ".dc.html", document.baseURI).href;
  const FX_KEY = "warmth.fx", SRC_KEY = "warmth.island.src";
  const SOURCES = [
    ["call", "來電與通話", "TA 打來時可以直接接聽或拒絕；通話中回到桌面會顯示通話時間"],
    ["msg", "新訊息", "TA 傳訊息來時從頂端跳出，點一下打開那段聊天"],
    ["music", "網易雲播放", "正在播放的歌與進度；雲端播放器支援時可以直接暫停、切歌"],
    ["timer", "計時器", "時鐘的計時器在背景繼續倒數，時間到會提醒"],
    ["media", "麥克風與相機", "這個網站正在用麥克風（橘燈）或相機（綠燈）時亮起"],
    ["power", "充電", "接上電源時顯示電量（瀏覽器有提供電池資訊才會出現）"],
  ];
  const readObj = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
  const writeObj = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)); } catch { /* 存不了就只影響這次 */ } };
  const enabled = () => readObj(FX_KEY).island !== false;
  const srcOn = (k) => readObj(SRC_KEY)[k] !== false;
  // 離開音樂後的顯示方式選了「小唱機」或「歌名膠囊」（os/music-mini.js）：靈動島就不再重複顯示正在播放
  const musicHere = () => srcOn("music") && (!window.WarmthMini || window.WarmthMini.mode() === "island");
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || localStorage.getItem("warmth.lowpower") === "1"; } catch { return false; } };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (sec) => { const t = Math.max(0, Math.floor(sec)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s).padStart(2, "0"); };
  const haptic = (ms) => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms || 8); } catch { /* 不支援就算了 */ } };
  const safeImg = (u) => (typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : "");

  const I = {
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.15.38 2.36.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
    hang: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 9c-1.6 0-3.15.25-4.6.72v3.1a1 1 0 0 1-.56.9 11.5 11.5 0 0 0-2.66 1.85 1 1 0 0 1-1.41-.02L.29 13.07a1 1 0 0 1 0-1.41A16.9 16.9 0 0 1 12 7c4.54 0 8.66 1.78 11.71 4.66a1 1 0 0 1 0 1.41l-2.48 2.48a1 1 0 0 1-1.41.02 11.3 11.3 0 0 0-2.66-1.85 1 1 0 0 1-.56-.9v-3.1A14.9 14.9 0 0 0 12 9z"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15a1 1 0 0 0 1.52.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.5 4h3.5v16H6.5zM14 4h3.5v16H14z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 6.2v11.6a.8.8 0 0 0 1.24.66L12 13v4.8a.8.8 0 0 0 1.24.66l8.3-5.8a.8.8 0 0 0 0-1.32l-8.3-5.8A.8.8 0 0 0 12 6.2V11L4.24 5.54A.8.8 0 0 0 3 6.2z"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 6.2v11.6a.8.8 0 0 1-1.24.66L12 13v4.8a.8.8 0 0 1-1.24.66l-8.3-5.8a.8.8 0 0 1 0-1.32l8.3-5.8A.8.8 0 0 1 12 6.2V11l7.76-5.46A.8.8 0 0 1 21 6.2z"/></svg>',
    note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 17.5V6.2l10-2v11.3a3 3 0 1 1-2-2.83V7.4l-6 1.2v8.9a3 3 0 1 1-2-2.83z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15zm6-3.5a6 6 0 0 1-12 0H4.5a7.5 7.5 0 0 0 6.75 7.46V21h1.5v-2.04a7.5 7.5 0 0 0 6.75-7.46z"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  };
  const eq = (playing) => `<span class="isl-eq${playing ? "" : " paused"}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
  const ring = (frac) => `<svg class="isl-ring" viewBox="0 0 20 20" aria-hidden="true"><circle class="bg" cx="10" cy="10" r="8"/><circle class="fg" cx="10" cy="10" r="8" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 * (1 - Math.max(0, Math.min(1, frac)))).toFixed(1)}"/></svg>`;

  // ---------- 角色（名字與頭像） ----------
  // 來電及通知只需當事人的稱呼、圖像和字幕開關。沒有通知時不下載整份角色庫。
  const chars = new Map(), loading = new Map();
  let retired = false;
  const current = () => !retired && window.YWIdn?.isCurrent?.()!==false;
  const who = (id) => chars.get(id) || { name: "", avatar: "" };
  function ensureChar(id) {
    if (!id || !current()) return Promise.resolve();
    const saved=chars.get(id);
    if (saved && Date.now()-saved.at < 60000) {
      chars.delete(id);
      chars.set(id,saved);
      return Promise.resolve();
    }
    if (loading.has(id)) return loading.get(id).done;
    const entry={ctrl:new AbortController()};
    loading.set(id,entry);
    entry.done=window.fetch("/api/characters?view=island&who="+encodeURIComponent(id),
        {cache:"no-store", signal:entry.ctrl.signal}).then(async r=>{
      if (!r.ok) return;
      const ch=await r.json();
      if (!current() || loading.get(id)!==entry) return;
      chars.delete(id);
      if (ch?.id!==id) return;
      chars.set(id,{name:String(ch.name||""), avatar:safeImg(ch.avatar), nl:!!ch.subtitles, at:Date.now()});
      while (chars.size>48) chars.delete(chars.keys().next().value);
    }).catch(()=>{}).finally(()=>{
      if (loading.get(id)===entry) loading.delete(id);
      return entry.replacement;
    });
    return entry.done;
  }
  function refreshChars(only) {
    const ids=new Set([...loading.keys(),cur?.sender,...queue.map(n=>n.sender),...Array.from(acts.values(),a=>a.characterId)]);
    if (only) chars.delete(only);
    else chars.clear();
    for (const id of ids) {
      if (!id || (only && id!==only)) continue;
      const prev=loading.get(id);
      if (prev) { loading.delete(id); prev.ctrl.abort(); }
      const next=ensureChar(id);
      if (prev) prev.replacement=next;
      next.then(render);
    }
  }
  const avatar = (c, ringing) => {
    const a = c.avatar ? `<img class="isl-av" alt="" src="${esc(c.avatar)}">` : `<span class="isl-av" aria-hidden="true">${esc(Array.from(c.name || "?").slice(-1)[0] || "?")}</span>`;
    return ringing ? `<span class="isl-ringing">${a}</span>` : a;
  };

  // ---------- 狀態 ----------
  const acts = new Map();     // 進行中的活動：call:* / music / timer / media
  const queue = [];           // 等著跳出的提示
  let cur = null;             // 正在顯示的提示
  let expandedId = null;      // 長按展開的活動
  let chosen = null;          // 點小圓選的主要活動
  let root = null, main = null, parts = [], scrim = null, live = null, built = false;
  let shown = { key: "", w: 0, h: 0, bubbles: new Map(), dots: new Map() };
  let tickT = 0, rafQ = 0;

  // ---------- 外觀與位置 ----------
  function build() {
    if (built || !document.body) return;
    built = true;
    root = document.createElement("div");
    root.id = "wos-island";
    root.className = "isk";
    root.hidden = true;
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "靈動島");
    main = document.createElement("div");
    main.className = "isl gone";
    main.tabIndex = 0;
    main.setAttribute("role", "button");
    // 造型的裝飾層：一層在膠囊後面、一層在前面，跟著膠囊一起變形，不攔點擊
    const deco = (k) => { const i = document.createElement("i"); i.className = "isl-deco gone " + k; i.setAttribute("aria-hidden", "true"); return i; };
    parts = [deco("bk"), main, deco("ft")];
    root.append(...parts);
    scrim = document.createElement("div");
    scrim.id = "wos-isl-scrim";
    scrim.hidden = true;
    scrim.addEventListener("pointerdown", (e) => { e.preventDefault(); collapse(); });
    live = document.createElement("div");
    live.className = "isl-live";
    live.setAttribute("aria-live", "polite");
    document.body.append(scrim, root, live);
    gestures();
    place();
    window.addEventListener("resize", place);
  }
  const mark = (name, on) => parts.forEach((el) => el.classList.toggle(name, on));   // 膠囊和兩層裝飾一起加、一起拿掉
  function size(w, h, r, x) { const st = root.style; st.setProperty("--isl-w", w + "px"); st.setProperty("--isl-h", h + "px"); st.setProperty("--isl-r", r + "px"); st.setProperty("--isl-x", x + "px"); }
  const hw = () => !!root && root.hasAttribute("data-hw");   // 疊在真的動態島上（挖孔約 126×37，和膠囊同頂同心）
  function safeTop() {
    const p = document.createElement("div");
    p.style.cssText = "position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none";
    document.body.appendChild(p);
    const v = p.getBoundingClientRect().height || 0;
    p.remove();
    return v;
  }
  function place() {
    if (!root) return;
    const W = window.innerWidth || 390, tablet = W >= 600;
    let top = 8, hole = false;
    if (!tablet) {
      const standalone = (() => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch { return false; } })();
      const sa = safeTop();
      // 主畫面 App 模式的 iPhone：疊在真的動態島上（11px）；瀏海機放在瀏海下面
      hole = standalone && sa >= 51;
      top = hole ? 11 : (sa > 0 ? Math.round(sa + 4) : 8);
    } else top = 10;
    root.style.setProperty("--isl-top", top + "px");
    root.style.setProperty("--isl-s", tablet ? (getComputedStyle(html).getPropertyValue("--wos-s").trim() || "1") : "1");
    root.classList.toggle("lite", reduced());
    if (hole !== hw()) { root.toggleAttribute("data-hw", hole); render(); }
    alignBanner();
  }

  // ---------- 要顯示什麼 ----------
  function canShow() {
    const O = OS();
    return built && enabled() && !!O && O.visible && !html.classList.contains("wos-boot") && !html.classList.contains("wos-legacy");
  }
  const screenLocked = () => html.classList.contains("wos-locked");
  function visibleActs() {
    const O = OS(), cur2 = O ? O.current : "";
    const list = [];
    for (const a of acts.values()) {
      if (a.kind === "music" && (!musicHere() || (O && O.music && O.music.state.open))) continue;
      if (a.kind === "timer" && (!srcOn("timer") || cur2 === "Clock")) continue;
      if (a.kind === "call" && !srcOn("call")) continue;
      if (a.kind === "music" && screenLocked()) continue;   // 鎖屏上只露來電、計時與麥克風燈
      if (a.kind === "media") continue;   // 小燈另外畫
      list.push(a);
    }
    list.sort((x, y) => (y.pri || 0) - (x.pri || 0) || (x.since || 0) - (y.since || 0));
    if (!list.length && acts.has("media") && srcOn("media")) list.push(acts.get("media"));
    return list.slice(0, 3);
  }
  function primaryOf(list) {
    const ringing = list.find((a) => a.kind === "call" && a.status === "ringing");
    if (ringing) return ringing;
    return list.find((a) => a.id === chosen) || list[0] || null;
  }
  function view() {
    if (!canShow()) return null;
    const list = visibleActs(), prim = primaryOf(list);
    if (prim && prim.kind === "call" && prim.status === "ringing" && !prim.folded) return { type: "big", act: prim, list };
    const ex = expandedId && list.find((a) => a.id === expandedId);
    if (ex) return { type: "exp", act: ex, list };
    if (cur) return { type: "alert", list };
    if (prim) return { type: "compact", act: prim, list };
    return null;
  }

  // ---------- 每種內容 ----------
  // 真的動態島兩邊各只剩 37 寬：超過一小時就寫「1h02」，秒數長按展開再看
  const brief = (t) => (hw() ? t.replace(/^(\d+):(\d\d):\d\d$/, (m, h, n) => (h.length > 1 ? h + "h" : h + "h" + n)) : t);
  const WIDE = () => { const W = window.innerWidth || 390; return Math.min(372, (W >= 600 ? 390 : W) - 18); };
  function compactSpec(a) {
    if (a.kind === "call") {
      const c = who(a.characterId);
      if (a.status === "ringing") return { w: 200, sig: "ring" + c.avatar + c.name, label: `${c.name || "TA"} 來電，點一下展開`, html: `<div class="isl-v isl-c" style="width:200px"><span class="isl-lead">${avatar(c, true)}</span><span class="isl-mid">${esc(c.name || "來電")}</span><span class="isl-trail isl-green">來電</span></div>` };
      return { w: 200, sig: "act" + c.avatar, label: `和 ${c.name || "TA"} 通話中，點一下回到通話`, html: `<div class="isl-v isl-c" style="width:200px"><span class="isl-lead isl-green">${I.phone}</span><span class="isl-mid"></span><span class="isl-trail isl-green" data-k="dur">${brief(fmt(callSecs(a)))}</span></div>` };
    }
    if (a.kind === "music") {
      const s = a.st.song || {};
      return { w: 200, sig: (s.songId || s.name) + ":" + !!a.st.playing, label: `${a.st.playing ? "正在播放" : "暫停中"}：${s.name || ""}，點一下打開播放器`, html: `<div class="isl-v isl-c" style="width:200px"><span class="isl-lead">${safeImg(s.cover) ? `<img class="isl-cv" alt="" src="${esc(s.cover)}">` : `<span class="isl-pink">${I.note}</span>`}</span><span class="isl-mid"></span><span class="isl-trail">${eq(a.st.playing)}</span></div>` };
    }
    if (a.kind === "timer") {
      return { w: 200, sig: "t", label: `計時器 ${fmtLeft(a)}，點一下打開時鐘`, html: `<div class="isl-v isl-c" style="width:200px"><span class="isl-lead" data-k="ring">${ring(timerLeft(a) / (a.total || 1))}</span><span class="isl-mid"></span><span class="isl-trail isl-time" data-k="left">${brief(fmtLeft(a))}</span></div>` };
    }
    if (a.kind === "media") {
      const k = mediaKinds();
      // 挖孔兩側各留 45px，扣掉內距還有 39px，容納「使用中」及字型取整的差異。
      // 轉向時內層有自己的行內寬度，也要跟著外框換。
      const w = hw() ? 216 : 120;
      return { w, sig: "m" + w + k.mic + k.cam, label: mediaLabel(k) + "，長按看是哪個畫面", html: `<div class="isl-v isl-c" style="width:${w}px"><span class="isl-lead isl-use ${k.cam ? "isl-camc" : "isl-orange"}">${k.cam ? camIcon() : I.mic}</span><span class="isl-trail isl-usew ${k.cam ? "isl-camc" : "isl-orange"}" style="font-size:12px">使用中</span></div>` };
    }
    return null;
  }
  const camIcon = () => '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 6.5h11a2 2 0 0 1 2 2v1.6l3.4-2.3a1 1 0 0 1 1.6.82v6.76a1 1 0 0 1-1.6.82L17 13.9v1.6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z"/></svg>';
  function bigSpec(a, c = who(a.characterId), w = WIDE()) {
    let muted = false;
    try { const R = window.YWRing; muted = !!(R && R.inDnd() && R.settings().dndSilent && R.settings().inOn && !(a.callKind === "wake" || a.callKind === "reminder" || a.callKind === "plan")); } catch { muted = false; }
    const sub = muted ? (a.video ? "靜音視訊" : "勿擾中，已靜音") : (a.video ? "視訊來電" : a.reason || "WARMTH 語音通話");
    return { w, h: 78, r: 39, sig: "big" + c.name + c.avatar + (muted ? "m" : "") + (a.video ? "v" : ""), label: `${c.name || "TA"} ${a.video ? "視訊來電" : "來電"}${muted ? "（勿擾中，已靜音）" : ""}`, html:
      `<div class="isl-v isl-x" style="width:${w}px">${avatar(c, true)}<span class="isl-txt"><small>${esc(sub)}</small><b>${esc(c.name || "來電")}</b></span>` +
      `<span class="isl-acts${a.video ? " three" : ""}"><button type="button" class="isl-btn red" data-a="decline" aria-label="拒絕">${I.hang}</button><button type="button" class="isl-btn green" data-a="answer" aria-label="${a.video ? "只用語音接聽" : "接聽"}">${I.phone}</button>${a.video ? `<button type="button" class="isl-btn green" data-a="answerVideo" aria-label="開鏡頭接聽">${camIcon()}</button>` : ""}</span></div>` };
  }
  // 聊天導覽列會依裝置、安全區及樣式改變。只在新橫幅與尺寸改變時量一次，
  // 不推動訊息或輸入框，也不改來電、計時器及其他應用的顯示位置。
  let measureBanner=0;
  function alignBanner() {
    if (measureBanner || !root?.hasAttribute("data-chat-banner")) return;
    measureBanner=requestAnimationFrame(()=>{
      measureBanner=0;
      if (retired || root.hidden || !root.hasAttribute("data-chat-banner")) return;
      let bar;
      try { bar=topFrameWin()?.document.querySelector(".cr-top")?.getBoundingClientRect(); } catch { /* 切換視窗時沿用預設位置 */ }
      const y=bar?.height ? Math.ceil(bar.bottom)+6 : 72;
      root.style.setProperty("--isl-chat-y",y+"px");
    });
  }
  function alertSpec(n) {
    const w = WIDE();
    if (n.kind === "msg") {
      const c = who(n.sender);
      if (OS()?.current==="Main") {
        const width=Math.min(w-8,348);
        return {w:width,h:46,r:23,chat:true,sig:"thread"+n.id+c.name+c.avatar,label:`${c.name||"新訊息"}：${n.text}`,html:
          `<div class="isl-v isl-message isl-thread" style="width:${width}px">${avatar(c)}<b>${esc(c.name||"新訊息")}</b><span class="isl-snippet">${esc(n.text)}</span>`+
          `<button class="isl-fold" type="button" data-a="fold" aria-label="收起訊息通知"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button></div>`};
      }
      const two = n.text.length > Math.floor((w - 110) / 13.5);
      return { w, h: two ? 90 : 72, r: two ? 40 : 36, sig: n.id + c.name + c.avatar, label: `${c.name || "新訊息"}：${n.text}`, html:
        `<div class="isl-v isl-x isl-message" style="width:${w}px">${avatar(c)}<span class="isl-txt"><span class="isl-nm"><b>${esc(c.name || "新訊息")}</b><small>現在</small></span><p>${esc(n.text)}</p></span></div>` };
    }
    if (n.kind === "power") {
      const pct = Math.round((n.level || 0) * 100);
      return { w: 232, h: 36, r: 18, sig: "p" + pct, label: `充電中，電量 ${pct}%`, html:
        `<div class="isl-v isl-c" style="width:232px"><span class="isl-lead isl-green">${I.bolt}</span><span class="isl-mid" style="text-align:left">充電中</span><span class="isl-trail isl-green">${pct}%</span></div>` };
    }
    if (n.kind === "timerdone") {
      return { w, h: 76, r: 38, sig: "td", label: "計時結束", html:
        `<div class="isl-v isl-x" style="width:${w}px"><span class="isl-lead lg isl-time">${ring(0)}</span><span class="isl-txt"><small>計時器</small><b>時間到了</b></span><span class="isl-acts"><button type="button" class="isl-pill orange" data-a="timerstop">停止</button></span></div>` };
    }
    if (n.kind === "note") {
      return { w: 260, h: 36, r: 18, sig: "n" + n.id, label: n.text, html:
        `<div class="isl-v isl-c" style="width:260px"><span class="isl-lead isl-green">${I.check}</span><span class="isl-mid" style="text-align:left">${esc(n.text)}</span></div>` };
    }
    return null;
  }
  function expSpec(a) {
    const w = WIDE();
    if (a.kind === "music") {
      const s = a.st.song || {}, caps = a.caps || [], O = OS();
      const ctl = caps.length ? `<div class="isl-ctl">${caps.indexOf("prev") >= 0 ? `<button type="button" class="isl-btn" data-a="m-prev" aria-label="上一首">${I.prev}</button>` : ""}${caps.indexOf("toggle") >= 0 ? `<button type="button" class="isl-btn main" data-a="m-toggle" aria-label="${a.st.playing ? "暫停" : "播放"}">${a.st.playing ? I.pause : I.play}</button>` : ""}${caps.indexOf("next") >= 0 ? `<button type="button" class="isl-btn" data-a="m-next" aria-label="下一首">${I.next}</button>` : ""}</div>` : "";
      const together = a.st.radio ? "ANGEL FM" : O && O.music && O.music.state.together ? `和 ${esc(O.music.state.together)} 一起聽` : "網易雲 · 雲端播放器";
      return { w, h: caps.length ? 172 : 128, r: 44, sig: "me" + (a.st.radio || (s.songId || s.name) + a.st.playing) + caps.join(), label: `${a.st.radio ? "隨行收聽，" : ""}${s.name || ""}，${s.artist || ""}`, html:
        `<div class="isl-v isl-e" style="width:${w}px"><div class="isl-top">${safeImg(s.cover) ? `<img class="isl-cv" alt="" src="${esc(s.cover)}">` : `<span class="isl-cv" aria-hidden="true"></span>`}<span class="isl-txt"><small>${together}</small><b data-k="title">${esc(s.name || "")}</b><small>${esc(s.artist || "")}</small></span><button type="button" class="isl-pill" data-a="m-open">打開</button>${O && O.music && O.music.carrying ? `<button type="button" class="isl-pill red" data-a="m-stop" aria-label="停止播放">停止</button>` : ""}</div>` +
        `<div class="isl-prog"><span data-k="at">${fmt(a.st.at || 0)}</span><span class="isl-bar"><i data-k="bar" style="width:${pct(a.st.at, a.st.duration)}%"></i></span><span data-k="rest">-${fmt(Math.max(0, (a.st.duration || 0) - (a.st.at || 0)))}</span></div>` +
        ctl + `</div>` };
    }
    if (a.kind === "call") {
      const c = who(a.characterId);
      return { w, h: 128, r: 42, sig: "ce" + c.name + c.avatar, label: `和 ${c.name || "TA"} 通話中`, html:
        `<div class="isl-v isl-e" style="width:${w}px"><div class="isl-top">${avatar(c)}<span class="isl-txt"><small>WARMTH 語音通話</small><b>${esc(c.name || "通話中")}</b><small class="isl-green" data-k="dur">${fmt(callSecs(a))}</small></span></div>` +
        `<div class="isl-row"><button type="button" class="isl-pill red" data-a="hangup">掛斷</button><button type="button" class="isl-pill" data-a="callopen">回到通話</button></div></div>` };
    }
    if (a.kind === "timer") {
      return { w, h: 138, r: 42, sig: "te", label: `計時器 ${fmtLeft(a)}`, html:
        `<div class="isl-v isl-e" style="width:${w}px"><div class="isl-row"><span class="isl-txt"><small data-k="timer-state">計時器${a.paused ? " · 已暫停" : ""}</small><span class="isl-big isl-time" data-k="left">${fmtLeft(a)}</span></span><span class="isl-lead lg" data-k="ring">${ring(timerLeft(a) / (a.total || 1))}</span></div>` +
        `<div class="isl-row"><button type="button" class="isl-pill red" data-a="t-cancel">取消</button><button type="button" class="isl-pill orange" data-a="t-toggle" data-k="timer-toggle">${a.paused ? "繼續" : "暫停"}</button><button type="button" class="isl-pill" data-a="t-open">打開時鐘</button></div></div>` };
    }
    if (a.kind === "media") {
      const rows = [];
      for (const m of media) if (m.track.readyState !== "ended") rows.push(`<span><i class="isl-dotc ${m.kind === "video" ? "cam" : "mic"}"></i>${m.kind === "video" ? "相機" : "麥克風"} · ${esc(m.where)}</span>`);
      const uniq = [...new Set(rows)];
      return { w, h: 52 + uniq.length * 22, r: 36, sig: "mx" + uniq.join(), label: "正在使用：" + uniq.join("、").replace(/<[^>]+>/g, ""), html:
        `<div class="isl-v isl-e" style="width:${w}px"><div class="isl-list">${uniq.join("")}</div></div>` };
    }
    return null;
  }
  const pct = (at, d) => (d > 0 ? Math.max(0, Math.min(100, (at || 0) / d * 100)).toFixed(2) : 0);
  function bubbleHtml(a) {
    if (a.kind === "music") { const s = a.st.song || {}; return safeImg(s.cover) ? `<img class="isl-cv" alt="" src="${esc(s.cover)}">` : `<span class="isl-pink">${I.note}</span>`; }
    if (a.kind === "call") return a.status === "ringing" ? avatar(who(a.characterId), true) : `<span class="isl-green" style="width:18px;height:18px;display:grid">${I.phone}</span>`;
    if (a.kind === "timer") return ring(timerLeft(a) / (a.total || 1));
    return "";
  }
  /** 選造型的小樣：同一套版面，內容是示意（計時器、來電），不讀任何人的資料 */
  function sampleSpec(kind) {
    if (kind === "call") { const p = bigSpec({ kind: "call", callKind: "wake", reason: "語音通話", status: "ringing" }, { name: "TA", avatar: "" }, 300); return { ...p, html: p.html.replace(/(class="isl-av"[^>]*>)[^<]*/, "$1♡") }; }
    return compactSpec({ kind: "timer", paused: true, left: 204000, total: 300000 });
  }
  const bubbleLabel = (a) => ({ music: "切換到正在播放", call: "切換到通話", timer: "切換到計時器" })[a.kind] || "切換";

  // ---------- 畫出來 ----------
  function render() {
    if (rafQ || retired) return;
    rafQ = requestAnimationFrame(() => { rafQ = 0; paint(); });
  }
  function paint() {
    build();
    if (!built) return;
    needTick();
    try { window.WarmthIslandSkins && window.WarmthIslandSkins.sync(); } catch { /* 造型換不了就維持現在的樣子 */ }
    const v = view();
    if (!v) { hideAll(); return; }
    let spec = null;
    if (v.type === "big") spec = bigSpec(v.act);
    else if (v.type === "exp") spec = expSpec(v.act);
    else if (v.type === "alert") spec = alertSpec(cur);
    else spec = compactSpec(v.act);
    if (!spec) { hideAll(); return; }
    // 真的動態島：高的狀態多留一截，內容整個排在挖孔下面
    root.toggleAttribute("data-chat-banner",!!spec.chat);
    const hole = hw(), tall = v.type !== "compact" && hole && !spec.chat ? ((spec.h || 36) <= 36 ? 38 : 30) : 0;
    const h = (spec.h || 36) + tall, r = tall ? Math.max(spec.r || 18, 32) : spec.r || 18, w = spec.w;
    const key = v.type + ":" + (v.act ? v.act.id : cur.id) + ":" + spec.sig;
    const others = v.type === "compact" ? v.list.filter((a) => a !== v.act && a.kind !== "media") : [];
    const total = w + others.length * 42;
    const startLeft = -(hole ? w : total) / 2;   // 真的動態島上：主要那顆要對準挖孔，小圓往右排
    root.dataset.state = v.type;
    // 第一次出現：從一顆小膠囊長出來
    if (root.hidden || main.classList.contains("gone")) {
      root.hidden = false;
      place();
      if (!spec.chat) {
        root.classList.add("pre");
        size(96, 32, 16, -48);
        void main.offsetWidth;
        root.classList.remove("pre");
      }
      main.inert = false;
      mark("gone", false);
    }
    size(w, h, r, startLeft);
    main.classList.toggle("big", v.type !== "compact");
    main.setAttribute("aria-label", spec.label || "靈動島");
    if (v.type === "compact") { main.setAttribute("role", "button"); main.setAttribute("aria-expanded", "false"); }
    else { main.setAttribute("role", "group"); main.removeAttribute("aria-expanded"); }
    scrim.hidden = v.type !== "exp";
    if (key !== shown.key) { if (spec.chat) alignBanner(); swap(spec.html, key, spec.chat); }
    else update(main.querySelector(".isl-v:not(.out)"), v);
    // 小圓
    const keep = new Set();
    others.forEach((a, i) => {
      keep.add(a.id);
      let b = shown.bubbles.get(a.id);
      const sig = a.kind + (a.kind === "music" ? (a.st.song && (a.st.song.cover || a.st.song.name)) : a.status || "") + (a.kind === "call" ? a.characterId : "");
      if (!b) {
        b = document.createElement("button");
        b.type = "button";
        b.className = "isl-b in";
        b.dataset.id = a.id;
        root.appendChild(b);
        b.style.left = (startLeft + w - 36) + "px";
        void b.offsetWidth;
        shown.bubbles.set(a.id, b);
      }
      if (b.dataset.sig !== sig) { b.innerHTML = bubbleHtml(a); b.dataset.sig = sig; }
      b.setAttribute("aria-label", bubbleLabel(a));
      b.classList.remove("in", "out");
      b.style.left = (startLeft + w + 6 + i * 42) + "px";
      if (a.kind === "timer") { const rg = b.querySelector(".fg"); if (rg) rg.setAttribute("stroke-dashoffset", (100 * (1 - Math.max(0, Math.min(1, timerLeft(a) / (a.total || 1))))).toFixed(1)); }
    });
    for (const [id, b] of shown.bubbles) if (!keep.has(id)) { shown.bubbles.delete(id); b.inert = true; b.classList.add("out"); setTimeout(() => b.remove(), 400); }
    // 麥克風／相機小燈（不算在 3 個活動裡）
    const k = srcOn("media") && v.act && v.act.kind !== "media" && v.type === "compact" ? mediaKinds() : { mic: false, cam: false };
    const want = [k.cam && "cam", k.mic && "mic"].filter(Boolean);
    want.forEach((kind, i) => {
      let d = shown.dots.get(kind);
      if (!d) { d = document.createElement("i"); d.className = "isl-pdot " + kind + " out"; root.appendChild(d); shown.dots.set(kind, d); void d.offsetWidth; }
      d.classList.remove("out");
      d.style.left = (hole && others.length > 1 ? startLeft - 15 - i * 12 : startLeft + total + 7 + i * 12) + "px";   // 真的動態島＋兩顆小圓：右邊放不下，改到左邊
    });
    for (const [kind, d] of shown.dots) if (want.indexOf(kind) < 0) { shown.dots.delete(kind); d.classList.add("out"); setTimeout(() => d.remove(), 320); }
    shown.w = w; shown.h = h;
    needTick();
  }
  function swap(markup, key, chat) {
    shown.key = key;
    const old = main.querySelectorAll(".isl-v:not(.out)");
    old.forEach((el) => { el.inert = true; el.classList.add("out"); setTimeout(() => el.remove(), 240); });
    const tmp = document.createElement("div");
    tmp.innerHTML = markup;
    const el = tmp.firstElementChild;
    if (!el) return;
    if (chat) { main.appendChild(el); return; }
    el.classList.add("in");
    main.appendChild(el);
    void el.offsetWidth;
    el.classList.remove("in");
  }
  function update(el, v) {
    if (!el || !v || !v.act) return;
    const a = v.act;
    const set = (k, t) => { const n = el.querySelector(`[data-k="${k}"]`); if (n && n.textContent !== t) n.textContent = t; };
    const short = v.type === "compact" ? brief : String;
    if (a.kind === "call") set("dur", short(fmt(callSecs(a))));
    if (a.kind === "timer") {
      set("left", short(fmtLeft(a)));
      if (v.type === "exp") {
        // Keep the same control under a fingertip or keyboard focus.
        set("timer-state", a.paused ? "計時器 · 已暫停" : "計時器");
        set("timer-toggle", a.paused ? "繼續" : "暫停");
      }
      const fg = el.querySelector('[data-k="ring"] .fg');
      if (fg) fg.setAttribute("stroke-dashoffset", (100 * (1 - Math.max(0, Math.min(1, timerLeft(a) / (a.total || 1))))).toFixed(1));
    }
    if (a.kind === "music") {
      // Preserve focus and pointer targets during pause and chapter changes.
      if (a.st.radio && v.type === "exp") {
        set("title", a.st.song?.name || "");
        const toggle = el.querySelector('[data-a="m-toggle"]');
        const label = a.st.playing ? "暫停" : "播放";
        if (toggle && toggle.getAttribute("aria-label") !== label) {
          toggle.setAttribute("aria-label", label);
          toggle.innerHTML = a.st.playing ? I.pause : I.play;
        }
      }
      set("at", fmt(a.st.at || 0));
      set("rest", "-" + fmt(Math.max(0, (a.st.duration || 0) - (a.st.at || 0))));
      const bar = el.querySelector('[data-k="bar"]');
      if (bar) bar.style.width = pct(a.st.at, a.st.duration) + "%";
    }
  }
  function hideAll() {
    if (!built) return;
    scrim.hidden = true;
    if (root.hidden) return;
    main.inert = true;
    mark("gone", true);
    for (const [, b] of shown.bubbles) { b.inert = true; b.classList.add("out"); setTimeout(() => b.remove(), 400); }
    shown.bubbles.clear();
    for (const [, d] of shown.dots) d.remove();
    shown.dots.clear();
    shown.key = "";
    const tok = Symbol();
    hideAll.tok = tok;
    setTimeout(() => { if (hideAll.tok !== tok || !main.classList.contains("gone")) return; root.hidden = true; main.querySelectorAll(".isl-v").forEach((e) => e.remove()); }, 360);
  }

  // ---------- 每秒更新（只有需要時才跑） ----------
  function needTick() {
    const want = acts.size > 0 || media.size > 0;
    if (want && !tickT) tickT = setInterval(tick, 1000);
    else if (!want && tickT) { clearInterval(tickT); tickT = 0; }
  }
  function tick() {
    // 計時器到點
    const t = acts.get("timer");
    if (t && !t.paused && timerLeft(t) <= 0) timerDone(t);
    const mu = acts.get("music");
    if (mu && !mu.st.radio && !mu.st.playing && musicPausedAt && Date.now() - musicPausedAt > 5 * 60000) acts.delete("music");
    // 麥克風／相機停用了就熄燈
    let changed = false;
    for (const m of [...media]) if (m.track.readyState === "ended") { media.delete(m); changed = true; }
    if (changed) syncMedia();
    paint();
  }

  // ---------- 手勢 ----------
  let press = null;
  function cancelPress() {
    if (!press) return;
    const {id,t}=press;
    press=null;
    clearTimeout(t);
    mark("press",false);
    try { if (main.hasPointerCapture(id)) main.releasePointerCapture(id); } catch {}
  }
  function gestures() {
    main.addEventListener("focusout", () => queueMicrotask(releaseAlert));
    main.addEventListener("pointerdown", (e) => {
      if (press || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.target.closest && e.target.closest("button")) return;
      press = { id: e.pointerId, key: shown.key, x: e.clientX, y: e.clientY, long: false, moved: false, swiped: false };
      try { main.setPointerCapture(e.pointerId); } catch { /* 略過 */ }
      mark("press", true);
      press.t = setTimeout(() => {
        if (!press || press.moved || press.key!==shown.key) return;
        press.long = true;
        mark("press", false);
        haptic(10);
        onLong();
      }, 430);
    });
    main.addEventListener("pointermove", (e) => {
      if (!press || e.pointerId !== press.id || press.key!==shown.key) return;
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (!press.moved && Math.hypot(dx, dy) > 9) { press.moved = true; clearTimeout(press.t); mark("press", false); }
      if (!press.swiped && dy < -18 && Math.abs(dy) > Math.abs(dx)) { press.swiped = true; onSwipeUp(); }
      else if (!press.swiped && dy > 22 && Math.abs(dy) > Math.abs(dx) * 1.2) { press.swiped = true; onSwipeDown(); }
    });
    const end = (e) => {
      if (!press || e.pointerId !== press.id) return;
      clearTimeout(press.t);
      mark("press", false);
      const p = press;
      press = null;
      releaseAlert();
      if (e.type === "pointerup" && p.key===shown.key && !p.long && !p.moved) onTap();
    };
    main.addEventListener("pointerup", end);
    main.addEventListener("pointercancel", end);
    main.addEventListener("lostpointercapture", end);
    main.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && e.target.closest?.(".isl-fold")) {
        e.preventDefault();
        if (cur?.kind === "msg") dismiss();
        return;
      }
      if (e.target !== main) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); }
      else if (e.key === "ArrowDown" || e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) { e.preventDefault(); onLong(); }
      else if (e.key === "Escape" || e.key === "ArrowUp") { e.preventDefault(); onSwipeUp(); }
    });
    root.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("button");
      if (!b || !root.contains(b)) return;
      e.stopPropagation();
      if (b.classList.contains("isl-b")) { chosen = b.dataset.id; expandedId = null; haptic(6); render(); return; }
      act(b.getAttribute("data-a"));
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && expandedId) collapse(); });
  }
  function onTap() {
    const v = view();
    if (!v) return;
    if (v.type === "alert") { const n = cur; dismiss(); if (n && n.tap) n.tap(); return; }
    const a = v.act;
    if (v.type === "big") { openCall(a); return; }
    if (v.type === "exp") { collapse(); a.tap && a.tap(); return; }
    if (a.kind === "call" && a.status === "ringing") { a.folded = false; render(); return; }
    if (a.kind === "media") { onLong(); return; }
    a.tap && a.tap();
  }
  function onLong() {
    const v = view();
    if (!v || !v.act || v.type === "alert" || v.type === "big") return;
    if (!expSpec(v.act)) return;
    expandedId = v.act.id;
    render();
  }
  function onSwipeUp() {
    const v = view();
    if (!v) return;
    if (v.type === "alert") { dismiss(); return; }
    if (v.type === "exp") { collapse(); return; }
    if (v.type === "big") { v.act.folded = true; render(); }
  }
  // 往下滑＝打開通知中心（響鈴中的來電不算：那時只能接、拒或往上收）
  function onSwipeDown() {
    const v = view();
    if (!v || v.type === "big") return;
    const N = window.WarmthNotify;
    if (!N) return;
    if (v.type === "alert") dismiss();
    collapse();
    haptic(6);
    N.open("n");
  }
  function collapse() { if (!expandedId) return; expandedId = null; render(); }
  // 通知中心打開時：訊息橫幅收掉（那些訊息已經在清單裡），計時器響鈴、來電照舊
  function hush() {
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].kind === "msg") queue.splice(i, 1);
    if (cur && cur.kind === "msg") dismiss();
    collapse();
  }
  function act(name) {
    const v = view(), a = v && v.act;
    if (name === "answer" && a) answer(a);
    if (name === "answerVideo" && a) answer(a, true);
    else if (name === "decline" && a) decline(a);
    else if (name === "hangup" && a) hangup(a);
    else if (name === "callopen" && a) { collapse(); openCall(a); }
    else if (name === "m-toggle" || name === "m-next" || name === "m-prev") { const O = OS(); if (O && O.music) O.music.control(name.slice(2)); }
    else if (name === "m-open") { collapse(); const O = OS(); if (O && O.music) O.music.open(); }
    else if (name === "m-stop") { collapse(); const O = OS(); if (O && O.music && O.music.stopCarry) O.music.stopCarry(); }   // 離開音樂頁後外殼接著播的歌：直接停掉
    else if (name === "t-toggle") timerToggle();
    else if (name === "t-cancel") { timerCancel(); collapse(); }
    else if (name === "t-open") { collapse(); openClock(); }
    else if (name === "timerstop") { stopChime(); dismiss(); }
    else if (name==="fold" && v?.type==="alert" && cur?.kind==="msg") dismiss();
  }
  function announce(t, message=false) {
    clearTimeout(announceTimer);
    messageLive=message;
    if (!live) return;
    live.textContent="";
    announceTimer=setTimeout(()=>{ if (current() && !screenLocked()) live.textContent=t; },40);
  }

  // ---------- 提示 ----------
  function pushAlert(n) {
    if (!enabled() || n.kind === "msg" && window.YWPhoneAgent?.locked) return;
    if (screenLocked() && !/^(timerdone|power)$/.test(n.kind)) return;   // 鎖屏上不露訊息內容（未讀還在聊天列表）
    n.id = n.id || n.kind + ":" + Date.now() + ":" + Math.random().toString(36).slice(2, 6);
    n.born = Date.now();
    if (n.key) {
      if (cur && cur.key === n.key) { clearTimeout(cur.t); cur.t = 0; Object.assign(cur, n, { id: cur.id + "+" }); render(); arm(); return; }
      const i = queue.findIndex((q) => q.key === n.key);
      if (i >= 0) { queue[i] = n; return; }
    }
    if (!cur) { cur = n; render(); arm(); }
    else if (queue.length < 4) queue.push(n);
  }
  // A focused message is still being operated. Do not replace keyboard
  // focus with the page background or dismiss in the middle of a gesture.
  // Only an expired, held message uses -2. No repeating timeout is needed.
  function readingAlert() {
    return !document.hidden && cur?.kind === "msg" && !!main &&
      (main.contains(document.activeElement) || (press && press.key===shown.key));
  }
  function expireAlert() {
    if (!cur) return;
    if (readingAlert()) { cur.t = -2; return; }
    dismiss();
  }
  function releaseAlert() {
    if (cur?.t === -2 && !readingAlert()) cur.t = setTimeout(expireAlert, 1200);
  }
  function arm() {
    if (!cur || cur.t) return;
    const go = () => {
      if (!cur) return;
      if (cur.kind === "msg" && Date.now() - cur.born > 30000) { dismiss(); return; }   // 等太久的訊息提示就不跳了（聊天列表有未讀）
      const v = view();
      if (!v || v.type !== "alert") { cur.t = setTimeout(() => { cur && (cur.t = 0); arm(); }, 600); return; }   // 被來電擋住就晚點再算
      const notice = alertSpec(cur);
      announce(notice?.label || "",cur.kind==="msg");
      mark("nudge", false);
      if (!notice?.chat) { void main.offsetWidth; mark("nudge", true); }
      if (cur.ttl) cur.t = setTimeout(expireAlert, cur.ttl);
      else cur.t = -1;
    };
    cur.t = setTimeout(go, 30);
  }
  function dismiss() {
    if (!cur) return;
    if (cur.t > 0) clearTimeout(cur.t);
    if (cur.kind === "timerdone") stopChime();
    if (cur.kind === "msg") clearMessageText();
    cur = queue.shift() || null;
    render();
    if (cur) arm();
  }

  // ---------- 來電與通話 ----------
  let pollT = 0;
  // 來電鈴聲（yw-ring.js）：響到接聽、拒絕、未接或對方掛斷為止；叫醒電話在勿擾時段也照響
  function startRing(a) {
    if (a.ring || a.status !== "ringing" || !window.YWRing) return;
    try { a.ring = window.YWRing.play("in", a.characterId, { bypassDnd: a.callKind === "wake" || a.callKind === "reminder" || a.callKind === "plan" }); } catch { a.ring = null; }
  }
  function stopRing(a) { if (a && a.ring) { try { a.ring.stop(true); } catch { /* 略過 */ } a.ring = null; } }
  function callSecs(a) { return a.startedAt ? (Date.now() - a.startedAt) / 1000 : 0; }
  function ringIn(ev) {
    if (!ev || !ev.callId || !current()) return;
    const id = "call:" + ev.callId;
    let a = acts.get(id);
    if (!a) { a = { id, kind: "call", pri: 100, since: Date.now(), callId: String(ev.callId), characterId: ev.characterId, reason: ev.reason || "", video: ev.video === true, status: "ringing", startedAt: 0, folded: false }; acts.set(id, a); }
    a.tap = () => openCall(a);
    ensureChar(a.characterId).then(render);
    render();
    announce(`${who(a.characterId).name || "TA"} ${a.video ? "視訊來電" : "來電"}`);
    if (ev.kind) a.callKind = ev.kind;
    startRing(a);
    poll();
  }
  async function poll() {
    clearTimeout(pollT);
    const calls = [...acts.values()].filter((a) => a.kind === "call");
    if (!calls.length) return;
    await Promise.all(calls.map(async (a) => {
      try {
        const r = await window.fetch("/api/calls/" + encodeURIComponent(a.callId), { cache: "no-store" });
        if (r.status === 404) { endCall(a); return; }
        if (!r.ok) return;
        const c = await r.json();
        if (!current() || acts.get(a.id)!==a) return;
        const st = String(c.status || "");
        a.video = c.video === true;
        if (c.kind && !a.callKind) { a.callKind = String(c.kind); if (a.ring && (a.callKind === "wake" || a.callKind === "reminder" || a.callKind === "plan")) { stopRing(a); startRing(a); } }
        if (st === "ringing") { a.status = "ringing"; startRing(a); }
        else if (st === "active") { stopRing(a); a.status = "active"; a.pri = 90; a.startedAt = Number(c.startedAt) || a.startedAt || Date.now(); a.folded = true; }
        else endCall(a);
        if (c.characterId && c.characterId!==a.characterId) {
          a.characterId=c.characterId;
          ensureChar(a.characterId).then(render);
        }
      } catch { /* 網路不穩，下次再看 */ }
    }));
    render();
    if ([...acts.values()].some((a) => a.kind === "call")) pollT = setTimeout(poll, 2200);
  }
  function endCall(a) {
    stopRing(a);
    acts.delete(a.id);
    if (expandedId === a.id) expandedId = null;
    const O = OS();
    // 舊 App 還停在這通電話的畫面（藏在後面）：帶它回首頁
    if (O && !O.legacy && location.hash.indexOf(a.callId) >= 0) O.legacyHome();
    render();
  }
  function legacyButton(a, re) {
    if (location.hash.indexOf(a.callId) < 0) return null;
    return [...document.querySelectorAll("#root .call button")].find((b) => re.test(b.textContent || "")) || null;
  }
  function whenButton(a, re, then, fallback, tries) {
    const b = legacyButton(a, re);
    if (b) { then(b); return; }
    if ((tries || 0) >= 24) { fallback && fallback(); return; }
    setTimeout(() => whenButton(a, re, then, fallback, (tries || 0) + 1), 120);
  }
  function openCall(a) {
    const O = OS();
    if (!O) return;
    expandedId = null;
    O.openApp("#/call/" + encodeURIComponent(a.callId));
  }
  function answer(a, video) {
    const O = OS();
    if (!O) return;
    haptic(12);
    a.folded = true;
    stopRing(a);
    try { window.YWRing && window.YWRing.hush(5000); } catch { /* 略過 */ }
    // 用舊 App 自己的通話畫面接聽：它會處理麥克風、語音與鈴聲
    O.openApp("#/call/" + encodeURIComponent(a.callId));
    whenButton(a, video ? /視訊接聽/ : /接聽/, (b) => b.click(), () => { O.toast && O.toast("請在通話畫面按接聽"); });
  }
  function decline(a) {
    haptic(12);
    stopRing(a);
    const b = legacyButton(a, /拒接|拒絕/);
    if (b) b.click();
    else window.fetch("/api/calls/" + encodeURIComponent(a.callId) + "/decline", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    endCall(a);
  }
  function hangup(a) {
    expandedId = null;
    const b = legacyButton(a, /掛斷/);
    if (b) b.click();
    else window.fetch("/api/calls/" + encodeURIComponent(a.callId) + "/end", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    endCall(a);
  }

  // ---------- 新訊息 ----------
  function topFrameWin() { try { const f = document.querySelector(".wos-win.top iframe"); return f ? f.contentWindow : null; } catch { return null; } }
  function viewingConv() {
    const O = OS();
    if (!O) return null;
    // 其他畫面（例如「一起看」）也可以說自己正在看哪段聊天：window.__wosViewingConv()
    try { const w0 = topFrameWin(); if (w0 && typeof w0.__wosViewingConv === "function") { const v0 = w0.__wosViewingConv(); if (v0) return v0; } } catch { /* 略過 */ }
    if (O.current !== "Main") return null;
    try { const w = topFrameWin(), inst = w && w.WOS && w.WOS.instance(); return inst && inst.__viewingConv ? inst.__viewingConv() : null; } catch { return null; }
  }
  function openConv(convId) {
    const O = OS();
    if (!O) return;
    if (O.current === "Main") {
      try { const w = topFrameWin(), inst = w && w.WOS && w.WOS.instance(); if (inst && inst.__openConv && inst.__openConv(convId)) return; } catch { /* 改用下面的方式 */ }
    }
    try { sessionStorage.setItem("wos.openConv", convId); } catch { /* 略過 */ }
    O.nav(PAGE_URL("Main"));
    // 聊天頁還留著（收在背景或疊在底下）時不會重新載入、不會去讀上面那筆：換到前面後直接打開，最多等 4 秒
    let n = 0;
    const t = setInterval(() => {
      let id = null;
      try { id = sessionStorage.getItem("wos.openConv"); } catch { id = null; }
      if (id !== convId || ++n > 40) { clearInterval(t); return; }   // 已經被聊天頁自己打開了
      if (O.current !== "Main") return;
      try {
        const w = topFrameWin(), inst = w && w.WOS && w.WOS.instance();
        if (inst && inst.__openConv && inst.__openConv(convId)) { sessionStorage.removeItem("wos.openConv"); clearInterval(t); }
      } catch { /* 下一次再試 */ }
    }, 100);
  }
  // 只說原文的角色：字幕還沒補好（模型沒照格式、正在補翻譯）的訊息，通知先等一下字幕，最多 8 秒
  const subWait = new Map();
  // Clear visible, outgoing and queued versions together. A read or
  // delayed live-region announcement may still complete after a lock.
  const messageHeads=new Map();
  let previewVersion=0, announceTimer=0, messageLive=false;
  function messagePrefs() {
    try { return window.YWPreferences.notifications(); }
    catch { return {notify:false,preview:"name"}; }
  }
  function clearMessageText() {
    if (messageLive) {
      clearTimeout(announceTimer);
      messageLive=false;
      if (live) live.textContent="";
    }
    if (main?.querySelector(".isl-message:not(.out)")) main.removeAttribute("aria-label");
  }
  function clearMessages() {
    previewVersion++;
    messageHeads.clear();
    for (const timer of subWait.values()) clearTimeout(timer);
    subWait.clear();
    for (let i=queue.length-1;i>=0;i--) if (queue[i].kind==="msg") queue.splice(i,1);
    if (cur?.kind === "msg") cancelPress();
    clearMessageText();
    main?.querySelectorAll(".isl-message").forEach(e=>e.remove());
    if (cur?.kind==="msg") dismiss();
  }
  function privacyChanged() {
    if (retired) return;
    const p=messagePrefs();
    if (!p.notify || p.preview!=="full") clearMessages();
  }
  function onMessage(m, upd, late) {
    if (document.hidden || window.YWPhoneAgent?.locked || !m || !current() || !enabled() || !srcOn("msg") || m.sender === "user" || m.sender === "system") return;
    if (!/^(text|voice|image|sticker)$/.test(String(m.kind))) return;
    const meta = m.meta || {};
    const prefs=messagePrefs(), version=previewVersion;
    if (!prefs.notify || m.deletedAt || meta.visit || meta.gcall) return;   // 串門（角色之間聊天）的每一句不跳通知，到聊天裡看整段；群通話裡的話你正在聽
    // Two group members can finish their avatar reads in the opposite
    // order. Only the newest event in each room may update its banner.
    // Retain identifiers only. Entries also expire on a lock or opt-out.
    const room=m.conversationId;
    if (!upd && !late) {
      const old=messageHeads.get(room);
      if (old && old!==m.id && subWait.has(old)) {
        clearTimeout(subWait.get(old));
        subWait.delete(old);
      }
      messageHeads.delete(room);
      messageHeads.set(room,m.id);
      if (messageHeads.size>64) {
        const first=messageHeads.keys().next().value;
        const id=messageHeads.get(first);
        if (subWait.has(id)) { clearTimeout(subWait.get(id)); subWait.delete(id); }
        messageHeads.delete(first);
      }
    }
    const latest=()=>version===previewVersion && messageHeads.has(room) && messageHeads.get(room)===m.id;
    if (!latest()) return;
    if (upd) { if (!subWait.has(m.id) || !meta.sub) return; clearTimeout(subWait.get(m.id)); subWait.delete(m.id); }
    else if (prefs.preview==="full" && !late && !meta.sub && (m.kind === "text" || m.kind === "voice") && !subWait.has(m.id)) {
      // 僅核對這位發訊者的字幕偏好。字幕先到時，讓更新事件取代原文。
      subWait.set(m.id, 0);
      ensureChar(m.sender).then(() => {
        if (!latest() || !subWait.has(m.id)) return;                     // 等的時候字幕已經來了
        const c = chars.get(m.sender);
        if (c && c.nl) subWait.set(m.id, setTimeout(() => { subWait.delete(m.id); onMessage(m, false, true); }, 8000));
        else { subWait.delete(m.id); onMessage(m, false, true); }
      });
      return;
    }
    if (viewingConv() === m.conversationId) return;
    let text = String(meta.sub || (window.YWVfx ? window.YWVfx.display(m.content) : m.content) || "").replace(/\[\[[^\]]*\]\]/g, "").trim();   // 〔開心〕這類語氣記號不給人看；只說原文的角色：通知顯示中文字幕
    if (m.kind === "voice") { const vt = meta.sub || meta.transcript; text = "語音訊息" + (vt ? "：" + String(vt) : ""); }
    else if (m.kind === "image") text = "傳了一張圖片" + (meta.caption ? "：" + String(meta.caption) : "");
    else if (m.kind === "sticker") text = "傳了貼圖" + (meta.name ? "「" + String(meta.name) + "」" : "");
    if (!text) return;
    if (text.length > 90) text = text.slice(0, 88) + "…";
    // 名字與頭像到了才跳出來：剛加入的角色不會先顯示「？／新訊息」
    const push = () => {
      if (!latest() || !current() || document.hidden || viewingConv()===m.conversationId || !srcOn("msg")) return;
      const now=messagePrefs();
      if (!now.notify) return;
      if (prefs.preview!=="full" || now.preview!=="full") text="傳來了新訊息";
      if (window.WarmthNotify?.isOpen?.()) return;   // 通知中心開著：新訊息直接出現在清單裡，不再從上面跳一次
      pushAlert({kind:"msg", key:"msg:"+m.conversationId, sender:m.sender, text, ttl:4800, tap:()=>openConv(m.conversationId)});
    };
    ensureChar(m.sender).then(push);
  }

  // ---------- 網易雲 ----------
  let musicPausedAt = 0;
  function syncMusic() {
    const O = OS();
    if (!O || !O.music) return;
    const st = O.music.state;
    if (!st.song) { if (acts.delete("music")) render(); musicPausedAt = 0; return; }
    if (st.playing) musicPausedAt = 0;
    else if (!musicPausedAt) musicPausedAt = Date.now();
    if (!st.radio && !st.playing && Date.now() - musicPausedAt > 5 * 60000) { if (acts.delete("music")) render(); return; }
    let a = acts.get("music");
    if (!a) { a = { id: "music", kind: "music", pri: 50, since: Date.now(), tap: () => { const M = OS() && OS().music; M && M.open(); } }; acts.set("music", a); }
    a.st = st;
    a.caps = O.music.caps || [];
    render();
  }

  // ---------- 計時器（時鐘 App） ----------
  let chime = null;
  const timerLeft = (a) => (a.paused ? a.left : Math.max(0, a.endAt - Date.now()));
  const fmtLeft = (a) => fmt(Math.ceil(timerLeft(a) / 1000));
  function timerSync(tm, hooks) {
    if (retired) return;
    if (!enabled() || !srcOn("timer") || !tm || !(tm.run || tm.paused) || !(tm.total > 0)) {
      if (acts.has("timer")) { acts.delete("timer"); if (expandedId === "timer") expandedId = null; render(); }
      return;
    }
    let a = acts.get("timer");
    if (!a) { a = { id: "timer", kind: "timer", pri: 60, since: Date.now(), tap: openClock }; acts.set("timer", a); }
    a.total = Number(tm.total) || 0;
    a.paused = !!tm.paused;
    a.left = Math.max(0, Number(tm.left) || 0);
    a.endAt = a.paused ? Date.now() + a.left : Number(tm.endAt) || Date.now();
    a.hooks = hooks || null;
    render();
  }
  let chimeFor = "";
  function timerDone(a) {
    if (!a || acts.get("timer") !== a) return;
    const O = OS(), pageOnTop = !!(a.hooks && O && O.current === "Clock");
    acts.delete("timer");
    if (expandedId === "timer") expandedId = null;
    startChime();
    if (pageOnTop) { chimeFor = "page"; render(); return; }     // 時鐘就在畫面上：它畫響鈴畫面，這裡只負責聲音
    chimeFor = "alert";
    try { window.WarmthNotify?.timer(); } catch { /* 通知中心沒載入就不記 */ }
    if (a.hooks && a.hooks.silence) { try { a.hooks.silence(); } catch { /* 頁面已關 */ } }
    pushAlert({ kind: "timerdone", ttl: 60000, tap: () => { stopChime(); openClock(); } });
    render();
  }
  function timerToggle() {
    const a = acts.get("timer");
    if (!a) return;
    if (a.hooks) { try { a.paused ? a.hooks.resume() : a.hooks.pause(); return; } catch { a.hooks = null; } }
    if (a.paused) { a.paused = false; a.endAt = Date.now() + a.left; }
    else { a.left = Math.max(0, a.endAt - Date.now()); a.paused = true; }
    render();
  }
  function timerCancel() {
    const a = acts.get("timer");
    if (!a) return;
    if (a.hooks) { try { a.hooks.cancel(); } catch { /* 頁面已關 */ } }
    acts.delete("timer");
    render();
  }
  function openClock() { const O = OS(); if (O && O.current !== "Clock") O.nav(PAGE_URL("Clock")); }
  function startChime() {
    stopChime();
    let ctx = null;
    try { const AC = window.AudioContext || window.webkitAudioContext; ctx = AC ? new AC() : null; } catch { ctx = null; }
    const beep = () => {
      haptic([120, 80, 120]);
      if (!ctx) return;
      try {
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const t0 = ctx.currentTime + .02;
        [[880, 0], [1318.5, .16], [1760, .32]].forEach(([f, d]) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine"; o.frequency.value = f;
          g.gain.setValueAtTime(0, t0 + d); g.gain.linearRampToValueAtTime(.14, t0 + d + .02); g.gain.exponentialRampToValueAtTime(.001, t0 + d + .5);
          o.connect(g); g.connect(ctx.destination); o.start(t0 + d); o.stop(t0 + d + .55);
        });
      } catch { /* 播不出聲音就只震動 */ }
    };
    beep();
    const iv = setInterval(beep, 1600);
    const stopT = setTimeout(stopChime, 60000);
    chime = { stop() { clearInterval(iv); clearTimeout(stopT); try { ctx && ctx.close(); } catch { /* 略過 */ } } };
  }
  function stopChime() { chimeFor = ""; if (chime) { chime.stop(); chime = null; } }

  // ---------- 麥克風／相機 ----------
  const media = new Set();
  const NAMES = { Main: "聊天", Messages: "短信", Home: "主畫面", Music: "音樂", Moments: "朋友圈", NeonCity: "新霓市", Settings: "設定", Photos: "相簿", Notes: "備忘錄", Clock: "時鐘", GroupCall: "群通話" };
  function wrapMedia(win, page) {
    try {
      const md = win && win.navigator && win.navigator.mediaDevices;
      if (!md || typeof md.getUserMedia !== "function" || md.__wosIsland) return;
      const orig = md.getUserMedia.bind(md);
      const where = page ? (NAMES[page] || page) : "通話畫面";
      md.getUserMedia = function (c) {
        return orig(c).then((stream) => {
          try {
            for (const track of stream.getTracks()) {
              const m = { track, kind: track.kind, where };
              media.add(m);
              track.addEventListener("ended", () => { media.delete(m); syncMedia(); });
            }
            syncMedia();
          } catch { /* 只是亮燈，失敗不影響使用 */ }
          return stream;
        });
      };
      Object.defineProperty(md, "__wosIsland", { value: true });
    } catch { /* 拿不到就不亮燈 */ }
  }
  function mediaKinds() {
    let mic = false, cam = false;
    for (const m of media) if (m.track.readyState !== "ended") { if (m.kind === "audio") mic = true; else if (m.kind === "video") cam = true; }
    return { mic, cam };
  }
  const mediaLabel = (k) => (k.cam && k.mic ? "相機與麥克風使用中" : k.cam ? "相機使用中" : "麥克風使用中");
  function syncMedia() {
    const k = mediaKinds();
    try { if (window.WarmthOST) window.WarmthOST.duck("rec", k.mic, 0); } catch { /* 略過 */ }   // 麥克風開著：App 配樂先停
    if (k.mic || k.cam) { if (!acts.has("media")) acts.set("media", { id: "media", kind: "media", pri: 10, since: Date.now() }); }
    else if (acts.delete("media") && expandedId === "media") expandedId = null;
    render();
  }

  // ---------- 充電 ----------
  function watchBattery() {
    try {
      if (!navigator.getBattery) return;
      navigator.getBattery().then((b) => {
        let was = b.charging;
        b.addEventListener("chargingchange", () => {
          if (b.charging && !was && srcOn("power")) pushAlert({ kind: "power", key: "power", level: b.level, ttl: 3200 });
          was = b.charging;
        });
      }).catch(() => {});
    } catch { /* 不支援 */ }
  }

  // ---------- 設定面板 ----------
  // 介面效果（各畫面自己讀 localStorage 的 warmth.fx；改了會收到 storage 事件）
  const FX_TOGGLES = [
    ["wxui", "聊天：微信風格", "消息、通訊錄、發現、我換成單色玻璃（參考 LiquidUI），跟著聊天室主題切換深淺"],
    ["chatfx", "聊天動效與開場", "打開聊天的開場動畫、分頁滑動與液態玻璃底欄、列表依序浮現、點擊光效、進出聊天室的轉場"],
    ["moments", "朋友圈動效", "滑動時漸進模糊與多層景深、上下緣慢慢糊掉、按住卡片會立體傾斜、點擊光效"],
    ["musicfx", "音樂動效", "Cover Flow 封面牆、專輯取色背景、迷你播放器顯示當下歌詞、液態玻璃分頁、點擊光效"],
    ["pet", "桌面桌寵", "桌寵小屋裡的精靈（最多三隻）在畫面上自己找事做，跟著聊天、音樂、計時器換動作；點一下摸摸頭，按住可以拖曳"],
  ];
  const fxOn = (k) => readObj(FX_KEY)[k] !== false;
  let panel = null;
  function settings() {
    if (!document.body) return;
    if (!panel) {
      panel = document.createElement("section");
      panel.id = "wos-fxp";
      panel.hidden = true;
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      panel.setAttribute("aria-labelledby", "wos-fxp-t");
      panel.addEventListener("click", (e) => {
        if (e.target === panel) { closeSettings(); return; }
        const b = e.target.closest && e.target.closest("[data-x]");
        if (!b) return;
        const x = b.getAttribute("data-x");
        if (x === "close") closeSettings();
        else if (x === "mini") { closeSettings(); window.WarmthMini.settings(); }
        else if (x === "test") { closeSettings(); setTimeout(() => pushAlert({ kind: "note", text: "靈動島運作正常", ttl: 2600 }), 380); }
      });
      panel.addEventListener("change", (e) => {
        const c = e.target;
        if (c && c.name === "wos-theme") { const O = OS(); if (O && O.setTheme) O.setTheme(c.value); setTimeout(paintSettings, 60); render(); return; }
        if (c && c.name === "wos-intro") { const O = OS(); if (O && O.setIntro) O.setIntro(c.value); return; }
        if (c && c.name === "wos-dreamui") { const O = OS(); if (O && O.setDreamUI) O.setDreamUI(c.checked); setTimeout(paintSettings, 60); render(); return; }
        if (c && c.name === "wos-livewall") { const O = OS(); if (O && O.setLiveWall) O.setLiveWall(c.checked); setTimeout(paintSettings, 60); return; }
        if (!c || !c.matches || !c.matches("input[data-k]")) return;
        const k = c.getAttribute("data-k");
        if (FX_TOGGLES.some((t) => t[0] === k) || k === "island") { const o = readObj(FX_KEY); o[k] = c.checked; writeObj(FX_KEY, o); if (k === "pet") { try { window.WarmthPet && window.WarmthPet.reload(); } catch { /* 略過 */ } } }
        else { const o = readObj(SRC_KEY); o[k] = c.checked; writeObj(SRC_KEY, o); }
        paintSettings();
        const again = panel.querySelector(`input[data-k="${k}"]`);
        if (again) again.focus();
        if (!enabled()) { expandedId = null; }
        render();
      });
      panel.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSettings(); });
      document.body.appendChild(panel);
    }
    paintSettings();
    panel.hidden = false;
    if (root) root.classList.add("over");   // 選造型時，示範要看得到
    panel.classList.add("in");
    void panel.offsetWidth;
    panel.classList.remove("in");
    const f = panel.querySelector("[data-x=close]");
    if (f) f.focus();
  }
  function paintSettings() {
    if (!panel) return;
    // 重畫時留在原本捲到的位置（點了主題卡片，不會跳回最上面）；鍵盤焦點也放回同一個選項
    const ob = panel.querySelector(".fxp-body"), keepY = ob ? ob.scrollTop : 0, fa = document.activeElement, keepF = fa && panel.contains(fa) && fa.name ? `input[name="${fa.name}"]${fa.type === "radio" ? `[value="${fa.value}"]` : ""}` : "";
    paintSettings0();
    const nb = panel.querySelector(".fxp-body");
    if (nb && keepY) nb.scrollTop = keepY;
    if (keepF) { const f = panel.querySelector(keepF); if (f) try { f.focus({ preventScroll: true }); } catch { /* 略過 */ } }
  }
  function paintSettings0() {
    const on = enabled();
    const rows = SOURCES.map(([k, t, d]) => {
      const unsupported = k === "power" && !navigator.getBattery;
      return `<label class="fxp-row${on && !unsupported ? "" : " off"}"><span><b>${t}</b><small>${unsupported ? "這個瀏覽器沒有提供電池資訊，所以不會顯示" : d}</small></span><input class="fxp-sw" type="checkbox" role="switch" data-k="${k}"${srcOn(k) && !unsupported ? " checked" : ""}${on && !unsupported ? "" : " disabled"} aria-label="${t}"></label>`;
    }).join("");
    panel.innerHTML = `<div class="fxp-card"><div class="fxp-head"><h2 id="wos-fxp-t">動效、靈動島與開場</h2><button type="button" data-x="close">完成</button></div><div class="fxp-body">` +
      `<h3>靈動島</h3><div class="fxp-group"><label class="fxp-row"><span><b>顯示靈動島</b><small>在頂端顯示來電、正在播放、計時器與提醒</small></span><input class="fxp-sw" type="checkbox" role="switch" data-k="island"${on ? " checked" : ""} aria-label="顯示靈動島"></label></div>` +
      (window.WarmthIslandSkins ? `<h3>靈動島造型</h3><div class="fxp-skins"></div>` : "") +
      `<h3>要顯示的內容</h3><div class="fxp-group">${rows}</div>` +
      (window.WarmthMini ? `<button type="button" class="fxp-test" data-x="mini">離開音樂後的顯示方式：${window.WarmthMini.MODES.find((m) => m.id === window.WarmthMini.mode()).name}</button>` : "") +
      `<h3>介面效果</h3><div class="fxp-group">` + FX_TOGGLES.map(([k, t, d]) => `<label class="fxp-row"><span><b>${t}</b><small>${d}</small></span><input class="fxp-sw" type="checkbox" role="switch" data-k="${k}"${fxOn(k) ? " checked" : ""} aria-label="${t}"></label>`).join("") + `</div>` +
      homeRows() +
      `<p class="fxp-note"><b>點一下</b>打開對應的 App；有好幾個活動時，<b>點旁邊的小圓</b>切換；<b>長按</b>展開細節與控制；<b>往上滑</b>收合；<b>往下滑</b>打開通知中心。最多同時顯示 3 個活動。</p>` +
      `<p class="fxp-note">AirDrop、地圖導航、外送進度、航班與比分需要手機系統或原生 App 提供資料，網頁版拿不到，所以不會出現。</p>` +
      `<button type="button" class="fxp-test" data-x="test"${on ? "" : " disabled"}>顯示測試提示</button></div></div>`;
    const sk = panel.querySelector(".fxp-skins");
    if (sk) window.WarmthIslandSkins.picker(sk);
  }
  function homeRows() {
    const O = OS(), cur = (O && O.themeSetting) || "abyss", len = (O && O.introSetting) || "short", ui = !O || O.dreamUI !== false;
    const live = !!(O && O.liveWall), hasLive = !!(O && "liveWall" in O);
    let low = false; try { low = localStorage.getItem("warmth.lowpower") === "1"; } catch { low = false; }
    const opt = (name, v, t, d, on) => `<label class="fxp-row"><span><b>${t}</b><small>${d}</small></span><input class="fxp-sw fxp-radio" type="radio" name="${name}" value="${v}"${on ? " checked" : ""} aria-label="${t}"></label>`;
    const TH = [
      ["abyss", "深藍夢境", "月光湖面、蝴蝶與漣漪"],
      ["vapor", "蒸汽夢境", "薰衣草與珍珠粉的蒸汽波長廊"],
      ["christmas", "冬日奇蹟之樹", "雪夜玻璃溫室裡點亮的聖誕樹"],
      ["valentine", "巧克力情書", "封存在巧克力裡的一封信"],
      ["gothic", "薔薇夜宴", "午夜之後才綻放的薔薇花園"],
      ["amethyst", "紫晶之心", "墨色與薰衣草之間，一顆收著餘溫的水晶心"],
      ["auto", "自動・節日", "聖誕、情人節、萬聖節前後自動換，其他時候是深藍夢境"]
    ];
    return `<h3>開場與主題</h3><div class="fxp-group">` +
      `<label class="fxp-row"><span><b>手機跟著開場主題</b><small>桌布、App 圖示、時間與文字、小組件、靈動島與通知，都換成開場的風格</small></span><input class="fxp-sw" type="checkbox" role="switch" name="wos-dreamui"${ui ? " checked" : ""} aria-label="手機跟著開場主題"></label>` +
      (hasLive ? `<label class="fxp-row${low ? " off" : ""}"><span><b>動態桌布</b><small>${low ? "省電模式開著，桌布先用靜態的；關掉省電模式就會動" : "開場的場景留在手機主畫面繼續動，點桌布空白處跟開場一樣會有反應；打開 App 時暫停。桌布要是開場主題的那張，會比較耗電"}</small></span><input class="fxp-sw" type="checkbox" role="switch" name="wos-livewall"${live ? " checked" : ""}${low ? " disabled" : ""} aria-label="動態桌布"></label>` : "") + `</div>` +
      // 主題並排成卡片：縮圖（那個主題的手機桌布）、名字、一句說明；點一下就換，現在用的那張有框
      `<div class="fxp-themes" role="radiogroup" aria-label="開場與手機主題">` + TH.map((t) => {
        const on = cur === t[0], pic = t[0] === "auto"
          ? `<span class="fxp-thp fxp-tha" aria-hidden="true">${["christmas", "valentine", "gothic", "abyss"].map((x) => `<img alt="" loading="lazy" decoding="async" src="os/dream-wall/${x}.webp">`).join("")}</span>`
          : `<span class="fxp-thp" aria-hidden="true"><img alt="" loading="lazy" decoding="async" src="os/dream-wall/${t[0]}.webp"></span>`;
        return `<label class="fxp-th${on ? " on" : ""}"><input class="fxp-thr" type="radio" name="wos-theme" value="${t[0]}"${on ? " checked" : ""} aria-label="${t[1]}：${t[2]}">${pic}` +
          `<span class="fxp-tht"><b>${t[1]}</b><small>${t[2]}</small></span><i class="fxp-thk" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></i></label>`;
      }).join("") + `</div>` +
      `<p class="fxp-note">換了主題，手機的桌布和 App 圖示會跟著換成那個主題（在主畫面的桌布或 Icon 工坊另外選了，就以你選的為準）。平板上手機後面的背景也是這個主題。</p>` +
      `<h3>開場動畫</h3><div class="fxp-group">` +
      opt("wos-intro", "full", "完整版", "每次打開都播完整的開場", len === "full") +
      opt("wos-intro", "short", "精簡版", "第一次播完整版，之後只播 2 秒", len === "short") +
      opt("wos-intro", "off", "關閉", "打開直接到手機主畫面", len === "off") + `</div>`;
  }
  function closeSettings() {
    if (!panel || panel.hidden) return;
    if (root) root.classList.remove("over");
    panel.classList.add("in");
    setTimeout(() => { panel.hidden = true; panel.classList.remove("in"); }, 300);
  }

  // ---------- 啟動 ----------
  function onEvent(ev) {
    if (!ev || !ev.type) return;
    if (ev.type === "call") { if (srcOn("call") && enabled()) ringIn(ev); }
    else if (ev.type==="call_cancelled") {
      const act=acts.get("call:"+ev.callId);
      if (act && act.status==="ringing") endCall(act);
    }
    else if (ev.type === "message") onMessage(ev.message);
    else if (ev.type === "message_update") onMessage(ev.message, true);
    else if (ev.type==="refresh" && current()) {
      if (ev.scope==="characters" || ev.scope==="all") refreshChars();
      else if (/^characters?:/.test(ev.scope)) refreshChars(ev.scope.slice(ev.scope.indexOf(":")+1));
    }
  }
  let started = false;
  function start() {
    const O = OS();
    if (started || !O || !document.body) return;
    started = true;
    build();
    const unsubscribe=O.subscribe(onEvent);
    // A reply may have started a break just after its preview was queued.
    // Keep calls and timers available without showing private messages.
    window.addEventListener("yw-phone-change", () => {
      if (retired || !window.YWPhoneAgent?.locked) return;
      clearMessages();
      collapse();
    });
    window.addEventListener("wos:lock", (e) => {   // 鎖上的當下，正在跳或排隊中的訊息預覽一起收掉
      if (retired) return;
      if (e.detail?.on) { clearTimeout(announceTimer); if (live) live.textContent=""; expandedId=null; clearMessages(); }
      render();
    });
    window.addEventListener("yw:notify-privacy",privacyChanged);
    document.addEventListener("visibilitychange", () => {
      if (retired || !document.hidden) return;
      cancelPress();
      clearMessages();
    });
    window.addEventListener("storage",e=>{
      if (!e.key || /warmth\.settings$/.test(e.key)) privacyChanged();
    });
    document.addEventListener("yw:owner-leaving",()=>{
      clearTimeout(announceTimer);
      cancelPress();
      retired=true;
      messageHeads.clear();
      if (typeof unsubscribe==="function") unsubscribe();
      for (const entry of loading.values()) entry.ctrl.abort();
      loading.clear();
      chars.clear();
      for (const timer of subWait.values()) clearTimeout(timer);
      subWait.clear();
      for (const act of acts.values()) if (act.kind==="call") stopRing(act);
      acts.clear();
      if (cur?.t>0) clearTimeout(cur.t);
      cur=null;
      queue.length=0;
      clearTimeout(pollT);
      clearInterval(tickT);
      stopChime();
      cancelAnimationFrame(rafQ);
      cancelAnimationFrame(measureBanner);
      if (root) { root.hidden=true; root.replaceChildren(); }
      if (live) live.textContent="";
    },{once:true});
    if (O.music && O.music.on) { O.music.on(syncMusic); syncMusic(); }
    wrapMedia(window, "");
    watchBattery();
    let wasLegacy = false;
    new MutationObserver(() => {
      const lg = html.classList.contains("wos-legacy");
      if (wasLegacy && !lg && [...acts.values()].some((a) => a.kind === "call")) poll();
      // Press feedback and theme updates also edit the root class. Don't
      // collapse the timer while a finger is landing on one of its buttons.
      const radio = expandedId === "music" && acts.get("music")?.st?.radio;
      const timer = expandedId === "timer" && acts.has("timer") && O.current !== "Clock";
      if (!lg && (!(radio || timer) || wasLegacy || !canShow())) collapse();
      wasLegacy = lg;
      render();
    }).observe(html, { attributes: true, attributeFilter: ["class"] });
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", place);
    // 開機前就在響的電話（後端記得的那通）
    const pending = () => window.fetch("/api/home/summary?view=pending", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((b) => {
      const pc = b && b.pendingCall;
      if (pc && pc.id && srcOn("call") && enabled()) ringIn({ callId: pc.id, characterId: pc.characterId, reason: pc.reason });
    }).catch(() => {});
    const waitBoot = () => { if (OS() && OS().visible) { if (current() && enabled() && srcOn("call")) pending(); render(); } else setTimeout(waitBoot, 500); };
    waitBoot();
  }

  window.WarmthIsland = Object.freeze({
    // The notification center and the banner may hear the same event in
    // either order. Share one owner-scoped read, including any replacement
    // already requested by a character rename. Expose no subtitle preferences.
    async notificationActor(id) {
      if (!id || !current()) return null;
      await ensureChar(id);
      const c=chars.get(id);
      return current() && c ? {name:c.name, avatar:c.avatar} : null;
    },
    /** 來電由靈動島負責（開著、來電來源也開著） */
    handlesCalls: () => enabled() && srcOn("call") && started,
    /** 正在播放由靈動島顯示（左下角的播放膠囊就不重複出現） */
    showsMusic: () => enabled() && musicHere() && started,
    wrapMedia,
    timer: {
      sync: timerSync,
      /** 時鐘頁面自己倒數到 0 了 */
      ended(hooks) { const a = acts.get("timer"); if (a && (!hooks || a.hooks === hooks)) timerDone(a); },
      /** 時鐘頁面的響鈴被關掉了 */
      quiet() { if (chimeFor === "page") stopChime(); },
      get() { const a = acts.get("timer"); return a ? { total: a.total, endAt: a.endAt, left: timerLeft(a), paused: a.paused } : null; },
      detach(hooks) { const a = acts.get("timer"); if (a && (!hooks || a.hooks === hooks)) a.hooks = null; },
    },
    settings,
    /** 現在畫面上看著哪段聊天（通知中心不記正在看的那段） */
    viewing: viewingConv,
    /** 打開某段聊天（通知中心點通知） */
    openConv,
    /** 通知中心打開了：收起訊息橫幅 */
    hush,
    /** 小提示；key 相同的後一則直接換掉前一則 */
    note: (text, key) => pushAlert({ kind: "note", key, text: String(text || ""), ttl: 2600 }),
    /** 靈動島開著嗎 */
    enabled,
    /** 造型小樣的版面："timer"｜"call"（os/island-skins.js 用） */
    sample: sampleSpec,
    refresh: render,
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
})();
