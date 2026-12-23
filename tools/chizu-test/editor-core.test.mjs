// 區塊編輯器：行內文字的讀寫與區塊陣列的編輯動作（不需要瀏覽器）
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInline, writeInline, markRange, marksAt, lenOf, plainOf, NONE } from '../../chizu/editor/inline.mjs';
import * as M from '../../chizu/editor/model.mjs';
import { createBlock } from '../../chizu/editor/registry.mjs';
import { inlineTokens, sameInline } from '../../chizu/fmt/blocks.mjs';

const b = (type, content, fields) => createBlock(type, { content, ...fields });
const show = (blocks) => blocks.map((x) => '  '.repeat(x.indent) + x.type[0] + ':' + (x.content || '')).join('\n');
const caret = (x, off) => M.at(x.id, off);

test('行內 Markdown 讀進來再寫出去，看起來一模一樣', () => {
  const cases = ['普通文字', '這是**「粗體」**後面', '*斜*~~刪~~==螢==`碼`', '$E=mc^2$ 和 $100元', '[文字](https://a.com "說明")', 'https://a.com/x?y=1，後面', '寄到 a@b.com。',
    '[[筆記#標題|顯示]] ((b_abc12345))', '#標籤 #a/b C#', '\\#不是標籤 \\*星號\\*', '[底線]{u}[色]{c=taro}[底]{bg=matcha}[合]{u c=sea}', '**粗[連*結*](https://x.y)** 尾', '第一行\n第二行', '^[直接寫的註腳] [^1]',
    '<sub>2</sub> <kbd>⌘</kbd>', '`a\\`b`', '%%註解%% ![圖|300](https://a.com/a.png)', '[@小明](#/contacts/person_1)', '2*3*4 a_b_c', '**粗**#標籤', '<https://a.com/中文>'];
  for (const c of cases) assert.ok(sameInline(inlineTokens(writeInline(parseInline(c))), inlineTokens(c)), `${c} → ${writeInline(parseInline(c))}`);
  assert.equal(writeInline(parseInline('\\#不是標籤')), '\\#不是標籤');
  assert.equal(writeInline(parseInline('看 #重點 與 https://a.com/b')), '看 #重點 與 https://a.com/b');
});

test('樣式套用與接著打字要帶的樣式', () => {
  const runs = markRange(parseInline('一二三四五'), 1, 3, 'bold', true);
  assert.equal(writeInline(runs), '一**二三**四五');
  assert.equal(marksAt(runs, 3).bold, true, '粗體尾巴接著打還是粗體');
  assert.equal(marksAt(parseInline('[連結](https://a.com)'), 2), NONE, '連結後面接著打不是連結');
  assert.equal(writeInline(markRange(parseInline('a b'), 0, 3, 'code', true)), '`a b`');
  assert.equal(lenOf(parseInline('x[[筆記]]y')), 3);
  assert.equal(plainOf(parseInline('x[[筆記]]y')), 'x\uFFFCy');
});

test('Enter 切開、清單接清單、空項目退回段落', () => {
  const l = b('bullet', '買牛奶與麵包');
  let r = M.splitBlock([l], caret(l, 3));
  assert.equal(show(r.blocks), 'b:買牛奶\nb:與麵包');
  assert.equal(r.sel.focus.off, 0);
  r = M.splitBlock(r.blocks, M.at(r.blocks[1].id, 3));
  assert.equal(r.blocks.length, 3);
  r = M.splitBlock(r.blocks, r.sel);
  assert.equal(r.blocks[2].type, 'paragraph');
  const h = b('heading', '標題', { level: 2 }), c = b('checkbox', '做事', { checked: true, taskId: 'task_1' });
  assert.equal(M.splitBlock([h], caret(h, 2)).blocks[1].type, 'paragraph');
  const next = M.splitBlock([c], caret(c, 2)).blocks[1];
  assert.deepEqual([next.type, next.checked, next.taskId], ['checkbox', false, undefined]);
  const q = b('quote', '第一行'), q2 = M.splitBlock([q], caret(q, 3)), q3 = M.splitBlock(q2.blocks, q2.sel);
  assert.equal(show(q3.blocks), 'q:第一行\np:');
});

