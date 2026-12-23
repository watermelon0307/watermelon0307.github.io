// 畫布的純函式：別的白板檔轉得進來、壞檔不會弄垮畫面、只合併差異、文字和圖互改時手動的東西留得住、PDF 結構正確。
import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, detect, tame, toJSONCanvas } from '../../chizu/modules/canvas/convert.mjs';
import { diffDocs, fitPatches, readingOrder, layersOf, subtree } from '../../chizu/modules/canvas/doc.mjs';
import { textToPatches, docToText } from '../../chizu/modules/canvas/diagram/sync.mjs';
import { settleGrid, settleTypes, settleRows } from '../../chizu/modules/canvas/tidy.mjs';
import { makePDF } from '../../chizu/modules/canvas/pdf.mjs';
import { STARTS } from '../../chizu/modules/canvas/starts.mjs';
import { applyPatches } from '../../chizu/canvas/model.mjs';

const lookup = (doc) => ({ node: (id) => doc.nodes.find((n) => n.id === id), edge: (id) => doc.edges.find((e) => e.id === id) });
const box = (id, x, y, more = {}) => ({ id, type: 'sticky', x, y, w: 100, h: 60, z: 1, data: { text: id }, style: {}, parentId: null, groupId: null, ...more });

test('Excalidraw：形狀、框裡的字、綁住的箭頭、手繪、群組、圖片', () => {
  const at = { x: 0, y: 0, width: 100, height: 50, angle: 0, strokeColor: '#1e1e1e', backgroundColor: '#ffc9c9', opacity: 100, strokeWidth: 2 };
  const got = convert({ type: 'excalidraw', elements: [{ ...at, id: 'a', type: 'rectangle', roundness: { type: 3 }, groupIds: ['g'] }, { ...at, id: 't', type: 'text', containerId: 'a', text: '登入', fontSize: 20, textAlign: 'center' }, { ...at, id: 'b', type: 'diamond', x: 200, groupIds: ['g'] },
    { ...at, id: 'e', type: 'arrow', x: 100, y: 25, points: [[0, 0], [100, 0]], startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' }, endArrowhead: 'triangle_outline', strokeStyle: 'dashed' }, { ...at, id: 'd', type: 'freedraw', points: [[0, 0], [10, 4], [22, 9], [40, 12]], pressures: [0.3, 0.5, 0.6, 0.4] },
    { ...at, id: 'i', type: 'image', fileId: 'f1' }, { ...at, id: 'x', type: 'rectangle', isDeleted: true }, { ...at, id: 'w', type: 'embeddable', link: 'javascript:alert(1)' }], files: { f1: { dataURL: 'data:image/png;base64,AAAA' } } });
  const by = new Map(got.doc.nodes.map((n) => [n.id, n])); assert.equal(by.get('a').data.text, '登入'); assert.equal(by.get('a').data.shape, 'round'); assert.equal(by.get('a').style.stroke, 'ink', '接近黑色的改成墨色，夜晚才看得到'); assert.equal(by.get('b').data.shape, 'diamond');
  assert.deepEqual([got.doc.edges[0].from.node, got.doc.edges[0].to.node, got.doc.edges[0].headEnd, got.doc.edges[0].dash], ['a', 'b', 'triangle', 'dash']); assert.equal(by.get('d').type, 'ink'); assert.equal(by.get('i').data.file, 'f1'); assert.equal(by.has('t'), false); assert.equal(by.has('x'), false); assert.equal(by.get('g-g').type, 'group'); assert.equal(by.get('a').groupId, 'g-g');
  assert.equal(by.has('w'), false, '不是網址的連結不收'); assert.match(got.notes.join(), /嵌入的網頁/);
});

test('tldraw 與 JSON Canvas：巢狀座標、綁定、來回一致', () => {
  const s = (id, type, x, y, props, more) => ({ typeName: 'shape', id, type, x, y, rotation: 0, index: 'a' + id, parentId: 'p', opacity: 1, props, ...more });
  const t = convert({ tldrawFileFormatVersion: 1, records: [{ typeName: 'page', id: 'p', index: 'a1' }, s('f', 'frame', 100, 100, { w: 400, h: 300, name: '第一頁' }), s('g', 'geo', 20, 30, { w: 80, h: 60, geo: 'ellipse', color: 'blue', fill: 'solid', size: 'm', richText: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '嗨' }] }] } }, { parentId: 'f' }), s('n', 'note', 600, 100, { color: 'yellow', text: '記得' }), s('a', 'arrow', 0, 0, { start: { x: 0, y: 0 }, end: { x: 9, y: 9 }, arrowheadEnd: 'arrow', text: '到' }), { typeName: 'binding', type: 'arrow', fromId: 'a', toId: 'g', props: { terminal: 'start' } }, { typeName: 'binding', type: 'arrow', fromId: 'a', toId: 'n', props: { terminal: 'end' } }] });
  const g = t.doc.nodes.find((n) => n.id === 'g'); assert.deepEqual([g.x, g.y, g.data.text, g.data.shape, g.parentId], [120, 130, '嗨', 'ellipse', 'f']); assert.deepEqual([t.doc.edges[0].from.node, t.doc.edges[0].to.node, t.doc.edges[0].label], ['g', 'n', '到']);
  const file = { nodes: [{ id: '1', type: 'text', x: 0, y: 0, width: 200, height: 80, text: '甲', color: '4' }, { id: '2', type: 'link', x: 300, y: 0, width: 200, height: 80, url: 'https://example.com' }, { id: '3', type: 'link', x: 0, y: 0, width: 9, height: 9, url: 'javascript:1' }], edges: [{ id: 'e', fromNode: '1', toNode: '2', toEnd: 'none', label: '看' }] };
  assert.equal(detect(file), 'jsoncanvas'); const j = convert(file), out = toJSONCanvas(j.doc, (n) => n.data.text); assert.equal(j.doc.nodes.length, 2); assert.deepEqual(out.edges[0], { ...file.edges[0] }); assert.equal(out.nodes[0].color, '4'); assert.throws(() => convert({ hello: 1 }), /認不得/);
});

