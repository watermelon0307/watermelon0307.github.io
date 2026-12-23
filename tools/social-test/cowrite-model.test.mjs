// 接力小說的計算與畫板的壓縮：不用資料庫也不用瀏覽器。
import { strict as assert } from 'node:assert';
import { tree, path, next, chapters, count, text, cn } from '../../os/mini/cowrite-model.mjs';
import { packPoints, unpackPoints, packArea, unpackArea, flood, Sheet } from '../../os/mini/draw-model.mjs';
let t = 0; const part = (id, prev, author = 'a', o = {}) => ({ id, made: ++t, author, title: '', body: id, marks: [], data: prev ? { prev } : {}, ...o }), ids = (l) => l.map((x) => x.p.id).join('');
const pick = (n) => Array.from({ length: n }, (_, i) => ({ k: 'pick', p: 'p' + i, v: true }));
const A = part('A'), B = part('B', 'A', 'b'), C = part('C', 'B'), D = part('D', 'B', 'b'), E = part('E', 'D');
assert.equal(ids(path([A, B, C, D, E])), 'ABC', '沒有人選就看先寫的'); assert.equal(ids(path([A, B, C, { ...D, marks: pick(1) }, E])), 'ABDE', '最多人選的那一條');
assert.equal(ids(path([A, B, C, { ...D, marks: pick(2) }, E], { B: 'C' })), 'ABC', '自己翻的優先'); assert.equal(ids(path([A, C, D, E])), 'ACDE', '中間一段被刪掉：後面的接回來，不會消失'); assert.equal(tree([]).size, 0);
const w = { title: '雨停之前', body: '開場', data: { order: 'turn', who: ['a', 'b', 'c'] } };
assert.equal(next(w, A, ['a', 'b', 'c']), 'b'); assert.equal(next(w, A, ['a', 'c']), 'c', '離開的人跳過'); assert.equal(next(w, A, ['a']), null); assert.equal(next({ ...w, data: { ...w.data, turn: { at: 'A', p: 'c' } } }, A, ['a', 'b', 'c']), 'c'); assert.equal(next({ data: {} }, A, ['a', 'b']), null);
const l = path([part('一', null, 'a', { title: '開始' }), ...['二', '三'].map((x, i) => part(x, ['一', '二'][i], 'b', i ? { title: '*結束*' } : {}))]); assert.deepEqual(chapters(l).map((c) => [c.no, c.title, c.from]), [[1, '開始', 0], [2, '*結束*', 2]]);
assert.ok(text(w, l, ['Haru', '藍瀨'], true).includes('## 第二章　\\*結束\\*')); assert.ok(text(w, l, ['Haru']).includes('第一章　開始\n\n　　一')); assert.equal(count('字 字\n🌧'), 3); assert.deepEqual([10, 11, 20, 34].map(cn), ['十', '十一', '二十', '三十四']);
const pts = [[10.5, 20.25, .5], [700, 900, 1], [1535, 1, 0]], back = unpackPoints(packPoints(pts)); pts.forEach((p, i) => assert.ok(Math.abs(p[0] - back[i][0]) < .3 && Math.abs(p[1] - back[i][1]) < .3 && Math.abs(p[2] - back[i][2]) < .02));
const s = new Sheet(), op = (i) => ({ k: 's', i: 'stroke' + i, l: 0, b: 'ink', c: '#000000', w: 4, p: packPoints(pts) });
s.take([[1, 'a', 1, [op(1), op(2)]], [2, 'b', 2, [{ k: 'u', x: ['stroke1'] }]], [3, 'a', 3, [{ k: 'u', x: ['stroke2'] }]]], 'a'); assert.deepEqual(s.shown().map((o) => o.i), ['stroke1'], '只能復原自己的'); s.take([[1, 'a', 1, [op(9)]]], 'a'); assert.equal(s.ops.length, 2, '重複收到不會畫兩次');
assert.equal(typeof packArea, 'function'); assert.equal(typeof unpackArea, 'function'); assert.equal(typeof flood, 'function');
console.log('✓ 接力小說：分支、輪流、刪掉中間一段、章節與匯出；畫板：點的壓縮、只復原自己的、重送不重畫');
