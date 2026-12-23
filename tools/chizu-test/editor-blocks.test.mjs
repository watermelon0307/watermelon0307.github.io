// 編輯器區塊的資料部分：不開瀏覽器。
import { test } from 'node:test';
import assert from 'node:assert/strict';

const at = (p) => import(new URL('../../chizu/editor/' + p, import.meta.url).href);
const { highlight, guessLang, LANGS } = await at('blocks/tokens.mjs');
const { embedOf, isVideoUrl } = await at('blocks/sites.mjs');
const T = await at('blocks/table-ops.mjs');
const { readDiagram } = await at('blocks/diagram-read.mjs');
const { readData, writeData } = await at('blocks/chart-data.mjs');
const { parseObj, parseStl } = await at('blocks/mesh.mjs');
const { hunksOf, mergeHunks, countOf, textRows } = await at('review-merge.mjs');

const P = (id, content, more = {}) => ({ id, type: 'paragraph', content, indent: 0, ...more });

test('程式上色：不管什麼內容，拼回來都要和原文一字不差', () => {
  const src = 'const a = `x ${b + "}"}`; // 註解 <b>\n/* 沒有關\n"半個字串\n#!/bin/sh $HOME \'a\\\'b\'\n<div class="x">&amp;</div>\n{"k": [1, 2e3, null]}\n\t- name: 值 # 說明\n\n';
  for (const { id } of [...LANGS, { id: '不存在的語言' }]) assert.equal(highlight(src, id).map((l) => l.map(([, t]) => t).join('')).join('\n'), src, id);
  const kinds = (code, lang) => new Set(highlight(code, lang).flat().map(([k]) => k).filter(Boolean));
  assert.ok(kinds('def f(x):\n  return "a"  # c', 'py').has('k') && kinds('SELECT id FROM t -- c', 'sql').has('c') && kinds('<a href="x">', 'html').has('t'));
  assert.equal(guessLang('{"a": 1}'), 'json'); assert.equal(guessLang('今天去買菜\n然後回家'), '');
});

test('嵌入網址：影片換成官方播放器，帶著開始時間；冒充的網域不換', () => {
  assert.match(embedOf('https://youtu.be/dQw4w9WgXcQ?t=1m5s').src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  assert.equal(embedOf('https://youtu.be/dQw4w9WgXcQ?t=1m5s').at, 65);
  assert.ok(isVideoUrl('https://vimeo.com/76979871'));
  assert.ok(!embedOf('https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ'));
  assert.ok(!isVideoUrl('https://example.com/a'));
});

test('表格：貼上試算表會自動長大，欄寬與對齊跟著欄走，排序看得懂數字', () => {
  const t = T.square({ rows: [['名稱', '價格'], ['蘋果', '9'], ['香蕉', '100']], header: true, align: ['left', 'right'] });
  const pasted = T.pasteCells(t, 2, 1, T.readCells({ text: '30\t新的\n40\t"有\n換行"' }));
  assert.deepEqual([pasted.rows.length, pasted.rows[0].length, pasted.rows[3][1]], [4, 3, '40']);
  assert.equal(pasted.align[1], 'right');
  assert.deepEqual(T.sortRows(t, 1).rows.map((r) => r[1]), ['價格', '9', '100']);
  assert.deepEqual(T.moveCol(t, 1, 0).align.slice(0, 2), ['right', 'left']);
  assert.equal(T.dropCol({ ...t, rows: [['a'], ['b']] }, 0).rows[0].length, 1, '最後一欄刪不掉，表格不會變成空的');
});

test('流程圖：看得懂箭頭、標籤、形狀；看不懂的那行說出是第幾行', () => {
  const m = readDiagram('開始 --> 檢查{夠嗎}\n檢查 -->|夠| 出發\n檢查 -->|不夠| 開始');
  assert.deepEqual([m.nodes.length, m.edges.length, m.edges[1].label], [3, 3, '夠']);
  assert.equal(readDiagram('A --> B\n--> \nC').errors?.[0]?.line ?? readDiagram('A --> B\n--> \nC').bad?.line, 2);
});

test('圖表資料：小表格改完存回去再讀出來一樣，空格不變成 0', () => {
  const table = { cols: ['月', '收入'], rows: [['1 月', '1200'], ['2 月', '']] }, back = readData(writeData(table));
  assert.deepEqual(back.cols, table.cols); assert.deepEqual(back.rows.map((r) => r.map(String)), [['1 月', '1200'], ['2 月', '']]);
});

test('3D 檔：OBJ 的多邊形與倒數編號、文字與二進位 STL 都讀得到面', () => {
  const box = parseObj('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf -4 -3 -2 -1\n');
  assert.equal(box.positions.length, 18); assert.deepEqual(box.normals.slice(0, 3), [0, 0, 1]);
  const text = new TextEncoder().encode('solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid a');
  assert.equal(parseStl(text.buffer).positions.length, 9);
  const bin = new DataView(new ArrayBuffer(134)); bin.setUint32(80, 1, true); bin.setFloat32(84 + 24, 1, true); bin.setFloat32(84 + 40, 1, true);
  assert.equal(parseStl(bin.buffer).positions.length, 9);
  assert.throws(() => parseObj('這不是模型'), /沒有可以畫的面/);
});

test('差異預覽：全部接受等於新的，全部保留等於原本，挑著用也不亂', () => {
  const A = [P('1', '今天天氣很好'), P('2', '我去公園散步'), P('3', '晚上回家'), P('4', '最後一段')], B = [P('1', '今天天氣非常好'), P('2', '我去公園散步'), P('9', '新的一段'), P('3', '晚上回家')];
  const h = hunksOf(A, B), all = new Set(h.filter((x) => x.kind === 'change').map((x) => x.n)), words = (l) => l.map((b) => b.content);
  assert.equal(countOf(h), 3);
  assert.deepEqual(words(mergeHunks(h, new Set(), A)), words(B)); assert.deepEqual(mergeHunks(h, all, A), A);
  assert.deepEqual(words(mergeHunks(h, new Set([0, 2]), A)), ['今天天氣很好', '我去公園散步', '新的一段', '晚上回家', '最後一段']);
});

test('差異預覽：不要搬動時放回原位；整段重寫一起決定；接在後面的一塊一塊選', () => {
  const A = [P('1', '甲甲甲'), P('2', '乙乙乙'), P('3', '丙丙丙'), P('4', '丁丁丁')], moved = [A[3], A[0], A[1], A[2]], h = hunksOf(A, moved);
  assert.deepEqual(mergeHunks(h, new Set([0]), A).map((b) => b.id), ['1', '2', '3', '4']);
  const rewrite = hunksOf([P('1', '完全不同的一段話')], [P('8', 'xyz'), P('9', 'abc')]); assert.equal(countOf(rewrite), 1);
  const added = hunksOf([], [P('a', '第一點', { type: 'bullet' }), P('b', '底下的', { type: 'bullet', indent: 1 }), P('c', '第二點', { type: 'bullet' })]);
  assert.equal(countOf(added), 2, '縮排在底下的跟著上面那點'); assert.deepEqual(mergeHunks(added, new Set([0])).map((b) => b.id), ['c']);
});

test('文字的差異預覽：合回來保留空行與換行', () => {
  const a = '第一行\n第二行\n\n第四行', b = '第一行\n第二行改過\n\n第四行\n第五行', h = hunksOf(textRows(a), textRows(b)), say = (l) => l.map((x) => x.content).join('\n');
  assert.equal(say(mergeHunks(h)), b); assert.equal(say(mergeHunks(h, new Set([0, 1]), textRows(a))), a);
});
