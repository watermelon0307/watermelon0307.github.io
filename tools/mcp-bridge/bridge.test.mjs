// node tools/mcp-bridge/bridge.test.mjs — 啟動真的 bridge.mjs，包一台假的 stdio Server（fixtures/fake-stdio-server.mjs），
// 照瀏覽器的方式打 HTTP：握手、編號、中文、取消、反問、token。不連外網。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BRIDGE = process.env.BRIDGE || join(here, 'bridge.mjs');
const PORT = 18000 + Math.floor(Math.random() * 1000);
const URL_ = 'http://127.0.0.1:' + PORT + '/mcp';
const TOKEN = 'test-token';
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓ ' + m); };

// 橋接器應讀到自己的金鑰，但第三方 stdio 子程序不能繼承它。
const fixture = new URL('./fixtures/fake-stdio-server.mjs', import.meta.url);
const fakeKey = 'fake-key-testing-only';
const launch = 'if (process.env.WARMTH_BRIDGE_TOKEN) throw Error("bridge token leaked"); console.error("ak=" + process.env.BAIDU_MAPS_API_KEY); await import(' + JSON.stringify(fixture.href) + ')';
const br = spawn(process.execPath, [BRIDGE, '--port', String(PORT), '--origin', 'https://watermelon0307.github.io,capacitor://localhost,https://localhost', '--timeout', '5', '--', process.execPath, '--input-type=module', '-e', launch], {
  stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, WARMTH_BRIDGE_TOKEN: TOKEN, BAIDU_MAPS_API_KEY: fakeKey }
});
let log = '';
br.stderr.setEncoding('utf8');
await new Promise((res, rej) => { br.stderr.on('data', (c) => { log += c; if (log.includes('已啟動')) res(); }); br.on('exit', () => rej(new Error('橋接器起不來：' + log))); setTimeout(() => rej(new Error('橋接器起不來：' + log)), 8000); });

const post = (msg, o = {}) => fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (o.token || TOKEN) }, body: JSON.stringify(msg), signal: o.signal });
const rpc = async (msg, o) => { const r = await post(msg, o); return r.status === 202 ? null : r.json(); };
const call = (id, name, args, o) => rpc({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args || {} } }, o);
const text = (m) => m && m.result && m.result.content && m.result.content[0].text;

try {
  const options = origin => fetch(URL_, { method:'OPTIONS', headers:{ Origin:origin } });
  const allowed = await options('https://watermelon0307.github.io');
  ok(allowed.status === 204 && allowed.headers.get('Access-Control-Allow-Origin') === 'https://watermelon0307.github.io', '允許正式站的預檢請求');
  for (const app of ['capacitor://localhost','https://localhost']) {
    const res = await options(app);
    ok(res.status === 204 && res.headers.get('Access-Control-Allow-Origin') === app, '允許餘溫 App 預檢');
  }
  ok((await options('https://localhost.example.org')).status === 403, '拒絕非允許來源');
  ok((await options('https://other.example')).status === 403, '其他網站無法預檢');
  ok((await fetch(URL_, { headers:{ Origin:'null', Authorization:'Bearer ' + TOKEN } })).status === 403, '即使有 Token 也不接受不明網頁來源');

  // 1. 沒帶 token
  ok((await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { token: 'wrong' })).status === 401, '沒帶對 token 回 401');

  // 2. 瀏覽器沒握手（例如橋接器重開過、頁面還開著）就直接叫工具：照樣叫得動
  const first = await call(1, 'echo', { n: 2, tag: '#a' });
  ok(text(first) === '抖抖#a', '沒握手直接 tools/call 也叫得動（橋接器自己握過手）：' + JSON.stringify(first).slice(0, 120));
  ok(first.id === 1, '回應的編號是用戶端自己的編號');
  const echoed = text(await call(2, 'echo', { tag: '?ak=' + fakeKey }));
  ok(echoed.includes('?ak=[已隱藏]') && log.includes('ak=[已隱藏]') && !log.includes(fakeKey), '服務的明文金鑰不出現在回應和日誌');

  // 3. 用戶端握手：回同一份結果，不會叫那台 Server 再握一次
  const init = await rpc({ jsonrpc: '2.0', id: 'i1', method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
  ok(init.id === 'i1' && init.result && init.result.serverInfo.name === 'fake', '用戶端的 initialize 回橋接器握手的結果');
  ok((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' })) === null, 'notifications/initialized 回 202');

  // 4. 兩個分頁都用編號 7、同時叫：各拿各的
  const [a, b] = await Promise.all([call(7, 'slow', { ms: 300, tag: 'A' }), call(7, 'slow', { ms: 50, tag: 'B' })]);
  ok(text(a) === 'slow:A' && text(b) === 'slow:B' && a.id === 7 && b.id === 7, '同一個編號同時叫，兩邊拿到自己的結果（' + text(a) + '／' + text(b) + '）');

  // 5. 很長的中文：多位元組字落在任何切點都不會壞
  for (const pad of [0, 1, 2]) {
    const big = await call(10 + pad, 'echo', { n: 40000, pad, tag: '#end' });
    const t = text(big) || '';
    ok(t.length === pad + 40000 + 4 && !t.includes('�') && t.endsWith('#end'), '12 萬位元組的中文（前面墊 ' + pad + ' 個字）沒有亂碼');
  }

  // 6. 瀏覽器等不及先斷線：橋接器叫那台 Server 取消
  const ac = new AbortController();
  const p = call(20, 'slow', { ms: 2000, tag: 'gone' }, { signal: ac.signal }).catch((e) => e.name);
  setTimeout(() => ac.abort(), 150);
  ok((await p) === 'AbortError', '瀏覽器斷線');
  await new Promise((r) => setTimeout(r, 200));
  let st = JSON.parse(text(await call(21, 'stats')));
  ok(st.cancelled.length === 1, '斷線之後送了 notifications/cancelled 給那台 Server（' + st.cancelled.join(',') + '）');

  // 7. 超過 --timeout（5 秒）：回錯誤，也取消
  const late = await call(22, 'slow', { ms: 9000 });
  ok(late.error && /超過 5 秒/.test(late.error.message) && late.id === 22, '超過 --timeout 回錯誤：' + (late.error && late.error.message));
  st = JSON.parse(text(await call(23, 'stats')));
  ok(st.cancelled.length === 2, '逾時也送了取消');

  // 8. 只握過一次手；那台 Server 的反問都有人回
  ok(st.initCount === 1, '那台 Server 只被握手一次（' + st.initCount + '）');
  ok(st.answered.includes('srv-1:error') && st.answered.includes('srv-2:ok'), 'roots/list 回「不支援」、ping 回 ok：' + st.answered.join(','));

  // 9. 壞掉的請求
  const bad = await (await post([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }])).json();
  ok(bad.error && bad.error.code === -32600, '批次請求回 -32600');
  const h = await (await fetch(URL_, { headers: { Authorization: 'Bearer ' + TOKEN } })).json();
  ok(h.ok && h.ready === true, 'GET 看得到 ready');
  console.log('bridge.mjs：' + n + ' 項全部通過');
} finally {
  br.kill();
}