test('壞掉的檔案：缺欄位補上、重複與斷掉的丟掉', () => {
  const d = tame({ nodes: [{ id: 1, type: 'sticky' }, { id: 1, type: 'sticky' }, null, { type: 'x' }, { id: 'b', type: 'shape', x: 'NaN', y: 1e99, w: -5, data: 'oops', parentId: 'nope' }], edges: [{ id: 'e', from: { node: 1 }, to: { node: 'zz' } }, { id: 'f', from: { node: 1 }, to: { x: 3, y: 4 } }] });
  assert.deepEqual(d.nodes.map((n) => n.id), ['1', 'b']); assert.ok(d.nodes.every((n) => [n.x, n.y, n.w, n.h, n.z].every(Number.isFinite) && n.w > 0)); assert.equal(d.nodes[1].parentId, null); assert.deepEqual(d.edges.map((e) => e.id), ['f']);
});

test('兩邊各改各的：只套差異，自己剛加的不會被蓋掉', () => {
  const base = { nodes: [box('a', 0, 0), box('b', 200, 0)], edges: [] }, there = { nodes: [{ ...base.nodes[0], data: { text: '改過' } }], edges: [] }, here = { nodes: [...base.nodes, box('mine', 400, 0)], edges: [] };
  const next = applyPatches(here, fitPatches(diffDocs(base, there), lookup(here))); assert.deepEqual(next.nodes.map((n) => n.data.text), ['改過', 'mine']);
});

