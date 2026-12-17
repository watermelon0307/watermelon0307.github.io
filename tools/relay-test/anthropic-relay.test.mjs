// Anthropic 格式的中轉站：聊天跟「測試」按鈕走同一條路（ywFx → 連不上就改由餘溫轉送）。
// 用真的 SDK、真的 QdA（index.app.js 裡切出來）和真的 yw-relay.js；只有網路是假的，不會真的連出去。
// 用法：node tools/relay-test/anthropic-relay.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const lines = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8').split('\n');
const START = lines.findIndex((l) => l.startsWith('function jA(e, A, t, i, n) {')), END = lines.findIndex((l) => l.startsWith('const u3 = [{ start:'));
assert.ok(START > 0 && END > START, '找不到 SDK 與 QdA 的範圍');
const CODE = lines.slice(START, END).join('\n').split('import.meta').join('({ url: "file:///sim" })') + '\nthis.QdA = QdA;';
const RELAY_SRC = readFileSync(new URL('../../yw-relay.js', import.meta.url), 'utf8');
const SB = 'https://sb.test', RELAY = SB + '/functions/v1/relay', STATION = 'https://claude.station.test';

const sse = (events) => events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const reply = (relayed) => new Response(sse([
  { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-x', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 3, output_tokens: 0 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '你好' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 2 } },
  { type: 'message_stop' }]), { status: 200, headers: { 'content-type': 'text/event-stream', ...relayed ? { 'x-warmth-relay': '2' } : {} } });
const json = (o, status, extra) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json', ...extra } });
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

// mode：cors（站方擋跨網域）、direct（站方允許）、login（轉送說登入過期）、gw504（轉送閘道逾時）、up529（上游忙一次後恢復）
function sim(mode) {
  const calls = [];
  let busy = 0;
  const win = {
    YOWEN_AUTH_CONFIG: { supabaseUrl: SB, supabasePublishableKey: 'pk' }, YowenID: { accessToken: async () => 'jwt-user' },
    sessionStorage: store(), localStorage: store(), location: { href: 'https://app.test/', origin: 'https://app.test' },
    navigator: { onLine: true, userAgent: 'node-sim' }, console: { ...console, warn() {}, info() {}, debug() {}, log() {} },
    TypeError, Error, Promise, JSON, TextDecoder, TextEncoder, AbortController, AbortSignal, Headers, URL, URLSearchParams, Response, Request, ReadableStream, TransformStream,
    DOMException, setTimeout, clearTimeout, performance, crypto, Symbol, Uint8Array, FormData, Blob,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'), process: undefined,
    fetch: async (url, init = {}) => {
      const u = String(typeof url === 'string' ? url : url.url || url), h = new Headers(init.headers || {});
      const relayed = u === RELAY, to = relayed ? h.get('x-relay-to') || '' : u, chat = /\/v1\/messages(\?|$)/.test(to) && !!init.body && JSON.parse(init.body).stream === true;
      calls.push({ kind: relayed ? 'relay' : 'direct', to, chat, key: h.get('x-relay-key'), version: relayed ? (JSON.parse(h.get('x-relay-h') || '{}')['anthropic-version'] || '') : h.get('anthropic-version') });
      if (!relayed && mode !== 'direct') throw new TypeError('Failed to fetch');          // 站方沒開跨網域：瀏覽器直接連不上
      if (chat && mode === 'login') return json({ error: { code: 'login', message: 'x' } }, 401, { 'x-warmth-relay': '2', 'x-warmth-relay-error': 'login' });
      if (chat && mode === 'gw504') return json({ message: 'gateway timeout' }, 504);
      if (chat && mode === 'up529' && !busy++) return json({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, 529, { 'x-warmth-relay': '2' });
      if (/\/v1\/models$/.test(to)) return json({ data: [{ id: 'claude-x' }] }, 200, relayed ? { 'x-warmth-relay': '2' } : {});
      if (chat) return reply(relayed);
      if (/\/v1\/messages(\?|$)/.test(to)) return json({ content: [{ type: 'text', text: '你好' }] }, 200, relayed ? { 'x-warmth-relay': '2' } : {});
      return json({}, 404, { 'x-warmth-relay': '2' });
    },
  };
  win.window = win; win.top = win; win.globalThis = win; win.self = win;
  vm.runInNewContext(RELAY_SRC, win);
  vm.runInNewContext(CODE, win);
  const p = new win.QdA('sk-station', 'claude-x', 'low', 'medium', STATION + '/v1');
  return {
    calls, p,
    async chat() {
      calls.length = 0;
      let text = '';
      try { const out = await p.ywRun({ system: 'sys', messages: [{ role: 'user', content: 'hi' }], maxTokens: 64, purpose: 'chat' }, (m) => { text += m; }, {}); return { out, text }; }
      catch (error) { return { error }; }
    },
    sent: () => calls.filter((c) => c.chat),
  };
}

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log('✓ ' + name); } catch (e) { failed++; console.log('✗ ' + name + ' ── ' + (e && e.message)); }
}

