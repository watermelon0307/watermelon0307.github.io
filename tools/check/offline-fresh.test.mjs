// sw.js 的「確認過就不再重問」、網路卡住與限流時改用本機那一份。用隔離的 Cache Storage 與假的伺服器。
// 1. 伺服器回 304（沒變）之後，十分鐘內同一個檔案不再問；過了才問。
// 2. 這份紀錄寫進快取，worker 重新啟動後還在；換版（VERSION 不同）不沿用。
// 3. 閒置時的整批預存：一小時內確認過的不再整批重問。
// 4. 頁面拿到新版：之前的確認全部不算。新內容沒存成、檔案不見了：那個檔案的確認拿掉。
// 5. 這台有存、伺服器遲遲不回：等到上限就先用存的；晚到的新內容照樣存起來。
// 6. 限流（429）、逾時（408）：有存就用存的。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const scope = 'https://example.invalid/';
const source = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
const MIN = 60000;
let now = Date.parse('2026-12-17T08:00:00Z');
const fakeDate = class extends Date { static now() { return now; } };

function file(body, {etag = '"v1"', date = now, status = 200, policy = '', type = 'text/javascript'} = {}) {
  const r = new Response(status === 304 ? null : body, {status, headers: {ETag: etag, Date: new Date(date).toUTCString(), 'Content-Type': type, 'Cache-Control': policy}});
  Object.defineProperty(r, 'type', {value: 'basic'});
  return r;
}
// 伺服器：每個網址一個版本（etag）。帶著同一個 etag 來問就回 304。
function makeServer() {
  const server = {log: [], etag: new Map(), status: new Map(), policy: new Map(), stalled: new Map(), body: new Map()};
  server.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const headers = init.headers || {};
    const tag = server.etag.get(url) || '"v1"';
    const conditional = headers['If-None-Match'] != null;
    server.log.push({url, conditional});
    const answer = () => {
      const forced = server.status.get(url);
      if (forced) return file('錯誤', {status: forced, etag: tag});
      if (conditional && headers['If-None-Match'] === tag) return file(null, {status: 304, etag: tag});
      return file(server.body.get(url) || '內容 ' + tag, {etag: tag, policy: server.policy.get(url) || '', type: url.endsWith('.html') ? 'text/html' : 'text/javascript'});
    };
    if (server.stalled.has(url)) return new Promise(resolve => { server.stalled.set(url, () => resolve(answer())); });
    return Promise.resolve(answer());
  };
  server.count = (test = () => true) => server.log.filter(x => test(x.url)).length;
  server.reset = () => { server.log.length = 0; };
  return server;
}
// 一份 Cache Storage 可以給好幾個先後啟動的 worker 共用（模擬 worker 被系統收掉再啟動）。
function makeStorage() {
  const stores = new Map();
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const items = stores.get(name);
    return {put: async (k, v) => { items.set(typeof k === 'string' ? k : k.url, v); }, match: async k => items.get(typeof k === 'string' ? k : k.url)?.clone(),
      keys: async () => [...items.keys()], delete: async k => items.delete(k)};
  };
  return {stores, caches: {open, keys: async () => [...stores.keys()], delete: async name => stores.delete(name), match: async () => null}};
}
function startWorker(storage, server, text = source) {
  const listeners = {};
  const worker = {registration: {scope}, location: new URL(scope), navigator: {onLine: true, storage: {estimate: async () => ({quota: 100, usage: 10})}},
    clients: {claim: async () => {}}, addEventListener(name, fn) { listeners[name] = fn; }};
  // 等待縮成幾毫秒；NET_WAIT（4 秒）在這裡是 5 毫秒。
  const quick = (fn, ms) => setTimeout(fn, Math.min(ms, 5));
  const names = vm.runInNewContext(text + '\n;({SHELL, PAGES, WARM_LIST, VERSION, CHECKED: typeof CHECKED === "undefined" ? "" : CHECKED})',
    {self: worker, caches: storage.caches, fetch: server.fetch, URL, Response, Headers, Date: fakeDate, navigator: worker.navigator, setTimeout: quick, clearTimeout, AbortController}, {filename: 'sw.js'});
  async function send(request) {
    let response;
    const pending = [];
    const event = {request, waitUntil(p) { pending.push(Promise.resolve(p).catch(() => {})); }, respondWith(p) { response = p; }};
    listeners.fetch(event);
    const r = await response;
    for (let seen = 0; seen < pending.length;) { seen = pending.length; await Promise.all(pending); }
    return r;
  }
  return {names,
    asset: (path, cache = 'default') => send({url: scope + path, method: 'GET', cache, mode: 'no-cors', destination: 'script', headers: new Headers()}),
    page: path => send({url: scope + path, method: 'GET', cache: 'default', mode: 'navigate', destination: 'document', headers: new Headers()}),
    async message(data) { const jobs = []; listeners.message({data, waitUntil(job) { jobs.push(job); }}); await Promise.all(jobs); },
    async activate() { const jobs = []; listeners.activate({waitUntil(job) { jobs.push(job); }}); await Promise.all(jobs); }};
}
// 把一批檔案放進快取，日期是兩小時前（就像很久以前安裝的）。
async function seed(storage, cacheName, paths, date = now - 120 * MIN) {
  const cache = await storage.caches.open(cacheName);
  for (const path of paths) await cache.put(scope + path, file('舊內容', {date, type: path.endsWith('.html') ? 'text/html' : 'text/javascript'}));
}
const is = path => url => url === scope + path;

