/* 經典版「我的」頁。清單由個人頁本身渲染，切頁時不會改寫其他畫面。 */
(() => {
  "use strict";
  // Route modules may still be downloading. Use the destination's own
  // mount event, never a polling timer or a global DOM observer.
  let cancel;
  function enterCity(selector, get, open) {
    cancel?.();
    function finish() {
      removeEventListener("hashchange", leave);
      removeEventListener("warmth:city-draw", draw);
      removeEventListener("pagehide", finish);
      cancel = null;
    }
    function leave() {
      if (location.hash !== "#/city") finish();
    }
    function draw() {
      if (location.hash !== "#/city") return finish();
      const view = get();
      if (!view || !document.querySelector("#root .city-page " + selector)) return;
      finish();
      open(view);
    }
    cancel = finish;
    addEventListener("hashchange", leave);
    addEventListener("warmth:city-draw", draw);
    addEventListener("pagehide", finish);
    location.hash = "#/city";
  }
  const ENTRIES = [
    { id: "closet", icon: "👗", color: "#b49977", title: "我的衣櫃", desc: "WARMTH CLOSET｜服裝管理・商城購物・願望清單",
      go: () => enterCity(".ywc-tabbtn", () => window.__warmthCloset, (c) => c.openPanel()) },
    { id: "audio", icon: "🎧", color: "#7a8fc9", title: "一起聽・音色中心", desc: "音樂・每角色音色與試聽・通話辨識設定・唱歌",
      go: () => window.__ywAudio?.openPanel("now") },
    { id: "iso", icon: "🗺", color: "#6fbf8a", title: "2.5D 城市地圖", desc: "等距霓虹城市｜點地點直接前往，走真實遊戲流程",
      go: () => enterCity(".nrpg-iso-toggle", () => window.__neonIso, (m) => m.activate()) },
  ];

  window.__ywDiscover = Object.freeze({
    entries: Object.freeze(ENTRIES.map(entry => Object.freeze(entry))),
    get build() { return document.querySelector('meta[name="yw-build"]')?.content || "dev"; },
    get mounted() { return !!document.querySelector(".ywd-list"); }
  });
})();
