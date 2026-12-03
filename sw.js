/* 餘溫的 service worker
   只做四件事，不快取網站本身（index.html、os/ 每次都從網路拿，網站更新不會卡在舊版）：
   1. 推播：每一則都跳通知（iPhone 規定不能靜默；內容只有「沈硯傳了一則訊息」這類固定的話）
   2. 點通知：已經開著的餘溫就帶到前面、打開那段聊天；沒開就開一個新的
   3. 推播服務換了訂閱：在這裡先重新訂閱，開著的頁面再把新的存到伺服器
   4. 打開頁面時連不上網路：給一頁「現在連不上餘溫」（有重試鈕），不是瀏覽器的錯誤頁 */
const OFFLINE_CACHE = "yw-offline-v1";
const OFFLINE_URL = "./offline.html";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(OFFLINE_CACHE).then((c) => c.add(OFFLINE_URL)).catch(() => {}));
});
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  try { const keys = await caches.keys(); await Promise.all(keys.filter((k) => k.startsWith("yw-offline-") && k !== OFFLINE_CACHE).map((k) => caches.delete(k))); } catch { /* 略過 */ }
  try { if (self.registration.navigationPreload) await self.registration.navigationPreload.enable(); } catch { /* 略過 */ }
  await self.clients.claim();
})()));

// 只管「打開頁面」：網路優先（用 navigation preload 不多等 service worker 開機），連不上才給離線頁；其他請求完全不經過這裡
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode !== "navigate" || req.method !== "GET") return;
  event.respondWith((async () => {
    try {
      const pre = await event.preloadResponse;
      if (pre) return pre;
      return await fetch(req);
    } catch {
      const hit = await caches.match(OFFLINE_URL, { cacheName: OFFLINE_CACHE });
      return hit || new Response("現在連不上餘溫，請確認網路之後再打開一次。", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  })());
});

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : "" }; }
  const title = String(d.title || "餘溫").slice(0, 60);
  const opt = {
    body: String(d.body || "TA 傳了一則訊息").slice(0, 120),
    icon: "./icons/icon-192.png",
    badge: "./icons/badge-96.png",
    lang: "zh-Hant",
    timestamp: Number(d.at) || Date.now(),
    data: { url: typeof d.url === "string" ? d.url : "/", id: String(d.id || ""), kind: String(d.kind || "") },
  };
  if (d.tag) { opt.tag = String(d.tag).slice(0, 64); opt.renotify = true; }
  event.waitUntil(self.registration.showNotification(title, opt));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = typeof data.url === "string" && /^\/(?!\/)/.test(data.url) ? data.url : "/";
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // 外殼的視窗（不是 os/ 裡的畫面、不是開場頁）
    const shell = all.find((c) => {
      if (c.frameType === "nested") return false;
      try { const p = new URL(c.url); return c.url.startsWith(scope) && !/\/(os|intro|preview\/os)\//.test(p.pathname); } catch { return false; }
    });
    if (shell) {
      try { await shell.focus(); } catch { /* 略過 */ }
      shell.postMessage({ type: "yw-open", url });
      return;
    }
    await self.clients.openWindow(new URL("index.html?yw_open=" + encodeURIComponent(url), scope).href);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription;
      const key = old && old.options && old.options.applicationServerKey;
      if (key && !event.newSubscription) await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch { /* 頁面下次打開時會重新訂閱 */ }
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    all.forEach((c) => c.postMessage({ type: "yw-push-resubscribe" }));
  })());
});
