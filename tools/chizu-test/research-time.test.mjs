// 研究時間軸的年代、從文章裡找事件、聽懂研究室的句子、報告與心智圖帶不帶得到。純函式，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { datedIn, orderOf, readWhen, sortEvents, whenText, yearText } from '../../chizu/modules/research/events.mjs';
import { hearBibliography, hearClash, hearCompare, hearEvent, hearReport, hearStyle, hearTimeline, styleIn } from '../../chizu/modules/research/hear.mjs';
import { buildReport, hasFindings, outlineOf } from '../../chizu/modules/research/report.mjs';

const say = (t) => { const w = readWhen(t); return w && whenText(w); };
test('年代照知道的程度讀進來：年、年月、完整日期、約略、一段期間、西元前', () => {
  const same = { 1979: '1979 年', '１９７９年３月': '1979 年 3 月', '1979-03-05': '1979 年 3 月 5 日', '1979/3/5': '1979 年 3 月 5 日', '民國 68 年 3 月': '1979 年 3 月', 民國六十八年: '1979 年', '民前 1 年': '1911 年', '昭和 20 年 8 月 15 日': '1945 年 8 月 15 日', '西元前 221 年': '西元前 221 年', 前221: '西元前 221 年', '221 BC': '西元前 221 年', '1200 年左右': '約 1200 年', '大約 1200 年': '約 1200 年', '1980 年代': '1980 年代', '1980s': '1980 年代', 十九世紀: '19 世紀', 'early 19th century': '19 世紀初', '西元前 3 世紀': '西元前 3 世紀', '1939–1945': '1939–1945 年', '從 1939 年到 1945 年': '1939–1945 年', '1914-18': '1914–1918 年', '西元前 475 至 221 年': '西元前 475–221 年', '618 年': '西元 618 年', 'July 20, 1969': '1969 年 7 月 20 日', '20 July 1969': '1969 年 7 月 20 日', 一九七九年: '1979 年' };
  for (const [raw, want] of Object.entries(same)) assert.equal(say(raw), want, raw);
  for (const raw of ['', '明天', '沒有年份', '第三章']) assert.equal(readWhen(raw), null, raw);
});
test('寫出來的年代，再打一次會讀成一樣的', () => { for (const t of ['1979 年 3 月 5 日', '約 1200 年', '民國 60 年代', '19 世紀初', '1939–1945 年', '2019 年 3–5 月', '2020 年 5 月 3–8 日', '1939 年 9 月 1 日到 1945 年 9 月 2 日', '2020 年 5 月 30 日到 6 月 2 日', '西元前 27 年到西元 14 年', '西元 618–907 年']) assert.equal(say(t), t); });
test('照發生的先後排：西元前在前面，只有年的排在那一年最前面', () => {
  const list = ['1979 年 3 月', '西元前 221 年', '1979', '西元 618 年', '西元前 475 年', '1979 年 1 月 9 日'].map((t) => ({ t, ...readWhen(t) })); assert.deepEqual(sortEvents(list).map((e) => e.t), ['西元前 475 年', '西元前 221 年', '西元 618 年', '1979', '1979 年 1 月 9 日', '1979 年 3 月']); assert.deepEqual(['-221', '1979-03'].map(yearText), ['前 221', '1979']); assert.ok(orderOf('壞掉') === Infinity);
});
test('從文章裡找寫了年代的句子：書目、多久、發布日期都不是事件', () => {
  const got = datedIn('聯合國把 1979 年訂為國際兒童年。1959 年，聯合國大會通過《兒童權利宣言》。1981 年開始籌備，1989 年通過《兒童權利公約》。\n這個過程可能要好幾個月，也可能要 1200 年。恐龍在 2000 年前就不見了，他每年去，去了 12 年。\n發布於 2024 年 3 月 5 日\nLin, A. (2016). Title. Nature, 9(2), 126-129. https://doi.org/10.1/x\nThis was shown before (Lin, 2016). He read 1984 again. In 1969, Apollo 11 landed on the Moon.\n2016 年的研究指出，河水大多很年輕。唐朝（618–907 年）的都城在長安。');
  assert.deepEqual(got.map((e) => [whenText(e), e.text]), [['1979 年', '聯合國把 1979 年訂為國際兒童年'], ['1959 年', '聯合國大會通過《兒童權利宣言》'], ['1981 年', '開始籌備'], ['1989 年', '通過《兒童權利公約》'], ['1969 年', 'Apollo 11 landed on the Moon'], ['2016 年', '2016 年的研究指出，河水大多很年輕'], ['西元 618–907 年', '唐朝（618–907 年）的都城在長安']]);
  assert.equal(got[1].quote, '1959 年，聯合國大會通過《兒童權利宣言》。', '原文一字不差');
});
test('引用格式：大小寫、全形、芝加哥都認；改別的東西不會被接走', () => {
  assert.deepEqual(['用 MLA 格式排', 'ａｐａ', '芝加哥格式', 'Chicago style', 'ieee', '蘋果', 'smlap'].map(styleIn), ['mla', 'apa', 'chicago', 'chicago', 'ieee', '', '']);
  assert.deepEqual(hearBibliography('用 MLA 格式排參考書目').args, { style: 'mla' }); assert.deepEqual(hearBibliography('排一份芝加哥格式的參考文獻').args, { style: 'chicago' }); assert.deepEqual(hearBibliography('輸出 BibTeX 參考書目').args, { format: 'bibtex' }); assert.deepEqual(hearBibliography('排參考書目').args, {});
  for (const [t, style] of [['改成 MLA', 'mla'], ['引用格式換成芝加哥', 'chicago'], ['參考書目改用 IEEE', 'ieee'], ['改成ＡＰＡ格式', 'apa']]) assert.deepEqual(hearStyle(t)?.args, { style }, t);
  for (const t of ['把標題改成 MLA', '把檔名改成 APA 筆記', '用 MLA 格式排參考書目', '改成藍色', '芝加哥旅行']) assert.equal(hearStyle(t), null, t);
  assert.deepEqual(hearReport('把研究排成 MLA 格式的報告').args, { style: 'mla' }); assert.deepEqual(hearReport('把研究變成心智圖').args, { as: 'mindmap' }); assert.equal(hearReport('把會議記錄排成報告'), null);
});
test('時間軸、矛盾、比較的說法，和看起來像但不是的', () => {
  assert.deepEqual(hearEvent('把 1979 年國際兒童年加進研究時間軸').args, { when: '1979 年', text: '國際兒童年' }); assert.deepEqual(hearEvent('研究時間軸加上 1989 年 11 月兒童權利公約通過').args, { when: '1989 年 11 月', text: '兒童權利公約通過' }); assert.deepEqual(hearEvent('把登月加進研究時間軸').ask.map((a) => a.field), ['when']); assert.equal(hearEvent('把照片加進時間軸'), null); assert.equal(hearEvent('把開會加進行程'), null);
  assert.ok(hearTimeline('看研究時間軸')); assert.deepEqual(hearTimeline('從來源裡找出有年份的句子').args, { find: true }); assert.equal(hearTimeline('看照片的時間軸'), null);
  for (const t of ['這些來源有沒有互相矛盾', '哪些來源說法不一樣', '比較這些來源的說法']) assert.ok(hearClash(t), t); for (const t of ['這兩個行程有沒有衝突', '檢查設定有沒有矛盾', '檔案有沒有不一樣']) assert.equal(hearClash(t), null, t);
  assert.deepEqual(hearCompare('比較 Notion 和 Obsidian 的功能和價格').args, { items: ['Notion', 'Obsidian'], fields: ['功能', '價格'] }); assert.deepEqual(hearCompare('比較 A 方案和 B 方案的優缺點').args, { items: ['A 方案', 'B 方案'], fields: ['優點', '缺點'] });
  for (const t of ['我比較喜歡 Notion', '比較好的方法是什麼', '比較這個月和上個月的花費', '比較兩份檔案', '比較 12 月和 11 月的支出']) assert.equal(hearCompare(t), null, t);
});
test('報告和心智圖帶得到時間軸：有出處的附引用，沒有的標出來', () => {
  const room = { title: '兒童權利', why: '', claims: [], events: [{ id: 'b', ...readWhen('1989'), text: '通過《兒童權利公約》。', sourceId: 's1', at: '3' }, { id: 'a', ...readWhen('1959 年'), text: '通過宣言', sourceId: '' }] }, sources = [{ id: 's1', type: 'report', title: '公約簡介', authors: [{ family: 'Lin', given: 'Ada' }], editors: [], date: '2020', publisher: 'UN' }], r = buildReport({ room, sources, evidence: [] });
  assert.deepEqual(r.blocks.map((b) => b.type), ['heading', 'bullet', 'bullet', 'heading', 'paragraph']); assert.match(r.blocks[1].content, /\*\*1959 年\*\*.*==通過宣言。==〔還沒有來源〕/); assert.match(r.blocks[2].content, /\*\*1989 年\*\*　通過《兒童權利公約》\[.*Lin.*3.*\]\(#\/research\/s\/s1\)。/); assert.deepEqual([r.used, r.bare], [['s1'], 1]);
  assert.equal(outlineOf({ room, evidence: [], nameOf: () => 'Lin 2020' }), '兒童權利\n  時間軸\n    1959 年：通過宣言\n    1989 年：通過《兒童權利公約》。（Lin 2020）'); assert.deepEqual([hasFindings({ title: 'x', why: '只寫了背景' }), hasFindings(room), hasFindings({ table: { cells: { 'a:b': { text: '有' } } } })], [false, true, true]);
});