test('打字改圖：顏色、連到的筆記、旁邊的便利貼都留著，插一步進去也認得誰是誰', () => {
  let doc = { nodes: [box('note', 900, 0)], edges: [] }; const type = (t, o) => { const r = textToPatches(t, doc, o); doc = applyPatches(doc, r.patches); return r; }, by = (t) => doc.nodes.find((n) => n.data.text === t);
  type('登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試'); const id = by('首頁').id; doc = applyPatches(doc, [{ op: 'set', kind: 'node', id, value: { 'style.fill': 'red', 'data.links': ['n1'] } }]);
  type('登入 → 輸入密碼 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試\n重試 → 登入'); assert.equal(by('首頁').id, id); assert.equal(by('首頁').style.fill, 'red'); assert.deepEqual(by('首頁').data.links, ['n1']); assert.ok(by('note')); assert.equal(doc.edges.length, 5); assert.equal(type('登入 → 輸入密碼 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試\n重試 → 登入').patches.length, 0, '同樣的字不會一直動');
  const x = by('驗證').x; doc = applyPatches(doc, [{ op: 'set', kind: 'node', id: by('驗證').id, value: { x: x + 300 } }]); type(docToText(doc) + '\n首頁 → 登出', { auto: false }); assert.equal(by('驗證').x, x + 300, '自己排過的不會被搬走'); assert.ok(by('登出').y > by('首頁').y);
  assert.equal(textToPatches('   ', doc).patches, null, '清空文字不會把圖刪掉');
});

test('整理：群組一起搬、鎖住的不動、分堆不重疊', () => {
  const doc = { nodes: [box('a', 0, 0), box('b', 37, 13), box('c', 500, 9, { locked: true }), box('t', 80, 70, { type: 'text' }), { ...box('g', 300, 300, { type: 'group' }), w: 230, h: 60 }, box('g1', 300, 300, { groupId: 'g' }), box('g2', 430, 300, { groupId: 'g' })], edges: [] };
  for (const fn of [settleGrid, settleTypes, settleRows]) { const next = applyPatches(doc, fn(doc)), at = (id) => next.nodes.find((n) => n.id === id); assert.deepEqual([at('c').x, at('c').y], [500, 9]); assert.equal(at('g2').x - at('g1').x, 130); const hit = (p, q) => at(p).x < at(q).x + 100 && at(q).x < at(p).x + 100 && at(p).y < at(q).y + 60 && at(q).y < at(p).y + 60; assert.equal(hit('a', 'b') || hit('a', 't') || hit('b', 't'), false, fn.name); }
});

test('起點都做得出來：至少 16 種，沒有斷掉的線，也沒有兩個一樣的 id', () => {
  assert.ok(STARTS.length >= 16); for (const s of STARTS) { const d = s.make(), ids = new Set(d.nodes.map((n) => n.id)); assert.ok(d.nodes.length > 2, s.id); assert.equal(ids.size, d.nodes.length, s.id); for (const e of d.edges) for (const p of [e.from, e.to]) assert.ok(p.node ? ids.has(p.node) : Number.isFinite(p.x), `${s.id} ${e.id}`); assert.ok(d.nodes.every((n) => [n.x, n.y, n.w, n.h].every(Number.isFinite)), s.id); }
});

test('閱讀順序、圖層、外框內容；PDF 的目錄位置算得對', () => {
  const nodes = [box('3', 0, 200), box('2', 200, 10), box('1', 0, 0), box('in', 5, 5, { parentId: '1' })]; assert.deepEqual(readingOrder(nodes.slice(0, 3)).map((n) => n.id), ['1', '2', '3']); assert.deepEqual(layersOf({ nodes }).filter((r) => r.depth).map((r) => r.n.id), ['in']); assert.deepEqual(subtree({ nodes, edges: [] }, '1').nodes.map((n) => n.id).sort(), ['1', 'in']);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 20, 0, 30, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9]), pdf = Buffer.from(makePDF([{ jpeg, w: 400, h: 200 }, { jpeg, w: 100, h: 100 }], { title: '起司' })), text = pdf.toString('latin1');
  assert.match(text, /\/Width 30 \/Height 20/); assert.match(text, /MediaBox \[0 0 300\.00 150\.00\]/); const start = +/startxref\n(\d+)/.exec(text)[1]; assert.equal(text.slice(start, start + 4), 'xref'); [...text.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.ok(text.slice(+m[1]).startsWith(`${i + 1} 0 obj`), '第 ' + (i + 1) + ' 個物件'));
});
