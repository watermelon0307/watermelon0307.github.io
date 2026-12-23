// 引用格式：拿各家格式手冊的寫法當標準答案，一個類型一個類型地比。
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseName, parseNames, nameText, initials } from '../../chizu/modules/research/cite/names.mjs';
import { makeCiter, asText, asMd, asHtml, lacks } from '../../chizu/modules/research/cite/cite.mjs';

const N = (...l) => l.map(parseName), S = {
  article: { type: 'article', title: 'The spacing effect in learning', authors: N('Grady, Jacob S.', 'Her, Mai', 'Moreno, Gena'), date: '2019', container: 'Psychology of Popular Media', volume: '8', issue: '3', pages: '207-217', doi: '10.1037/ppm0000185' },
  book: { type: 'book', title: 'The practice of everyday reading', authors: N('Jackson, Lynette M.'), date: '2019', edition: '2', publisher: 'Example Press', place: 'New York' },
  chapter: { type: 'chapter', title: 'Weaving a story', authors: N('Aron, Lewis', 'Botella, Maria'), editors: N('Lee, Ann', 'Wu, Bo'), date: '2020', container: 'Handbook of memory', pages: '1-20', publisher: 'Example Press', edition: '3', place: 'London' },
  conf: { type: 'conf', title: 'Small models that listen', authors: N('Chen, Yu-An'), date: '2021-06', container: 'Proceedings of the Listening Conference', pages: '5-9', publisher: 'ACM', place: 'Taipei' },
  thesis: { type: 'thesis', title: 'Water in the hills', authors: N('Harris, L.'), date: '2014', publisher: 'University of Example', degree: 'phd', url: 'https://example.edu/t/1' },
  web: { type: 'web', title: 'How springs form', authors: N('Lin, Ada'), date: '2020-03-05', container: 'Small Notes', url: 'https://example.com/springs', accessed: '2021-05-03' },
  org: { type: 'web', title: 'Drinking water', authors: N('World Health Organization'), date: '2018-03', container: 'World Health Organization', url: 'https://who.example/water' },
  video: { type: 'video', title: 'Folding a crane', authors: N('{Paper Club}'), date: '2022-01-09', container: 'YouTube', url: 'https://youtu.example/1' },
  pre: { type: 'preprint', title: 'Reading long texts', authors: N('Ng, K.', 'Oh, P.'), date: '2023', arxiv: '2301.00001' },
  report: { type: 'report', title: 'State of the rivers', authors: N('{River Agency}'), date: '2017', number: '12', publisher: 'River Agency', url: 'https://river.example/12' },
  talk: { type: 'interview', title: 'Interview with a guide', authors: N('Silva, Rita'), date: '2024-07-02' },
  zhArt: { type: 'article', title: '山泉水停留時間之研究', authors: N('王小明', '李大華'), date: '2020', container: '水文學報', volume: '12', issue: '3', pages: '45-60', doi: '10.6000/abc' },
  zhBook: { type: 'book', title: '走進中級山', authors: N('林青'), date: '2018', edition: '2', publisher: '山林出版社', place: '臺北' },
  zhChap: { type: 'chapter', title: '泉口的分布', authors: N('陳美', '張三', '吳四'), editors: N('李大華'), date: '2016', container: '台灣的水', pages: '10-25', publisher: '山林出版社', place: '臺北' },
  zhThesis: { type: 'thesis', title: '山區湧泉水質變化', authors: N('黃五'), date: '2019', degree: 'master', publisher: '國立範例大學' },
  zhWeb: { type: 'web', title: '一場雨怎麼變成山泉', authors: N('林小滿'), date: '2026-03-02', container: '山邊讀物', url: 'https://example.com/spring' }
};
for (const [id, s] of Object.entries(S)) s.id = id;
const ref = (k, style, opt) => asText(makeCiter([S[k]], { style, ...opt }).reference(k)), cite = (k, style, o) => asText(makeCiter([S[k]], { style }).cite(k, o));

