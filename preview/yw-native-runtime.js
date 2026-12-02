/* 餘溫 App 的原生橋接入口（window.YWNative）
   ──────────────────────────────────────────────────────────────
   - 瀏覽器（網站）：只定義一個很小的 window.YWNative，不載入任何東西、不改畫面；
     要用「螢幕感知」時才由 YWNative.screen() 按需載入 yw-screen.js／yw-screen.css
     （唯一例外：localStorage 有「yw.screen.pending」——上次傳給 TA 的畫面還沒從聊天拿掉——才載入去補做）。
   - Android／iOS App（Capacitor 注入 window.Capacitor）：加上 html 類別、返回鍵、預先載入螢幕感知（恢復「TA 正在看」指示），
     並在原生外掛存在時把它接到網站既有的出口上。

   原生外掛（native/ 專案裡的本地外掛，JS 端用 Capacitor.registerPlugin 取得，不需要打包工具）：
     WarmthScreen   螢幕感知（Android：MediaProjection＋選用的無障礙讀字；iOS：ReplayKit 廣播＋Vision 辨識）——已實作，見 yw-screen.js
     WarmthDevice   「這台手機」的其他原生功能（Android：開 App、通知讀取與回覆、使用時間與放下手機提醒、懸浮泡泡、分享進來；
                    iOS：開 App、分享擴充、捷徑動作、小工具、放下手機提醒）——已實作，網頁端由 yw-device-android.js／yw-device-ios.js 呼叫
     LocalNotifications（官方 @capacitor/local-notifications）                     → 「餘溫關著也收得到 TA 的訊息」（YWDevice.notify.sync 排本機通知）
   之後要接的出口（介面先留著；外掛還沒寫，所以現在一律「不支援」，網站行為不變）：
     WarmthPhone    YWPhoneActions 的原生 adapter（鎖機、使用時間、開別的 App…）  → supports(id)／run(id, params)
     WarmthRing     YWRing 的原生鈴聲（Android ConnectionService、iOS CallKit）     → play(kind, characterId, toneId, opts)／stop()
     WarmthSocial   微信／QQ 原生 SDK 登入                                          → login({ provider })
   各自要接什麼寫在 docs/app/native-exits.md。 */
