// 芝芝的離線功能。檔案清單與版本在 files.js（由 tools/chizu-build/files.mjs 產生）：每個檔案記一個雜湊，更新時只下載有變的。
// 新版本下載完先等著，使用者按「更新」才換，不會寫到一半突然重新整理。
/* global FILES */
importScripts('./files.js');
const SCOPE = new URL('./', self.location).href, CACHE = 'chizu-' + FILES.v, RUN = 'chizu-run', SHARE = 'chizu-share';
const abs = (p) => new URL(p, SCOPE).href, KNOWN = new Map(Object.entries(FILES.list).map(([p, h]) => [abs(p), h]));
const HASH = 'x-chizu-hash';

// 圖示是一個大檔：過期的話，畫面每多一個圖示瀏覽器就整份重讀一次，捲動會卡。換版本時檔案本來就會重抓，所以記成不會過期
async function tagged(res, hash) { const h = new Headers(res.headers); h.set(HASH, hash); h.delete('content-encoding'); h.delete('content-length'); if (/\/icons\/[\w-]+\.svg$/.test(res.url)) { h.set('cache-control', 'max-age=31536000'); h.delete('expires'); h.delete('age'); } return new Response(await res.blob(), { status: 200, headers: h }); }
async function install() {
  const cache = await caches.open(CACHE), old = (await caches.keys()).filter((k) => /^chizu-[0-9a-f]+$/.test(k) && k !== CACHE), todo = [...KNOWN], prev = await Promise.all(old.map((k) => caches.open(k)));
  const one = async ([url, hash]) => {
    const have = await cache.match(url); if (have?.headers.get(HASH) === hash) return;
    for (const c of prev) { const r = await c.match(url); if (r?.headers.get(HASH) === hash) { await cache.put(url, r); return; } }
    const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${r.status} ${url}`); await cache.put(url, await tagged(r, hash));
  };
  const work = async () => { while (todo.length) await one(todo.shift()); };
  await Promise.all(Array.from({ length: 8 }, work));                              // 有任何一個檔案失敗就整批不裝，下次再試，避免新舊混在一起
}
self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (/^chizu-[0-9a-f]+$/.test(k) && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', (e) => { if (e.data?.type === 'cz-skip') self.skipWaiting(); });

// 字體切片、餘溫共用的程式：第一次用到時存起來；有舊的先給舊的，背景再更新
async function runtime(req, event, once) { const c = await caches.open(RUN), hit = await c.match(req, { ignoreVary: true }), net = () => fetch(req).then((r) => { if (r.ok && r.type === 'basic') c.put(req, r.clone()).catch(() => {}); return r; }); if (hit) { if (!once) event.waitUntil(net().catch(() => {})); return hit; } return net(); }
async function share(req) { const f = await req.formData(), c = await caches.open(SHARE), files = f.getAll('files').filter((x) => x && x.size), meta = { title: f.get('title') || '', text: f.get('text') || '', url: f.get('url') || '', files: files.map((x) => ({ name: x.name, type: x.type })) }; await Promise.all(files.map((x, i) => c.put(abs('share/' + i), new Response(x, { headers: { 'content-type': x.type || 'application/octet-stream' } })))); await c.put(abs('share/meta'), new Response(JSON.stringify(meta))); return Response.redirect(abs('./?share=1#/inbox'), 303); }
// 財務分享只放記憶體，且必須由起司錢包頁面以單次識別碼領取。沒有存入一般收件箱或 CacheStorage。
const receipts=new Map();
const cleanReceipts=()=>{for(const [k,row] of receipts)if(row.until<Date.now())receipts.delete(k);};
const openWallet=id=>Response.redirect(abs('money.html?intake='+id+'#/ledger'),303);
async function receiveMoney(req){
  if(req.mode!=='navigate'||!/^multipart\/form-data\b/i.test(req.headers.get('content-type')||''))
    return new Response('請從系統分享選單開啟錢包。',{status:400});
  cleanReceipts();
  if(+(req.headers.get('content-length')||0)>28*1024*1024)return openWallet('limit');
  const f=await req.formData(),files=f.getAll('files').filter(x=>x instanceof File&&x.size);
  const words=[f.get('title'),f.get('text')].filter((s,i,a)=>typeof s==='string'&&s.trim()&&a.indexOf(s)===i).join('\n');
  if(files.length>6||files.reduce((n,x)=>n+x.size,0)>25*1024*1024||words.length>100000)return openWallet('limit');
  if(!files.length&&!words)return openWallet('empty');
  const id=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');
  while(receipts.size>=3)receipts.delete(receipts.keys().next().value);
  receipts.set(id,{files,words,until:Date.now()+90000});
  setTimeout(()=>receipts.delete(id),91000);
  return openWallet(id);
}
self.addEventListener('message',e=>{
  if(e.data?.type!=='cz-wallet-collect'||!e.ports[0]||!e.source?.url)return;
  const sender=new URL(e.source.url);
  if(sender.origin+sender.pathname!==abs('money.html'))return;
  cleanReceipts();
  const id=e.data.id,row=receipts.get(id);
  receipts.delete(id);
  e.ports[0].postMessage(row?{files:row.files,words:row.words}:null);
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url); if (url.origin !== self.location.origin) return;
  if(req.method==='POST'&&url.href===abs('money.html?receive=1')){
    e.respondWith(receiveMoney(req).catch(()=>openWallet('empty')));return;
  }
  if (req.method === 'POST' && url.href === abs('share')) { e.respondWith(share(req)); return; }
  if (req.method !== 'GET' || req.headers.has('range') || req.cache === 'no-store' || url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/files.js')) return;
  const clean = url.origin + url.pathname;
  if (req.mode === 'navigate') { if (!clean.startsWith(SCOPE)) return; const page = clean === SCOPE ? abs('index.html') : clean; e.respondWith(caches.open(CACHE).then((c) => c.match(page)).then((r) => r || fetch(req).catch(async () => (await caches.match(abs('index.html'))) || Response.error()))); return; }
  if (KNOWN.has(clean)) { e.respondWith(caches.open(CACHE).then((c) => c.match(clean)).then((r) => r || fetch(req))); return; }
  if (clean.startsWith(abs('fonts/'))) e.respondWith(runtime(req, e, true)); else if (/\.(?:m?js|css|json|svg|png|webp|jpe?g|woff2?|wasm)$/.test(url.pathname)) e.respondWith(runtime(req, e, false));
});

// ---- 通知 ----
self.addEventListener('push', (e) => { let d = {}; try { d = e.data?.json() || {}; } catch { /* 內容讀不懂就用預設文字 */ } e.waitUntil(self.registration.showNotification(String(d.title || '芝芝提醒你').slice(0, 60), { body: String(d.body || '有一件事時間到了').slice(0, 120), icon: abs('icons/icon-192.png'), badge: abs('icons/monochrome-512.png'), lang: 'zh-Hant', tag: String(d.tag || '').slice(0, 64) || undefined, timestamp: Number(d.at) || undefined, data: { url: '#' + (String(d.url || '').split('#')[1] || '/today') } })); });
self.addEventListener('notificationclick', (e) => {
  const n = e.notification, hash = /^#\//.test(n.data?.url || '') ? n.data.url : '#/today'; n.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), mine = all.filter((c) => c.url.startsWith(SCOPE));
    if (e.action) { if (mine.length) { mine.forEach((c) => c.postMessage({ type: 'cz-action', tag: n.tag, action: e.action })); return; } }
    const c = mine.find((x) => x.visibilityState === 'visible') || mine[0]; if (c) { try { await c.focus(); } catch { /* 瀏覽器不讓切過去 */ } c.postMessage({ type: 'cz-open', hash }); return; } await self.clients.openWindow(abs('./' + hash));
  })());
});
