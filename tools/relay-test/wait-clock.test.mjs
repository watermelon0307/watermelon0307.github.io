// 等服務商開始回應的上限（index.app.js 的 ywWait，預設 120 秒）跟斷線重送（yw-relay.js 的 ywFx）要互相配合：
//   - 傳完訊息就切走、連線在背景斷掉：回來時要重送，不是直接顯示逾時
//   - 服務商真的一直不回：不管畫面在不在前面，照舊 120 秒逾時
// 用真的 yw-relay.js 和從 index.app.js 切出來的 ywWait；時間、畫面可見與網路是假的。
// 用法：node tools/relay-test/wait-clock.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const APP = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
const RELAY = readFileSync(new URL('../../yw-relay.js', import.meta.url), 'utf8');
const cut = (a, b) => { const i = APP.indexOf(a), j = APP.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return APP.slice(i, j); };
const CODE = RELAY + '\n' + cut('class GC extends Error {', 'function Yf(') + '\n' + cut('function ywWaitMs() {', 'function ywPlan(') + '\nthis.ywWait = ywWait;';
const URL_ = 'https://api.station.test/v1/chat/completions';

// ---- 假的時間
let now = 0, seq = 0;
const timers = new Map();
const vSet = (fn, ms) => { const id = ++seq; timers.set(id, { at: now + (ms || 0), fn }); return id; };
const vClear = (id) => { timers.delete(id); };
const flush = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };
async function advance(ms) {
  const end = now + ms;
  for (;;) {
    let next = null, nid = 0;
    for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next.at)) { next = t; nid = id; }
    if (!next) break;
    timers.delete(nid); now = Math.max(now, next.at); next.fn(); await flush();
  }
  now = end; await flush();
}

function world({ event = true, user = null } = {}) {
  now = 0; timers.clear();
  const listeners = new Set();
  const document = { hidden: false, addEventListener: (t, f) => t === 'visibilitychange' && listeners.add(f), removeEventListener: (t, f) => listeners.delete(f) };
  const w = { sent: 0, mode: 'hang', pending: null, done: null, listeners };
  const win = {
    YOWEN_AUTH_CONFIG: { supabaseUrl: 'https://sb.test', supabasePublishableKey: 'pk' },
    sessionStorage: { getItem: () => null, setItem() {} }, localStorage: { getItem: () => null, setItem() {} },
    location: { href: 'https://app.test/', origin: 'https://app.test' },
    document, Event: event ? Event : undefined, Headers, URL, Promise, JSON, Error, TypeError, DOMException, AbortController, Date: { now: () => now }, Math, Object,
    setTimeout: vSet, clearTimeout: vClear,
    fetch: (url, init = {}) => new Promise((res, rej) => {
      w.sent++;
      const sig = init.signal, ab = () => rej(new DOMException('Aborted', 'AbortError'));
      if (sig) { if (sig.aborted) return ab(); sig.addEventListener('abort', ab, { once: true }); }
      w.pending = { res, rej };
      if (w.mode === 'ok') vSet(() => res(new Response('data: [DONE]\n\n', { status: 200 })), 2000);
    }),
  };
  win.window = win; win.top = win; win.globalThis = win;
  vm.runInNewContext(CODE, win);
  w.setHidden = async (h) => { document.hidden = h; for (const f of [...listeners]) f(); await flush(); };
  win.ywWait((sg) => win.ywFx(URL_, { method: 'POST', signal: sg, body: '{}' }), user, true)
    .then((r) => { w.done = 'ok ' + r.status; }, (e) => { w.done = e.ywWhy === 'timeout' ? 'timeout' : e.name; });
  return w;
}

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log('✓ ' + name); } catch (e) { failed++; console.log('✗ ' + name + ' ── ' + (e && e.message)); }
}

await test('傳完就切走、連線在背景斷掉、三分鐘後回來：重送並成功，不顯示逾時', async () => {
  const w = world();
  await advance(2000); await w.setHidden(true);
  await advance(1000); w.pending.rej(new TypeError('Load failed')); await flush();     // 第 3 秒：連線在背景斷了
  w.mode = 'ok';
  await advance(177000);
  assert.equal(w.done, null, '還在背景：先不算逾時，等她回來');
  assert.equal(w.sent, 1);
  await w.setHidden(false); await advance(10000);
  assert.equal(w.done, 'ok 200', '回來後要重送並成功');
  assert.equal(w.sent, 2);
  assert.equal(w.listeners.size, 0, '不留著監聽');
});

await test('分頁被凍結三分鐘（iOS）：不管回來時先響的是計時器還是斷線，都會重送', async () => {
  for (const order of ['計時器先', '斷線先']) {
    const w = world();
    await advance(2000); await w.setHidden(true);
    now += 178000;                                   // 凍結：這段時間什麼計時器都不跑
    w.mode = 'ok';
    const dead = w.pending;
    if (order === '計時器先') { await w.setHidden(false); await advance(0); dead.rej(new TypeError('Load failed')); await flush(); }
    else { dead.rej(new TypeError('Load failed')); await flush(); await w.setHidden(false); await advance(0); }
    await advance(10000);
    assert.equal(w.done, 'ok 200', order + '：回來後要重送並成功');
    assert.equal(w.sent, 2, order);
  }
});

await test('服務商一直不回、畫面在前面：剛好 120 秒逾時', async () => {
  const w = world();
  await advance(119000);
  assert.equal(w.done, null);
  await advance(1500);
  assert.equal(w.done, 'timeout');
});

await test('服務商一直不回、分頁在背景：照舊 120 秒逾時，不會等到她回來才開始算', async () => {
  const w = world();
  await advance(2000); await w.setHidden(true);
  await advance(119000);
  assert.equal(w.done, 'timeout');
  assert.equal(w.sent, 1);
});

await test('服務商一直不回、每 65 秒切一次分頁：照舊 120 秒逾時', async () => {
  const w = world();
  for (let i = 0; i < 2 && !w.done; i++) { await advance(60000); await w.setHidden(true); await advance(5000); await w.setHidden(false); }
  assert.equal(w.done, 'timeout');
  assert.ok(now <= 130000, '第 ' + now / 1000 + ' 秒');
});

await test('重送之後服務商不回：從重送那一刻起再等 120 秒才逾時', async () => {
  const w = world();
  await advance(1000); w.pending.rej(new TypeError('Failed to fetch')); await flush();   // 畫面在前面，斷了一下
  await advance(1000);                                                                    // 隔 0.8 秒重送
  assert.equal(w.sent, 2);
  await advance(118500);
  assert.equal(w.done, null, '重送後還沒滿 120 秒');
  await advance(2000);
  assert.equal(w.done, 'timeout');
});

await test('在背景等重送時按停止：馬上取消', async () => {
  const user = new AbortController();
  const w = world({ user: user.signal });
  await advance(1000); await w.setHidden(true); w.pending.rej(new TypeError('Load failed')); await flush();
  await advance(200000);
  assert.equal(w.done, null);
  user.abort(); await flush();
  assert.equal(w.done, 'AbortError');
  assert.equal(w.listeners.size, 0);
});

await test('兩個檔案版本對不上（沒有 Event）：退回原本的行為，不會壞掉', async () => {
  const w = world({ event: false });
  await advance(2000); await w.setHidden(true);
  await advance(1000); w.pending.rej(new TypeError('Load failed')); await flush();
  await advance(118000);
  assert.equal(w.done, 'timeout');
});

console.log(failed ? failed + ' 項沒過' : '全部通過');
process.exit(failed ? 1 : 0);
