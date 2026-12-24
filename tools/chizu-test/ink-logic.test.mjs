// 手寫：筆畫壓縮、筆壓與收筆、橡皮、形狀、回放時間、手畫圖變節點、一句話、PDF 路徑（純函式，不用瀏覽器）
import test from 'node:test';
import assert from 'node:assert/strict';
import { packPoints, unpackPoints } from '../../chizu/canvas/inkpack.mjs';
import { toPoints } from '../../chizu/canvas/ink.mjs';
import { Trace, tiltOf, feelOf, radiusOf } from '../../chizu/modules/ink/engine/pens.mjs';
import { makeStroke, pointsOf, rub, inLoop, moved, boxOf, partOf } from '../../chizu/modules/ink/engine/strokes.mjs';
import { shapeFrom } from '../../chizu/modules/ink/engine/shapes.mjs';
import { timeline, wallOf, secOf, heardAt, written } from '../../chizu/modules/ink/replay.mjs';
import { toGraph, toTree, toOutline } from '../../chizu/modules/ink/group.mjs';
import { townSketch } from '../../chizu/modules/ink/sketch.mjs';
import { matchInk, matchInkPage, inkTo } from '../../chizu/modules/ink/words.mjs';
import { ops } from '../../chizu/modules/ink/export.mjs';

const wave = (n = 80, p = 0.5) => Array.from({ length: n }, (_, i) => ({ x: 100 + i * 4, y: 200 + Math.sin(i / 6) * 40, p: p * (0.6 + 0.4 * Math.sin(i / 9)) }));
const pen = { b: 'pen', c: 'ink', s: 4.5 };

