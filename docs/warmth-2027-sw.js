// Only the portable 2027 document. No app routes, accounts, progress or API data.
const page = new URL('warmth-2027.html', self.location.href).href;
const cacheName = 'warmth-docs-2027:' + new URL(page).pathname;
async function remember(response) {
  if (response.status !== 200 || response.redirected || response.type !== 'basic' ||
      !/^text\/html\b/i.test(response.headers.get('Content-Type') || '')) return false;
  const text = await response.clone().text();
  if (!text.includes('id="plan"') || !text.includes('id="fixes"') || !text.includes('</html>')) return false;
  const cache = await caches.open(cacheName);
  await cache.put(page, response);
  return true;
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    if (!await remember(await fetch(page, { cache:'no-store', credentials:'omit' }))) {
      throw new Error('Incomplete roadmap');
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  if (event.data !== 'warmth-2027:ready' || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    event.ports[0].postMessage(!!await cache.match(page));
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin + url.pathname !== page) return;
  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(request);
      if (response.ok) {
        // Only cache the canonical, public URL. Never store query values.
        if (!url.search) await remember(response.clone()).catch(() => {});
        return response;
      }
      if (response.status < 500) return response;
    } catch { /* Offline or temporarily unreachable. */ }
    const cache = await caches.open(cacheName);
    return await cache.match(page) || response || Response.error();
  })());
});
