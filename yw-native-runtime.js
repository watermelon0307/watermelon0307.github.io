/* 原生 App 小型橋接（擁有者：android）：瀏覽器不啟用；Android／iOS 由 Capacitor 注入 window.Capacitor。
   - 標記 <html class="yw-native-app yw-native-android|ios">，頁面可以依此微調
   - 狀態列、導覽列用淺色字（餘溫是深色的；Android 15 起畫面會延伸到狀態列下面）
   - Android 返回鍵：先收起疊在上面的東西 → WARMTH OS 回上一頁 → 舊畫面的上一頁 → 在主畫面就把 App 退到背景（不關掉，回來時都還在）
   - 通話中按返回鍵：不離開通話，把 App 退到背景（像打電話時按主畫面鍵） */
(() => {
  "use strict";
  const capacitor = window.Capacitor;
  if (!capacitor?.isNativePlatform?.()) return;
  const platform = capacitor.getPlatform();
  document.documentElement.classList.add("yw-native-app", `yw-native-${platform}`);
  document.documentElement.dataset.nativePlatform = platform;

  // App 版不用 service worker：通知用手機的本機通知、連不上時 App 自己有離線頁。
  // 而且由 service worker 送來的頁面（例如 navigation preload）可能沒經過 Capacitor 注入原生橋，第二次打開就會變回網頁版。
  // 所以不讓它註冊，已經註冊的也拿掉——每次打開都跟第一次一樣，直接從網路拿到注入好原生橋的頁面。
  try {
    const sw = navigator.serviceWorker;
    if (sw) {
      sw.register = () => Promise.reject(new Error("App 版不用 service worker"));
      sw.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    }
  } catch { /* 略過 */ }

  // 已經是 App 了：外殼的「加入主畫面」小卡不要出現（warmth-os.js 看 warmth.install.hint 有值就不提示）
  try { if (!localStorage.getItem("warmth.install.hint")) localStorage.setItem("warmth.install.hint", "done"); } catch { /* 存不了就算了 */ }

  // 深色畫面配淺色狀態列字（SystemBars 是 Capacitor 8 內建的）
  try { capacitor.Plugins?.SystemBars?.setStyle?.({ style: "DARK" })?.catch?.(() => {}); } catch { /* 舊版沒有就算了 */ }

  const app = capacitor.Plugins?.App;
  if (!app) return;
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

  app.addListener("backButton", () => {
    // 舊畫面留下來的幾個疊層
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
})();
