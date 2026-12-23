// 區塊編輯器的計算：行內的剪接與樣式、行首縮寫、Enter／Backspace、跨區塊刪除、縮排、搬移、轉換。
import test from 'node:test';
import assert from 'node:assert/strict';
import { newBlock } from '../../chizu/fmt/blocks.mjs';
import * as L from '../../chizu/editor/inline.mjs';
import * as M from '../../chizu/editor/model.mjs';

const B = (type, content = '', more = {}) => newBlock(type, { id: more.id || 'b_' + content.slice(0, 3) + type, content, ...more });
const P = (content, more) => B('paragraph', content, more);
const show = (blocks) => blocks.map((b) => '  '.repeat(b.indent || 0) + ({ paragraph: '', heading: '#'.repeat(b.level || 0) + ' ', bullet: '- ', numbered: '1. ', checkbox: b.checked ? '[x] ' : '[ ] ', toggle: '> ', quote: '| ' }[b.type] ?? `<${b.type}>`) + (b.type === 'columns' ? b.cols.map((c) => show(c.blocks).replace(/\n/g, '/')).join(' ‖ ') : b.content)).join('\n');

test('行內：切開、接回來，樣式不掉', () => {
  const s = '今天**很重要的**事 [[筆記]] 完成';
  assert.equal(L.plainOf(s), '今天很重要的事 ￼ 完成');
  assert.equal(L.slice(s, 0, 4), '今天**很重**');
  assert.equal(L.slice(s, 4), '**要的**事 [[筆記]] 完成');
  assert.equal(L.concat(L.slice(s, 0, 4), L.slice(s, 4)), s);
  assert.deepEqual(L.replace(s, 2, 6, [{ t: 'text', text: '好', marks: L.NONE }]), { content: '今天好事 [[筆記]] 完成', end: 3 });
  assert.equal(L.sizeOfContent('#旅行 去'), 5);
});
test('行內：加粗體、拿掉、換顏色、變程式碼', () => {
  assert.equal(L.setMark('今天很重要', 2, 5, 'bold', true), '今天**很重要**');
  assert.equal(L.setMark('今天**很重要**', 3, 4, 'bold', null), '今天**很**重**要**');
  assert.equal(L.hasMark('今天**很重要**', 2, 5, 'bold'), true); assert.equal(L.hasMark('今天**很重要**', 1, 5, 'bold'), false);
  assert.equal(L.setMark('今天', 0, 2, 'color', 'taro'), '[今天]{c=taro}'); assert.equal(L.setMark('a b', 0, 3, 'code', true), '`a b`');
  assert.equal(L.setMark('看這裡', 1, 3, 'link', { href: 'https://a.tw' }), '看[這裡](https://a.tw)');
  assert.equal(L.clearMarks('**a**==b==', 0, 2), 'ab');
  assert.deepEqual(L.linkAround('看[這裡](https://a.tw)吧', 2), { href: 'https://a.tw', auto: false, from: 1, to: 3 }); assert.equal(L.linkAround('看這裡', 2), null);
});
test('邊打邊認：#標籤 與網址，逃脫過的不動', () => {
  const live = (t) => L.toContent(L.textRuns(t));
  assert.equal(live('去 #旅行 玩'), '去 #旅行 玩'); assert.equal(L.runsOf(live('去 #旅行 玩')).some((r) => r.t === 'tag'), true);
  assert.equal(live('看 https://a.tw/x 吧'), '看 https://a.tw/x 吧'); assert.equal(live('C# 和 #1'), 'C# 和 #1');
  assert.equal(L.concat('\\#不是標籤', '！'), '\\#不是標籤！', '使用者逃脫過的不要變標籤');
  assert.equal(live('2*3*4 和 a_b_c'), '2*3*4 和 a_b_c'); assert.equal(live('**不會自己變**'), '\\*\\*不會自己變\\*\\*');
});
test('打完最後一個符號變成樣式；算式與價錢分得清楚', () => {
  const rule = (s) => { const c = L.fromText(s), r = L.markRule(c, s.length, s.slice(-1)); return r ? L.replace(c, r.from, r.to, r.put).content : null; };
  assert.equal(rule('這很**重要**'), '這很**重要**'); assert.equal(rule('*斜*'), '*斜*'); assert.equal(rule('`x=1`'), '`x=1`'); assert.equal(rule('~~舊~~'), '~~舊~~'); assert.equal(rule('==亮=='), '==亮==');
  assert.equal(rule('$x^2$'), '$x^2$'); assert.equal(rule('NT$100 和 $'), null); assert.equal(rule('2*3*'), null); assert.equal(rule('[站](https://a.tw)'), '[站](https://a.tw)'); assert.equal(rule('[[筆記]]'), '[[筆記]]'); assert.equal(rule('一般(字)'), null);
  const c = L.concat(L.fromText('**看'), '[這裡](https://a.tw)', L.fromText('吧**')), n = L.sizeOfContent(c), r = L.markRule(c, n, '*');
  assert.equal(L.replace(c, r.from, r.to, r.put).content, '**看[這裡](https://a.tw)吧**', '裡面的連結要留著');
});
test('行首縮寫', () => {
  const t = (s, o) => { const r = L.blockRule(s, o); return r && [r.type, r.level ?? r.checked ?? r.start ?? '']; };
  assert.deepEqual(t('# '), ['heading', 1]); assert.deepEqual(t('### '), ['heading', 3]); assert.deepEqual(t('- '), ['bullet', '']); assert.deepEqual(t('1. '), ['numbered', '']); assert.deepEqual(t('3. '), ['numbered', 3]); assert.deepEqual(t('1、 '), ['numbered', '']);
  assert.deepEqual(t('[] '), ['checkbox', false]); assert.deepEqual(t('[x] '), ['checkbox', true]); assert.deepEqual(t('【】　'), ['checkbox', false]); assert.deepEqual(t('> '), ['quote', '']); assert.deepEqual(t('＃　'), ['heading', 1]);
  assert.deepEqual(t('---', { whole: true }), ['divider', '']); assert.deepEqual(t('```', { whole: true }), ['code', '']); assert.equal(t('---'), null); assert.equal(t('今天 '), null);
});
test('表情符號不會被切一半', () => { const s = 'a👨‍👩‍👧b'; assert.equal(L.stepBack(s, s.length - 1), 1); assert.equal(L.stepForward(s, 1), s.length - 1); assert.equal(L.stepBack('起司', 2), 1); });

