// 翻譯：認語言、問法、保護片段、固定譯名、文件拆開再組回去（純函式）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detect, readLang, romajaOf } from '../../chizu/modules/translate/langs.mjs';
import { chunks, missedTerms, plantTerms, readAsk, readBatch, shield, termsFor } from '../../chizu/modules/translate/pieces.mjs';
import { columnsOf, formatOf, plainSeg, splitDoc } from '../../chizu/modules/translate/doc-parts.mjs';
import { blocksToDocx, docxToBlocks } from '../../chizu/fmt/docx.mjs';
import { mdToBlocks } from '../../chizu/fmt/md.mjs';

test('認得出是哪一種語言', () => {
  for (const [t, id] of [['今天天氣很好，我們去吃起司蛋糕', 'zh-Hant'], ['今天天气很好，我们去吃芝士蛋糕', 'zh-Hans'], ['Where is the nearest station?', 'en'], ['駅はどこですか', 'ja'], ['안녕하세요', 'ko'], ['Où est la gare, s’il vous plaît ?', 'fr'], ['Wo ist der Bahnhof und wie komme ich dahin?', 'de'], ['¿Dónde está la estación?', 'es'], ['สวัสดีครับ', 'th'], ['Xin chào, bạn có khỏe không?', 'vi'], ['Где находится вокзал?', 'ru']]) assert.equal(detect(t)?.id, id, t);
  assert.equal(detect('12345'), null); assert.equal(readLang('日文'), 'ja'); assert.equal(readLang('台語人'), readLang('不存在的語言'));
});
test('問法：翻成、怎麼說、放在後面', () => {
  assert.deepEqual([readAsk('把 good morning 翻成日文', readLang).text, readAsk('把 good morning 翻成日文', readLang).to], ['good morning', 'ja']); assert.equal(readAsk('起司的英文怎麼說', readLang).text, '起司'); assert.equal(readAsk('cheese 中文', readLang).text, 'cheese'); assert.equal(readAsk('明天開會', readLang), null);
});
test('網址、變數、程式碼不拿去翻，回來原封不動', () => {
  const s = shield('看 https://a.test/x?y=1 和 `npm run` 還有 {name}'); assert.ok(!s.text.includes('https://') && !s.text.includes('npm run')); assert.equal(s.back(s.text), '看 https://a.test/x?y=1 和 `npm run` 還有 {name}'); const long = 'Hello there. '.repeat(400), parts = chunks(long, 500); assert.equal(parts.join(''), long); assert.ok(parts.every((p) => p.length <= 520));
});
test('固定譯名：整個字才算、長的先換、沒用到會講', () => {
  const list = [{ from: 'cheese', to: '起司' }, { from: 'cheese cake', to: '起司蛋糕' }, { from: 'art', to: '藝術', lang: 'zh-Hant' }], used = termsFor('Start with a cheese cake.', list, 'zh-Hant'); assert.deepEqual(used.map((t) => t.from), ['cheese cake', 'cheese']); assert.equal(plantTerms('a cheese cake', used), 'a 起司蛋糕'); assert.equal(missedTerms('乳酪蛋糕', used).length, 2);
});
test('一批的回覆：少了、多了、順序亂都對得回去', () => {
  const got = readBatch([{ i: 7, t: 'B' }, { i: 5, t: 'A' }, { i: 99, t: '?' }], [{ i: 5, text: 'a' }, { i: 7, text: 'b' }, { i: 8, text: 'c' }]); assert.deepEqual([...got].sort(), [[5, 'A'], [7, 'B']]);
});
const same = (format, src, opts) => { const d = splitDoc(format, src, opts); assert.equal(d.build(d.segs.map(plainSeg), {}), src, format + ' 原封不動組回去'); return d; };
test('Markdown：標題、清單、表格、程式碼的記號留著，程式碼不翻', () => {
  const d = same('md', '# Title\n\nHello **world**.\n\n- one\n- two\n\n```js\nconst a = 1;\n```\n\n| A | B |\n| --- | --- |\n| x | y |\n'); assert.ok(!d.segs.some((s) => s.includes('const a'))); const out = d.build(d.segs.map((s) => '譯' + plainSeg(s)), {}); assert.match(out, /^# 譯Title/); assert.match(out, /^- 譯one$/m); assert.match(out, /\| 譯x \| 譯y \|/); assert.match(d.build(d.segs.map((s) => '譯' + plainSeg(s)), { both: true }), /Title[\s\S]*譯Title/);
});
test('字幕：編號與時間軸不動；CSV 只動一欄', () => {
  const srt = '1\n00:00:01,000 --> 00:00:02,500\nHello there.\n\n2\n00:00:03,000 --> 00:00:04,000\nBye.\n', d = same('srt', srt); assert.equal(d.segs.length, 2); assert.match(d.build(['哈囉。', '再見。'], {}), /00:00:03,000 --> 00:00:04,000\n再見。/);
  const csv = 'id,name\n1,"Cheese, blue"\n2,Milk\n', c = splitDoc('csv', csv, { column: 1 }), out = c.build(c.segs.map(() => '起司,藍'), {}); assert.match(out, /1,"起司,藍"/); assert.equal(columnsOf(csv).length, 2); assert.equal(formatOf('a.VTT'), 'vtt'); assert.equal(formatOf('a.pdf'), null);
});
test('Word：換掉文字，粗體和標題還在', async () => {
  const bin = blocksToDocx(mdToBlocks('# Guide\n\nKeep it **cool** today.')), d = splitDoc('docx', bin, {}); assert.ok(d.segs.length >= 2);
  const out = d.build(d.segs.map((s) => s.replace('Guide', '指南').replace('Keep it ', '放在').replace('cool', '冷的地方').replace(' today.', '。')), {}), back = await docxToBlocks(out instanceof Uint8Array ? out : new Uint8Array(await out.arrayBuffer())), text = JSON.stringify(back); assert.match(text, /指南/); assert.match(text, /冷的地方/); assert.match(text, /\*\*冷的地方\*\*/);
});
test('韓文讀音照發音規則，不是一個字一個字拼', () => { assert.equal(romajaOf('안녕하세요').replace(/[\s-]/g, ''), 'annyeonghaseyo'); });
