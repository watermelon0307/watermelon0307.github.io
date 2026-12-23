// 小程式在手機上留的那一份：平常只拿有變的；有人註銷、我封鎖或解除了誰，就整個重新拿，不在了的收掉。不開瀏覽器。
globalThis.window = globalThis;
import { strict as assert } from 'node:assert';
import { MiniStore } from '../../os/mini/store.mjs';

// 假的伺服器：和 warmth_link_mini 一樣的規則，一頁給 PAGE 筆
const PAGE = 3, db = { rows: [], rev: 0, wiped: 0, veil: '', asked: [], fail: 0, during: null };
const put = (id, author, patch = {}) => { const old = db.rows.find((x) => x.id === id), row = { id, author, kind: 'task', ver: 1, pos: 0, made: '2026-12-23T00:00:00Z', changed: '2026-12-23T00:00:00Z', data: {}, ...old, ...patch, rev: ++db.rev }; db.rows = [...db.rows.filter((x) => x.id !== id), row]; return row; };
const quit = (who) => { db.rows = db.rows.filter((x) => x.author !== who); db.wiped = ++db.rev; };   // 註銷：直接不見，沒有通知
window.WarmthLink = { session: () => ({ id: 'u' }), me: () => ({ id: 'me' }), rpc: async (name, a) => {
  assert.equal(name, 'mini'); db.asked.push(a.p_since); if (db.fail && !--db.fail) throw Object.assign(new Error('斷線'), { code: 'NET' });
  const all = db.rows.filter((x) => x.rev > a.p_since && (a.p_since > 0 || !x.gone) && !(db.veil && x.author === db.veil)).sort((p, q) => p.rev - q.rev), items = all.slice(0, PAGE), more = items.length >= PAGE;
  const out = structuredClone({ items, more, rev: more ? items.at(-1).rev : db.rev, now: new Date().toISOString(), lead: false, room: 'r', wiped: db.wiped, veil: db.veil });
  db.during?.(); return out;
} };
const s = new MiniStore('r', 'todo'), ids = () => s.list('task').map((x) => x.id).sort().join(''), sync = async () => { db.asked = []; await s.sync(); return db.asked; };

for (const [id, who] of [['a', 'me'], ['b', 'b'], ['c', 'c'], ['d', 'b'], ['e', 'me'], ['f', 'c'], ['g', 'b']]) put(id, who);
db.wiped = 2; db.veil = '';
assert.deepEqual(await sync(), [0, 3, 6], '第一次拿：一頁一頁往下，不會拿兩遍'); assert.equal(ids(), 'abcdefg'); assert.deepEqual(await sync(), [7], '之後只問有沒有變');

{ // 有人註銷：他寫的收掉，別人的留著；畫面在拿完之前不會先空一下
  const seen = []; const off = s.on(() => seen.push(ids())); quit('b'); db.during = () => seen.push(ids()); await sync(); db.during = null; off();
  assert.equal(ids(), 'acef'); assert.ok(seen.every((x) => x === 'abcdefg' || x === 'acef'), seen.join(' ')); assert.deepEqual(await sync(), [8], '重新拿過就不再拿');
}
{ // 我封鎖了 c：他的收掉；封鎖期間他又寫了新的、改了舊的；解除之後全部補回來
  db.veil = 'c'; await sync(); assert.equal(ids(), 'ae'); put('h', 'c'); put('c', 'c', { title: '改過' }); await sync(); assert.equal(ids(), 'ae'); db.veil = ''; await sync(); assert.equal(ids(), 'acefh'); assert.equal(s.get('c').title, '改過');
}
{ // 重新拿到一半斷線：下一次接著拿，該收掉的還是收掉
  for (const id of 'ijkl') put(id, 'd'); await sync(); assert.equal(ids(), 'acefhijkl'); quit('c'); db.fail = 3; await assert.rejects(sync()); assert.ok(s.anew); await sync(); assert.equal(s.anew, null); assert.equal(ids(), 'aeijkl');
}
{ // 重新拿的時候又有人註銷：再來一次，不會漏
  quit('d'); let once = false; db.during = () => { if (!once) { once = true; quit('me'); put('z', 'e'); } }; await sync(); db.during = null; await sync(); assert.equal(ids(), 'z');
}
{ // 還沒更新的伺服器沒有這兩個欄位：照舊
  const old = window.WarmthLink.rpc; window.WarmthLink.rpc = async (...a) => { const { wiped, veil, ...r } = await old(...a); return r; }; const t = new MiniStore('r', 'todo'); put('y', 'e'); put('x', 'e'); put('w', 'e'); await t.sync(); db.asked = []; await t.sync(); assert.deepEqual(db.asked, [db.rev]); assert.equal(t.list('task').length, 4);
}
console.log('✓ 手機上那一份：平常只拿有變的；有人註銷、我封鎖或解除了誰就整個重新拿，斷線也接得回來');
process.exit(0);
