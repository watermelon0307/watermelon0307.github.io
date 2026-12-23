// 對外連線的節點：送什麼、送去哪、回應太大、被擋、機密只在送出那一刻換上。全部用假的 fetch，不會真的連出去。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLab } from './flow-nodes-kit.mjs';

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>站</title>${[3, 2, 1].map((n) => `<item><title>第 ${n} 篇</title><link>https://blog.example.com/${n}</link><guid>g${n}</guid><description>&lt;p&gt;內文 ${n}&lt;/p&gt;</description><pubDate>${new Date(Date.now() - n * 3600e3).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;

test('天氣：先查地名、只送地點、下雨會提醒；找不到地方與沒網路說白話', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const day = new Date().toLocaleDateString('sv'), sky = { daily: { time: [day], weather_code: [61], temperature_2m_max: [21.4], temperature_2m_min: [16.2], precipitation_probability_max: [70], precipitation_sum: [6], sunrise: [day + 'T06:35'], sunset: [day + 'T17:10'], wind_speed_10m_max: [12], uv_index_max: [3], apparent_temperature_max: [21], apparent_temperature_min: [15] }, timezone: 'Asia/Taipei' };
    T.net({ 'geocoding-api.open-meteo.com': { results: [{ name: '台北', latitude: 25.05, longitude: 121.53, country: '台灣', admin1: '台北市' }] }, 'api.open-meteo.com': sky }); const say = await T.preview('weather.forecast', { place: '台北' }), ok = await T.run('weather.forecast', { place: '台北' }), urls = T.calls.map((c) => c.url);
    T.net({ 'geocoding-api.open-meteo.com': { results: [] } }); const lost = await T.fail('weather.forecast', { place: '不存在的地方啊' }); T.net({}); const dead = await T.fail('weather.forecast', { place: '高雄' }); return { say, ok, urls, lost, dead, none: await T.fail('weather.forecast', {}) };
  });
  assert.match(r.say, /open-meteo\.com/); assert.equal(r.ok.rain, 70); assert.match(r.ok.text, /台北.*雨.*70%/); assert.ok(r.urls.every((u) => /open-meteo\.com/.test(u))); assert.match(r.lost.message, /查不到/); assert.match(r.dead.message, /連不到|網路|連線/); assert.match(r.none.message, /地點|地方/);
}));

test('連到網址：方式、標頭、參數、內容、自動認格式；錯誤狀態、被瀏覽器擋、不是 https', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    T.net({ 'api.example.com/items': () => ({ ok: true, n: 3 }), 'api.example.com/missing': () => new Response('{"error":"no"}', { status: 404, headers: { 'content-type': 'application/json' } }), 'api.example.com/plain': '純文字' });
    const get = await T.run('http.request', { url: 'https://api.example.com/items', query: { page: 2 }, headers: { 'X-A': 'b' } }), first = { ...T.calls[0] }, post = await T.run('http.request', { method: 'POST', url: 'https://api.example.com/items', body: '{"title":"{{trigger.t}}"}' }, { trigger: { t: '嗨' } }), second = { ...T.calls[1] }, text = await T.run('http.request', { url: 'https://api.example.com/plain' });
    const miss = await T.fail('http.request', { url: 'https://api.example.com/missing' }), soft = await T.run('http.request', { url: 'https://api.example.com/missing', anyStatus: true }), blocked = await T.fail('http.request', { url: 'https://closed.example.com/x' }), plain = await T.fail('http.request', { url: 'http://api.example.com/items' }), odd = await T.fail('http.request', { url: 'ftp://x' }), none = await T.fail('http.request', {});
    return { get, first, post, second, text, miss, soft, blocked, plain, odd, none, local: await T.fail('http.request', { url: 'http://localhost:9/x' }), perm: [T.nodeType('http.request').perm({ url: 'https://api.example.com/a' }), T.N.permInfo('network.request:api.example.com').name] };
  });
  assert.deepEqual([r.get.status, r.get.data.n], [200, 3]); assert.match(r.first.url, /page=2/); assert.equal(r.first.headers['x-a'], 'b'); assert.deepEqual([r.second.method, JSON.parse(r.second.body).title], ['POST', '嗨']); assert.equal(r.text.text, '純文字'); assert.match(r.miss.message, /404|找不到/); assert.equal(r.soft.status, 404);
  assert.match(r.blocked.message, /沒有開放網頁直接連線|連不到/); assert.match(r.plain.message, /https/); assert.ok(r.odd && r.none); assert.ok(!/https 開頭/.test(r.local.message), '本機網址可以用 http'); assert.equal(r.perm[0], 'network.request:api.example.com'); assert.match(r.perm[1], /api\.example\.com/);
}));

test('機密：流程和紀錄裡只有名稱，只送到允許的主機', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const { secrets } = await import('/chizu/core/secrets.mjs'); await secrets.set('測試金鑰', 'sk-very-secret-123', { hosts: ['api.example.com'] }); T.net({ 'example.com': () => ({ ok: true }) });
    const p = { url: 'https://api.example.com/x', headers: { Authorization: 'Bearer {{secret:測試金鑰}}' } }, ok = await T.run('http.request', p), sent = T.calls[0].headers.authorization, say = await T.preview('http.request', p); T.calls.length = 0; const other = await T.fail('http.request', { ...p, url: 'https://evil.example.com/x' }); return { sent, seen: JSON.stringify(ok) + say, other, out: T.calls.length };
  });
  assert.equal(r.sent, 'Bearer sk-very-secret-123'); assert.ok(!r.seen.includes('sk-very-secret')); assert.match(r.seen, /測試金鑰/); assert.match(r.other.message, /[\u4e00-\u9fff]/); assert.equal(r.out, 0, '不允許的主機根本不會送出去');
}));

test('回應太大會停下來，不會把整份吃進記憶體', () => withLab(async (page) => {
  const r = await page.evaluate(async () => { T.net({ 'big.example.com': () => new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1024 * 1024).fill(97)); } }), { headers: { 'content-type': 'text/plain' } }) }); const t = performance.now(), out = await T.run('http.request', { url: 'https://big.example.com/x' }).then((x) => ({ n: x.text.length, logs: x.logs }), (e) => ({ message: e.message })); return { ...out, ms: performance.now() - t }; });
  assert.ok(r.message ? /太大/.test(r.message) : r.n < 30e6, JSON.stringify(r).slice(0, 200)); assert.ok(r.ms < 15000);
}));

test('讀訂閱：新的在前、去掉 HTML、只看最近幾天；不是訂閱源時說清楚', () => withLab(async (page) => {
  const r = await page.evaluate(async (RSS) => { T.net({ 'blog.example.com/feed': () => new Response(RSS, { headers: { 'content-type': 'application/rss+xml' } }), 'blog.example.com/page': '<html><body>一般網頁</body></html>' }); return { ok: await T.run('rss.read', { url: 'https://blog.example.com/feed', limit: 2 }), bad: await T.fail('rss.read', { url: 'https://blog.example.com/page' }), none: await T.fail('rss.read', {}) }; }, RSS);
  assert.deepEqual(r.ok.items.map((i) => i.title), ['第 1 篇', '第 2 篇']); assert.equal(r.ok.items[0].text.trim(), '內文 1'); assert.match(r.ok.text, /第 1 篇/); assert.match(r.bad.message, /[\u4e00-\u9fff]/); assert.match(r.none.message, /網址/);
}));
