// 從圖片或手繪稿開始：只靠讀到的字和框，照位置猜出標題、輸入框、按鈕、清單、分頁
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { framesOf, screensOf, partsOf, sketchDraft } from '../../chizu/modules/genesis/generate/sketch.mjs';
import { checkSpec } from '../../chizu/genesis/validate.mjs';
import { walkApp } from '../../chizu/genesis/spec.mjs';
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
const line = (text, x, y, w, h = 20) => ({ text, box: { x, y, w, h } }), frame = (x, y, w, h) => ({ x, y, w, h }), kinds = (s) => partsOf(s).map((p) => p.kind), types = (spec, page = 0) => { const out = []; walkApp({ ...spec, pages: [spec.pages[page]], dialogs: [] }, (n) => { out.push(n.type); }); return out; };
const FORM = { w: 390, h: 844, lines: [line('9:41', 20, 12, 40, 14), line('新增讀書筆記', 24, 60, 180, 30), line('書名', 24, 130, 40), line('作者', 24, 220, 40), line('心得', 24, 310, 40), line('存起來', 160, 560, 70), line('書架', 60, 800, 40), line('統計', 180, 800, 40), line('設定', 300, 800, 40)], frames: [frame(24, 158, 342, 44), frame(24, 248, 342, 44), frame(24, 338, 342, 150), frame(24, 546, 342, 48)] };

