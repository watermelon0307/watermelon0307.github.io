/* /preview/ 的 service worker（收尾用）
   /preview/ 以前是整個網站的第二份副本，現在只剩轉址。以前在 /preview/ 打開過餘溫的裝置，瀏覽器會來更新這個檔案，
   更新後它只做三件事：
   1. 清掉以前存在 /preview/ 底下的檔案（快取的名字跟正式網址共用，所以只刪網址在 /preview/ 底下的那幾筆，不動正式網址存的）
   2. 把自己移除
   3. 已經開著的 /preview/ 畫面帶到正式網址的同一頁 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    try {
      for (const name of await caches.keys()) {
        const c = await caches.open(name);
        for (const req of await c.keys()) if (req.url.startsWith(scope)) await c.delete(req);
      }
    } catch (e) {}
    await self.registration.unregister();
    const base = new URL(scope).pathname;
    for (const client of await self.clients.matchAll({ type: "window" })) {
      const u = new URL(client.url);
      const rest = u.pathname.startsWith(base) ? u.pathname.slice(base.length) : "";
      client.navigate(new URL("../" + rest + u.search + u.hash, scope).href).catch(() => {});
    }
  })());
});
