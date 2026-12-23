// 研究室的邏輯：數字對不對得上、正反矛盾、報告每一句都有來源、沒有來源的有標出來。
import test from 'node:test';
import assert from 'node:assert/strict';
import { numbersIn, clashesOf } from '../../chizu/modules/research/clash.mjs';
import { buildReport, sentences, alike, NEED } from '../../chizu/modules/research/report.mjs';

test('帶單位的數字：年份、日期、第幾次不算', () => {
  const n = (s) => numbersIn(s).map((x) => x.n + x.unit); assert.deepEqual(n('平均停留 4.2 年，2020 年量到的'), ['4.2年']); assert.deepEqual(n('大約三成、30%、1,200 人、3 萬元'), ['30%', '1200人', '30000元', '30%']); assert.deepEqual(n('3月5日第 2 次開會'), []); assert.deepEqual(n('lasted 3 years and 20 percent'), ['3年', '20%']); assert.deepEqual(n('成為第三成員'), []);
});
test('矛盾：正反都有；不同來源的數字差很多；同一個來源或差一點點不算', () => {
  const e = (id, sourceId, stance, quote) => ({ id, sourceId, stance, quote }); assert.deepEqual(clashesOf([e('1', 'a', 'for', '好'), e('2', 'b', 'against', '不好')]), [{ type: 'sides', for: 1, against: 1 }]); const c = clashesOf([e('1', 'a', 'for', '平均 4.2 年'), e('2', 'b', 'for', '大約 11 年')]); assert.equal(c[0].type, 'number'); assert.deepEqual(c[0].items.map((x) => x.text), ['4.2 年', '11 年']);
  assert.deepEqual(clashesOf([e('1', 'a', 'for', '4.2 年'), e('2', 'a', 'for', '11 年')]), []); assert.deepEqual(clashesOf([e('1', 'a', 'for', '4.2 年'), e('2', 'b', 'for', '4.3 年')]), []); assert.deepEqual(clashesOf([e('1', 'a', 'for', '3 到 5 年，最久 9 年'), e('2', 'b', 'for', '20 年')]), []);
});
const sources = [{ id: 's1', type: 'article', title: '山泉停留時間', authors: [{ literal: '王小明' }], date: '2020', container: '水文學報', volume: '1' }, { id: 's2', type: 'web', title: 'Spring water', authors: [{ family: 'Lin', given: 'Ada' }], date: '2021', url: 'https://x.example' }, { id: 's3', type: 'book', title: '沒有用到的書', authors: [], date: '2000' }];
const room = { title: '山泉要多久才流出來？', why: '想知道雨水去哪裡了。', claims: [{ id: 'c1', text: '雨水要好幾年才會變成泉水' }, { id: 'c2', text: '森林會讓泉水比較穩定' }], conclusion: '雨水要好幾年才會變成泉水。所以保護水源要看得很遠。', table: null };
const evidence = [{ id: '1', claimId: 'c1', sourceId: 's1', stance: 'for', quote: '平均停留時間是 4.2 年。', at: '45' }, { id: '2', claimId: 'c1', sourceId: 's2', stance: 'against', quote: 'It took 20 days', note: '' }, { id: '3', claimId: 'c1', sourceId: 'gone', stance: 'for', quote: '來源不見了' }, { id: '4', claimId: '', sourceId: 's1', stance: 'for', quote: '還沒掛上去的' }];
test('報告：每一句都附來源，沒有來源的標出來，沒用到的不列進書目', () => {
  const r = buildReport({ room, sources, evidence }), all = r.blocks.map((b) => b.content).join('\n'); assert.match(all, /「平均停留時間是 4\.2 年」\[（王小明，2020，頁 45）\]\(#\/research\/s\/s1\)。/); assert.match(all, /不過，也有不同的說法：「It took 20 days」\[\(Lin, 2021\)\]/); assert.match(all, new RegExp(`==森林會讓泉水比較穩定。==〔${NEED}〕`)); assert.match(all, /雨水要好幾年才會變成泉水\[（王小明，2020）\]/); assert.match(all, /==所以保護水源要看得很遠。==/); assert.equal(r.bare, 2); assert.deepEqual(r.used, ['s1', 's2']); assert.equal(r.refs.length, 2); assert.ok(!/沒有用到的書|來源不見了|還沒掛上去的/.test(all)); assert.match(r.refs[0], /\*\*水文學報\*\*/);
});
test('報告：IEEE 照出現的順序編號；空的題目也不會壞', () => { const r = buildReport({ room, sources: sources.slice().reverse(), evidence, style: 'ieee' }), all = r.blocks.map((b) => b.content).join('\n'); assert.match(all, /\[\\\[1，頁 45\\\]\]\(#\/research\/s\/s1\)/); assert.match(r.refs[0], /^\\\[1\\\] 王小明/); assert.deepEqual(buildReport({ room: { title: 'x', claims: [] }, sources: [], evidence: [] }), { blocks: [], used: [], bare: 0, refs: [] }); });
test('報告：比較表的格子帶來源；打進去的符號不會變成格式', () => { const r = buildReport({ room: { title: 'x', claims: [{ id: 'c', text: 'a*b*' }], table: { items: [{ id: 'i', name: '甲' }], fields: [{ id: 'f', name: '價格' }, { id: 'g', name: '空的' }], cells: { 'i:f': { text: '99 元_月', sourceId: 's2' } } } }, sources, evidence: [] }), t = r.blocks.find((b) => b.type === 'table'); assert.deepEqual(t.rows, [['', '甲'], ['價格', '99 元\\_月[(Lin, 2021)](#/research/s/s2)']]); assert.equal(r.blocks.find((b) => b.type === 'heading' && b.level === 3).content, 'a\\*b\\*'); });
test('句子怎麼切、兩句話像不像', () => { assert.deepEqual(sentences('一句。兩句！\n第三句'), ['一句。', '兩句！', '第三句']); assert.ok(alike('雨水要好幾年才變成泉水', '雨水要好幾年才會變成泉水') > 0.7); assert.ok(alike('完全沒有關係的話', '雨水要好幾年才會變成泉水') < 0.2); });
