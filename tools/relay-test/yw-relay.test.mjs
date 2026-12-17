// yw-relay.js（自訂中轉站被 CORS 擋下時改走 relay）的測試：在 Node 裡用假的瀏覽器環境跑，不連網。
//   node tools/relay-test/yw-relay.test.mjs
// 檢查：直連成功就不走 relay；被 CORS 擋（TypeError）改走 relay，帶登入憑證；
// relay 回「沒登入」（401＋X-Warmth-Relay-Error: login）要變成清楚的錯誤（ywRelay = 'auth'），不能當成中轉站的 401；
// 中轉站自己回的 401（金鑰錯）照原樣交給呼叫的人。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../../yw-relay.js', import.meta.url), 'utf8');
const RELAY = 'https://sb.test/functions/v1/relay';
function boot(opt) {
  const calls = [];
  const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const win = {
    YOWEN_AUTH_CONFIG: { supabaseUrl: 'https://sb.test', supabasePublishableKey: 'sb_publishable_x' },
    YowenID: opt.token === undefined ? undefined : { accessToken: async () => opt.token },
    sessionStorage: store(), localStorage: store(), location: { href: 'https://watermelon0307.github.io/', origin: 'https://watermelon0307.github.io' },
    fetch: async (url, init = {}) => {
      const h = new Headers(init.headers || {});
      calls.push({ url: String(url), auth: h.get('authorization'), to: h.get('x-relay-to'), key: h.get('x-relay-key') });
      if (String(url) === RELAY) return opt.relay(h);
      return opt.direct(String(url), init);
    },
    Headers, URL, Promise, setTimeout, clearTimeout, JSON, Error, TypeError, DOMException, atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  };
  if (opt.date) win.Date = opt.date;
  if (opt.need) win.sessionStorage.setItem('warmth.relay.need', JSON.stringify(opt.need));
  win.window = win; win.top = win;
  vm.runInNewContext(SRC, win);
  return { fx: win.ywFx, calls, need: () => JSON.parse(win.sessionStorage.getItem('warmth.relay.need') || '{}') };
}
const cors = () => { throw new TypeError('Load failed'); };
const R = (status, body, hd = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...hd } });
const URL1 = 'https://relay.example.com/v1/chat/completions';
const init = { method: 'POST', headers: { Authorization: 'Bearer sk-user', 'Content-Type': 'application/json' }, body: '{}' };

