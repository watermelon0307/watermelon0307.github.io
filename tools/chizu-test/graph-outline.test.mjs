// 縮排大綱 ⇄ 心智圖：別的軟體的大綱讀得進來、來回一字不差、舊的 id 對得回去。
import test from 'node:test';
import assert from 'node:assert/strict';
import { outlineToTree, treeToOutline } from '../../chizu/graph/outline.mjs';

// 只留文字的形狀，方便對照：'根(甲(1,2),乙)'
const shape = (n) => n.text + (n.children.length ? `(${n.children.map(shape).join(',')})` : '');
const find = (n, text) => (n.text === text ? n : n.children.map((k) => find(k, text)).find(Boolean));

test('讀得懂別人寫的大綱：空白或 Tab 縮排、各種項目符號、標題底下的清單、數字編號留著', () => {
  assert.equal(shape(outlineToTree('- 根\n  - 甲\n    - 1\n    - 2\n  - 乙')), '根(甲(1,2),乙)');
  assert.equal(shape(outlineToTree('根\n\t甲\n\t\t1\n\t\t2\n\t乙')), '根(甲(1,2),乙)');
  assert.equal(shape(outlineToTree('* 根\n   + 甲\n        • 1\n        ・ 2\n   – 乙')), '根(甲(1,2),乙)', '每層縮幾格都可以');
  assert.equal(shape(outlineToTree('# 計畫\n## 準備\n- 訂票\n  - 高鐵\n- 打包\n## 當天\n- 出發')), '計畫(準備(訂票(高鐵),打包),當天(出發))');
  assert.equal(shape(outlineToTree('　根\r\n　　甲\r\n　　　乙\r\n')), '根(甲(乙))', '全形空白、Windows 換行');
  assert.equal(shape(outlineToTree('步驟\n  1. 先洗手\n  2. 秤麵粉')), '步驟(1. 先洗手,2. 秤麵粉)');
  assert.equal(shape(outlineToTree('甲\n乙\n丙', { title: '雜記' })), '雜記(甲,乙,丙)', '最上層不只一項：用標題收在一起');
  assert.equal(shape(outlineToTree('- 根\n      - 深\n  - 淺\n - 更淺')), '根(深,淺,更淺)', '縮排亂跳也不會掉東西');
});

test('空的、只有空白、不是字串：給一個可以直接用的中心主題', () => {
  for (const v of ['', '   \n\n', null, undefined]) { const t = outlineToTree(v); assert.equal(t.text, '中心主題'); assert.deepEqual(t.children, []); assert.ok(t.id); }
  assert.equal(treeToOutline(null), ''); assert.equal(treeToOutline({ text: '只有一個' }), '- 只有一個');
});

test('勾選、顏色、圖示、收合、備註、連結都讀得到，也寫得回去', () => {
  const text = ['- 旅行 {c=sea i=map-pin}', '  - [ ] 訂機票 {side=left}', '    > 直飛的比較貴', '    > 看紅眼班機', '  - [x] 換錢', '  - [樂天](https://travel.example.com/a_(b)?x=1&y=2)', '  - [[行李清單]] {fold}', '    - 襪子', '  - [[行李清單|要帶的東西]]'].join('\n'), t = outlineToTree(text);
  assert.deepEqual({ c: t.color, i: t.icon }, { c: 'sea', i: 'map-pin' }); const [a, b, c, d, e] = t.children;
  assert.deepEqual([a.done, a.side, a.note], [false, 'left', '直飛的比較貴\n看紅眼班機']); assert.equal(b.done, true); assert.deepEqual([c.text, c.link], ['樂天', 'https://travel.example.com/a_(b)?x=1&y=2']); assert.deepEqual([d.text, d.link, d.collapsed], ['行李清單', '[[行李清單]]', true]); assert.deepEqual([e.text, e.link], ['要帶的東西', '[[行李清單]]']);
  assert.equal(treeToOutline(t), text);
});

