// 芝芝的離線功能。檔案清單與版本在 files.js（由 tools/chizu-build/files.mjs 產生）：每個檔案記一個雜湊，更新時只下載有變的。
// 新版本下載完先等著，使用者按「更新」才換，不會寫到一半突然重新整理。
/* global FILES */
// 舊註冊可能仍快取 files.js。用獨立的清單網址完成這次移轉，後續由 updateViaCache 驗證。
importScripts('./files.js?offline=2');
const SCOPE = new URL('./', self.location).href, CACHE = 'chizu-' + FILES.v, RUN = 'chizu-run', SHARE = 'chizu-share';
const abs = (p) => new URL(p, SCOPE).href, KNOWN = new Map(Object.entries(FILES.list).map(([p, h]) => [abs(p), h]));
const HASH = 'x-chizu-hash';

// 圖示是一個大檔：過期的話，畫面每多一個圖示瀏覽器就整份重讀一次，捲動會卡。換版本時檔案本來就會重抓，所以記成不會過期
async function tagged(res, hash, url) {
  const bytes = await res.arrayBuffer();
  if (self.crypto?.subtle && !(await sha256(bytes)).startsWith(hash))
    throw new Error('離線檔案版本不符 ' + url);
  const h = new Headers(res.headers);
  h.set(HASH, hash);
  h.delete('content-encoding');
  h.delete('content-length');
  if (/\/icons\/[\w-]+\.svg$/.test(url)) {
    h.set('cache-control', 'max-age=31536000');
    h.delete('expires');
    h.delete('age');
  }
  return new Response(bytes, { status: 200, headers: h });
}
// 同時給網路和快取的工作量設上限，低記憶體的手機不必一次解開所有檔案。
async function pool(items, n, work) {
  let index = 0, failure;
  await Promise.all(Array.from({length: Math.min(n, items.length)}, async () => {
    // 先等已經在寫入的工作結束，避免瀏覽器提早回收失敗安裝的快取。
    try { while (!failure && index < items.length) await work(items[index++]); }
    catch (e) { failure ||= e || new Error('離線安裝失敗'); }
  }));
  if (failure) throw failure;
}
async function sha256(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
}
async function unpack(pack, signal) {
  // 只解開這版清單指定且雜湊吻合的內容。舊鏡像、受限網路或不支援 gzip
  // 的瀏覽器仍可走逐檔下載，任何網址都不從下載的資料裡讀取。
  try {
    const path = '../deploy/chizu/' + pack.name + '.bin?v=' + pack.hash.slice(0, 12);
    const res = await fetch(abs(path), {
      cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal
    });
    if (!res.ok) return null;
    const raw = await res.arrayBuffer();
    if (raw.byteLength !== pack.bytes || await sha256(raw) !== pack.hash) return null;
    const bytes = pack.raw ? new Uint8Array(raw) :
      new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return bytes.length === pack.files.reduce((n,[,size])=>n+size,0) ? bytes : null;
  } catch { return null; }
}
// 餘溫可先於芝芝發布身分和字形更新。若本機回收了其中一個腳本，
// 只從同版本分包取回對應項目，交由 keep 再驗證原檔，不混用主站新舊版本。
const sharedScripts = (FILES.packs || []).find(p => p.name === 'shared-js');
async function recoverShared(url, signal) {
  if (!sharedScripts || self.navigator?.onLine === false || signal?.aborted) return;
  const paths = [...KNOWN.keys()];
  let offset = 0;
  for (const [index, size] of sharedScripts.files) {
    if (paths[index] === url) {
      const bytes = await unpack(sharedScripts, signal);
      if (!bytes || signal?.aborted) return;
      return new Response(bytes.subarray(offset, offset+size), {
        headers: { 'content-type':'text/javascript; charset=utf-8', 'x-content-type-options':'nosniff' }
      });
    }
    offset += size;
  }
}
// 只能回報檔案數，不能把快取內容或網址送到其他頁面。第一版安裝時分頁可能仍由外殼控制。
async function progress(done,total) {
  try {
    const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const page of pages)if(page.url.startsWith(SCOPE))
      page.postMessage({type:'cz-offline-progress',done,total});
  } catch { /* 分頁已關閉或瀏覽器不支援，仍可完成安裝。 */ }
}
async function install(repair = false) {
  const names = await caches.keys();
  let cache = await caches.open(CACHE);
  const entries = [...KNOWN], missing = new Set(KNOWN.keys());
  const saved = new Set((await cache.keys()).map(r => r.url));
  // 暫時瀏覽環境可能保留上次失敗安裝的名稱，但對應的空快取已不能寫入。
  // 僅在首裝、沒有任何可用或等待啟用的版本時，重建這版的靜態檔案快取。
  // 一般續傳保留每一筆已下載的檔案。這裡不接觸帳本、草稿或讀字包。
  if (names.includes(CACHE) && self.registration && !self.registration.active && !self.registration.waiting &&
      (!saved.size || (repair && saved.size < entries.length / 2))) {
    if (await caches.delete(CACHE)) {
      cache = await caches.open(CACHE);
      saved.clear();
    }
  }
  const old = names.filter(k => /^chizu-[0-9a-f]+$/.test(k) && k !== CACHE);
  const prev = await Promise.all(old.map(k => caches.open(k)));
  // 每完成約 5% 才通知一次。最後一批仍須等 activate 成功才會顯示可離線。
  const total = entries.length, step = Math.ceil(total/20);
  function prepared(url) {
    if (!missing.delete(url)) return;
    const done = total-missing.size;
    if (done < total && done % step === 0) progress(done,total);
  }
  if (saved.size || prev.length) await pool(entries, 8, async ([url,hash]) => {
    if (saved.has(url) && (await cache.match(url))?.headers.get(HASH) === hash) {
      prepared(url);
      return;
    }
    for (const c of prev) {
      const hit = await c.match(url);
      if (hit?.headers.get(HASH) !== hash) continue;
      await cache.put(url, hit);
      prepared(url);
      return;
    }
  });
  // 首次安裝先處理外殼與錢包。少量更新或接續下載不必為了幾個檔案重抓整包。
  if (self.crypto?.subtle) {
    await pool(FILES.packs || [], 2, async pack => {
      if (!pack.raw && typeof DecompressionStream !== 'function') return;
      const pending = [];
      let length = 0, need = 0;
      for (const [i,size] of pack.files) {
        const [url,hash] = entries[i];
        if (missing.has(url)) { pending.push({url,hash,offset:length,size}); need+=size; }
        length+=size;
      }
      if (!pending.length || (pack !== sharedScripts && (pending.length < 8 || need < length * .6))) return;
      const data = await unpack(pack);
      if (!data) return;
      await pool(pending, 5, async ({url,hash,offset,size}) => {
        const mime = /\.m?js$/.test(url) ? 'text/javascript; charset=utf-8'
          : url.endsWith('.css') ? 'text/css; charset=utf-8'
          : url.endsWith('.woff2') ? 'font/woff2'
          : url.endsWith('.png') ? 'image/png' : 'application/octet-stream';
        const response = new Response(data.subarray(offset, offset+size), {
          headers: { 'content-type':mime, [HASH]:hash, 'x-content-type-options':'nosniff' }
        });
        await cache.put(url,pack === sharedScripts ? await tagged(response,hash,url) : response);
        prepared(url);
      });
    });
  }
  // 網路短暫中斷時，先讓其他檔案寫完，再補抓少量失敗項目。清單不符、空間不足
  // 和永久錯誤直接中止，讓原本的版本繼續工作。
  const again = [];
  async function download(url, retry) {
    let res;
    try {
      res = await fetch(url, {cache:'no-cache',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
      if (res.status === 408 || res.status >= 500) throw new Error(res.status + ' ' + url);
    } catch (err) {
      if (!retry || self.navigator?.onLine === false || again.length >= 4) throw err;
      again.push(url);
      return;
    }
    if (!res.ok) throw new Error(res.status + ' ' + url);
    await cache.put(url,await tagged(res,KNOWN.get(url),url));
    prepared(url);
  }
  await pool([...missing], 8, url => download(url, true));
  await pool(again, 2, url => download(url, false));

  // 有些瀏覽器在失敗後重註冊時會回收剛寫入的快取。不能只靠 put 成功判斷可離線。
  const savedURLs = new Set((await (await caches.open(CACHE)).keys()).map(r => r.url));
  for (const url of KNOWN.keys()) {
    if (!savedURLs.has(url)) {
      if (!repair) return install(true);
      throw new Error('離線快取不完整');
    }
  }
}
self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if ((/^chizu-[0-9a-f]+$/.test(k) && k !== CACHE) ||
    (PRINT && /^chizu-print-[0-9a-f]{64}$/.test(k) && k !== PRINT_CACHE)) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', (e) => { if (e.data?.type === 'cz-skip') self.skipWaiting(); });
// 直達頁只詢問目前控制芝芝的版本能否打開拼接器。回覆不含版本、帳號或檔案。
self.addEventListener('message', e => {
  if (e.data?.type === 'cz-image-tools' && e.ports?.[0] &&
      KNOWN.has(abs('modules/scan/stitch/view.mjs'))) e.ports[0].postMessage('cz-image-tools');
});

// 繁中及英文讀字包由使用者另行下載。只接收操作名稱，沒有附件、文字或個人設定。
const PRINT=FILES.reader, PRINT_CACHE=PRINT&&'chizu-print-'+PRINT.hash;
const PRINT_URLS=new Set((PRINT?.files||[]).map(([path])=>abs('vendor/tesseract/'+path)));
let changingPrint=false;
async function printStatus(){
  if(!PRINT||typeof DecompressionStream!=='function'||!self.crypto?.subtle)return 'unsupported';
  if(changingPrint)return 'busy';
  if(!await caches.has(PRINT_CACHE))return 'idle';
  const saved=new Set((await (await caches.open(PRINT_CACHE)).keys()).map(r=>r.url));
  return [...PRINT_URLS].every(url=>saved.has(url))?'ready':'idle';
}
async function savePrint(signal){
  const data=await unpack(PRINT,signal);
  if(!data||signal.aborted)throw Error();
  const cache=await caches.open(PRINT_CACHE);
  let start=0;
  // 路徑、長度來自本站的版本清單，解壓前已核對整包 SHA-256。
  for(const [path,size] of PRINT.files){
    if(signal.aborted)throw Error();
    const headers={
      'content-type':path.endsWith('.js')?'text/javascript; charset=utf-8':'application/octet-stream',
      'x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','cache-control':'no-store'
    };
    if(path==='worker.min.js')headers['content-security-policy']="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' data: blob:";
    await cache.put(abs('vendor/tesseract/'+path),new Response(data.subarray(start,start+size),{headers}));
    start+=size;
  }
  if(signal.aborted)throw Error();
}
async function printAction(action,port){
  const state=await printStatus();
  if(action==='status'||state==='unsupported'||state==='busy'||(state==='ready'&&action==='install'))return state;
  if(changingPrint)return 'busy';
  changingPrint=true;
  const ctl=new AbortController();
  const timeout=setTimeout(()=>ctl.abort(),120000);
  port.onmessage=e=>{if(e.data==='cancel')ctl.abort();};
  try{
    if(action==='remove'){
      await caches.delete(PRINT_CACHE);
      return 'idle';
    }
    try{
      await savePrint(ctl.signal);
      return 'ready';
    }catch(error){
      await caches.delete(PRINT_CACHE);
      return error.name==='QuotaExceededError'?'quota':'failed';
    }
  }finally{
    clearTimeout(timeout);
    changingPrint=false;
    port.onmessage=null;
    const pages=await self.clients.matchAll({type:'window'});
    for(const page of pages)if(page.url.startsWith(SCOPE))page.postMessage({type:'cz-print-changed'});
  }
}
self.addEventListener('message',e=>{
  if(e.data?.type!=='cz-print'||!e.ports[0]||!e.source?.url?.startsWith(SCOPE))return;
  const {action}=e.data,port=e.ports[0];
  if(!['status','install','remove'].includes(action))return;
  e.waitUntil(printAction(action,port).catch(()=>'failed').then(state=>{
    port.postMessage({state,bytes:PRINT?.bytes||0});
    port.close();
  }));
});

// 字體切片、餘溫共用的程式：第一次用到時存起來；有舊的先給舊的，背景再更新
async function runtime(req, event, once) { const c = await caches.open(RUN), hit = await c.match(req, { ignoreVary: true }), net = () => fetch(req).then((r) => { if (r.ok && r.type === 'basic') c.put(req, r.clone()).catch(() => {}); return r; }); if (hit) { if (!once) event.waitUntil(net().catch(() => {})); return hit; } return net(); }
async function share(req) { const f = await req.formData(), c = await caches.open(SHARE), files = f.getAll('files').filter((x) => x && x.size), meta = { title: f.get('title') || '', text: f.get('text') || '', url: f.get('url') || '', files: files.map((x) => ({ name: x.name, type: x.type })) }; await Promise.all(files.map((x, i) => c.put(abs('share/' + i), new Response(x, { headers: { 'content-type': x.type || 'application/octet-stream' } })))); await c.put(abs('share/meta'), new Response(JSON.stringify(meta))); return Response.redirect(abs('./?share=1#/inbox'), 303); }
// 財務分享只放記憶體，且必須由起司錢包頁面以單次識別碼領取。沒有存入一般收件箱或 CacheStorage。
const receipts=new Map();
const MAX_SHARE_BYTES=28*1024*1024,MAX_SHARE_FILES=6;
const cleanReceipts=()=>{for(const [k,row] of receipts)if(row.until<Date.now())receipts.delete(k);};
const openWallet=id=>Response.redirect(abs('money.html?intake='+id+'#/ledger'),303);
// 部分 WebKit 版本會把含中文檔名的 File 誤讀成文字，二進位內容也會遺失。
// 只對瀏覽器產生的分享表單重試。暫時替換標頭裡的檔名，仍由原生解析器
// 辨識每個檔案的邊界和類型，不把檔案內容轉成字串。
async function recoverWalletFiles(request,count){
  const type=request.headers.get('content-type');
  const match=type.match(/;\s*boundary=(?:"([^"\r\n]{1,70})"|([^;\s]{1,70}))\s*(?:;|$)/i);
  if(!match)return null;
  const bytes=new Uint8Array(await request.arrayBuffer());
  if(bytes.length>MAX_SHARE_BYTES)return null;
  const header=new TextEncoder().encode('--'+(match[1]||match[2])+'\r\nContent-Disposition: form-data; name="files"; filename="');
  const names=[],decoder=new TextDecoder('utf-8',{fatal:true});
  for(let i=0;i>=0&&names.length<count;i=bytes.indexOf(45,i+1)){
    if(i&&(bytes[i-2]!==13||bytes[i-1]!==10))continue;
    if(!header.every((b,k)=>bytes[i+k]===b))continue;
    const start=i+header.length,end=bytes.indexOf(34,start);
    if(end<start||end-start>4096||bytes[end+1]!==13||bytes[end+2]!==10)return null;
    const name=decoder.decode(bytes.subarray(start,end));
    if(/[\0\r\n]/.test(name))return null;
    names.push(name);
    for(let k=start;k<end;k++)if(bytes[k]>=128)bytes[k]=95;
    i=end;
  }
  if(names.length!==count)return null;
  const fixed=await new Response(bytes,{headers:{'content-type':type}}).formData();
  const files=fixed.getAll('files');
  if(files.length!==count||files.some(file=>!(file instanceof File)))return null;
  return files.map((file,i)=>new File([file],names[i],{type:file.type}));
}
async function receiveMoney(req){
  if(req.mode!=='navigate'||!/^multipart\/form-data\b/i.test(req.headers.get('content-type')||''))
    return new Response('請從系統分享選單開啟錢包。',{status:400});
  cleanReceipts();
  if(+(req.headers.get('content-length')||0)>MAX_SHARE_BYTES)return openWallet('limit');
  const original=req.clone();
  let f,parts;
  try{
    f=await req.formData();
    parts=f.getAll('files');
    if(parts.length>MAX_SHARE_FILES)return openWallet('limit');
    if(parts.some(part=>typeof part==='string')){
      parts=await recoverWalletFiles(original,parts.length);
      if(!parts)return openWallet('empty');
    }
  }finally{
    if(!original.bodyUsed)original.body?.cancel().catch(()=>{});
  }
  const files=parts.filter(x=>x instanceof File&&x.size);
  const words=[f.get('title'),f.get('text')].filter((s,i,a)=>typeof s==='string'&&s.trim()&&a.indexOf(s)===i).join('\n');
  if(files.reduce((n,x)=>n+x.size,0)>25*1024*1024||words.length>100000)return openWallet('limit');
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
// 只有本版另一個入口能提供共用的 body。沿用自己的文件開頭，保留
// 分享接收程式、referrer 設定與安裝資訊。完整結果還要通過 tagged。
async function rebuildEntry(cache, url) {
  const heads = FILES.entryHeads;
  const name = url === abs('money.html') ? 'money.html' : url === abs('index.html') ? 'index.html' : '';
  if (!heads?.[name] || !cache) return;
  const other = name === 'money.html' ? 'index.html' : 'money.html', source = abs(other);
  const page = await cache.match(source);
  if (page?.status !== 200 || page.redirected || page.headers.get(HASH) !== KNOWN.get(source)) return;
  const html = await page.text();
  if (!html.startsWith(heads[other])) return;
  return new Response(heads[name] + html.slice(heads[other].length), {
    headers: {'content-type':'text/html; charset=utf-8'}
  });
}

// 分頁可停留在舊版，直到使用者決定套用更新。一般讀取只查這個版本，
// 不開啟其他快取，也不從等待更新的首頁或分享區隨意挑選同名檔案。
let releaseCache;
async function releaseFile(url, signal) {
  const hash = KNOWN.get(url);
  if (!hash) return;
  const read = name => caches.match(url, {cacheName:name}).catch(() => null);
  const matches = r => r?.status === 200 && !r.redirected && r.headers.get(HASH) === hash;
  // 同一批模組共用一次開啟。快取若被換掉，捨棄舊物件並按名稱重查本版。
  const opening = releaseCache ||= caches.open(CACHE).catch(() => null);
  const current = await opening;
  const saved = await current?.match(url).catch(() => null);
  if (matches(saved)) return saved;
  if (releaseCache === opening) releaseCache = null;
  const found = await read(CACHE);
  if (matches(found)) return found;

  // 瀏覽器可能已回收個別檔案。只在缺檔時檢查同一路徑的其他版本，
  // 再試公開網址。補存前重驗內容，不帶入分享代碼、網址參數或帳號憑證。
  if (!self.crypto?.subtle || signal?.aborted) return;
  const names = await caches.keys().catch(() => []);
  const sources = names.filter(k => k !== CACHE && /^chizu-[0-9a-f]+$/.test(k));
  if (self.navigator?.onLine !== false) sources.push(null);
  // 先取得目前的快取。網路回來時新版可能已接管，不要重新建立已移除的舊版。
  const target = names.includes(CACHE) ? await caches.open(CACHE).catch(() => null) : null;
  async function keep(res) {
    const file = await tagged(res, hash, url);
    if (target) {
      try { await target.put(url, file.clone()); }
      catch { /* 空間不足時仍能使用這次驗證過的檔案。 */ }
    }
    return file;
  }
  try {
    const page = await rebuildEntry(target, url);
    if (page) return await keep(page);
  } catch { /* 共用的部分若不完整，繼續尋找符合版本的原檔。 */ }
  for (const name of sources) {
    if (signal?.aborted) return;
    try {
      const res = name ? await read(name) :
        await fetch(url, {cache:'no-cache', credentials:'omit', redirect:'error', signal});
      if (res?.status !== 200 || res.redirected || (name && !matches(res))) continue;
      return await keep(res);
    } catch { /* 內容不符或來源暫時無法讀取。 */ }
  }
  if (url === abs('../yw-idn.js') || url === abs('../yw-hans.js')) {
    try {
      const res = await recoverShared(url, signal);
      if (res) return await keep(res);
    } catch { /* 共用腳本在本站和分包都無法驗證，不提供拼湊的資料。 */ }
  }
}

async function navigate(req, page) {
  const entry = abs('index.html');
  if (KNOWN.has(page)) {
    const file = await releaseFile(page, req.signal);
    if (file) return file;
  } else {
    try { return await fetch(req); } catch { /* 離線時開啟本版芝芝。 */ }
  }
  // 錢包分享不能交給一般芝芝的檔案接收器。找不到正確入口時保留原網址重試。
  if (page !== entry && page !== abs('money.html')) {
    const file = await releaseFile(entry, req.signal);
    if (file) return file;
  }
  return offlinePage(page === abs('money.html'));
}

// 獨立視窗沒有瀏覽器的重新整理按鈕。這一頁不依賴任何外部檔案，
// 也不把網址寫進 HTML。重試時保留原來的捷徑和仍在有效期內的分享。
function offlinePage(wallet) {
  const nonce = crypto.randomUUID().replaceAll('-', '');
  return new Response(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${wallet ? '小金庫' : '芝芝'} · 離線檔案不完整</title>
    <style nonce="${nonce}">
      body{font:1rem/1.7 system-ui,sans-serif;margin:0;background:#fffaf0;color:#492e18}
      main{max-width:21rem;margin:clamp(0rem,13vh,8rem) auto;padding:1.5rem;text-align:center}
      h1{font-size:1.4rem;margin:.5rem 0}p{margin:0}small{display:block;margin-top:1.25rem;opacity:.8}
      button{width:100%;min-height:3rem;border:0;border-radius:1rem;background:#ffce61;color:#492e18;
        font:inherit;font-weight:650;cursor:pointer;margin-top:1.5rem}
      button:focus-visible{outline:3px solid currentColor;outline-offset:4px}
      @media(prefers-color-scheme:dark){body{background:#261e17;color:#fff1d7}button:focus-visible{outline-color:#fff1d7}}
    </style>
    <main>
      <svg width="104" height="92" viewBox="0 0 104 92" aria-hidden="true" fill="#fff7e9"
        stroke="#66432a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M24 42Q15 34 23 12L37 19Q52 14 67 19L81 12Q89 34 80 42Z"/>
        <path fill="#ffcd59" d="M39 16 53 3 66 17Z"/><path d="M37 29v2m30-2v2m-21 2q3 4 6 0 3 4 6 0"/>
        <rect x="13" y="42" width="78" height="41" rx="10" fill="#ffcf67"/>
        <path d="M91 55H76a8 8 0 0 0 0 16h15q3 0 3-3V58q0-3-3-3Z"/><circle cx="77" cy="63" r="1"/>
        <ellipse cx="32" cy="43" rx="7" ry="5"/><ellipse cx="72" cy="43" rx="7" ry="5"/>
      </svg>
      <h1>離線檔案不完整</h1><p>請連上網路，再重新載入。</p>
      <p>請保留網站資料，避免遺失本機${wallet ? '帳本' : '記錄'}。</p>
      <button type="button">重新載入</button>
      <small>如果仍無法開啟，請關閉芝芝和小金庫的分頁再重開。</small>
    </main>
    <script nonce="${nonce}">document.querySelector('button').addEventListener('click',()=>location.reload())</script></html>`, {
    status:503, headers:{
      'content-type':'text/html; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer',
      'content-security-policy':`default-src 'none'; base-uri 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'`
    }
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url); if (url.origin !== self.location.origin) return;
  if(req.method==='POST'&&url.href===abs('money.html?receive=1')){
    e.respondWith(receiveMoney(req).catch(()=>openWallet('empty')));return;
  }
  if (req.method === 'POST' && url.href === abs('share')) { e.respondWith(share(req)); return; }
  if (req.method !== 'GET' || req.headers.has('range') || req.cache === 'no-store' || url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/files.js')) return;
  const clean = url.origin + url.pathname;
  if (req.mode === 'navigate') {
    if (clean.startsWith(SCOPE)) e.respondWith(navigate(req, clean === SCOPE ? abs('index.html') : clean));
    return;
  }
  if (PRINT_URLS.has(clean)) {
    // 未下載或已移除時不嘗試連外，也不交給一般快取背景更新。
    e.respondWith(caches.match(clean,{cacheName:PRINT_CACHE}).then(r=>r||Response.error()));
    return;
  }
  if (KNOWN.has(clean)) { e.respondWith(releaseFile(clean, req.signal).then(r => r || Response.error())); return; }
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
