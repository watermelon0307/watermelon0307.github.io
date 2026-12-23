// 手帳的版型與風格：夠多、不重複、字都在紙裡；找得到；深色紙上看得清楚
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS, USES, SPANS, blankPage, makeElements, findLayouts } from '../../chizu/modules/journal/layouts.mjs';
import { STYLES, styleOf } from '../../chizu/modules/journal/styles.mjs';
import { TAPES } from '../../chizu/modules/journal/tapes.mjs';
import { STAMPS } from '../../chizu/modules/journal/stamps.mjs';
import { paperOf } from '../../chizu/modules/journal/papers.mjs';
import { shiftDate, autoText, tableModel, trackModel, tapTrack, amount } from '../../chizu/modules/journal/model.mjs';
import { layers, inkOn } from '../../chizu/modules/journal/dusk.mjs';
import { lum } from '../../chizu/modules/journal/draw.mjs';
import { matchWrite, matchFind } from '../../chizu/modules/journal/say.mjs';
import { tools } from '../../chizu/modules/journal/late.mjs';
import { readFileSync } from 'node:fs';

after(() => setTimeout(() => process.exit(), 50));                                   // Node 沒有 IndexedDB，存檔的重試會一直掛著
const names = (list) => list.map((l) => l.id);

test('一百款以上，新的兩種風格各至少八款，每種風格的膠帶、印章、紙都真的有', () => {
  assert.ok(LAYOUTS.length >= 100, `${LAYOUTS.length} 款`); for (const id of ['swiss', 'glass']) assert.ok(LAYOUTS.filter((l) => l.style === id).length >= 8, id);
  for (const s of STYLES) { assert.equal(paperOf(s.paper).id, s.paper); for (const t of s.tapes) assert.ok(TAPES.some((x) => x.id === t), `${s.id} 的膠帶 ${t}`); for (const t of s.stamps) assert.ok(STAMPS.some((x) => x.id === t), `${s.id} 的印章 ${t}`); }
  for (const l of LAYOUTS) { assert.ok(USES.some((u) => u[0] === l.use), `${l.id} 的用途`); assert.ok(SPANS.some((u) => u[0] === l.span), `${l.id} 的頁幅`); assert.ok(l.kw, `${l.id} 沒有可以搜尋的詞`); }
});
test('沒有兩款是同一個格子換顏色：能寫能放的位置都不一樣', () => {
  const seen = new Map(); for (const l of LAYOUTS) { const key = makeElements(l.id).filter((e) => e.role || ['cal', 'table', 'track', 'photo'].includes(e.t)).map((e) => [e.t, e.k || e.look || '', ...[e.x, e.y, e.w, e.h].map((v) => Math.round(v / 12))].join()).sort().join('|'); assert.ok(!seen.has(key), `${l.id} 和 ${seen.get(key)} 一樣`); seen.set(key, l.id); }
});
test('要寫字的地方和印好的字都在紙裡面', () => {
  for (const l of LAYOUTS) for (const e of makeElements(l.id)) { assert.ok([e.x, e.y, e.w, e.h].every(Number.isFinite), `${l.id} ${e.t} 少了座標`); if (['text', 'cal', 'table', 'track'].includes(e.t)) assert.ok(e.x >= 0 && e.y >= 0 && e.x + e.w <= 401 && e.y + e.h <= 560, `${l.id} ${e.auto || e.role || e.t} 超出去了 ${[e.x, e.y, e.w, e.h]}`); }
});
test('打字找版型：用途、內容、風格一起找，名字對到的排前面', () => {
  const money = names(findLayouts('記帳')); assert.ok(money.includes('cream.money') && money.includes('caramel.receipt')); assert.equal(findLayouts('').length, LAYOUTS.length); assert.deepEqual(findLayouts('恐龍'), []);
  assert.match(findLayouts('週計畫')[0].name, /週計畫/); const both = findLayouts('旅行 海鹽'); assert.ok(both.length && both.every((l) => l.style === 'sea')); assert.equal(findLayouts('我的遊記', [{ id: 'x1', title: '我的遊記' }])[0].id, 'x1');
});
test('跨年的日期：下個月、這週最後一天、三個月後', () => {
  assert.equal(shiftDate('2026-12-31', '+1m'), '2027-01-01'); assert.equal(shiftDate('2026-12-30', 'w7'), '2027-01-03'); assert.equal(shiftDate('2026-12-31', '+1'), '2027-01-01'); assert.equal(autoText('{+2m:Y}.{+2m:M}', { date: '2026-12-23' }), '2027.2');
});
test('合計、每天打勾、長條：點了會變，亂打的字不會算成錢', () => {
  assert.equal(amount('1,200 元'), 1200); assert.equal(amount('請客'), null); const el = { t: 'table', w: 300, h: 200, rows: 4, cols: [0.6, 0.4], sum: 1, cells: { '0,1': '1,200', '1,1': '80.5', '2,1': '請客' } }; assert.equal(tableModel(el, { style: 'cream', date: '2026-12-23' }).texts.find((t) => t.k === 'sn').s, '1,280.5');
  const days = { t: 'track', k: 'days', cols: 5, w: 328, h: 388, v: '' }, m = trackModel(days, { style: 'cream', date: '2027-02-10' }); assert.equal(m.cells.length, 28 * 5); const v = tapTrack(days, 7).v; assert.equal(trackModel({ ...days, v }, { style: 'cream', date: '2027-02-10' }).cells.filter((c) => c.on).length, 1);
  const bars = { t: 'track', k: 'cols', cols: 7, rows: 8, w: 298, h: 240, v: '' }; assert.equal(tapTrack(bars, 23).v, '0030000'); assert.equal(tapTrack({ ...bars, v: '0030000' }, 23).v, '0020000', '再點一次同一格就少一格');
});
test('深色的紙：直接寫的字變淺，白紙片上的字維持深色，存的資料不動', () => {
  const paper = paperOf('night'), page = { ...blankPage('berry.day'), paper: 'night' }, before = JSON.stringify(page.elements), list = layers(page.elements, paper, page.style), of = (f) => list.find(([e]) => f(e)); assert.equal(JSON.stringify(page.elements), before);
  const [body, under] = of((e) => e.role === 'body'); assert.ok(!under.dark, '撕邊的白紙上'); assert.ok(lum(inkOn(body.color, under)) < 0.2); const [day, night] = of((e) => /MMM/.test(e.auto || '')); assert.ok(night.dark); assert.ok(lum(inkOn(day.color, night)) > 0.4);
  for (const l of LAYOUTS) for (const [e, p] of layers(makeElements(l.id), paper, l.style)) if (e.t === 'text' && p.dark && (e.role || e.auto) && e.color) assert.ok(lum(inkOn(e.color, p).slice(0, 7)) > 0.19, `${l.id}「${e.auto || e.role}」在夜空紙上太暗`);
  const same = layers(page.elements, paperOf('white'), page.style); assert.ok(same.every(([e], i) => e === page.elements[i]), '淺色的紙原樣放行'); assert.equal(styleOf('swiss').paper, 'white');
});
test('打一句話比對的時候不會載入版型和貼紙', () => {
  assert.doesNotMatch(readFileSync(new URL('../../chizu/modules/journal/say.mjs', import.meta.url), 'utf8'), /^\s*import|import\(/m); const t = tools.find((x) => x.name === 'write_journal'); assert.equal(t.match, matchWrite); assert.equal(t.match('寫日記：今天下雨').args.text, '今天下雨'); assert.equal(matchFind('去年的今天').args.on_this_day, true); assert.equal(matchWrite('明天開會'), null);
});