(() => {
  "use strict";
  if (window.YWNative) return;

  const cap = () => window.Capacitor || null;
  const isNative = () => { try { return !!cap()?.isNativePlatform?.(); } catch { return false; } };
  const platform = () => { try { return isNative() ? cap().getPlatform() : "web"; } catch { return "web"; } };
  const hasPlugin = (name) => { try { return isNative() && !!cap().isPluginAvailable?.(name); } catch { return false; } };
  const plugins = new Map();
  /** 取得原生外掛的 JS 代理；網站或這個平台沒有實作時回傳 null */
  function plugin(name) {
    if (!hasPlugin(name)) return null;
    if (!plugins.has(name)) {
      let p = null;
      try { p = cap().Plugins?.[name] || (typeof cap().registerPlugin === "function" ? cap().registerPlugin(name) : null); } catch { p = null; }
      plugins.set(name, p);
    }
    return plugins.get(name);
  }

  // 自己所在的資料夾（preview/ 鏡像也能找到同一層的 yw-screen.js）
  const BASE = (() => {
    try { const s = document.currentScript && document.currentScript.src; if (s) return s.slice(0, s.lastIndexOf("/") + 1); } catch { /* 略過 */ }
    return "./";
  })();
  let screenLoading = null;
  /** 按需載入螢幕感知模組，回傳 window.YWScreen */
  function screen() {
    if (window.YWScreen) return Promise.resolve(window.YWScreen);
    if (screenLoading) return screenLoading;
    screenLoading = new Promise((resolve, reject) => {
      if (!document.querySelector('link[data-yw-screen]')) {
        const l = document.createElement("link");
        l.rel = "stylesheet"; l.href = BASE + "yw-screen.css"; l.dataset.ywScreen = "1";
        document.head.appendChild(l);
      }
      const s = document.createElement("script");
      s.src = BASE + "yw-screen.js"; s.async = true; s.dataset.ywScreen = "1";
      s.onload = () => (window.YWScreen ? resolve(window.YWScreen) : reject(new Error("螢幕感知沒有載入")));
      s.onerror = () => { screenLoading = null; reject(new Error("螢幕感知載入失敗，請檢查網路後再試")); };
      document.head.appendChild(s);
    });
    return screenLoading;
  }

  /* 之後要接的原生出口：現在只是描述＋「外掛出現就自動接上」的掛點，沒有外掛時什麼都不做 */
  const EXITS = Object.freeze({
    screen: { plugin: "WarmthScreen", what: "螢幕感知：讓 TA 看你的畫面", doc: "docs/app/screen-sense.md" },
    device: { plugin: "WarmthDevice", what: "這台手機：開 App、通知、使用時間、放下手機、懸浮泡泡、分享進來、捷徑、小工具", doc: "docs/app/device.md" },
    phone: { plugin: "WarmthPhone", what: "鎖機、使用時間、打開別的 App（YWPhoneActions 的原生 adapter）", doc: "docs/app/native-exits.md#鎖機與使用時間" },
    ring: { plugin: "WarmthRing", what: "原生來電鈴聲（YWRing 的原生出口）", doc: "docs/app/native-exits.md#鈴聲" },
    notify: { plugin: "LocalNotifications", what: "本機通知：餘溫關著也收得到 TA 的訊息", doc: "docs/app/device.md#關著也收得到-ta-的訊息" },
    social: { plugin: "WarmthSocial", what: "微信／QQ 原生 SDK 登入", doc: "docs/app/native-exits.md#微信與-qq-登入" },
  });
  function exits() {
    const out = {};
    for (const [k, v] of Object.entries(EXITS)) out[k] = Object.assign({ available: hasPlugin(v.plugin) }, v);
    return out;
  }
  function wireExits() {
    // YWPhoneActions：原生外掛 WarmthPhone 出現時才接；它要自己回答 supports(id)，不支援的動作照舊走網頁版（虛擬手機）
    const phone = plugin("WarmthPhone");
    if (phone && window.YWPhoneActions?.useNative) {
      let ids = new Set();
      phone.supported?.().then((r) => { ids = new Set((r && r.ids) || []); }).catch(() => {});
      window.YWPhoneActions.useNative({
        supports: (id) => ids.has(id),
        run: (id, params) => phone.run({ id, params: params || {} }).then((r) => ({ ok: !!(r && r.ok), text: String((r && r.text) || "") }), (e) => ({ ok: false, text: String(e?.message || e) })),
      });
    }
    // YWRing：原生外掛 WarmthRing 出現時，來電交給系統鈴聲；回傳 null 的情況照舊用 WebAudio
    const ring = plugin("WarmthRing");
    if (ring && window.YWRing?.useAdapter) {
      window.YWRing.useAdapter({
        play(kind, characterId, toneId, opts) {
          if (kind !== "in") return null;
          ring.play({ kind, characterId, toneId, bypassDnd: !!(opts && opts.bypassDnd) }).catch(() => {});
          return { stop: () => { ring.stop().catch(() => {}); } };
        },
      });
    }
  }

  window.YWNative = Object.freeze({
    version: 1,
    get native() { return isNative(); },
    get platform() { return platform(); },
    hasPlugin,
    plugin,
    screen,
    exits,
  });

  if (!isNative()) {
    // 網站：上次傳給 TA 的畫面還沒從聊天拿掉（例如傳完就重新整理）時，才載入螢幕感知去補做；平常什麼都不載
    try {
      const p = localStorage.getItem("yw.screen.pending");
      if (p && p !== "[]") {
        const later = () => setTimeout(() => { screen().catch(() => {}); }, 6000);
        if (document.readyState === "complete") later();
        else window.addEventListener("load", later, { once: true });
      }
    } catch { /* 讀不到就算了 */ }
    return;
  }

  /* ---------------- 以下只在 Android／iOS App 裡執行 ---------------- */
  const pf = platform();
  document.documentElement.classList.add("yw-native-app", `yw-native-${pf}`);
  document.documentElement.dataset.nativePlatform = pf;

  // App 版不用 service worker：網站檔案打包在 App 裡，service worker 的快取會讓 App 更新後還拿到舊檔；
  // 通知改用手機的本機通知（YWDevice.notify → LocalNotifications）。所以不讓它註冊，已經註冊的也拿掉。
  try {
    const sw = navigator.serviceWorker;
    if (sw) {
      sw.register = () => Promise.reject(new Error("App 版不用 service worker"));
      sw.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    }
  } catch { /* 略過 */ }
  // 已經是 App 了：外殼的「加入主畫面」小卡不要出現（warmth-os.js 看 warmth.install.hint 有值就不提示）
  try { if (!localStorage.getItem("warmth.install.hint")) localStorage.setItem("warmth.install.hint", "done"); } catch { /* 存不了就算了 */ }

  /* Android 返回鍵：先收起疊在上面的東西（螢幕感知面板、舊畫面的疊層）→ WARMTH OS 回上一頁 → 舊畫面的上一頁
     → 在主畫面就把 App 退到背景（不關掉，回來時都還在）。通話中按返回鍵不離開通話，把 App 退到背景。 */
  const app = cap().Plugins?.App;
  const toBackground = () => {
    if (typeof app.minimizeApp === "function") app.minimizeApp().catch(() => app.exitApp());
    else app.exitApp();
  };
  /** 最上面那一層畫面（iframe）自己有沒有東西要先收（例如聊天裡疊開的朋友圈） */
  const pageHandledBack = () => {
    try {
      const f = document.querySelector(".wos-win.top iframe");
      const w = f && f.contentWindow;
      return !!(w && w.WOS && typeof w.WOS.handleBack === "function" && w.WOS.handleBack());
    } catch { return false; }
  };
  const inCall = () => /^#\/call\//.test(location.hash) || document.documentElement.classList.contains("wos-oncall");
  app?.addListener("backButton", () => {
    if (window.YWScreen?.handleBack?.()) return;
    if (window.YWNcm?.isOpen) { window.YWNcm.close(); return; }
    if (document.querySelector("#ywcHistory")) { window.__ywMusicCompanion?.closeHistory(); return; }
    if (window.__ywAudio?.open) { window.__ywAudio.back(); return; }
    if (inCall()) { toBackground(); return; }
    // WARMTH OS（新介面）
    const O = window.WarmthOS;
    if (O && O.visible && !O.legacy) {
      if (O.current !== O.homePage) { O.back(); return; }
      if (pageHandledBack()) return;
      toBackground();
      return;
    }
    // 舊介面的網址路由
    const hash = location.hash;
    if (hash && !["#/", "#/home", "#/city"].includes(hash)) { history.back(); return; }
    toBackground();
  });

  // 狀態列字色跟著網站的主題色（meta theme-color）：深色主題用淺色字、淺色主題用深色字
  let barStyle = "";
  function syncBars() {
    const bars = cap().Plugins?.SystemBars;
    const m = document.querySelector('meta[name="theme-color"]');
    const hex = String((m && m.getAttribute("content")) || "").trim();
    const rgb = /^#([0-9a-f]{6})$/i.test(hex) ? [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255) : null;
    if (!bars || !rgb) return;
    const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const style = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2] > 0.45 ? "LIGHT" : "DARK";
    if (style === barStyle) return;
    barStyle = style;
    bars.setStyle?.({ style })?.catch?.(() => {});
  }
  // 螢幕感知：App 一開就載入（原生端可能還在擷取，要馬上顯示「TA 正在看」與停止鍵）
  const boot = () => {
    screen().catch(() => {});
    wireExits();
    syncBars();
    try { new MutationObserver(syncBars).observe(document.head, { subtree: true, childList: true, attributes: true, attributeFilter: ["content"] }); } catch { /* 略過 */ }
  };
  if (document.readyState === "complete") setTimeout(boot, 0);
  else window.addEventListener("load", () => setTimeout(boot, 0), { once: true });
})();