test('長得像記號的文字不會被吃掉：C:\\temp、大括號、方括號、<br>、井字號', () => {
  for (const s of ['C:\\temp', 'C:\\', '{c=taro}', '集合 {1, 2}', '[x] 不是勾選', '[[不是連結]]', '[文字](不是連結)', '<br>', '\\<br>', '一行\n兩行', '# 不是標題', '- 不是清單', '> 不是備註', '1. 編號', '價格 $5 * 3', '\\\\server\\share', '結尾的反斜線\\\n下一行', '😀 表情']) {
    const back = outlineToTree(treeToOutline({ text: '根', children: [{ text: s, children: [] }] })); assert.equal(back.children.length, 1, s); assert.deepEqual([back.children[0].text, back.children[0].link, back.children[0].done, back.children[0].color], [s, undefined, undefined, undefined], s);
  }
});

test('隨便亂寫的 4,000 棵樹，來回一字不差', () => {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, of = (a) => a[Math.floor(r() * a.length)];
  const bits = ['起司', '\\', '[', ']', '{', '}', '(', ')', '<br>', '<', '>', '- ', '* ', '# ', '[ ] ', '[x] ', '[[a]]', '[a](b)', '{c=taro}', ' {fold}', ' ', 'C:\\temp', '\n', '|', '`x`', '**b**', '1. ', '"', '&', '\\n', '\\[', '😀', '{i=star side=left}', '> ', '\t'];
  const text = () => { let t = ''; for (let i = 0, n = Math.floor(r() * 6); i < n; i++) t += of(bits); return t.trim().replace(/[ \t]*\n[ \t]*/g, '\n'); };
  const make = (d) => {
    const n = { text: text(), children: [] };
    if (r() < 0.2) n.color = of(['taro', '#ff8800', 'matcha']); if (r() < 0.2) n.icon = of(['star', '😀', 'magnifying-glass']); if (r() < 0.2) n.done = r() < 0.5; if (r() < 0.2) n.link = of(['https://a.b/c?d=e&f=(g)', '[[筆記 一]]', 'mailto:a@b.c', '[[a|b]]']);
    if (r() < 0.15) n.note = [text(), text()].map((l) => l.replace(/\n/g, ' ')).join('\n').replace(/^\n+|\n+$/g, '') || '備註';
    if (d < 4) for (let i = 0, k = Math.floor(r() * 4); i < k; i++) n.children.push(make(d + 1));
    if (n.children.length && r() < 0.2) n.collapsed = true; if (d === 1 && r() < 0.3) n.side = of(['left', 'right']);
    return n;
  };
  const flat = (n, out = [], depth = 0) => { const { children, id, ...more } = n; out.push(depth + JSON.stringify(Object.fromEntries(Object.entries(more).sort(([a], [b]) => (a < b ? -1 : 1))))); children.forEach((k) => flat(k, out, depth + 1)); return out; };
  for (let i = 0; i < 4000; i++) { const t = make(0), o = treeToOutline(t), back = outlineToTree(o); assert.deepEqual(flat(back), flat(t), o); assert.equal(treeToOutline(back), o); }
});

test('改了幾個字、插了一行：沒動的節點保留原本的 id', () => {
  const old = outlineToTree('- 根\n  - 甲\n    - 1\n  - 乙\n  - 丙'), id = (t, name) => find(t, name).id;
  const moved = outlineToTree('- 根\n  - 丙\n  - 甲\n    - 1\n    - 2\n  - 新的\n  - 乙', { prev: old }); for (const n of ['根', '甲', '1', '乙', '丙']) assert.equal(id(moved, n), id(old, n), n);
  const typed = outlineToTree('- 根\n  - 甲甲\n    - 1\n  - 乙\n  - 丙', { prev: old }); assert.equal(id(typed, '甲甲'), id(old, '甲'), '只有一個改了字，就是它'); assert.equal(id(typed, '1'), id(old, '1'));
  const ids = []; (function dive(n) { ids.push(n.id); n.children.forEach(dive); })(moved); assert.equal(new Set(ids).size, ids.length, 'id 不能重複');
  const other = outlineToTree('- 根\n  - 完全\n  - 不同', { prev: old }), gone = []; (function dive(n) { gone.push(n.id); n.children.forEach(dive); })(old); for (const n of other.children) assert.ok(!gone.includes(n.id), '新的節點不可以撿到剛刪掉的號碼');
});

test('可以換項目符號與縮排（貼到別的軟體用）', () => {
  const t = outlineToTree('根\n  甲\n    1'); assert.equal(treeToOutline(t, { bullet: '', indent: '\t' }), '根\n\t甲\n\t\t1'); assert.equal(treeToOutline(t, { bullet: '* ' }), '* 根\n  * 甲\n    * 1');
});
