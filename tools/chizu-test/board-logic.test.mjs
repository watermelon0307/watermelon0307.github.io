// 參考板的純邏輯：排緊、分類、拆動圖、色階
import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, packGroups, sizeOf } from '../../chizu/modules/board/pack.mjs';
import { featuresOf, classify } from '../../chizu/modules/board/classify.mjs';
import { readGif, gifPlayer } from '../../chizu/modules/board/gif.mjs';
import { bakePixels } from '../../chizu/modules/board/adjust.mjs';

const hit = (a, b, e = 0.6) => a.x < b.x + b.w - e && b.x < a.x + a.w - e && a.y < b.y + b.h - e && b.y < a.y + a.h - e;
const pics = Array.from({ length: 37 }, (_, i) => ({ id: 'p' + i, w: 180 + ((i * 97) % 420), h: 160 + ((i * 61) % 380) }));
const apartAll = (spots) => { const l = [...spots.values()]; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (hit(l[i], l[j])) return `${i} 和 ${j} 疊到`; return null; };

test('三種排法都不疊、不變形；「一樣高」左右切齊，「不改大小」塞得夠滿', () => {
  for (const mode of ['rows', 'cols', 'keep']) { const s = pack(pics, { mode, gap: 12, ratio: 1.5 }); assert.equal(s.size, 37); assert.equal(apartAll(s), null, mode); for (const p of pics) { const a = s.get(p.id); assert.ok(Math.abs(a.w / a.h / (p.w / p.h) - 1) < 0.02, `${mode} ${p.id} 比例不變`); } const b = sizeOf(s); assert.ok(b.w / b.h > 0.7 && b.w / b.h < 3.2, `${mode} ${b.w / b.h}`); }
  const rows = pack(pics, { mode: 'rows' }), ends = new Map(); for (const a of rows.values()) ends.set(Math.round(a.y), Math.max(ends.get(Math.round(a.y)) || 0, a.x + a.w)); const e = [...ends.values()]; assert.ok(Math.max(...e) - Math.min(...e) < 3, '每一列右邊切齊');
  const keep = pack(pics, { mode: 'keep' }), box = sizeOf(keep), used = pics.reduce((n, p) => n + p.w * p.h, 0) / (box.w * box.h); assert.ok(used > 0.68, `填滿 ${(used * 100).toFixed(0)}%`); assert.equal(pack([], {}).size, 0); assert.equal(pack([{ id: 'a', w: 5, h: 9 }]).size, 1);
  const g = packGroups([{ title: 'A', ids: ['p1', 'p2', 'p3'] }, { title: 'B', ids: ['p4'] }], (id) => pics.find((p) => p.id === id)); assert.equal(apartAll(g.spots), null); assert.equal(apartAll(new Map(g.frames.map((f, i) => [i, f]))), null);
});
test('離線分類：紅藍分得開、明暗分得開、長得像的在一起', () => {
  const paint = (f) => { const d = new Uint8ClampedArray(32 * 32 * 4); for (let i = 0; i < 1024; i++) { const [r, g, b] = f(i % 32, Math.floor(i / 32)); d.set([r, g, b, 255], i * 4); } return d; }, red = (k) => paint((x) => [170 + x + k, 40, 40]), blue = (k) => paint((x) => [40, 70, 170 + x + k]), sun = (k) => paint((x, y) => (y < 14 ? [250, 180 + k, 90] : [40, 40, 70 + k]));
  const list = [['r1', red(0)], ['r2', red(12)], ['b1', blue(0)], ['b2', blue(9)], ['s1', sun(0)], ['s2', sun(10)], ['k', paint(() => [16, 16, 18])]].map(([id, d], i) => [id, featuresOf(d, i % 2 ? 1.6 : 0.7)]), of = (g, id) => g.findIndex((x) => x.ids.includes(id));
  const c = classify(list, 'color'); assert.equal(of(c, 'r1'), of(c, 'r2')); assert.equal(of(c, 'b1'), of(c, 'b2')); assert.notEqual(of(c, 'r1'), of(c, 'b1')); assert.equal(c[of(c, 'k')].title, '黑白灰', '只有幾張時分冷暖，不要一張一堆'); const more = classify(['x', 'y', 'z'].flatMap((t) => list.map(([id, f]) => [id + t, f])), 'color'); assert.equal(more[of(more, 'kx')].title, '黑', '張數多了就照真正的顏色分'); assert.equal(classify(list, 'light').find((g) => g.ids.includes('k')).title, '暗的');
  const a = classify(list, 'alike'); assert.equal(of(a, 's1'), of(a, 's2')); assert.notEqual(of(a, 's1'), of(a, 'r1')); for (const how of ['color', 'light', 'ratio', 'alike']) assert.equal(new Set(classify(list, how).flatMap((g) => g.ids)).size, 7);
});
test('GIF 拆得出每一格：兩格、第二格只改一個點，往回看也對', () => {
  // 2×2、四色、第二格 1×1 蓋在右下角
  const bytes = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 2, 0, 2, 0, 0x91, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 0x21, 0xf9, 4, 0, 20, 0, 0, 0, 0x2c, 0, 0, 0, 0, 2, 0, 2, 0, 0, 2, 3, 0x44, 0x34, 0x05, 0, 0x21, 0xf9, 4, 0, 50, 0, 0, 0, 0x2c, 1, 0, 1, 0, 1, 0, 1, 0, 0, 2, 2, 0x5c, 0x01, 0, 0x3b]);
  const gif = readGif(bytes); assert.deepEqual([gif.w, gif.h, gif.frames.length, gif.frames[0].ms, gif.frames[1].ms], [2, 2, 2, 200, 500]); const p = gifPlayer(gif), a = [...p.frame(0)]; assert.deepEqual(a.slice(0, 8), [255, 0, 0, 255, 0, 255, 0, 255]); const b = [...p.frame(1)]; assert.deepEqual(b.slice(0, 12), a.slice(0, 12)); assert.deepEqual(b.slice(12), [255, 255, 255, 255]); assert.deepEqual([...p.frame(0)], a); assert.throws(() => readGif(new Uint8Array([1, 2, 3])), /不是 GIF/);
});
test('色階簡化只剩指定的幾階；模糊不改變整體亮度', () => {
  const px = new Uint8ClampedArray(64 * 4); for (let i = 0; i < 64; i++) px.set([i * 4, i * 4, i * 4, 255], i * 4); const s = bakePixels(px.slice(), 8, 8, { light: 0, contrast: 0, blur: 0, steps: 3 }); assert.deepEqual([...new Set(s.filter((_, i) => i % 4 === 0))].sort((a, b) => a - b), [0, 128, 255]);
  const mean = (p) => p.reduce((n, v, i) => (i % 4 === 0 ? n + v : n), 0) / 64, soft = bakePixels(px.slice(), 8, 8, { light: 0, contrast: 0, blur: 50, steps: 0 }, 2); assert.ok(Math.abs(mean(soft) - mean(px)) < 6); assert.ok(Math.max(...soft.filter((_, i) => i % 4 === 0)) < 252);
});
