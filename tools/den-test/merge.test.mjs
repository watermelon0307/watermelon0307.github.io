// 坑單合併：兩台裝置各改各的不能蓋掉對方；和伺服器的規則一致。node tools/den-test/merge.test.mjs
import { strict as assert } from 'node:assert';
import { edit, take, pack, settle, waits, isGone, resend, join, joinList, blend, relink } from '../../os/den/merge.mjs';
const base = { id: 'a', list: 'l', key: 'w:x@anime', v: { title: '甲', state: 'want', score: 40 }, t: { title: 100, state: 100, score: 100, list: 100 }, d: {}, rev: 3, born: 1 };
const server = (row) => ({ ...row, d: undefined });

let phone = edit(base, { state: 'done' }, 200), tablet = edit(base, { score: 90 }, 210);
assert.deepEqual(base.v.state, 'want'); assert.deepEqual(pack(phone).v, { state: 'done' }); assert.deepEqual(Object.keys(pack(phone).t), ['state']);
const up = take(null, server({ ...base, v: { ...base.v, score: 90 }, t: { ...base.t, score: 210 }, rev: 4 }));
phone = take(phone, up); assert.equal(phone.v.state, 'done'); assert.equal(phone.v.score, 90); assert.deepEqual(phone.d, { state: 1 }); assert.equal(phone.rev, 4);
console.log('✓ 兩台改不同欄位都留下');

tablet = take(edit(base, { state: 'drop' }, 150), server({ ...base, v: { ...base.v, state: 'done' }, t: { ...base.t, state: 200 }, rev: 5 }));
assert.equal(tablet.v.state, 'done'); assert.ok(!waits(tablet));
const later = take(edit(base, { state: 'drop' }, 300), server({ ...base, v: { ...base.v, state: 'done' }, t: { ...base.t, state: 200 }, rev: 5 })); assert.equal(later.v.state, 'drop'); assert.ok(waits(later));
console.log('✓ 改同一欄，後改的留下');

const fast = settle(edit(base, { state: 'done' }, 9e12), { t: { state: 9e12 } });   // 時鐘快很多的裝置，已經送出
assert.equal(take(fast, server({ ...base, v: { ...base.v, state: 'hold' }, t: { ...base.t, state: 500 }, rev: 6 })).v.state, 'hold');
console.log('✓ 送出過的欄位照伺服器的，時鐘快也不會卡住');

const s1 = pack(phone), again = edit(phone, { state: 'again' }, 400); assert.ok(waits(settle(again, s1))); assert.ok(!waits(settle(phone, s1)));
assert.equal(edit(base, { state: 'want', note: '' }, 999), base);
console.log('✓ 送的途中又改了，下次會再送；沒有真的變就不送');

const dead = edit(base, { gone: true }, 300); assert.ok(isGone(dead)); assert.ok(!isGone(edit(dead, { note: '回來' }, 301))); assert.ok(!isGone(edit(dead, { gone: false }, 302)));
const cleared = take(base, server({ ...base, v: { title: '甲', state: 'want' }, t: { ...base.t, score: 400 }, rev: 8 })); assert.equal(cleared.v.score, undefined);
assert.deepEqual(Object.keys(resend(base).d).sort(), ['list', 'score', 'state', 'title']);
console.log('✓ 刪除、之後的修改救回來、清空的欄位、整列重送');

const r = join([base], [{ ...base, id: 'b', v: { title: '甲', note: '好看' } }, { ...base, id: 'c', key: 't:乙@anime', v: { title: '乙' } }]);
assert.deepEqual(r.move.map((x) => x.id), ['c']); assert.deepEqual(r.fill[0][1], { note: '好看' }); assert.deepEqual(r.drop.map((x) => x.id), ['b']); assert.equal(r.as.get('b'), 'a');
console.log('✓ 沒登入時寫的那一份併進帳號：不重複、補上空的欄位');

// 兩邊都記過同一部：後來選的算數，寫的字兩邊都留
const now = (v, at) => ({ ...base, id: 'b', v, t: Object.fromEntries(Object.keys(v).map((k) => [k, at])) });
const both = { ...base, v: { ...base.v, note: '第一次看', tags: ['神作'], times: 2, vers: [{ name: 'TV', cat: 'anime' }], cat: 'anime' }, t: { ...base.t, note: 100, tags: 100, times: 100, vers: 100, cat: 100 } };
assert.deepEqual(blend(both, now({ title: '甲', cat: 'movie', state: 'done', score: 95, note: '重看還是哭', tags: ['神作', '催淚'], times: 1, vers: [{ name: '劇場版', cat: 'movie' }, { name: 'TV', cat: 'anime' }], hide: true, last: '2026-12-01' }, 500)),
  { state: 'done', score: 95, note: '第一次看\n重看還是哭', tags: ['神作', '催淚'], vers: [{ name: 'TV', cat: 'anime' }, { name: '劇場版', cat: 'movie' }], hide: true, last: '2026-12-01' });
assert.deepEqual(blend(both, now({ title: '甲', state: 'done', score: 10 }, 50)), {});                       // 比較早記的：不蓋
assert.deepEqual(blend(both, now({ title: '甲', state: 'wait' }, 900)), {});                                  // 待確認永遠蓋不掉選過的
assert.deepEqual(blend({ ...both, v: { ...both.v, state: 'wait' }, t: { ...both.t, state: 900 } }, now({ state: 'done' }, 100)), { state: 'done' });
assert.deepEqual(blend(both, now({ title: '甲', note: '第一次看' }, 900)), {});                               // 同一句不寫兩次
console.log('✓ 兩邊都記過同一部：後選的狀態與評分、兩邊的短評標籤版本都在，待確認蓋不掉選過的');

const sep = join([base], [{ ...base, id: 'b' }], () => ''); assert.equal(sep.move.length, 1); assert.equal(sep.drop.length, 0);   // 周邊：同名的是分開買的兩筆
const L1 = { v: { title: '周邊收藏', fields: [{ id: 'type' }, { id: 'mine' }], priv: ['f.cost'], 'x.bud': { m: 100 } }, t: { 'x.bud': 10 }, see: 'friends' }, L2 = { v: { title: '周邊收藏', fields: [{ id: 'type' }, { id: 'box' }], 'x.bud': { m: 900 }, 'x.home': 1, 'x.shut': 1, note: '櫃子在書房' }, t: { 'x.bud': 20, note: 5 } };
const l = joinList(L1, L2); assert.deepEqual(l, { 'x.bud': { m: 900 }, note: '櫃子在書房', fields: [{ id: 'type' }, { id: 'mine' }, { id: 'box' }], priv: ['f.cost', 'f.box'] });
assert.deepEqual(joinList({ ...L1, see: 'me' }, L2).priv, undefined);
console.log('✓ 併進來的坑單：預算、說明、自己加的欄位跟著來；給別人看的那一份，新來的欄位先不公開');

const ida = '11111111-1111-4111-8111-111111111111', idb = '22222222-2222-4222-8222-222222222222', idc = '33333333-3333-4333-8333-333333333333';
assert.deepEqual(relink({ v: { title: '痛包', cover: ida, 'x.d': { on: [ida, idc], n: 3 }, 'x.who': idc } }, new Map([[ida, idb]])), { cover: idb, 'x.d': { on: [idb, idc], n: 3 } });
console.log('✓ 記著別筆編號的地方，跟著換成留下來的那一筆');
