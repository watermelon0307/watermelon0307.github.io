// 手帳的邏輯：版型齊全、換版型不掉字、拼貼、寫進手帳的工具、鎖、年度小冊
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../../chizu/core/store.mjs';
import { settings } from '../../chizu/core/settings.mjs';
import { today, addDays } from '../../chizu/core/time.mjs';
import '../../chizu/core/kinds.mjs';
import * as D from '../../chizu/modules/journal/data.mjs';
import { LAYOUTS, USES, blankPage } from '../../chizu/modules/journal/layouts.mjs';
import { PAPERS } from '../../chizu/modules/journal/papers.mjs';
import { BRUSHES } from '../../chizu/modules/journal/brushes.mjs';
import { SHEETS } from '../../chizu/modules/journal/stickers.mjs';
import { COLLAGES, arrange } from '../../chizu/modules/journal/collage.mjs';
import { center, scaled, turned, inside, okScale } from '../../chizu/modules/journal/gear.mjs';
import { markBook, openBook } from '../../chizu/modules/journal/shut.mjs';
import * as T from '../../chizu/modules/journal/tools.mjs';
import { yearFacts, reportPages, keepReport } from '../../chizu/modules/journal/report.mjs';

const wipe = () => { store.remove(store.everything().map((o) => o.id)); settings.set('journal.book', undefined); settings.set('journal.layout', undefined); };
after(() => setTimeout(() => process.exit(), 50));                                   // Node 沒有 IndexedDB，存檔的重試會一直掛著
const photo = (i) => ({ id: 'ph' + i, t: 'photo', x: 40 + i * 90, y: 300, w: 80, h: 80, r: i, frame: 'white', blob: 'blob' + i, iw: 400, ih: 300 });