test('Backspace 依序：變回文字 → 往外退 → 接到上一塊；上一塊是圖片就選取它', () => {
  const a = b('paragraph', '甲'), x = b('bullet', '**乙**', { indent: 1 });
  let r = M.joinBackward([a, x], x.id);
  assert.equal(show(r.blocks), 'p:甲\n  p:**乙**');
  r = M.joinBackward(r.blocks, x.id); r = M.joinBackward(r.blocks, x.id);
  assert.equal(show(r.blocks), 'p:甲**乙**');
  assert.deepEqual(r.sel.focus, { id: a.id, off: 1 });
  const img = b('image', '', { url: 'https://a.com/a.png' }), p = b('paragraph', '');
  const k = M.joinBackward([img, p], p.id);
  assert.equal(k.pick, img.id); assert.equal(k.blocks.length, 1);
});

test('跨區塊刪除與打字取代', () => {
  const list = [b('heading', '一**二三**'), b('paragraph', '中間'), b('image', '', { url: 'https://a.com/a.png' }), b('bullet', '四五六')];
  const sel = { anchor: { id: list[3].id, off: 2 }, focus: { id: list[0].id, off: 2 } };                 // 倒著選也一樣
  assert.equal(show(M.deleteRange(list, sel).blocks), 'h:一**二**六');
  assert.equal(show(M.insertText(list, sel, '新', NONE).blocks), 'h:一**二**新六');
  const all = M.deleteRange(list, { anchor: { id: list[0].id, off: 0 }, focus: { id: list[3].id, off: 3 } });
  assert.equal(show(all.blocks), 'p:');
});

test('縮排、搬移、複製都帶著底下的項目', () => {
  const list = [b('bullet', '甲'), b('bullet', '乙'), b('bullet', '乙一', { indent: 1 }), b('bullet', '丙')], id = (i) => list[i].id;
  assert.equal(show(M.indentBlocks(list, [id(1)], 1)), 'b:甲\n  b:乙\n    b:乙一\nb:丙');
  assert.equal(M.indentBlocks(list, [id(0)], 1), list, '第一塊不能縮');
  assert.equal(show(M.moveStep(list, [id(1)], -1)), 'b:乙\n  b:乙一\nb:甲\nb:丙');
  assert.equal(show(M.moveStep(list, [id(1)], 1)), 'b:甲\nb:丙\nb:乙\n  b:乙一');
  assert.equal(show(M.moveBlocks(list, [id(3)], 1, 1)), 'b:甲\n  b:丙\nb:乙\n  b:乙一');
  assert.equal(show(M.duplicateBlocks(list, [id(1)]).blocks), 'b:甲\nb:乙\n  b:乙一\nb:乙\n  b:乙一\nb:丙');
});

test('貼上：接進文字中間，或整塊放進空行', () => {
  const p = b('paragraph', '前後'), slice = { blocks: [b('paragraph', '一'), b('heading', '二'), b('paragraph', '三')], inline: false };
  assert.equal(show(M.insertSlice([p], caret(p, 1), slice).blocks), 'p:前一\nh:二\np:三後');
  const e = b('paragraph', ''), r = M.insertSlice([e], caret(e, 0), { blocks: [b('bullet', '甲'), b('image', '', { url: 'https://a.com/1.png' })], inline: false });
  assert.deepEqual(r.blocks.map((x) => x.type), ['bullet', 'image', 'paragraph']);
  assert.equal(show(M.insertSlice([p], caret(p, 1), { blocks: [b('heading', '**中**')], inline: true }).blocks), 'p:前**中**後');
  const got = M.sliceOf([p, e], { anchor: { id: p.id, off: 1 }, focus: { id: p.id, off: 2 } });
  assert.deepEqual([got.inline, got.blocks[0].content], [true, '後']);
});

test('大綱與字數', () => {
  const list = [b('heading', '開頭', { level: 1 }), b('paragraph', '你好 hello world'), b('checkbox', '完成', { checked: true })];
  assert.deepEqual(M.outlineOf(list).map((x) => [x.level, x.text]), [[1, '開頭']]);
  const s = M.statsOf(list);
  assert.deepEqual([s.words, s.tasks, s.done, s.minutes], [8, 1, 1, 1]);
});