await test('站方擋跨網域：「測試」會過，聊天也要能用（改由轉送）', async () => {
  const s = sim('cors');
  const probe = await s.p.probe();
  assert.equal(probe.reply, '你好', '「測試」按鈕本來就走轉送');
  const r = await s.chat();
  assert.equal(r.error, undefined, '聊天不該失敗：' + (r.error && r.error.message));
  assert.equal(r.out, '你好');
  assert.equal(r.text, '你好', '文字照樣一段段交給畫面');
  const sent = s.sent();
  assert.deepEqual(sent.map((c) => c.kind), ['relay'], '這個站剛剛才確認要轉送：聊天直接走轉送、只送一次');
  assert.equal(sent[0].to, STATION + '/v1/messages');
  assert.equal(sent[0].key, 'Bearer sk-station', '她自己的金鑰照樣交給站方');
  assert.match(sent[0].version, /^\d{4}-\d{2}-\d{2}$/, 'anthropic-version 要跟著轉過去（轉送只收前 10 個標頭）');
});

await test('站方擋跨網域、沒先按過「測試」：聊天自己試兩次直連後改轉送', async () => {
  const s = sim('cors');
  const r = await s.chat();
  assert.equal(r.out, '你好', r.error && r.error.message);
  assert.deepEqual(s.sent().map((c) => c.kind), ['direct', 'direct', 'relay']);
});

await test('站方允許跨網域：照舊直連，只送一次', async () => {
  const s = sim('direct');
  const r = await s.chat();
  assert.equal(r.out, '你好', r.error && r.error.message);
  assert.deepEqual(s.sent().map((c) => c.kind), ['direct']);
});

await test('轉送說登入過期：只送一次，錯誤卡看得出是登入的問題', async () => {
  const s = sim('login');
  await s.p.probe().catch(() => {});
  const r = await s.chat();
  assert.ok(r.error, '要回報錯誤');
  assert.equal(r.error.ywRelay, 'auth');
  assert.equal(s.sent().filter((c) => c.kind === 'relay').length, 1, '不能把可能已經送出的請求自動重送');
});

await test('轉送閘道逾時（504）：只送一次，標成逾時', async () => {
  const s = sim('gw504');
  await s.p.probe().catch(() => {});
  const r = await s.chat();
  assert.ok(r.error, '要回報錯誤');
  assert.equal(r.error.ywRelay, 'timeout');
  assert.equal(r.error.status, 504);
  assert.equal(s.sent().filter((c) => c.kind === 'relay').length, 1, '不能自動重送');
});

await test('上游忙（529）一次後恢復：SDK 照舊自己重試，聊天成功', async () => {
  const s = sim('up529');
  await s.p.probe().catch(() => {});
  const r = await s.chat();
  assert.equal(r.out, '你好', r.error && r.error.message);
  assert.equal(s.sent().filter((c) => c.kind === 'relay').length, 2);
});

console.log(failed ? failed + ' 項沒過' : '全部通過');
process.exit(failed ? 1 : 0);
