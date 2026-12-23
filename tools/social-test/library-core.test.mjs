// 共同坑單的純計算：書架、兩人比對、分享和坑單的差異。node tools/social-test/library-core.test.mjs
import { strict as assert } from 'node:assert';
import { shelf, pair, into, val, drift, packItem, riders } from '../../os/mini/library-core.mjs';
const work = (id, who) => ({ id, title: id, made: 1, data: { key: 't:' + id, cat: 'anime' }, marks: Object.entries(who).map(([p, v]) => ({ p, k: 'mine', v })) }), names = (l) => l.map((w) => w.id).sort();
const works = [work('都入坑', { a: { s: 'done', r: 90 }, b: { s: 'doing', r: 40 } }), work('都想看', { a: { s: 'want' }, b: { s: 'want' } }), work('只有我', { a: { s: 'done' } }), work('推給你', { a: { s: 'done' }, b: { s: 'want' } })];
assert.equal(val(works[0], 'a').r, 90); assert.deepEqual(['done', 'drop', 'want', 'heard', ''].map(into), [true, true, false, false, false]);
const P = pair(works, 'a', 'b'); assert.deepEqual([names(P.both), names(P.want), names(P.left), names(P.right), names(P.fromMe), P.a, P.b], [['都入坑'], ['都想看'], ['推給你', '只有我'].sort(), [], ['推給你'], 4, 3]); assert.deepEqual(P.gap.map((g) => g.d), [50]);
const S = shelf(works, ['a', 'b']); assert.deepEqual([names(S.both), names(S.want), names(S.solo)], [['都入坑'], ['都想看'], ['推給你', '只有我'].sort()]); assert.deepEqual(shelf(works, ['a']).both, [], '只有一個人分享，不算交集'); assert.deepEqual(shelf([], ['a']).sharers, []);
const eight = [...'abcdefgh'], big = [work('冷門', { a: { s: 'done' } }), work('熱門', Object.fromEntries(eight.map((p) => [p, { s: 'done' }])))]; assert.deepEqual(names(shelf(big, eight).cold), ['冷門']); assert.deepEqual(shelf(big, eight.slice(0, 5)).cold, [], '分享的人太少，不算冷門');
assert.equal(packItem({ key: 't:x', title: 'x', state: 'done', score: 80 }, false).r, undefined, '沒打開就不帶評分');
const d = drift(works, 'b', [{ key: 't:都入坑', title: '都入坑', state: 'done', score: 40 }, { key: 't:都想看', title: '都想看', state: 'want' }]); assert.deepEqual([d.put.map((x) => x.k), d.off], [['t:都入坑'], ['t:推給你']], '改過的補送、刪掉的收回、沒分享過的不會自己送出去');
assert.deepEqual(riders({ marks: [{ p: 'a', k: 'pass', v: { n: 1 } }, { p: 'b', k: 'mine', v: {} }] }), ['a']); console.log('✓ 共同坑單的計算');