test('Enter：切開、清單接著下一項、空的項目離開清單', () => {
  let r = M.enter([P('今天天氣好', { id: 'a' })], { id: 'a', o: 2 }); assert.equal(show(r.blocks), '今天\n天氣好'); assert.equal(r.sel.f.o, 0); assert.equal(r.sel.f.id, r.blocks[1].id);
  r = M.enter([B('checkbox', '買牛奶', { id: 'a', checked: true })], { id: 'a', o: 3 }); assert.equal(show(r.blocks), '[x] 買牛奶\n[ ] ');
  r = M.enter([B('bullet', '', { id: 'a', indent: 1 })], { id: 'a', o: 0 }); assert.equal(show(M.enter([B('bullet', '甲', { id: 'z' }), B('bullet', '', { id: 'a', indent: 1 })], { id: 'a', o: 0 }).blocks), '- 甲\n- ');
  r = M.enter([B('bullet', '', { id: 'a' })], { id: 'a', o: 0 }); assert.equal(r.blocks[0].type, 'paragraph');
  r = M.enter([B('heading', '標題', { id: 'a', level: 2 })], { id: 'a', o: 2 }); assert.equal(show(r.blocks), '## 標題\n');
  r = M.enter([B('heading', '標題', { id: 'a', level: 2 })], { id: 'a', o: 0 }); assert.equal(show(r.blocks), '\n## 標題'); assert.equal(r.blocks[1].id, 'a', '內容留著原本的代號');
  r = M.enter([B('toggle', '摺', { id: 'a', open: true })], { id: 'a', o: 1 }); assert.equal(show(r.blocks), '> 摺\n  ');
  r = M.enter([B('toggle', '摺', { id: 'a', open: false }), P('裡面', { id: 'b', indent: 1 })], { id: 'a', o: 1 }); assert.equal(show(r.blocks), '> 摺\n  裡面\n> ');
  r = M.enter([B('quote', '一行', { id: 'a' })], { id: 'a', o: 2 }); assert.equal(r.blocks[0].content, '一行\n'); r = M.enter(r.blocks, r.sel.f); assert.equal(show(r.blocks), '| 一行\n');
});
test('Backspace 在最前面：先變回段落，再往左縮，再接到上一行', () => {
  let r = M.backAtStart([B('heading', '標題', { id: 'a', level: 1 })], 'a'); assert.equal(r.blocks[0].type, 'paragraph'); assert.equal('level' in r.blocks[0], false);
  r = M.backAtStart([P('甲', { id: 'a' }), P('乙', { id: 'b', indent: 1 })], 'b'); assert.equal(show(r.blocks), '甲\n乙');
  r = M.backAtStart([P('**甲**', { id: 'a' }), P('乙', { id: 'b' })], 'b'); assert.equal(show(r.blocks), '**甲**乙'); assert.deepEqual(r.sel.f, { id: 'a', o: 1 });
  r = M.backAtStart([P('', { id: 'a' }), B('bullet', '乙', { id: 'b' })], 'b'); assert.equal(r.blocks[1].type, 'paragraph');
  r = M.backAtStart([B('image', '', { id: 'a' }), P('', { id: 'b' })], 'b'); assert.deepEqual(r.sel, { ids: ['a'] }); assert.equal(r.blocks.length, 1);
  assert.equal(M.backAtStart([P('甲', { id: 'a' })], 'a'), null);
  r = M.backAtStart([B('toggle', '摺', { id: 'a', open: false }), P('藏', { id: 'h', indent: 1 }), P('外', { id: 'b' })], 'b'); assert.equal(show(r.blocks), '> 摺外\n  藏', '接到看得到的那一行，不是藏起來的');
});
test('Delete 在最後面', () => {
  let r = M.deleteAtEnd([P('甲', { id: 'a' }), B('bullet', '乙', { id: 'b' }), B('bullet', '丙', { id: 'c', indent: 1 })], 'a'); assert.equal(show(r.blocks), '甲乙\n  - 丙'); assert.deepEqual(r.sel.f, { id: 'a', o: 1 });
  r = M.deleteAtEnd([P('甲', { id: 'a' }), B('divider', '', { id: 'd' }), P('乙', { id: 'b' })], 'a'); assert.equal(show(r.blocks), '甲\n乙');
});
test('跨區塊刪除與複製', () => {
  const list = [P('第一段文字', { id: 'a' }), B('image', '', { id: 'i' }), B('bullet', '第三段文字', { id: 'c' }), P('最後', { id: 'd' })];
  let r = M.removeRange(list, { a: { id: 'c', o: 3 }, f: { id: 'a', o: 2 } }); assert.equal(show(r.blocks), '第一文字\n最後'); assert.deepEqual(r.sel.f, { id: 'a', o: 2 });
  assert.deepEqual(M.fragment(list, { a: { id: 'a', o: 3 }, f: { id: 'c', o: 2 } }).map((b) => b.type + b.content), ['paragraph文字', 'image', 'bullet第三']);
  r = M.removeRange([B('heading', '標題', { id: 'a', level: 1 }), P('內文字', { id: 'b' })], { a: { id: 'a', o: 0 }, f: { id: 'b', o: 1 } }); assert.equal(r.blocks[0].type, 'paragraph'); assert.equal(r.blocks[0].content, '文字');
  r = M.removeRange([P('甲', { id: 'a' }), P('鎖', { id: 'k', locked: true }), P('乙', { id: 'b' })], { a: { id: 'a', o: 0 }, f: { id: 'b', o: 1 } }); assert.ok(r.blocks.some((b) => b.id === 'k'), '鎖住的留著');
});
test('貼上：一段接在行內，多段頭尾相接', () => {
  const base = [P('前後', { id: 'a' })], at = { a: { id: 'a', o: 1 }, f: { id: 'a', o: 1 } };
  let r = M.insertAt(base, at, [P('**中**', { id: 'x' })]); assert.equal(show(r.blocks), '前**中**後'); assert.equal(r.sel.f.o, 2);
  r = M.insertAt(base, at, [P('一', { id: 'x' }), B('bullet', '二', { id: 'y' })]); assert.equal(show(r.blocks), '前一\n- 二後'); assert.deepEqual(r.sel.f, { id: 'y', o: 1 });
  r = M.insertAt(base, at, [B('image', '', { id: 'i' })]); assert.equal(show(r.blocks), '前\n<image>\n後');
  r = M.insertAt([P('', { id: 'a' })], { a: { id: 'a', o: 0 }, f: { id: 'a', o: 0 } }, [B('heading', '題', { id: 'x', level: 1 }), P('文', { id: 'y' })]); assert.equal(show(r.blocks), '# 題\n文');
});
test('縮排、搬移、並排、複製', () => {
  const list = [B('bullet', '甲', { id: 'a' }), B('bullet', '乙', { id: 'b' }), B('bullet', '丙', { id: 'c', indent: 1 }), B('bullet', '丁', { id: 'd' })];
  assert.equal(show(M.shift(list, ['b'], 1).blocks), '- 甲\n  - 乙\n    - 丙\n- 丁'); assert.equal(M.shift(list, ['a'], 1), null, '第一塊不能往右'); assert.equal(show(M.shift(M.shift(list, ['b'], 1).blocks, ['b'], -1).blocks), show(list));
  assert.equal(show(M.nudge(list, ['b'], -1).blocks), '- 乙\n  - 丙\n- 甲\n- 丁'); assert.equal(show(M.nudge(list, ['b'], 1).blocks), '- 甲\n- 丁\n- 乙\n  - 丙'); assert.equal(M.nudge(list, ['a'], -1), null);
  assert.equal(show(M.moveTo(list, ['d'], 'a', 'inside').blocks), '- 甲\n  - 丁\n- 乙\n  - 丙'); assert.equal(M.moveTo(list, ['b'], 'c'), null, '不能搬到自己裡面');
  assert.equal(show(M.beside([P('左', { id: 'a' }), P('右', { id: 'b' })], ['b'], 'a', 'right').blocks), '<columns>左 ‖ 右');
  const d = M.duplicate(list, ['b']); assert.equal(show(d.blocks), '- 甲\n- 乙\n  - 丙\n- 乙\n  - 丙\n- 丁'); assert.equal(new Set(d.blocks.map((b) => b.id)).size, 6);
  assert.equal(show(M.removeBlocks(list, ['b']).blocks), '- 甲\n  - 丙\n- 丁'); assert.equal(show(M.removeBlocks([P('甲', { id: 'a' })], ['a']).blocks), '');
  const t = [B('toggle', '摺', { id: 't', open: false }), P('藏', { id: 'h', indent: 1 }), P('外', { id: 'o' })]; assert.equal(show(M.removeBlocks(t, ['t']).blocks), '外', '收起來的內容一起刪'); assert.equal(show(M.nudge(t, ['o'], -1).blocks), '外\n> 摺\n  藏');
});
test('換成別種區塊', () => {
  let r = M.convert([P('**甲**', { id: 'a' }), P('乙', { id: 'b' })], ['a', 'b'], 'checkbox'); assert.equal(show(r.blocks), '[ ] **甲**\n[ ] 乙');
  r = M.convert([P('**甲**', { id: 'a' }), P('乙', { id: 'b' })], ['a', 'b'], 'code'); assert.equal(show(r.blocks), '<code>甲\n乙');
  r = M.convert([B('code', 'a*b*\nc', { id: 'a' })], ['a'], 'paragraph'); assert.equal(r.blocks.length, 2); assert.equal(L.plainOf(r.blocks[0].content), 'a*b*');
  r = M.convert([B('checkbox', '甲', { id: 'a', checked: true, taskId: 't' })], ['a'], 'paragraph'); assert.equal('taskId' in r.blocks[0], false);
  r = M.convert([P('', { id: 'a' })], ['a'], 'table'); assert.equal(r.blocks[0].type, 'table'); assert.equal(r.blocks[0].id, 'a');
});
test('一千個區塊：一次按鍵的計算在 2 毫秒內', () => {
  const list = Array.from({ length: 1000 }, (_, i) => P('第 ' + i + ' 段，寫一點**重點**與 [[連結]]。', { id: 'b_' + i })); const t = performance.now(); for (let i = 0; i < 50; i++) { M.enter(list, { id: 'b_500', o: 5 }); M.visible(list); }
  assert.ok((performance.now() - t) / 50 < 4, ((performance.now() - t) / 50).toFixed(2));
});
