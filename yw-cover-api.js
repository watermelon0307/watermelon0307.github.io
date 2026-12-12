/* 餘溫 WARMTH · 「TA 唱給你聽的歌」的頁內後端 —— window.YWCoverAPI（2026-12-12）

   歌是玩家自己架的唱歌服務（tools/sing-server）做的：聊天室（os/chat-sing.js）把成品先傳到 /api/upload/audio，
   再呼叫這裡，由角色在一對一聊天裡傳一則「歌」。這裡只做一件事：檢查資料、寫進聊天、即時通知畫面。
   唱歌服務的網址和密碼一直留在畫面那一邊（這台裝置的 localStorage），這裡收不到、也不需要。

   POST /api/characters/:id/cover-msg  { url:'/uploads/u_xxx.mp3', title, sec, peaks:[0～1，最多 48 個], pitch }
     → { message }；訊息 kind 'text'，內容「［唱給你聽的歌］〈歌名〉」（聊天列表的預覽、TA 之後的記憶都看得懂），
       meta.cover = { url, title, sec, peaks, pitch }（adapters.js 的 mapMsg 變成 xk:'song'，chat-sing.js 畫成歌的卡片）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YWCoverAPI = api;
})(typeof self !== "undefined" ? self : globalThis, function () {
  "use strict";

  const URL_RE = /^\/uploads\/u_[A-Za-z0-9_-]{4,64}\.(mp3|m4a|aac|wav|ogg|opus|webm)$/;

  // 歌名：純文字、去掉控制字元、換行和方括號（[[ ]] 是字幕標記）、最多 40 個字（畫面一律當純文字顯示）
  function cleanTitle(t) {
    const s = Array.from(String(t == null ? "" : t).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[[\]]/g, "").replace(/\s+/g, " ").trim());   // \s 也包含 U+2028／U+2029
    return s.slice(0, 40).join("") || "一首歌";
  }
  function cleanPeaks(a) {
    if (!Array.isArray(a)) return [];
    return a.slice(0, 48).map((x) => { const n = Number(x); return Number.isFinite(n) ? Math.round(Math.max(0, Math.min(1, n)) * 100) / 100 : 0; });
  }

  function install(app, ctx, d) {
    if (!app || app.__ywCoverInstalled) return;
    app.__ywCoverInstalled = true;

    app.post("/api/characters/:id/cover-msg", async (c) => {
      let b = null;
      try { b = await c.req.json(); } catch { b = null; }
      if (!b || typeof b !== "object") return c.json({ error: "送來的資料格式不對" }, 400);
      const id = c.req.param("id");
      let ch = null;
      try { ch = d.character(ctx.db, id); } catch { ch = null; }
      if (!ch) return c.json({ error: "找不到這位角色" }, 404);
      const url = typeof b.url === "string" ? b.url : "";
      if (!URL_RE.test(url)) return c.json({ error: "歌的檔案不對" }, 400);
      if (d.uploadExists && !d.uploadExists(url.slice("/uploads/".length))) return c.json({ error: "找不到歌的檔案，請再傳一次" }, 400);
      const sec = Math.round(Math.max(1, Math.min(3600, Number(b.sec) || 0)) * 10) / 10;
      const pitch = Math.max(-12, Math.min(12, Math.round(Number(b.pitch) || 0)));
      const title = cleanTitle(b.title);
      const conv = d.conversation(ctx, id);
      const message = d.writeMessage(ctx, {
        conversationId: conv.id, sender: id, kind: "text",
        content: `［唱給你聽的歌］〈${title}〉`,
        meta: { cover: { url, title, sec, peaks: cleanPeaks(b.peaks), pitch } }
      });
      return c.json({ message });
    });
  }

  return { install, cleanTitle, cleanPeaks, URL_RE };
});
