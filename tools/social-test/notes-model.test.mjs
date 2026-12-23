// 共享筆記的內容模型（os/mini/notes-model.mjs）：切開再接回去一字不差、兩個人同時改怎麼合、按鍵的行為。
//   node --test tools/social-test/notes-model.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../os/mini/notes-model.mjs';

const { split, join, merge, source } = M;
const DOC = '# 京都\n\n出發前先寫在這裡。\n第二行\n\n## 要帶\n\n- [x] 行動電源\n- [ ] 藥\n  - [ ] 暈車藥\n    備註：飯後\n- 襪子\n\n1. 一\n2. 二\n\n> [!tip] 小訣竅\n> 早一點去\n\n```js\nlet a = 1;\n\n- 不是清單\n```\n\n| 天 | 去哪 |\n|:--|--:|\n| 1 | a\\|b |\n\n![傘](pic:9)\n\n$$\nx^2\n$$\n\n---\n結尾 [[港口]]';
const at = (units, text) => units.findIndex((u) => u.text === text);
const both = (b, m, t) => { const r = merge(split(b), split(m), split(t)); return { text: join(r.units), clash: r.clash, units: r.units }; };

test('切開再接回去，一個字都不差', () => {
  assert.equal(join(split(DOC)), DOC);
  for (const s of ['', '一行', '- a\n\n\n- b', '1) a\n   接著\n2) b', '> a\n>\n> b', '* a\n    * b\n\t* c', '- a\n\n  裡面第二段\n\n  ```\n  - x\n  ```\n- b', '標題\n---\n內文', '![a](pic:1) ![b](pic:2)', '[^1]: 註\n    第二行', '- a\n  - b\n\n  a 的第二段', '~~~\n沒收尾']) assert.equal(join(split(s)), s, JSON.stringify(s));
  assert.deepEqual(split(DOC).map((u) => u.t), ['h', 'p', 'h', 'li', 'li', 'li', 'li', 'li', 'li', 'quote', 'code', 'table', 'fig', 'math', 'hr', 'p']);
});
test('改過的段重新寫，別的段照舊', () => {
  const u = split(DOC); for (const x of u) M.touch(x); const again = join(u); assert.equal(join(split(again)), again); assert.deepEqual(split(again).map((x) => [x.t, x.text, x.ind, x.task, x.level]), split(DOC).map((x) => [x.t, x.text, x.ind, x.task, x.level]));
  const v = split(DOC), i = at(v, '藥'); M.touch(v[i], { task: true }); assert.equal(join(v), DOC.replace('- [ ] 藥', '- [x] 藥'));
  const w = split('| a | b |\n|---|---|\n| 1 | 2 |'); w[0].rows[1][0] = 'x|y\n第二行'; M.touch(w[0]); assert.equal(join(w), '| a | b |\n| --- | --- |\n| x\\|y<br>第二行 | 2 |'); assert.equal(split(join(w))[0].rows[1][0], 'x|y<br>第二行');
});
test('兩個人改不同段：合在一起，不問', () => {
  let r = both('一\n\n二\n\n三', '一改\n\n二\n\n三', '一\n\n二\n\n三改'); assert.equal(r.text, '一改\n\n二\n\n三改'); assert.equal(r.clash, 0);
  r = both('一\n\n二', '一改\n\n二改', '零\n\n一\n\n二\n\n三'); assert.equal(r.text, '零\n\n一改\n\n二改\n\n三'); assert.equal(r.clash, 0, '在旁邊加新的段不算衝突');
  r = both('一', '一\n\n我加的', '一\n\n他加的'); assert.equal(r.text, '一\n\n他加的\n\n我加的'); assert.equal(r.clash, 0);
  r = both('一\n\n二\n\n三', '一\n\n三', '一\n\n二\n\n三\n\n四'); assert.equal(r.text, '一\n\n三\n\n四'); assert.equal(r.clash, 0);
  r = both('- a\n- b\n- c', '- a\n- b1\n- c', '- a\n- b\n- c\n- d'); assert.equal(r.text, '- a\n- b1\n- c\n- d'); r = both('- [ ] a\n- [ ] b', '- [x] a\n- [ ] b', '- [ ] a\n- [x] b'); assert.equal(r.text, '- [x] a\n- [x] b');
  r = both('甲\n乙\n丙', '甲一\n乙\n丙', '甲\n乙\n丙三'); assert.equal(r.text, '甲一\n乙\n丙三'); assert.equal(r.clash, 0, '同一段的不同行也合得起來');
  r = both('| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n| 5 | 6 |', '| a | b |\n|---|---|\n| 1 | 9 |\n| 3 | 4 |\n| 5 | 6 |', '| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n| 5 | 8 |'); assert.equal(r.text, '| a | b |\n|---|---|\n| 1 | 9 |\n| 3 | 4 |\n| 5 | 8 |');
  r = both('一\n\n二', '一改\n\n二', '一改\n\n二'); assert.equal(r.clash, 0, '改成一樣的不算');
});
test('改到同一段才問；決定之前，存的是對方的、我的沒有不見', () => {
  let r = both('一\n\n二', '一我\n\n二', '一他\n\n二'); assert.equal(r.clash, 1); assert.equal(r.text, '一他\n\n二'); const c = r.units[0]; assert.equal(c.t, 'clash'); assert.equal(c.mine[0].text, '一我'); assert.equal(c.theirs[0].text, '一他');
  r = both('一\n\n二', '一我\n\n二', '二'); assert.equal(r.clash, 1); assert.equal(r.units[0].theirs.length, 0, '他刪掉、我改了：也要問'); assert.equal(r.units[0].mine[0].text, '一我');
  const b = split('一\n\n二\n\n三'), m = split('一\n\n二\n\n三'); M.touch(m[2], { text: '三改' }); const got = merge(b, m, split('一\n\n二改\n\n三')).units; assert.equal(got[2], m[2], '正在打的那一段是同一個物件，輸入框不會被換掉'); assert.equal(got[0], m[0]);
});
test('換行、刪除、縮排、捷徑', () => {
  let u = split('今天要買'), r = M.enter(u, 0, 4); assert.deepEqual([join(u), r], ['今天要買\n', { i: 0, at: 5 }]); r = M.enter(u, 0, 5); assert.equal(u.length, 2); assert.equal(u[0].text, '今天要買'); assert.deepEqual(r, { i: 1, at: 0 });   // 第二下才開新的一段
  u = split('- [x] 牛奶'); r = M.enter(u, 0, 2); assert.equal(join(u), '- [x] 牛奶\n- [ ] '); r = M.enter(u, 1, 0); assert.equal(u[1].t, 'p'); assert.equal(join(u), '- [x] 牛奶');
  u = split('3. 三'); M.enter(u, 0, 1); assert.equal(join(u), '3. 三\n4. '); u = split('- 前後'); M.enter(u, 0, 1); assert.equal(join(u), '- 前\n- 後');
  u = split('# 標題'); M.enter(u, 0, 2); assert.deepEqual(u.map((x) => x.t), ['h', 'p']); u = split('一二'); r = M.enter(u, 0, 0); assert.deepEqual([u.length, r.i, u[1].text], [2, 1, '一二']);
  u = split('一\n\n二'); r = M.back(u, 1); assert.deepEqual([join(u), r], ['一二', { i: 0, at: 1 }]); u = split('- 一'); M.back(u, 0); assert.equal(join(u), '一'); u = split('一\n\n---\n\n二'); M.back(u, 2); assert.equal(join(u), '一\n\n二');
  u = split('- a\n- b\n  - c\n- d'); M.shift(u, 1, 1); assert.equal(join(u), '- a\n  - b\n    - c\n- d'); M.shift(u, 1, -1); assert.equal(join(u), '- a\n- b\n  - c\n- d'); M.shift(u, 0, 1); assert.equal(join(u), '- a\n- b\n  - c\n- d', '第一項不能再往裡');
  const typed = (s) => { const x = [M.fresh('p', { text: s, gap: 0 })]; M.magic(x, 0); return x[0]; }; assert.equal(typed('- ').t, 'li'); assert.equal(typed('[] 買').task, false); assert.equal(typed('- [x] 買').task, true); assert.equal(typed('2. ').mark, '2.'); assert.equal(typed('## ').level, 2); assert.equal(typed('> ').t, 'quote'); assert.equal(typed('-5度').t, 'p'); assert.equal(typed('#標籤').t, 'p'); assert.equal(typed('```js\n').lang, 'js');
  { const x = [M.fresh('p', { text: '帳篷、睡袋\n- ', gap: 0 })], r = M.magic(x, 0); assert.deepEqual([x.length, x[0].text, x[1].t, r.i, r.at], [2, '帳篷、睡袋', 'li', 1, 0]); x[1].text = '炭火'; M.enter(x, 1, 2); assert.equal(x[2].t, 'li'); const y = [M.fresh('p', { text: '-5 度\n下雪', gap: 0 })]; assert.equal(M.magic(y, 0), null); }   // 換行之後打「- 」也變成清單，再換行接著列
  u = split('一\n二\n三'); M.turn(u, 0, 'li', { task: false }); assert.equal(join(u), '- [ ] 一\n- [ ] 二\n- [ ] 三'); M.turn(u, 1, 'li', { task: false }); assert.equal(u[1].t, 'p'); u = split('# 一'); M.turn(u, 0, 'h', { level: 1 }); assert.equal(join(u), '一');
});
test('粗體開關、點到哪裡就從哪裡打', () => {
  assert.deepEqual(M.wrap('今天很好', 2, 4, '**'), { text: '今天**很好**', a: 4, b: 6 }); assert.deepEqual(M.wrap('今天**很好**', 4, 6, '**'), { text: '今天很好', a: 2, b: 4 }); assert.equal(M.wrap('**很好**', 0, 6, '**').text, '很好'); assert.deepEqual(M.wrap('', 0, 0, '=='), { text: '====', a: 2, b: 2 }); assert.equal(M.wrap('a b ', 0, 4, '*').text, '*a b* '); assert.equal(M.wrap('**粗**', 2, 3, '*').text, '***粗***');
  assert.equal(M.caret('**粗體**和字', '粗體和字', 2), 6); assert.equal(M.caret('看 [這裡](https://a.b) 吧', '看 這裡 吧', 2), 3); assert.equal(M.caret('普通', '普通', 2), 2);
});
test('連結、反向連結、改名、標籤', () => {
  const S = [{ id: 's', title: '世界觀' }], P = [{ id: '1', ver: 1, title: '港口', parent: 's', body: '在 [[老船長|他]] 旁邊 #地點', data: { tags: ['海'] } }, { id: '2', ver: 1, title: '老船長', parent: 's', body: '', data: { facts: [{ k: '住在', v: '[[港口]]' }] } }, { id: '3', ver: 1, title: '港口', parent: null, body: '`[[港口]]`', data: {} }], find = M.finder(P, S);
  assert.equal(find('港口', 's').id, '1'); assert.equal(find('世界觀/港口').id, '1'); assert.equal(find('老船長.md').id, '2'); assert.equal(find('沒有'), null); assert.deepEqual(M.about(P[0]).tags, ['海', '地點']);
  assert.deepEqual(M.backlinks(P[1], P, find).map((x) => [x.page.id, x.text]), [['1', '在 他 旁邊 #地點']]); assert.deepEqual(M.backlinks(P[0], P, find).map((x) => x.page.id), ['2']);
  assert.equal(M.relink('去 [[港口]]、[[港口#夜晚|那裡]]\n\n```\n[[港口]]\n```\n- [[ 港口 ]]', '港口', '舊港'), '去 [[舊港]]、[[舊港#夜晚|那裡]]\n\n```\n[[港口]]\n```\n- [[舊港]]');
});
test('舊版本的差別', () => {
  const d = M.compare(split('一段很長的話，中間改了。\n\n刪掉的'), split('一段很長的話，後面改了。\n\n新的一段文字')); assert.deepEqual(d.map((x) => x.s), ['edit', 'cut', 'add']); assert.deepEqual(M.words('中間改', '後面改').map((x) => x.s + x.text), ['cut中間', 'add後面', 'same改']); assert.deepEqual(M.tally('一二三', '一二三四五'), { add: 2, cut: 0 });
});
test('隨機亂改：合併永遠不會弄丟任何一個人新寫的字', () => {
  let s = 7; const rnd = (n) => (s = (s * 48271) % 2147483647) % n;
  for (let k = 0; k < 400; k++) {
    const base = Array.from({ length: 2 + rnd(6) }, (_, i) => ['段' + i, '- 項' + i, '# 標' + i, '> 引' + i][rnd(4)]).join('\n\n'); const edit = (who) => { const u = split(base); for (let n = rnd(3) + 1; n--;) { const i = rnd(u.length), w = who + n + '字'; if (rnd(3) === 0 && u.length > 1) u.splice(i, 1); else if (rnd(2)) M.touch(u[i], { text: u[i].text + w }); else u.splice(i + 1, 0, M.fresh('p', { text: w })); } return u; };
    const m = edit('我'), t = edit('他'), r = merge(split(base), m, t).units, seen = r.flatMap((x) => (x.t === 'clash' ? [...x.mine, ...x.theirs] : [x])).map(source).join('\n'); for (const w of (m.map(source).join('\n') + '\n' + t.map(source).join('\n')).match(/[我他]\d字/g) || []) assert.ok(seen.includes(w), JSON.stringify({ base, m: join(m), t: join(t), seen, w }));
  }
});