test('筆畫壓縮：來回誤差不到半個單位的十分之一，陣列和字串都讀得懂，壞掉的字串不會當掉', () => {
  const pts = [...wave(), { x: -35.2, y: 11110.4, p: 1, k: 0.7 }], back = unpackPoints(packPoints(pts)); assert.equal(back.length, pts.length);
  back.forEach((q, i) => { assert.ok(Math.abs(q.x - pts[i].x) <= 0.051 && Math.abs(q.y - pts[i].y) <= 0.051 && Math.abs(q.p - pts[i].p) <= 0.006); }); assert.equal(back.at(-1).k, 0.7);
  assert.ok(packPoints(wave()).length < JSON.stringify(wave().flatMap((q) => [q.x, q.y, q.p])).length / 4); assert.deepEqual(toPoints([1, 2, 0.5]), [{ x: 1, y: 2, p: 0.5 }]); assert.equal(toPoints(packPoints(wave(5))).length, 5); assert.doesNotThrow(() => unpackPoints('1AB*壞掉'));
});
test('筆：60Hz 和 240Hz 寫出來一樣、重壓比較粗、最後一點落在真正提筆的地方、點一下看得到', () => {
  const run = (hz) => { const t = new Trace({ brush: 'pen', width: 4.5, force: true, scale: 0.8 }); for (let ms = 0; ms <= 600; ms += 1000 / hz) t.add(100 + ms * 0.5, 200 + Math.sin(ms / 90) * 40, { pressure: 0.3, time: ms }); return t.finish(); }, slow = run(60), fast = run(240), at = (l, x) => { const i = l.findIndex((q) => q.x >= x), a = l[i - 1], b = l[i]; return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x); };
  for (const x of [180, 260, 330]) assert.ok(Math.abs(at(slow, x) - at(fast, x)) < 5, `x=${x}`); assert.ok(Math.abs(slow.at(-1).x - 400) < 0.6);
  assert.ok(feelOf(0.6) > feelOf(0.2)); assert.ok(radiusOf('pencil', 5, 0.5, 1) > radiusOf('pencil', 5, 0.5, 0) * 3); assert.equal(tiltOf({ tiltX: 20, tiltY: 0 }), 0); assert.equal(tiltOf({ tiltX: 75, tiltY: 0 }), 1);
  const dot = new Trace({ brush: 'pen', width: 4.5, force: true, scale: 0.8 }); dot.add(10, 10, { pressure: 0, time: 0 }); assert.ok(dot.finish()[0].p >= 0.5);
});
test('橡皮：局部只擦碰到的一段，整筆就整筆，可以只擦螢光筆；套索圈到才算，縮放連粗細一起', () => {
  const s = makeStroke(pen, wave()), light = makeStroke({ b: 'highlighter', c: 'cheese', s: 7.5 }, wave()), a = { x: 260, y: 100 }, b = { x: 260, y: 320 }, cut = rub([s, light], a, b, 8); assert.equal(cut.gone.length, 2); assert.equal(cut.list.length, 4); assert.ok(cut.list.every((x) => x.c === 'ink' || x.c === 'cheese'));
  assert.equal(rub([s, light], a, b, 8, { mode: 'whole' }).list.length, 0); assert.deepEqual(rub([s, light], a, b, 8, { mode: 'whole', only: true }).list, [s]); assert.equal(rub([s], { x: 900, y: 900 }, { x: 910, y: 900 }, 8), null);
  const box = [{ x: 60, y: 120 }, { x: 460, y: 120 }, { x: 460, y: 280 }, { x: 60, y: 280 }]; assert.deepEqual(inLoop([s], box), [s]); assert.deepEqual(inLoop([s], box.map((q) => ({ x: q.x + 600, y: q.y }))), []);
  const big = moved(s, { k: 2, ox: 100, oy: 200 }); assert.equal(big.s, 9); assert.ok(Math.abs(boxOf(big).w - boxOf(s).w * 2) < 6); assert.equal(partOf(s, 0.5).length < pointsOf(s).length, true);
});
test('形狀：手畫的圓變橢圓、直線會吸到水平、鋸齒不亂變', () => {
  const ring = Array.from({ length: 60 }, (_, i) => ({ x: 300 + Math.cos(i / 9.4) * 90 + Math.sin(i) * 2, y: 300 + Math.sin(i / 9.4) * 60 })), circle = shapeFrom(ring); assert.equal(circle.name, 'ellipse'); assert.ok(circle.make().length > 20);
  const line = shapeFrom(Array.from({ length: 30 }, (_, i) => ({ x: 100 + i * 10, y: 200 + Math.sin(i) }))); assert.equal(line.name, 'line'); const [p, q] = line.make({ x: 520, y: 210 }); assert.ok(Math.abs(p.y - q.y) < 1);
  assert.equal(shapeFrom(Array.from({ length: 60 }, (_, i) => ({ x: 100 + i * 6, y: 200 + (i % 2) * 60 })))?.name === 'ellipse', false);
});
test('回放：停頓縮短、寫字速度不變；錄音暫停過也對得上時刻', () => {
  const s = (t, d) => ({ ...makeStroke(pen, wave(6)), t, d }), items = written([{ id: 'a', strokes: [s(5000, 300), s(1000, 500), { ...s(0, 0), t: undefined }] }]); assert.deepEqual(items.map((x) => x.from), [1000, 5000]);
  const line = timeline(items, 700); assert.equal(line.total, 500 + 700 + 300); assert.equal(line.wall(250), 1250); assert.equal(line.wall(1300), 5100); assert.equal(line.at(5100), 1300);
  const rec = { id: 'r', at: 10000, dur: 20, segs: [[0, 10000], [8, 60000]] }; assert.equal(wallOf(rec, 10), 62000); assert.equal(secOf(rec, 62000), 10); assert.equal(secOf(rec, 13000), 3); assert.equal(secOf(rec, 40000), null); assert.equal(heardAt([rec], { t: 61000 }).sec, 9);
});
test('手畫的圖：五個圈連到中間 → 一棵樹；沒有圈就說不出結構', () => {
  const sketch = townSketch(1e12), g = toGraph(sketch); assert.equal(g.nodes.length, 6); assert.equal(g.links.length, 5); const tree = toTree(g); assert.equal(tree[0].depth, 0); assert.equal(tree.filter((r) => r.depth === 1).length, 5);
  const middle = g.nodes.find((n) => n.id === tree[0].id); assert.ok(Math.abs(middle.box.x + middle.box.w / 2 - 498) < 30); assert.equal(toOutline([{ depth: 0, text: '起司' }, { depth: 1, text: '' }]), '起司\n  （沒寫）'); assert.ok(toGraph([makeStroke(pen, wave(8))]).nodes.length < 2);
  const typed = toGraph([...sketch, { b: 'text', c: 'ink', s: 20, x: 470, y: 440, w: 60, text: '城', p: [] }]); assert.ok(typed.nodes.some((n) => n.text === '城'));
});
test('一句話開紙；問別的事不要搶', () => {
  assert.equal(matchInk('拿一張方格紙').args.paper, 'grid'); assert.equal(matchInk('我要手寫').score > 0.8, true); assert.equal(matchInk('新增一張五線譜').args.paper, 'staff'); assert.equal(matchInk('開一本手寫，標題叫練琴').args.title, '練琴');
  for (const t of ['把這張紙收好', '明天要買衛生紙', '手寫變成文字', '新增一張便利貼']) assert.equal(matchInk(t), null, t);
  // 話裡有「手寫」不等於要開一本：問在哪、在說自己的字、要交的作業、要寫給誰、要加頁的，都不是
  for (const t of ['手寫的筆記在哪', '我的手寫很醜', '練習手寫', '手寫卡片給媽媽', '手寫本加一頁', '明天要交手寫作業', '我要手寫一封信給媽媽', '手寫怎麼用', '不要手寫', '明天要買一張方格紙', '拿一張方格紙給小明']) assert.equal(matchInk(t), null, t);
  assert.deepEqual(matchInk('幫我開一本橫式的方格手寫筆記').args, { paper: 'grid', shape: 'wide' }); assert.equal(matchInk('開一本手寫，標題叫方格紙怎麼用').args.paper, undefined, '標題裡的字不算紙的種類');
});
test('開一本手寫的幾種常見說法：我要一張、句尾的吧、再開一本、名字說在前面或用冒號引號', () => {
  const args = (t) => matchInk(t)?.args ?? null;
  // 只說紙：要、需要後面緊接「一張」才算；拿、給我可以不說幾張
  for (const t of ['我要一張方格紙', '我需要一張方格紙', '拿方格紙']) assert.deepEqual(args(t), { paper: 'grid' }, t); assert.deepEqual(args('給我五線譜紙'), { paper: 'staff' });
  for (const t of ['我要一本手寫筆記', '開一本手寫筆記吧', '再開一本手寫', '今天想手寫', '我要手寫好了']) assert.deepEqual(args(t), {}, t);
  // 名字
  for (const t of ['開一本數學的手寫筆記', '開數學手寫本', '開一本手寫 數學', '開一本叫數學的手寫', '建立手寫筆記「數學」', '開一本手寫：數學']) assert.deepEqual(args(t), { title: '數學' }, t);
  for (const t of ['開一本手寫筆記用方格紙', '用方格紙開一本手寫']) assert.deepEqual(args(t), { paper: 'grid' }, t); assert.deepEqual(args('開一本數學的手寫筆記用方格紙'), { paper: 'grid', title: '數學' });
  // 只差一兩個字、但不是要開一本的
  for (const t of ['我要方格紙', '我要買方格紙', '今天要買一張方格紙', '我要一張方格紙的錢', '我需要一張方格紙嗎', '給我五線譜紙的價錢', '拿方格紙去影印', '用方格紙包禮物', '需要一張紙', '我要一本筆記本',
    '再手寫一次', '今天手寫了三頁', '今天想手寫卡片給媽媽', '今天要交手寫作業',
    '開啟手寫筆記', '打開數學手寫本', '開昨天的手寫', '開數學的手寫', '開一本昨天的手寫', '開一本給媽媽的手寫', '開一本我的手寫筆記', '開那本手寫本', '開心手寫筆記',
    '開一本手寫叫做什麼好', '開一本手寫叫什麼', '開一本手寫 什麼好', '開一本手寫 給小明', '我要手寫 一封信', '開一本手寫哪一種好']) assert.equal(matchInk(t), null, t);
});
test('加頁、變成文字或心智圖：要說得出是手寫的那一本', () => {
  assert.deepEqual(matchInkPage('手寫本加一頁').args, {}); assert.deepEqual(matchInkPage('在手寫本後面再加兩頁方格紙').args, { count: 2, paper: 'grid' }); assert.equal(matchInkPage('手寫本加一頁').score, 0.9);
  for (const t of ['加一頁', '簡報加一頁', '手寫本要加幾頁', '手寫本加一頁要怎麼做', '手寫本不要加頁', '手寫本加一百頁']) assert.equal(matchInkPage(t), null, t);
  // 說了「這頁」「這本」要一起帶出來，工具才知道轉哪一頁（沒帶的時候永遠轉第一頁）；沒說就留給工具看現在開著什麼
  assert.deepEqual(inkTo('把手寫轉成文字'), { what: 'text', scope: null }); assert.deepEqual(inkTo('辨識手寫'), { what: 'text', scope: null }); assert.deepEqual(inkTo('把這頁手寫變成心智圖'), { what: 'mindmap', scope: 'page' });
  assert.deepEqual(inkTo('把這一頁手寫轉成文字'), { what: 'text', scope: 'page' }); assert.deepEqual(inkTo('辨識這頁手寫'), { what: 'text', scope: 'page' }); assert.deepEqual(inkTo('把整本手寫轉成文字'), { what: 'text', scope: 'book' }); assert.deepEqual(inkTo('把這本手寫筆記變成心智圖'), { what: 'mindmap', scope: 'book' });
  for (const t of ['手寫怎麼轉成文字', '把語音轉成文字', '手寫能轉成文字嗎', '手寫辨識準不準', '不要把手寫轉成文字', '把手寫筆記轉給小明', '這頁手寫是什麼字', '把這頁轉成文字', '這頁手寫轉成文字要多久']) assert.equal(inkTo(t), null, t);
});
test('PDF 路徑：二次曲線換成三次，頭尾不變', () => { assert.equal(ops('M0 0Q3 0 3 3Z'), '0 0 m\n2 0 3 1 3 3 c\nh'); assert.equal(ops('M-1.5 2L4 .5'), '-1.5 2 m\n4 0.5 l'); });
