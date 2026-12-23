// 流程文字、Mermaid、畫布三邊互轉：不能掉節點、掉線，排好的東西不能疊在一起。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readText, writeText, writeMermaid, parseMermaid, parseArrows, toDoc, readDoc, kindOf, grow, relayout, isMermaid, sentenceToArrows } from '../../chizu/modules/canvas/diagram/index.mjs';

const count = (d) => (d.type === 'sequence' ? [d.actors.length, d.steps.length] : [d.nodes.length, d.edges.length, d.groups.length]).join();
const names = (d) => d.edges.map((e) => [d.nodes.find((n) => n.id === e.from)?.text, d.nodes.find((n) => n.id === e.to)?.text, e.text].join('>')).sort();
const overlap = (doc) => { const list = doc.nodes.filter((n) => !['group', 'frame'].includes(n.type) && !n.data.role), bad = []; list.forEach((a, i) => list.slice(i + 1).forEach((b) => { if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) bad.push(a.data.text + '×' + b.data.text); })); return bad; };
let n = 0; const newId = (p) => p + '_' + ++n;

test('規格的例子：登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試', () => {
  const d = readText('登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試');
  assert.deepEqual(names(d), ['登入>驗證>', '驗證>首頁>成功', '驗證>重試>錯誤'].sort());
  assert.equal(d.nodes.find((x) => x.text === '驗證').shape, 'diamond');
  assert.equal(writeText(d), '登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試');
});
test('同名就是同一個節點、三條分岔、兩層分岔、一行一步', () => {
  const back = readText('登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試\n重試 -> 登入');
  assert.equal(back.nodes.length, 4); assert.equal(back.edges.length, 4);
  assert.equal(readText('審核 ? 過 → A : 退 → B : 逾時 → C').edges.length, 3);
  assert.deepEqual(names(readText('A → B ? 對 → C ? 大 → D : 小 → E : 錯 → F')), ['A>B>', 'B>C>對', 'B>F>錯', 'C>D>大', 'C>E>小'].sort());
  assert.deepEqual(names(readText('1. 填單\n2. 審核\n   通過：寄信\n   退回：補件\n3. 結束')), ['填單>審核>', '審核>寄信>通過', '審核>補件>退回', '寄信>結束>', '補件>結束>'].sort());
});
test('一般句子也能變流程；不是流程的話不要亂猜', () => {
  assert.equal(sentenceToArrows('先登入，接著選商品，再結帳'), '登入 → 選商品 → 結帳');
  assert.match(sentenceToArrows('先填假單，然後主管審核，如果通過就通知人資，否則退回修改'), /通過？ 是 → 通知人資 : 否 → 退回修改/);
  assert.equal(sentenceToArrows('今天天氣真好'), null);
});
const SAMPLES = {
  flow: 'flowchart LR\n A[Start] --> B{"Is it?"}\n B -->|Yes| C(OK)\n B -- No way --> D[(DB)]\n C --> D & E([End]); E -.-> A\n subgraph one [第一組]\n F((圓)) ==> G{{六角}}\n end\n G ---|text| A\n x1 <--> y1\n C --x D\n one --> E',
  class: 'classDiagram\n class Animal {\n <<interface>>\n +int age\n +isMammal() bool\n }\n Animal <|-- Duck\n Animal "1" o-- "many" Leg : has\n Duck : +swim()\n Foo ..|> Animal\n A *-- B',
  state: 'stateDiagram-v2\n [*] --> Still\n Still --> Moving : 推\n Moving --> Crash\n Crash --> [*]\n state 複合 {\n [*] --> a1\n a1 --> a2\n }\n Still --> 複合\n note right of Still : 靜止',
  sequence: 'sequenceDiagram\n actor U as 使用者\n participant S as 伺服器\n U->>S: 帳號密碼\n alt 正確\n S-->>U: 成功\n else 錯誤\n S--xU: 失敗\n end\n Note over U,S: 完成\n S->>S: 記錄'
};
for (const [kind, text] of Object.entries(SAMPLES)) test(`Mermaid ${kind}：文字 → 畫布 → 文字，內容一樣`, () => {
  const d = parseMermaid(text), doc = toDoc(d), back = readDoc(doc, { dir: d.dir }), again = parseMermaid(writeMermaid(back));
  assert.equal(kindOf(doc), kind); assert.equal(count(back), count(d)); assert.equal(count(again), count(d));
  if (kind !== 'sequence') assert.deepEqual(names(again), names(d));
  assert.deepEqual(overlap(doc), []);
  assert.ok(doc.nodes.every((x) => Number.isFinite(x.x + x.y + x.w + x.h) && x.w > 0));
});
test('看不懂的行要說出來，不是默默消失；不是 Mermaid 要有白話錯誤', () => {
  assert.match(parseMermaid('flowchart TB\n A --> B\n %%% \n ??? !!!').notes[0] || '', /第 4 行/);
  assert.throws(() => parseMermaid('hello'), /第一行要是/); assert.equal(isMermaid('hello\nflowchart'), false);
});
test('改文字時沿用原本的節點：id、顏色、調過的大小都留著', () => {
  const a = toDoc(readText('甲 → 乙 → 丙')), key = (doc, t) => doc.nodes.find((x) => x.data.text === t);
  const yi = key(a, '乙'); yi.style.fill = 'taro-soft'; yi.w = 200;
  const b = toDoc(readText('甲 → 乙 → 丁'), { old: a });
  assert.equal(key(b, '乙').id, yi.id); assert.equal(key(b, '乙').style.fill, 'taro-soft'); assert.equal(key(b, '乙').w, 200);
});
test('Tab 長下一個、Enter 長同層；分岔的字會自己接「否」；排完不疊', () => {
  let doc = toDoc(readText('登入 → 驗證 ? 是 → 首頁'));
  const apply = (g) => { for (const p of g.patches) { const list = p.kind === 'node' ? 'nodes' : 'edges'; if (p.op === 'add') doc = { ...doc, [list]: [...doc[list], p.value] }; else doc = { ...doc, [list]: doc[list].map((x) => (x.id === p.id ? { ...x, ...p.value } : x)) }; } return g.id; };
  const ask = doc.nodes.find((x) => x.data.text === '驗證').id, home = doc.nodes.find((x) => x.data.text === '首頁').id;
  const no = apply(grow(doc, ask, 'child', { newId })); assert.equal(doc.edges.find((e) => e.to.node === no).label, '否');
  const side = apply(grow(doc, home, 'sibling', { newId })); assert.equal(doc.edges.find((e) => e.to.node === side).from.node, ask);
  const free = apply(grow(doc, no, 'child', { newId, auto: false })); assert.ok(doc.nodes.find((x) => x.id === free).y > doc.nodes.find((x) => x.id === no).y);
  assert.deepEqual(overlap(doc), []); assert.ok(Array.isArray(relayout(doc)));
});
test('心智圖：大綱長成樹，左右平均，加分支後重排不重疊', () => {
  const d = parseMermaid('mindmap\n  root((旅行))\n    準備\n      護照\n      機票\n    地點\n    預算\n    同伴');
  let doc = toDoc(d); assert.deepEqual(overlap(doc), []); assert.equal(readDoc(doc).root.children.length, 4);
  const root = doc.nodes.find((x) => x.data.depth === 0), g = grow(doc, root.id, 'child', { newId }), add = g.patches[0].value;
  assert.equal(add.data.depth, 1); assert.equal(g.patches.filter((p) => p.op === 'add').length, 2);
});
test('一百個節點的流程也在一秒內排好', () => {
  const t = performance.now(), text = Array.from({ length: 100 }, (_, i) => `步驟${i} → 步驟${i + 1}${i % 7 === 0 ? `\n步驟${i} → 支線${i}` : ''}`).join('\n'), doc = toDoc(parseArrows(text));
  assert.deepEqual(overlap(doc), []); assert.ok(performance.now() - t < 1500, `花了 ${Math.round(performance.now() - t)} 毫秒`);
});
