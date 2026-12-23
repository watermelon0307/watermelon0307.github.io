// 便利貼牆的純邏輯：字的大小、清單、換風格不疊到、自動整理的分堆
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitText, linesOf, toggleLine, toggleChecks, enterIn, checksOf, editText, fromEdit } from '../../chizu/modules/sticky/text.mjs';
import { respread, layoutGroups, byContent, byDate } from '../../chizu/modules/sticky/organize.mjs';
import { LOOKS, lookOf } from '../../chizu/modules/sticky/look.mjs';

const wide = (t) => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.55), 0);
const hit = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

test('字少就大、字多就小，放不下會說出來', () => {
  const at = (t) => fitText({ lines: linesOf(t) }, 160, 150, wide, { min: 14, max: 30, lh: 1.4 });
  const few = at('買牛奶'), more = at('把角色的三套服裝參考圖整理好，再挑一套最適合夏天的'), lots = at('很長的內容'.repeat(80));
  assert.ok(few.size > more.size, `${few.size} > ${more.size}`); assert.ok(few.fits && more.fits); assert.equal(lots.fits, false); assert.equal(lots.size, 14);
});
test('清單：打勾、換行接著列、存回去是同一份字', () => {
  const o = { content: '買菜\n[ ] 蛋\n[x] 起司' }; assert.deepEqual(checksOf(o.content), { all: 2, done: 1 }); assert.equal(checksOf(toggleLine(o.content, 1)).done, 2); assert.equal(fromEdit(o, editText(o)).content, o.content);
  const line = toggleChecks('蛋', 0, 1); assert.ok(line.text.startsWith('☐')); const next = enterIn(line.text, line.text.length); assert.equal(next.text.split('\n').length, 2); assert.ok(next.text.split('\n')[1].startsWith('☐'));
});
test('六種風格互換：原本沒疊到的，換完還是沒疊到，區域也裝得下', () => {
  const from = lookOf('cream'), zone = { id: 'z', type: 'zone', x: 900, y: 0, w: 520, h: 520 }, step = from.w + from.air, notes = Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, x: (i % 4) * step, y: Math.floor(i / 4) * step, w: from.w, h: from.h })).concat([0, 1].map((i) => ({ id: 'k' + i, zoneId: 'z', x: 930 + i * step, y: 60, w: from.w, h: from.h })));
  for (const l of LOOKS) { const { spots, nodes } = respread(notes, [zone], from, l, { x: 300, y: 200 }), all = [...spots.values()], z = nodes[0]; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!hit(all[i], all[j]), `${l.id} ${i}-${j}`); for (const k of ['k0', 'k1']) { const s = spots.get(k); assert.ok(s.x >= z.x - 1 && s.x + s.w <= z.x + z.w + 1 && s.y >= z.y + 40 && s.y + s.h <= z.y + z.h + 1, `${l.id} ${k} 在區域裡`); } }
});
test('自動整理：每張都在、不重複、堆和堆不相疊；內容相近的在一起', () => {
  const words = ['角色服裝參考圖', '角色服裝配色', '角色髮型參考', '買牛奶', '買雞蛋和牛奶', '遊戲關卡設計', '遊戲關卡音樂'], notes = words.map((content, i) => ({ id: 's' + i, content, tags: [], w: 200, h: 200, x: 0, y: 0, createdAt: '2026-01-0' + (i + 1) })), groups = byContent(notes), of = (id) => groups.findIndex((g) => g.ids.includes(id));
  assert.equal(groups.flatMap((g) => g.ids).length, notes.length); assert.equal(new Set(groups.flatMap((g) => g.ids)).size, notes.length); assert.equal(of('s0'), of('s1')); assert.equal(of('s3'), of('s4')); assert.notEqual(of('s0'), of('s3'));
  const { spots, zones } = layoutGroups(byDate(notes.map((n, i) => ({ ...n, due: i < 3 ? '2020-01-01' : null }))), () => ({ w: 200, h: 200 }), { air: 28 }); assert.equal(spots.size, notes.length); for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) assert.ok(!hit(zones[i], zones[j]));
});
