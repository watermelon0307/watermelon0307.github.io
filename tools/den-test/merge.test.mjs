// 坑單合併：兩台裝置各改各的不能蓋掉對方；和伺服器的規則一致。node tools/den-test/merge.test.mjs
import { strict as assert } from 'node:assert';
import { edit, take, pack, settle, waits, isGone, resend, join } from '../../os/den/merge.mjs';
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
assert.deepEqual(r.move.map((x) => x.id), ['c']); assert.deepEqual(r.fill[0][1], { note: '好看' }); assert.deepEqual(r.drop.map((x) => x.id), ['b']);
console.log('✓ 沒登入時寫的那一份併進帳號：不重複、補上空的欄位');