// 直連成功：不走 relay
{
  const { fx, calls } = boot({ token: 'jwt-user', direct: async () => R(200, { ok: 1 }), relay: async () => assert.fail('不該走 relay') });
  assert.equal((await fx(URL1, init)).status, 200);
  assert.equal(calls.length, 1);
}
// 被 CORS 擋：改走 relay，帶登入憑證；中轉站的金鑰放在 X-Relay-Key
{
  const { fx, calls } = boot({ token: 'jwt-user', direct: cors, relay: async () => R(200, { ok: 1 }, { 'x-warmth-relay': '2' }) });
  assert.equal((await fx(URL1, init)).status, 200);
  const rc = calls.find((c) => c.url === RELAY);
  assert.equal(rc.auth, 'Bearer jwt-user'); assert.equal(rc.key, 'Bearer sk-user'); assert.equal(rc.to, URL1);
}
// relay 說沒登入：清楚的錯誤，不是中轉站的 401
for (const token of ['', 'jwt-expired']) {
  const { fx } = boot({ token, direct: cors, relay: async () => R(401, { error: { message: '要先登入', code: 'login' } }, { 'x-warmth-relay': '2', 'x-warmth-relay-error': 'login' }) });
  await assert.rejects(fx(URL1, init), (e) => e.ywRelay === 'auth' && /登入/.test(e.message) && /金鑰不用改/.test(e.message), '沒登入（token=' + JSON.stringify(token) + '）');
}
// 中轉站自己回 401（金鑰錯）：照原樣交給呼叫的人
{
  const { fx } = boot({ token: 'jwt-user', direct: cors, relay: async () => R(401, { error: { message: 'invalid api key' } }, { 'x-warmth-relay': '2' }) });
  const r = await fx(URL1, init);
  assert.equal(r.status, 401); assert.equal((await r.json()).error.message, 'invalid api key');
}
// relay 自己擋下的其他原因（例如每天的上限）：照原樣交給呼叫的人，App 會顯示 message
{
  const { fx } = boot({ token: 'jwt-user', direct: cors, relay: async () => R(429, { error: { message: '今天的轉送次數用完了', code: 'daily' } }, { 'x-warmth-relay': '2', 'x-warmth-relay-error': 'daily' }) });
  const r = await fx(URL1, init);
  assert.equal(r.status, 429); assert.match((await r.json()).error.message, /今天的轉送次數/);
}
// relay 沒部署（沒有 x-warmth-relay）：照舊說 relay 還沒部署
{
  const { fx } = boot({ token: 'jwt-user', direct: cors, relay: async () => R(404, { msg: 'not found' }) });
  await assert.rejects(fx(URL1, init), (e) => e.ywRelay === 'missing');
}
// 沒有 relay 標頭時，區分暫時錯誤與缺少部署。不要洩漏上游本文，也不重送。
for (const [status, kind] of [[408, 'timeout'], [429, 'rate'], [502, 'server'], [503, 'server'], [504, 'timeout'], [546, 'server'], [200, 'unreachable']]) {
  const { fx, calls } = boot({ token: 'jwt-user', direct: cors, relay: async () => R(status, { message: 'private-body' }) });
  await assert.rejects(fx.viaRelay(URL1, init), e => e.ywRelay === kind && e.status === status && !/部署|private-body/.test(e.message));
  assert.equal(calls.length, 1);
}
// 確定要走轉送的網域只記 15 分鐘：期間內直接走 relay，過了再直接試一次（網路晃兩下被誤判的會自己恢復）
{
  let now = Date.parse('2026-12-17T08:00:00Z'), blocked = true;
  const date = class extends Date { static now() { return now; } };
  const { fx, calls, need } = boot({ token: 'jwt-user', date, direct: async () => { if (blocked) throw new TypeError('Load failed'); return R(200, { ok: 1 }); },
    relay: async () => R(200, { ok: 1 }, { 'x-warmth-relay': '2' }) });
  assert.equal((await fx(URL1, init)).status, 200);
  assert.deepEqual(calls.map((c) => (c.url === RELAY ? 'relay' : 'direct')), ['direct', 'direct', 'relay']);
  assert.equal(need()['relay.example.com'], now);
  calls.length = 0; now += 5 * 60 * 1000;
  await fx(URL1, init);
  assert.deepEqual(calls.map((c) => (c.url === RELAY ? 'relay' : 'direct')), ['relay'], '15 分鐘內直接走 relay');
  calls.length = 0; now += 11 * 60 * 1000; blocked = false;
  await fx(URL1, init);
  assert.deepEqual(calls.map((c) => (c.url === RELAY ? 'relay' : 'direct')), ['direct'], '過了 15 分鐘先直接試');
}
// 舊版記下的 1（整段期間都走 relay）當作過期：不用重開分頁就恢復直連
{
  const { fx, calls } = boot({ token: 'jwt-user', need: { 'relay.example.com': 1 }, direct: async () => R(200, { ok: 1 }), relay: async () => assert.fail('不該走 relay') });
  assert.equal((await fx(URL1, init)).status, 200);
  assert.equal(calls.length, 1);
}
// relay 自己擋下的（這裡是每天的上限）：照原樣交回，但不記成「這個網域要走轉送」
{
  const { fx, need } = boot({ token: 'jwt-user', direct: cors, relay: async () => R(429, { error: { message: '今天的轉送次數用完了', code: 'daily' } }, { 'x-warmth-relay': '2', 'x-warmth-relay-error': 'daily' }) });
  assert.equal((await fx(URL1, init)).status, 429);
  assert.deepEqual(need(), {});
}
// 餘溫自己的後端（官方模型）連不上：照實回報，不改走 relay；就算之前被記成要轉送也直接打
{
  const OFFICIAL = 'https://sb.test/functions/v1/llm/v1/chat/completions';
  let down = true;
  const { fx, calls, need } = boot({ token: 'jwt-user', need: { 'sb.test': Date.now() }, direct: async () => { if (down) throw new TypeError('Load failed'); return R(200, { ok: 1 }); },
    relay: async () => assert.fail('官方模型不該走 relay') });
  await assert.rejects(fx(OFFICIAL, init), (e) => e instanceof TypeError);
  assert.equal(calls.length, 2, '直接打兩次就回報');
  down = false; calls.length = 0;
  assert.equal((await fx(OFFICIAL, init)).status, 200);
  assert.deepEqual(calls.map((c) => c.url), [OFFICIAL]);
  assert.equal(need()['sb.test'] > 1, true);   // 沒有新增或改寫紀錄
}
console.log('yw-relay ok');