test('找方框：手繪的粗線、淡色卡片、實心圓角按鈕都認得，文字不算', () => {
  const w = 400, h = 500, g = { w, h, data: new Uint8Array(w * h).fill(250) }, fill = (x, y, ww, hh, v) => { for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) g.data[j * w + i] = v; };
  fill(20, 20, 200, 60, 40); fill(24, 24, 192, 52, 250); fill(20, 120, 300, 100, 232); fill(21, 121, 298, 98, 255); fill(40, 300, 160, 48, 200); for (let i = 0; i < 12; i++) fill(60 + i * 9, 40, 2, 18, 30);
  const f = framesOf(g); assert.equal(f.length, 3, JSON.stringify(f)); assert.ok(f.some((x) => Math.abs(x.w - 200) < 6 && Math.abs(x.h - 60) < 6)); assert.ok(f.some((x) => Math.abs(x.w - 300) < 6)); assert.ok(f.some((x) => Math.abs(x.w - 160) < 6));
});
test('一張表單：欄位名接到下面的框，按鈕、底下的分頁分得出來', () => {
  const p = partsOf(screensOf(FORM)[0]); assert.deepEqual(p.filter((x) => x.kind === 'input').map((x) => [x.label, !!x.long]), [['書名', false], ['作者', false], ['心得', true]]); assert.equal(p.find((x) => x.kind === 'title').text, '新增讀書筆記'); assert.equal(p.find((x) => x.kind === 'button').text, '存起來'); assert.deepEqual(p.find((x) => x.kind === 'tabs').items, ['書架', '統計', '設定']);
  const d = sketchDraft([FORM]), t = d.spec.tables[0]; assert.equal(t.titleName, '書名'); assert.deepEqual(t.fields.slice(0, 2).map((f) => f.name), ['作者', '心得']); assert.equal(t.fields[1].type, 'longtext'); assert.equal(d.read.chars, 25); assert.ok(types(d.spec).includes('form')); assert.ok(d.spec.pages.some((x) => x.title === '統計')); assert.deepEqual(checkSpec(d.spec).filter((x) => x.level === 'error'), []);
});
test('一張清單：重複的卡片變成資料，名稱和小字分開；加號會打開新增', () => {
  const lines = [line('我的書櫃', 24, 60, 120, 32), line('搜尋書名或作者', 60, 118, 140)], frames = [frame(24, 106, 342, 44)]; ['小王子', '木屋日記', '山之歌'].forEach((t, i) => { const y = 170 + i * 90; frames.push(frame(24, y, 342, 76)); lines.push(line(t, 40, y + 12, 80, 22), line('看了一半', 40, y + 44, 70, 15)); }); frames.push(frame(24, 460, 342, 48)); lines.push(line('+ 新增一本', 150, 474, 90));
  const pic = { w: 390, h: 844, lines, frames }; assert.deepEqual(kinds(screensOf(pic)[0]), ['title', 'search', 'list', 'button']); const d = sketchDraft([pic]); assert.deepEqual(d.spec.tables[0].rows.map((r) => r.title), ['小王子', '木屋日記', '山之歌']); assert.equal(d.spec.tables[0].name, '書櫃'); const b = []; walkApp(d.spec, (n) => { if (n.type === 'button' && n.props.text === '新增一本') b.push(n); }); assert.equal(b[0].on.click[0].do, 'open'); assert.deepEqual(d.read.odd, []); assert.deepEqual(checkSpec(d.spec).filter((x) => x.level === 'error'), []);
});
test('打勾、選項、統計、圖片框、看不懂用途的按鈕照實說', () => {
  const pic = { w: 390, h: 844, lines: [line('出門清單', 24, 50, 120, 32), line('□ 鑰匙', 24, 120, 70), line('□ 雨傘', 24, 160, 70), line('重要', 40, 226, 40), line('普通', 120, 226, 40), line('分享', 170, 700, 50)], frames: [frame(30, 218, 60, 34), frame(110, 218, 60, 34), frame(24, 300, 342, 180), frame(100, 690, 190, 44)] };
  const p = partsOf(screensOf(pic)[0]); assert.deepEqual(p.find((x) => x.kind === 'todo').items, ['鑰匙', '雨傘']); assert.deepEqual(p.find((x) => x.kind === 'options').items, ['重要', '普通']); assert.ok(p.some((x) => x.kind === 'image')); const d = sketchDraft([pic]); assert.deepEqual(d.read.odd, ['分享']); assert.ok(types(d.spec).includes('todo')); assert.equal(d.spec.tables[0].fields.find((f) => f.type === 'select').options.length, 2);
});
test('一張圖畫了兩支手機就是兩頁；什麼都讀不到會說清楚', () => {
  const a = [line('首頁', 60, 60, 60, 28), line('買菜', 60, 160, 60), line('倒垃圾', 60, 200, 60), line('洗衣服', 60, 240, 60)], b = [line('關於', 460, 60, 60, 28), line('這是我做的小工具', 460, 160, 180)]; const pic = { w: 800, h: 700, lines: [...a, ...b], frames: [frame(30, 30, 320, 620), frame(430, 30, 320, 620)] };
  assert.equal(screensOf(pic).length, 2); const d = sketchDraft([pic]); assert.deepEqual(d.spec.pages.filter((p) => !p.of).map((p) => p.title), ['首頁', '關於']); assert.throws(() => sketchDraft([{ w: 10, h: 10, lines: [], frames: [] }]), /讀不到字/);
});
// 真的在裝置上讀過的一張（字框是當時的結果）：漏讀「片名」、「電」「導」被當成框、按鈕前面多一個引號
test('讀得不完整也拼得起來：字裡的小框不算，沒讀到的欄位名給預設的', () => {
  const b = (text, x, y, w, h) => ({ text, box: { x, y, w, h } }), pic = { w: 780, h: 1500, lines: [b('電影紀錄', 54, 63, 217, 51), b('導演', 52, 371, 64, 32), b('心得', 52, 552, 64, 31), b('存起來', 331, 964, 99, 32), b('“分享給朋友', 48, 1101, 334, 30), b('電影', 88, 1422, 73, 31), b('統計', 346, 1422, 76, 31)], frames: [[46, 596, 686, 286], [46, 926, 686, 106], [46, 236, 686, 97], [46, 416, 686, 97], [46, 1066, 335, 95], [162, 61, 55, 53], [108, 63, 53, 52], [90, 1421, 67, 33], [49, 370, 34, 34], [83, 190, 33, 34], [221, 1102, 30, 30]].map(([x, y, w, h]) => ({ x, y, w, h })) };
  const d = sketchDraft([pic]), t = d.spec.tables[0]; assert.equal(d.name, '電影紀錄'); assert.deepEqual([t.titleName, ...t.fields.map((f) => f.name)], ['名稱', '導演', '心得']); assert.deepEqual(d.read.odd, ['分享給朋友']); assert.equal(d.read.boxes, 6); assert.ok(!types(d.spec).includes('todo'));
});