test('規格要的數量：每種風格至少五種用途，紙、筆、貼紙都夠', () => {
  assert.ok(LAYOUTS.length >= 100 && PAPERS.length >= 30 && BRUSHES.length >= 20); assert.equal(new Set(LAYOUTS.map((l) => l.id)).size, LAYOUTS.length); const n = SHEETS.reduce((s, x) => s + (Array.isArray(x.items) ? x.items.length : Object.keys(x.items).length), 0); assert.ok(n >= 80, `貼紙 ${n}`);
  for (const s of new Set(LAYOUTS.map((l) => l.style))) { const uses = new Set(LAYOUTS.filter((l) => l.style === s).map((l) => l.use)); assert.ok(uses.size >= 5, s); for (const u of ['day', 'week', 'month', 'collage']) assert.ok(uses.has(u) || s === 'sea' || s === 'taro', `${s} 少了 ${u}`); } assert.ok(USES.length >= 7);
  for (const l of LAYOUTS) { const p = blankPage(l.id), ids = p.elements.map((e) => e.id); assert.equal(new Set(ids).size, ids.length, l.id); assert.ok(PAPERS.some((x) => x.id === p.paper), l.id); assert.ok(p.elements.some((e) => e.role), `${l.id} 沒有可以寫的地方`); }
});
test('一路換過全部版型，字和照片一個都不少', () => {
  let p = { ...blankPage('cream.day'), date: '2026-05-06', kind: 'journal' }; p.elements = [...D.appendText(p, '第一行\n第二行'), photo(0), photo(1), { id: 'mine', t: 'sticker', s: 'plant.fern', x: 10, y: 10, w: 40, h: 60 }];
  for (const l of LAYOUTS) { p = { ...p, ...D.relayout(p, l.id) }; const all = [...D.wordsOf(p), ...Object.values(p.keep?.texts || {})].join('\n'); assert.ok(all.includes('第一行') && all.includes('第二行'), l.id); assert.equal(D.photosOf(p).length + (p.keep?.photos?.length || 0), 2, `${l.id} 照片`); assert.ok(p.elements.some((e) => e.id === 'mine'), l.id); }
  p = { ...p, ...D.relayout(p, 'cream.day') }; const back = D.photosOf(p).find((e) => e.blob === 'blob0'); assert.deepEqual([back.x, back.y, back.w], [40, 300, 80], '隨手貼的照片回到原來的地方');
});
test('清單換版型時打勾跟著走', () => { let p = { ...blankPage('cream.list'), date: today() }; p.elements = p.elements.map((e) => (e.role === 'list' ? { ...e, text: '一\n二\n三', done: [1] } : e)); const q = D.relayout(p, 'berry.list'), l = q.elements.find((e) => e.role === 'list'); assert.equal(l.text, '一\n二\n三'); assert.deepEqual(l.done, [1]); });
test('拼貼：一到九張、每一種排法都不超出範圍', () => { const box = [22, 26, 356, 508]; for (const { id } of COLLAGES) for (let n = 1; n <= 9; n++) { const r = arrange(id, Array.from({ length: n }, (_, i) => ({ iw: [4, 3, 16, 9][i % 4], ih: [3, 4, 9, 16][i % 4] })), box); assert.equal(r.length, n); for (const b of r) assert.ok(b.w > 12 && b.h > 12 && b.x > -30 && b.y > -30 && b.x + b.w < 430 && b.y + b.h < 590, `${id} ${n} 張 ${JSON.stringify(b)}`); } });
test('縮放和旋轉：轉回來、放回去都在原位，縮到底也還抓得到', () => {
  const e = { ...photo(1), r: 12 }, mid = center(e), near = (a, b) => assert.ok(Math.abs(a - b) < 0.2, `${a} ${b}`); let t = { ...e, ...turned(e, 73, [200, 280]) }; t = { ...t, ...turned(t, -73, [200, 280]) }; near(t.x, e.x); near(t.y, e.y); near(t.r, e.r);
  let s = { ...e, ...scaled(e, 2, mid) }; near(s.w, e.w * 2); near(center(s)[0], mid[0]); s = { ...s, ...scaled(s, 0.5, mid) }; near(s.w, e.w); assert.ok(okScale([e], 0.0001) * e.w >= 11.9, '不會縮到看不見'); assert.ok(inside(e, ...mid) && !inside(e, 5, 5));
});
test('寫進手帳：寫在同一頁、寫滿接下一頁、帶入那天做完的事', () => {
  wipe(); const a = T.write({ text: '今天去看海。', mood: 4 }); assert.match(D.pageText(store.get(a.ids[0])), /看海/); assert.equal(store.all('health').filter((o) => o.type === 'mood').length, 1, '心情也放進心情盒');
  T.write({ text: '晚上吃火鍋。' }); assert.equal(D.pagesOn(today()).length, 1); for (let i = 0; i < 12; i++) T.write({ text: '很長的一段，'.repeat(12) }); assert.ok(D.pagesOn(today()).length > 1, '寫滿就多一頁');
  const d = addDays(today(), -1); store.create('task', { title: '寄出報告', status: 'done', doneAt: d + 'T09:30:00.000Z' }); T.write({ date: d, with_day: true }); assert.match(D.pageText(D.pagesOn(d)[0]), /寄出報告/); assert.throws(() => T.write({ date: d, with_day: true }), /沒有/, '貼過的不重複貼');
  const n = store.all('journal').length, u = T.write({ date: addDays(today(), -5), text: '會被復原' }); u.undo(); assert.equal(store.all('journal').length, n);
});
test('一次寫很長：一頁一頁接下去，一個字都不少', () => { wipe(); const long = Array.from({ length: 90 }, (_, i) => `第${i + 1}句話寫在這裡，看看會不會不見。`).join(''), r = T.write({ text: long }), pages = D.pagesOn(today()); assert.ok(pages.length > 1); assert.equal(pages[0].id, r.ids[0]); assert.equal(pages.map((p) => D.mainText(p).text).join(''), long); for (const p of pages) assert.equal(D.isFull(D.mainText(p)), false); assert.equal(new Set(pages.map((p) => p.bookId)).size, 1); });
test('上鎖的本子：搜尋、月曆、工具都看不到，打開才看得到', () => {
  wipe(); T.write({ text: '不想給人看的事' }); const b = D.mainBook(); markBook(b.id, true); assert.equal(D.allPages().length, 0); assert.equal(T.find({ query: '不想給人看' }).data.length, 0); assert.throws(() => T.write({ text: '再寫一句' }), /鎖著/); openBook(b.id); assert.equal(D.allPages().length, 1); assert.equal(T.find({ query: '不想給人看' }).data.length, 0, '打開了也不給芝芝看'); markBook(b.id, false); assert.equal(T.find({ query: '不想給人看' }).data.length, 1);
});
test('去年的今天、一句話就懂', () => {
  wipe(); const T0 = today(), last = (+T0.slice(0, 4) - 1) + (T0.slice(5) === '02-29' ? '-02-28' : T0.slice(4)); T.write({ date: last, text: '一年前寫的' }); if (T0.slice(5) !== '02-29') assert.equal(T.find({ on_this_day: true }).data[0].date, last);
  assert.deepEqual(T.matchWrite('幫我寫進手帳：今天去看海').args, { text: '今天去看海' }); assert.deepEqual(T.matchWrite('把今天完成的事加入日記').args, { with_day: true }); assert.equal(T.matchWrite('明天三點開會'), null); assert.deepEqual(T.matchFind('去年的今天在做什麼').args, { on_this_day: true }); assert.equal(T.matchFind('找日記裡的火鍋').args.query, '火鍋'); assert.ok(T.matchAsk('日記要寫什麼')); assert.ok(T.ask({}).data.prompts.length >= 3);
});
test('年度小冊：數字和資料一樣，沒有資料的頁不放，收進書架不影響月曆', () => {
  wipe(); const y = today().slice(0, 4); assert.deepEqual(reportPages(y), []); const days = [0, -1, -2].map((n) => addDays(today(), n)).filter((d) => d.startsWith(y)); for (const d of days) T.write({ date: d, text: '一二三四五', place: '河邊' }); const f = yearFacts(y); assert.equal(f.days.length, days.length); assert.equal(f.chars, days.length * 5); assert.deepEqual(f.places, [['河邊', days.length]]);
  const pages = reportPages(y), keys = pages.map((p) => p.key); assert.ok(keys.includes('open') && keys.includes('next')); assert.ok(!keys.includes('focus') && !keys.includes('photos')); const n = D.allPages().length, b = keepReport(y, pages); assert.equal(D.pagesIn(b.id).length, pages.length); assert.equal(D.allPages().length, n); assert.equal(yearFacts(y).chars, days.length * 5, '小冊自己不算進去'); assert.notEqual(D.mainBook().id, b.id);
});
test('存成版型：字和照片變成空位，換回來還是同一個樣子', () => { wipe(); const s = T.write({ text: '這些字不要留在版型裡' }), page = store.get(s.ids[0]), t = D.saveTemplate(page, '我的'); assert.ok(!JSON.stringify(t.elements).includes('不要留在版型')); const p2 = { ...page, ...D.relayout(page, t.id) }; assert.equal(p2.layout, t.id); assert.match(D.pageText(p2), /不要留在版型/); });