test('名字：西文、姓在前、機關、中文、後綴與介詞', () => {
  assert.deepEqual(parseName('Daniel J. Kahneman'), { family: 'Kahneman', given: 'Daniel J.' }); assert.deepEqual(parseName('Ludwig van Beethoven'), { family: 'van Beethoven', given: 'Ludwig' }); assert.deepEqual(parseName('King, Martin Luther, Jr'), { family: 'King', given: 'Martin Luther', suffix: 'Jr.' }); assert.deepEqual(parseName('World Health Organization'), { literal: 'World Health Organization' }); assert.deepEqual(parseName('王, 小明'), { literal: '王小明' }); assert.deepEqual(parseName('{Barnes and Noble}'), { literal: 'Barnes and Noble' });
  assert.equal(parseNames('王小明、李大華').length, 2); assert.equal(parseNames('Smith, John\nLee, Ann').length, 2); assert.equal(parseNames('John Smith, Ann Lee and Bo Wu').length, 3); assert.equal(parseNames('Smith, J. and Lee, A.').length, 2); assert.equal(initials('Jean-Paul'), 'J.-P.'); assert.equal(initials('J.K.'), 'J. K.'); for (const n of ['King, Martin Luther, Jr.', '王小明', '{Paper Club}']) assert.equal(nameText(parseName(n)), n);
});
const want = (style, rows) => { for (const [k, out] of rows) test(`${style} ${k}`, () => assert.equal(ref(k, style), out)); };
want('apa', [
  ['article', 'Grady, J. S., Her, M., & Moreno, G. (2019). The spacing effect in learning. Psychology of Popular Media, 8(3), 207–217. https://doi.org/10.1037/ppm0000185'], ['book', 'Jackson, L. M. (2019). The practice of everyday reading (2nd ed.). Example Press.'],
  ['chapter', 'Aron, L., & Botella, M. (2020). Weaving a story. In A. Lee & B. Wu (Eds.), Handbook of memory (3rd ed., pp. 1–20). Example Press.'], ['conf', 'Chen, Y.-A. (2021). Small models that listen. In Proceedings of the Listening Conference (pp. 5–9). ACM.'],
  ['thesis', 'Harris, L. (2014). Water in the hills [Doctoral dissertation, University of Example]. https://example.edu/t/1'], ['web', 'Lin, A. (2020, March 5). How springs form. Small Notes. https://example.com/springs'], ['org', 'World Health Organization. (2018, March). Drinking water. https://who.example/water'],
  ['video', 'Paper Club. (2022, January 9). Folding a crane [Video]. YouTube. https://youtu.example/1'], ['pre', 'Ng, K., & Oh, P. (2023). Reading long texts (arXiv:2301.00001). arXiv. https://doi.org/10.48550/arXiv.2301.00001'], ['report', 'River Agency. (2017). State of the rivers (Report No. 12). https://river.example/12'],
  ['zhArt', '王小明、李大華（2020）。山泉水停留時間之研究。水文學報，12（3），45-60。https://doi.org/10.6000/abc'], ['zhBook', '林青（2018）。走進中級山（第二版）。山林出版社。'], ['zhChap', '陳美、張三、吳四（2016）。泉口的分布。載於李大華（主編），台灣的水（頁 10-25）。山林出版社。'], ['zhThesis', '黃五（2019）。山區湧泉水質變化〔碩士論文，國立範例大學〕。'], ['zhWeb', '林小滿（2026年3月2日）。一場雨怎麼變成山泉。山邊讀物。https://example.com/spring']
]);
want('mla', [
  ['article', 'Grady, Jacob S., et al. “The spacing effect in learning.” Psychology of Popular Media, vol. 8, no. 3, 2019, pp. 207–217, https://doi.org/10.1037/ppm0000185.'], ['book', 'Jackson, Lynette M. The practice of everyday reading. 2nd ed., Example Press, 2019.'],
  ['chapter', 'Aron, Lewis, and Maria Botella. “Weaving a story.” Handbook of memory, edited by Ann Lee and Bo Wu, 3rd ed., Example Press, 2020, pp. 1–20.'], ['web', 'Lin, Ada. “How springs form.” Small Notes, 5 Mar. 2020, example.com/springs. Accessed 3 May 2021.'], ['video', 'Paper Club. “Folding a crane.” YouTube, 9 Jan. 2022, youtu.example/1.'],
  ['zhArt', '王小明、李大華。〈山泉水停留時間之研究〉。《水文學報》，第 12 卷，第 3 期，2020，頁 45-60，https://doi.org/10.6000/abc。'], ['zhBook', '林青。《走進中級山》。第二版，山林出版社，2018。'], ['zhChap', '陳美等。〈泉口的分布〉。《台灣的水》，李大華編，山林出版社，2016，頁 10-25。']
]);
want('chicago', [
  ['article', 'Grady, Jacob S., Mai Her, and Gena Moreno. 2019. “The spacing effect in learning.” Psychology of Popular Media 8 (3): 207–217. https://doi.org/10.1037/ppm0000185.'], ['book', 'Jackson, Lynette M. 2019. The practice of everyday reading. 2nd ed. New York: Example Press.'],
  ['web', 'Lin, Ada. 2020. “How springs form.” Small Notes. March 5, 2020. https://example.com/springs.'], ['thesis', 'Harris, L. 2014. “Water in the hills.” PhD diss., University of Example. https://example.edu/t/1.'],
  ['zhArt', '王小明、李大華。2020。〈山泉水停留時間之研究〉。《水文學報》12（3）：45-60。https://doi.org/10.6000/abc。'], ['zhBook', '林青。2018。《走進中級山》。第二版。臺北：山林出版社。'], ['zhChap', '陳美、張三、吳四。2016。〈泉口的分布〉。收入李大華編，《台灣的水》，頁 10-25。臺北：山林出版社。']
]);
want('ieee', [
  ['article', 'J. S. Grady, M. Her, and G. Moreno, “The spacing effect in learning,” Psychology of Popular Media, vol. 8, no. 3, pp. 207–217, 2019, doi: 10.1037/ppm0000185.'], ['book', 'L. M. Jackson, The practice of everyday reading, 2nd ed. New York: Example Press, 2019.'], ['conf', 'Y.-A. Chen, “Small models that listen,” in Proceedings of the Listening Conference, Taipei, June 2021, pp. 5–9.'],
  ['chapter', 'L. Aron and M. Botella, “Weaving a story,” in Handbook of memory, 3rd ed., A. Lee and B. Wu, Eds. London: Example Press, 2020, pp. 1–20.'], ['web', 'A. Lin. “How springs form.” Small Notes. Accessed: May 3, 2021. [Online]. Available: https://example.com/springs'], ['pre', 'K. Ng and P. Oh, “Reading long texts,” 2023, arXiv:2301.00001.'],
  ['zhArt', '王小明、李大華，「山泉水停留時間之研究」，水文學報，第 12 卷，第 3 期，頁 45-60，2020，https://doi.org/10.6000/abc。']
]);
test('文中引用：括號裡、寫進句子、頁碼', () => {
  assert.equal(cite('article', 'apa'), '(Grady et al., 2019)'); assert.equal(cite('chapter', 'apa'), '(Aron & Botella, 2020)'); assert.equal(cite('chapter', 'apa', { narrative: true }), 'Aron and Botella (2020)'); assert.equal(cite('article', 'apa', { at: '210-211' }), '(Grady et al., 2019, pp. 210–211)'); assert.equal(cite('talk', 'apa'), '(R. Silva, personal communication, July 2, 2024)');
  assert.equal(cite('zhArt', 'apa'), '（王小明、李大華，2020）'); assert.equal(cite('zhChap', 'apa', { at: '12' }), '（陳美等人，2016，頁 12）'); assert.equal(cite('zhChap', 'apa', { narrative: true }), '陳美等人（2016）');
  assert.equal(cite('article', 'mla', { at: '210' }), '(Grady et al. 210)'); assert.equal(cite('chapter', 'mla'), '(Aron and Botella)'); assert.equal(cite('zhArt', 'mla', { at: '45' }), '（王小明、李大華 45）'); assert.equal(cite('article', 'chicago', { at: '210' }), '(Grady, Her, and Moreno 2019, 210)'); assert.equal(cite('zhBook', 'chicago'), '（林青 2018）'); assert.equal(cite('book', 'ieee', { at: '45' }), '[1, p. 45]');
});
test('沒有作者、沒有日期', () => {
  const a = { id: 'a', type: 'article', title: 'All 33 miners rescued', date: '2010', container: 'News Daily' }, b = { id: 'b', type: 'book', title: 'Old book', authors: N('Lee, Ann') }, z = { id: 'z', type: 'web', title: '無名的網頁', url: 'https://x.example' }, c = makeCiter([a, b, z], { style: 'apa' });
  assert.equal(asText(c.reference('a')), 'All 33 miners rescued. (2010). News Daily.'); assert.equal(asText(c.cite('a')), '(“All 33 miners rescued,” 2010)'); assert.equal(asText(c.cite('b')), '(Lee, n.d.)'); assert.equal(asText(c.reference('z')), '無名的網頁（無日期）。https://x.example'); assert.equal(asText(c.cite('z')), '（無名的網頁，無日期）'); assert.deepEqual(lacks(z), ['作者', '年份']);
});
test('同作者同年加 a、b；同姓的人寫縮寫；三人以上縮成一樣時多寫一位', () => {
  const k = (id, names, date, title) => ({ id, type: 'article', title, authors: N(...names), date, container: 'J' }), c = makeCiter([k('1', ['Lee, Ann'], '2020', 'Zebra'), k('2', ['Lee, Ann'], '2020', 'Apple')], { style: 'apa' }); assert.equal(asText(c.cite('2')), '(Lee, 2020a)'); assert.equal(asText(c.cite('1')), '(Lee, 2020b)'); assert.match(asText(c.reference('1')), /\(2020b\)/);
  const d = makeCiter([k('1', ['Lee, Ann'], '2019', 'A'), k('2', ['Lee, Bob'], '2020', 'B')], { style: 'apa' }); assert.equal(asText(d.cite('1')), '(A. Lee, 2019)'); const e = makeCiter([k('1', ['Kim, A.', 'Ito, B.', 'Fox, C.'], '2020', 'A'), k('2', ['Kim, A.', 'Uno, B.', 'Fox, C.'], '2020', 'B')], { style: 'apa' }); assert.equal(asText(e.cite('1')), '(Kim, Ito, et al., 2020)');
  const m = makeCiter([k('1', ['Lee, Ann'], '2019', 'First thing'), k('2', ['Lee, Ann'], '2020', 'Second thing')], { style: 'mla' }); assert.equal(asText(m.cite('1', { at: '3' })), '(Lee, “First thing” 3)');
});
test('超過二十位作者寫前十九位和最後一位', () => { const authors = Array.from({ length: 22 }, (_, i) => ({ family: 'F' + (i + 1), given: 'A' })), r = asText(makeCiter([{ id: 'x', type: 'article', title: 'T', authors, date: '2020', container: 'J' }]).reference('x')); assert.match(r, /F19, A\., \. \. \. F22, A\. \(2020\)/); assert.ok(!r.includes('F20')); });
test('書目排序：中文照筆畫在前，西文照字母；APA 不列訪談；IEEE 照引用的順序', () => {
  const c = makeCiter([S.web, S.zhArt, S.talk, S.zhBook, S.article]); assert.deepEqual(c.list().map((x) => x.id), ['zhArt', 'zhBook', 'article', 'web']); assert.deepEqual(c.skipped, ['talk']); const i = makeCiter([S.web, S.article], { style: 'ieee' }).list(); assert.deepEqual(i.map((x) => x.n), [1, 2]); assert.match(asText(i[1].parts), /^\[2\] J\. S\. Grady/);
  assert.equal(asText(makeCiter([S.web, S.article]).citeMany(['web', { id: 'article', at: '3' }])), '(Grady et al., 2019, p. 3; Lin, 2020)'); assert.equal(asText(makeCiter([S.zhBook, S.zhArt]).citeMany(['zhBook', 'zhArt'])), '（王小明、李大華，2020；林青，2018）'); assert.equal(asText(makeCiter([S.web, S.article], { style: 'ieee' }).citeMany(['article', 'web'])), '[1], [2]');
});
test('斜體與粗體：西文斜體，中文可以選；題名裡的符號不會變成格式', () => {
  const c = makeCiter([S.article, S.zhArt]); assert.match(asMd(c.reference('article')), /\*Psychology of Popular Media\*, \*8\*\(3\)/); assert.match(asMd(c.reference('zhArt'), { bold: c.bold('zhArt') }), /\*\*水文學報\*\*，\*\*12\*\*（3）/); assert.match(asHtml(makeCiter([S.zhArt], { zhEmph: 'italic' }).reference('zhArt')), /<i>水文學報<\/i>/);
  const x = makeCiter([{ id: 'x', type: 'article', title: 'A*B* <b>[x]</b>?', date: '2020', container: 'J' }]).reference('x'); assert.match(asMd(x), /A\\\*B\\\* <b>\\\[x\\\]<\/b>\?/); assert.match(asHtml(x), /&lt;b&gt;/); assert.match(asText(x), /\? \(2020\)/);
});