// ---- 1、2：304 之後十分鐘內不再問；重新啟動後還記得 ----
{
  const storage = makeStorage(), server = makeServer();
  let w = startWorker(storage, server);
  await seed(storage, w.names.PAGES, ['os/bridge.js', 'os/kit.js']);
  for (let i = 0; i < 3; i++) assert.equal((await w.asset('os/bridge.js')).status, 200);
  const asked = server.count(is('os/bridge.js'));
  console.log('  同一個檔案連續載入三次，問伺服器的次數：' + asked);
  assert.equal(asked, 1, '第一次確認沒變之後，十分鐘內不再問');
  // worker 被收掉再啟動：紀錄還在。
  w = startWorker(storage, server);
  server.reset();
  now += 5 * MIN;
  assert.equal((await w.asset('os/bridge.js')).status, 200);
  assert.equal(server.count(), 0, '重新啟動後還記得五分鐘前確認過');
  // 十分鐘過了：再問一次，然後又安靜十分鐘。
  now += 6 * MIN;
  await w.asset('os/bridge.js');
  await w.asset('os/bridge.js');
  assert.equal(server.count(is('os/bridge.js')), 1);
  // 頁面要求重新載入（reload）：照它的意思問。
  server.reset();
  await w.asset('os/bridge.js', 'no-cache');
  assert.equal(server.count(), 1);
  // 換版：新版本不沿用舊版本的紀錄，啟用時把舊的丟掉。
  if (w.names.CHECKED) {
    assert.ok(storage.stores.has(w.names.CHECKED));
    const next = startWorker(storage, server, source.replace(/const VERSION = "[^"]+"/, 'const VERSION = "next-version"'));
    assert.notEqual(next.names.CHECKED, w.names.CHECKED);
    await next.activate();
    assert.equal(storage.stores.has(w.names.CHECKED), false, '舊版本的確認紀錄在啟用新版時刪掉');
  }
  console.log('✓ 確認過沒變的檔案十分鐘內不再問，紀錄跨 worker 重新啟動保留、換版不沿用');
}

// ---- 3：閒置時的整批預存 ----
{
  const storage = makeStorage(), server = makeServer();
  let w = startWorker(storage, server);
  const list = [...w.names.WARM_LIST].map(url => url.slice(scope.length));
  await seed(storage, w.names.SHELL, list);
  await w.message({type: 'yw-warm'});
  const first = server.count();
  server.reset();
  now += 3 * MIN;
  w = startWorker(storage, server);   // 下一次開機
  await w.message({type: 'yw-warm'});
  const second = server.count();
  console.log(`  整批預存問伺服器的次數：第一次 ${first}，三分鐘後下一次開機 ${second}（清單 ${list.length} 個）`);
  assert.equal(first, list.length);
  assert.equal(second, 0, '一小時內確認過的不再整批重問');
  // 這些檔案接著被頁面載入：也不用再問。
  server.reset();
  await w.asset(list[0]);
  assert.equal(server.count(), 0);
  now += 61 * MIN;
  server.reset();
  await w.message({type: 'yw-warm'});
  assert.equal(server.count(), list.length, '過了一小時才整批再確認');
  console.log('✓ 整批預存：一小時內確認過的不重問');
}

// ---- 4：新版與存不下來 ----
{
  const storage = makeStorage(), server = makeServer();
  const w = startWorker(storage, server);
  await seed(storage, w.names.PAGES, ['os/Notes.dc.html', 'os/a.js', 'os/b.js']);
  await w.asset('os/a.js');
  await w.asset('os/b.js');
  server.reset();
  await w.asset('os/a.js');
  assert.equal(server.count(), 0);
  // 頁面有新版：兩分鐘內每個檔案都重問；兩分鐘之後也不能拿「之前確認過」當理由不問。
  server.etag.set(scope + 'os/Notes.dc.html', '"v2"');
  assert.equal((await w.page('os/Notes.dc.html')).status, 200);
  now += 3 * MIN;
  server.reset();
  await w.asset('os/a.js');
  assert.equal(server.count(is('os/a.js')), 1, '頁面換版之後，之前的確認不算');
  // 新內容不准存（no-store）：這台留著的是舊檔，不能當成確認過。
  server.etag.set(scope + 'os/b.js', '"v2"');
  server.policy.set(scope + 'os/b.js', 'no-store');
  await w.asset('os/b.js');
  server.reset();
  const again = await w.asset('os/b.js');
  assert.equal(server.count(is('os/b.js')), 1, '新內容沒存成：下一次還是要問');
  assert.equal(await again.text(), '內容 "v2"');
  // 檔案在伺服器上不見了（404）：照實交給頁面，確認紀錄拿掉。
  await w.asset('os/a.js');
  server.status.set(scope + 'os/a.js', 404);
  now += 11 * MIN;
  assert.equal((await w.asset('os/a.js')).status, 404);
  server.status.delete(scope + 'os/a.js');
  server.reset();
  await w.asset('os/a.js');
  assert.equal(server.count(is('os/a.js')), 1);
  console.log('✓ 頁面換版、新內容沒存成、檔案不見：都不會把舊檔當成剛確認過');
}

// ---- 5：伺服器遲遲不回 ----
{
  const storage = makeStorage(), server = makeServer();
  const w = startWorker(storage, server);
  await seed(storage, w.names.PAGES, ['os/Notes.dc.html', 'os/slow.js']);
  // 檔案：等到上限，先交出存的那份。
  server.etag.set(scope + 'os/slow.js', '"v2"');
  server.stalled.set(scope + 'os/slow.js', null);
  let done = false;
  const pending = w.asset('os/slow.js').then(r => { done = true; return r; });
  await new Promise(resolve => setTimeout(resolve, 60));
  const release = server.stalled.get(scope + 'os/slow.js');
  server.stalled.delete(scope + 'os/slow.js');
  // 回應在交出舊檔之後才到：照樣存起來。
  release?.();
  const old = await pending;
  assert.equal(await old.text(), '舊內容', '網路卡住時先用存的那份');
  now += 11 * MIN;
  server.reset();
  const fresh = await w.asset('os/slow.js');
  assert.equal(await fresh.text(), '內容 "v2"', '晚到的新內容已經存起來');
  // 頁面：同樣先開存的那份；晚到的新版存起來，下次打開就是新的。
  server.etag.set(scope + 'os/Notes.dc.html', '"v2"');
  server.stalled.set(scope + 'os/Notes.dc.html', null);
  const opening = w.page('os/Notes.dc.html');
  await new Promise(resolve => setTimeout(resolve, 60));
  const releasePage = server.stalled.get(scope + 'os/Notes.dc.html');
  server.stalled.delete(scope + 'os/Notes.dc.html');
  releasePage?.();
  assert.equal(await (await opening).text(), '舊內容');
  assert.equal(await (await w.page('os/Notes.dc.html')).text(), '內容 "v2"');
  // 沒存過的檔案沒有東西可以先用：照舊等伺服器。
  server.stalled.set(scope + 'os/new.js', null);
  let got = null;
  const first = w.asset('os/new.js').then(r => { got = r; });
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(got, null, '沒存過的不會被上限打斷');
  server.stalled.get(scope + 'os/new.js')();
  server.stalled.delete(scope + 'os/new.js');
  await first;
  assert.equal(got.status, 200);
  assert.equal(done, true);
  console.log('✓ 這台有存、伺服器遲遲不回：先用存的，晚到的新內容照樣存起來');
}

// ---- 6：限流與逾時 ----
{
  const storage = makeStorage(), server = makeServer();
  const w = startWorker(storage, server);
  await seed(storage, w.names.PAGES, ['os/Notes.dc.html', 'os/a.js']);
  for (const status of [429, 408, 503]) {
    server.status.set(scope + 'os/a.js', status);
    server.status.set(scope + 'os/Notes.dc.html', status);
    assert.equal((await w.asset('os/a.js')).status, 200, status + '：檔案用存的那份');
    assert.equal((await w.page('os/Notes.dc.html')).status, 200, status + '：頁面用存的那份');
  }
  // 沒存過的照實交回。
  server.status.set(scope + 'os/none.js', 429);
  assert.equal((await w.asset('os/none.js')).status, 429);
  console.log('✓ 限流（429）、逾時（408）、伺服器出錯：有存就用存的');
}
