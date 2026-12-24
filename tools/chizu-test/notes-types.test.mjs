// 筆記類型的純邏輯：互相轉換要留得住原稿、資料表的公式與排序、字幕檔。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mdToBlocks } from '../../chizu/fmt/md.mjs';
import { convertFields, canRestore, restoreFields, outlineBlocks } from '../../chizu/modules/notes/types/convert.mjs';
import * as G from '../../chizu/modules/notes/types/grid.mjs';
import { tiesOf, marksOf, across, keepSame } from '../../chizu/modules/notes/types/pair.mjs';
import { readSubs, writeSrt, lineAt } from '../../chizu/modules/notes/types/subs.mjs';
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
const note = (md, type = 'block_document', x = {}) => ({ title: '官網改版', type, blocks: mdToBlocks(md, { keepTitle: true }).blocks, ...x }), text = (n) => n.blocks.map((b) => b.content), MD = '首頁太擠。\n\n## 決定\n\n- 流程縮成三步\n- **英文版**先保留\n\n| 頁面 | 天數 |\n| --- | --- |\n| 首頁 | 3 |';

test('Markdown 兩邊對齊：每一段對到自己那一塊，捲到頭捲到底都一起到；沒改到的段落沿用原本的區塊', () => {
  const src = '---\ntags: [a]\n---\n# 甲\n\n一段\n\n- 一\n- 二\n- 三\n\n![圖](blob:x)\n\n最後', read = (t, was) => keepSame(mdToBlocks(t, { keepTitle: true, segments: true }), was), doc = read(src), rows = src.split('\n'), of = new Map(doc.blocks.map((b) => [b.id, b]));
  assert.deepEqual(tiesOf(doc, src).map((t) => [rows[t.line], of.get(t.id).type]), [['# 甲', 'heading'], ['一段', 'paragraph'], ['- 一', 'bullet'], ['- 二', 'bullet'], ['- 三', 'bullet'], ['![圖](blob:x)', 'image'], ['最後', 'paragraph']]);
  const marks = marksOf([{ line: 1, id: 'a' }, { line: 2, id: 'b' }, { line: 3, id: 'gone' }], (n) => n * 100, (id) => ({ a: 50, b: 900 })[id], [400, 1200]); assert.deepEqual(marks, [[0, 0], [100, 50], [200, 900], [400, 1200]]); assert.equal(across(marks, 150, 0), 475); assert.equal(across(marks, 475, 1), 150); assert.equal(across(marks, 0, 0), 0); assert.equal(across(marks, 400, 0), 1200);
  const next = read(src.replace('一段', '一段改過'), doc); assert.equal(next.blocks.find((b) => b.type === 'image'), doc.blocks.find((b) => b.type === 'image')); assert.equal(next.blocks[1].content, '一段改過');
});
test('換成任何一種再換回來，一個字都不少', () => {
  for (const to of ['list', 'markdown', 'mindmap', 'sheet', 'code', 'lesson', 'canvas', 'ink', 'sticky', 'meeting', 'journal', 'reading', 'voice', 'image', 'video', 'creative', 'smart']) {
    const a = note(MD), b = { ...a, ...convertFields(a, to) }; assert.equal(b.type, to); assert.ok(b.blocks.length, to + ' 不能是空的'); const c = { ...b, ...convertFields(b, 'block_document') }; assert.deepEqual(c.blocks, a.blocks, to + ' 換回來要是原樣'); assert.equal(c.back, true);
  }
});
test('換成清單：一行一項，原本的標題變成分組；換成心智圖：大綱留得住層次', () => {
  const l = convertFields(note(MD), 'list').blocks; assert.deepEqual(l.filter((b) => b.type === 'checkbox').map((b) => b.content), ['首頁太擠。', '流程縮成三步', '**英文版**先保留']); assert.ok(l.some((b) => b.type === 'table'), '表格不能不見');
  const m = convertFields(note(MD), 'mindmap').blocks; assert.equal(m[0].type, 'mindmap'); assert.match(m[0].content, /^官網改版\n/); assert.match(m[0].content, /流程縮成三步/); assert.ok(m.some((b) => b.type === 'table')); assert.deepEqual(outlineBlocks('中心\n  首頁\n    按鈕\n  預約').map((b) => [b.type, b.content]), [['heading', '首頁'], ['bullet', '按鈕'], ['bullet', '預約']]);
});
test('換過去又改過內容：不會偷偷蓋掉，兩份都還拿得到', () => {
  const a = note(MD), b = { ...a, ...convertFields(a, 'list') }; assert.equal(canRestore(b, 'block_document'), false, '沒改過就直接還原，不用問'); const edited = { ...b, blocks: [...b.blocks, { id: 'x', type: 'checkbox', content: '後來加的' }] };
  assert.equal(canRestore(edited, 'block_document'), true); assert.ok(text(convertFields(edited, 'block_document')).includes('後來加的')); const old = restoreFields(edited, 'block_document'); assert.deepEqual(old.blocks, a.blocks); assert.ok(old.forms.list.blocks.some((x) => x.content === '後來加的'), '沒選的那一份也要留著');
});
test('課堂換成普通：重點欄與總結都在，變成小標題底下的內容', () => { const n = note('光合作用。', 'lesson'); n.blocks.push({ id: 'c', type: 'bullet', content: '在哪裡發生？', zone: 'cue' }, { id: 's', type: 'paragraph', content: '在葉綠體。', zone: 'sum' }); assert.deepEqual(text(convertFields(n, 'block_document')), ['光合作用。', '重點與提問', '在哪裡發生？', '總結', '在葉綠體。']); });
test('資料表：公式會算、插一列公式跟著移、排序照數字大小而且空白在最後', () => {
  let t = { rows: [['項目', '錢'], ['咖啡', '120'], ['午餐', '95'], ['', '']] }; t = { ...t, ...G.setCells(t, 3, 0, [['合計', '=SUM(B2:B3)']]) }; assert.equal(t.rows[3][1], '215'); assert.equal(t.formulas.B4, '=SUM(B2:B3)');
  const more = { ...t, ...G.lines(t, 'addRow', 2) }; assert.equal(more.rows.length, 5); assert.equal({ ...more, ...G.setCells(more, 2, 1, [['30']]) }.rows[4][1], '245');
  const s = { rows: [['項目', '錢'], ['a', '9'], ['b', ''], ['c', '100'], ['d', '20']], header: true }; assert.deepEqual(G.sortBy(s, 1, false).rows.map((r) => r[0]), ['項目', 'a', 'd', 'c', 'b']); assert.deepEqual(G.sortBy(s, 1, true).rows.map((r) => r[0]), ['項目', 'c', 'd', 'a', 'b']);
});
test('字幕檔：SRT 與 VTT 都讀得進來，寫出去再讀回來一樣，播到哪句找得到', () => {
  const srt = '1\n00:00:01,000 --> 00:00:03,500\n大家好\n\n2\n00:01:02,250 --> 00:01:05,000\n今天講<i>光合作用</i>\n第二行\n', l = readSubs(srt); assert.deepEqual(l.map((x) => x.t), [1, 62.25]); assert.match(l[1].text, /^今天講光合作用/);
  assert.deepEqual(readSubs('WEBVTT\n\n01:02.250 --> 01:05.000\n今天講').map((x) => [x.t, x.text]), [[62.25, '今天講']]); assert.deepEqual(readSubs(writeSrt(l, 70)).map((x) => x.t), [1, 62.25]); assert.equal(lineAt(l, 0), -1); assert.equal(lineAt(l, 30), 0); assert.equal(lineAt(l, 63), 1);
});
