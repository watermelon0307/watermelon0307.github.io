// 跟著帳號走的設定（os/social/net.mjs 的 prefs：草稿、常用回覆、隱藏的聊天、通知偏好）：別台改了、送出了，這台開著的每一頁都要跟上。
//   node --test tools/social-test/prefs.test.mjs
// 曾經壞過：聊天列表和聊天室是兩頁、共用一份快取，誰先換好另一頁就以為沒有變——電腦已經送出去的那句話，還留在手機的輸入框裡。
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
globalThis.document = { hidden: false, addEventListener() {}, createElement: () => ({ style: {}, classList: { add() {} }, setAttribute() {}, append() {} }), documentElement: {}, head: { append() {} }, styleSheets: [] }; globalThis.window = globalThis;
// 假的伺服器：照 warmth_link_pref_set 的規則（比較舊的不收、未來的時間當成現在）
const real = Date.now, rows = new Map(), ears = new Set(), wake = (topic = 'prefs', stage) => { for (const cb of ears) cb(topic, false, stage); }, iso = (t) => new Date(t).toISOString();
const put = (key, v, at = real()) => { const t = Math.min(at, real()), old = rows.get(key); if (old && old.at > t) return { key, v: old.v, at: iso(old.at), newer: true }; if (v == null) rows.delete(key); else rows.set(key, { v, at: t }); setTimeout(wake, 1); return { key, v, at: iso(t) }; };
let down = false; const rpc = async (name, a) => { if (down) throw Object.assign(new Error('連不上'), { code: 'NET' }); await new Promise((r) => setTimeout(r, 2)); return structuredClone(name === 'prefs' ? Object.fromEntries([...rows].map(([k, x]) => [k, { v: x.v, at: iso(x.at) }])) : put(a.p_key, a.p_value, Date.parse(a.p_at))); };
globalThis.WarmthLink = { session: () => ({ id: 'u1' }), rpc, listen: (cb) => { ears.add(cb); return () => ears.delete(cb); } };
const page = async (n) => (await import('../../os/social/net.mjs?page=' + n)).prefs, [list, room] = [await page(1), await page(2)], heard = { list: 0, room: 0 }, rest = (ms = 40) => new Promise((r) => setTimeout(r, ms));
list.on('draft:', () => { heard.list++; }); room.on('draft:', () => { heard.room++; }); let other = 0; room.on('ring', () => { other++; });
const told = async (fn, why) => { const was = { ...heard }; await fn(); await rest(); for (const end = real() + 4000; !(heard.list > was.list && heard.room > was.room) && real() < end;) await rest(); assert.ok(heard.list > was.list && heard.room > was.room, why + '：列表 ' + (heard.list - was.list) + '、聊天室 ' + (heard.room - was.room)); };
const K = 'draft:r1', now = () => [list.peek(K)?.t ?? null, room.peek(K)?.t ?? null];

test('別台寫的草稿、別台送出之後清掉：兩頁都叫到', async () => {
  await told(() => put(K, { t: '週六帶相機' }), '寫了'); assert.deepEqual(now(), ['週六帶相機', '週六帶相機']);
  await told(() => put(K, null), '送出了'); assert.deepEqual(now(), [null, null]); assert.equal(other, 0, '跟自己無關的不用叫');
});
test('這台打的字：馬上記得，送上去之後不會多叫一次；別台後來改的照樣收得到，這台的時鐘快五分鐘也一樣', async () => {
  Date.now = () => real() + 300000;
  try { await room.set(K, { t: '這台打的' }, 1); await rest(); assert.equal(rows.get(K).v.t, '這台打的'); const n = heard.room; wake(); await rest(); assert.equal(heard.room, n); await told(() => put(K, { t: '別台改的' }), '時鐘快'); assert.deepEqual(now(), ['別台改的', '別台改的']); } finally { Date.now = real; }
});
test('還沒送出去的不會被舊的蓋掉；連回來再送', async () => {
  down = true; await room.set(K, { t: '離線打的' }, 1); await rest(); assert.equal(room.peek(K).t, '離線打的'); assert.equal(rows.get(K).v.t, '別台改的'); down = false; wake(); await rest(); assert.equal(rows.get(K).v.t, '離線打的'); assert.deepEqual(now(), ['離線打的', '離線打的']);
});
test('斷線的時候漏掉的：重新接上就補問一次', async () => {
  rows.delete(K); list.at = room.at = 0; await told(() => wake('sync', 'ready'), '重新接上'); assert.deepEqual(now(), [null, null]);
});
