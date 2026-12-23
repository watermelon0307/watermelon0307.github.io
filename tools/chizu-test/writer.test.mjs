// 寫作室的純邏輯：字數、大綱、故事時間、標點、一致性、引用、劇本格式、匯出與再匯入。不開瀏覽器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newBlock } from '../../chizu/fmt/blocks.mjs';
import { countText } from '../../chizu/modules/writer/count.mjs';
import { flat, dropAt, nudge } from '../../chizu/modules/writer/tree.mjs';
import { byStory, backSteps, whenKey } from '../../chizu/modules/writer/when.mjs';
import { tidyText, tidyBlocks, defaultRules } from '../../chizu/modules/writer/tidy.mjs';
import { checkAll, replaceIn, guessNames, topWords, parasOf } from '../../chizu/modules/writer/check.mjs';
import { citeText, formatRef, restyle, readRefs, citedIds, fromSource } from '../../chizu/modules/writer/cite.mjs';
import { autoLayout } from '../../chizu/modules/writer/layout.mjs';
import { toFountain, fromFountain } from '../../chizu/modules/writer/script/fountain.mjs';
import { scenesOf, castOf, speechOf, lengthOf, afterEnter } from '../../chizu/modules/writer/script/format.mjs';
import { sectionsOf, joined } from '../../chizu/modules/writer/out/sections.mjs';
import { toPlain, cutPosts, WAYS } from '../../chizu/modules/writer/out/text.mjs';
import { bookDocx } from '../../chizu/modules/writer/out/docx.mjs';
import { bookEpub, lintEpub } from '../../chizu/modules/writer/out/epub.mjs';
import { readBook } from '../../chizu/modules/writer/import.mjs';
import { pairsOf, merged, countKinds } from '../../chizu/modules/writer/compare-rows.mjs';
import { readerAsks } from '../../chizu/modules/writer/asks.mjs';
import { unzip, toText } from '../../chizu/fmt/zip.mjs';

const P = (content, more) => newBlock('paragraph', { content, ...more }), S = (type, content) => ({ ...newBlock('paragraph', { content }), type: 's-' + type });
const part = (id, type, parentId, order, more) => ({ id, type, parentId, order, title: '', blocks: [], words: 0, ...more });
const tree = () => [part('v1', 'volume', null, 0, { title: '起' }), part('a', 'chapter', 'v1', 0), part('b', 'chapter', 'v1', 1), part('s', 'scene', 'b', 0), part('v2', 'volume', null, 1), part('c', 'chapter', 'v2', 0)];
const apply = (parts, moves) => parts.map((p) => ({ ...p, ...moves.find((m) => m.id === p.id) }));
const book = { id: 'bk', title: '雨停以後', form: 'novel', refs: [] };
const chapters = () => [part('v1', 'volume', null, 0, { title: '第一卷　起' }), part('a', 'chapter', 'v1', 0, { title: '出發', blocks: [P('她把門推開。'), P('外面**很亮**。')] }), part('b', 'chapter', 'v1', 1, { title: '第二章　回家', blocks: [P('雨停了。')] }), part('s', 'scene', 'b', 0, { blocks: [P('路上沒有人。')] })];

test('字數：標點分開算，英文一個詞算一個', () => { assert.deepEqual(countText('你好，世界。'), { all: 6, bare: 4 }); assert.equal(countText('Hello world 你好').bare, 4); assert.equal(countText('').all, 0); });
test('大綱：章號跨卷連續，拖到別的卷、上下移都只改需要改的', () => {
  const t = tree(), rows = flat(t); assert.deepEqual(rows.map((r) => [r.part.id, r.depth, r.no]).filter((x) => x[0].length === 1 && x[0] !== 's'), [['a', 1, 1], ['b', 1, 2], ['c', 1, 3]]);
  const after = flat(apply(t, dropAt(t, rows, 'a', 5))).map((r) => r.part.id); assert.deepEqual(after, ['v1', 'b', 's', 'v2', 'c', 'a']); assert.deepEqual(flat(apply(t, nudge(t, 'b', -1))).map((r) => r.part.id), ['v1', 'b', 's', 'a', 'v2', 'c']);
});
test('故事時間：看得懂的排先後，看不懂的跟著前一章', () => {
  const items = [{ id: 1, when: '第一天傍晚' }, { id: 2, when: '' }, { id: 3, when: '第三天' }, { id: 4, when: '第二天清晨' }]; assert.deepEqual(byStory(items).map((x) => x.item.id), [1, 2, 4, 3]); assert.deepEqual([...backSteps(items)], [4]); assert.ok(whenKey('1987 年夏天').at < whenKey('1988年1月').at); assert.equal(whenKey('從前'), null);
});
test('整理標點：全形、引號、刪節號會改，網址、數字、英文句子不動', () => {
  const all = defaultRules(); assert.equal(tidyText('好,走吧!', all), '好，走吧！'); assert.equal(tidyText('他說:"走吧"...', all), '他說：「走吧」……'); for (const t of ['https://a.com/b,c?x=1', '一共 3,500.5 元', 'He said, "OK".', '12:30 見']) assert.equal(tidyText(t, all), t, t);
  const b = [P('**好**,走'), newBlock('code', { content: 'a,b' })], r = tidyBlocks(b, all); assert.equal(r.count, 1); assert.equal(r.blocks[0].content, '**好**，走'); assert.equal(r.blocks[1], b[1]);
});
test('一致性：名字寫錯、年齡、用字；改掉之後就不再提', () => {
  const parts = [{ id: 'a', no: 1, title: '一', blocks: [P('江文正站在門口。江文正今年十七歲。'), P('她在台北。')] }, { id: 'b', no: 2, title: '二', blocks: [P('江文政把燈關掉。江文正十八歲，住在臺北。')] }], who = { people: [{ id: 'x', name: '江文正', aliases: [] }] }, got = checkAll(parts, who);
  const name = got.find((x) => x.type === 'name'), age = got.find((x) => x.type === 'age'); assert.match(name.text, /江文政/); assert.equal(name.where[0].part, 'b'); assert.match(age.text, /17、18/); assert.ok(got.some((x) => x.type === 'variant'));
  const fixed = replaceIn(parts, '江文政', '江文正'), next = parts.map((p) => ({ ...p, ...fixed.find((f) => f.id === p.id) })); assert.equal(fixed.length, 1); assert.ok(!checkAll(next, who).some((x) => x.type === 'name'));
  assert.deepEqual(guessNames('林雨晴說好。\n林雨晴點點頭。\n大家說好。').map((x) => x.name), ['林雨晴']); assert.ok(!topWords(parasOf(parts), { names: ['江文正'] }).some((w) => /江|文正/.test(w.word)));
});
test('引用：三種格式、換格式、BibTeX 與 RIS', () => {
  const r = { id: 'r1', type: 'paper', title: 'The post-lunch dip in performance', authors: ['Monk, Timothy H.'], year: '2005', source: 'Clinics in Sports Medicine', vol: '24', issue: '2', pages: 'e15–e23' }, cn = { id: 'r2', type: 'book', title: '光之書', authors: ['王小明'], year: '2021', source: '起司出版' };
  assert.match(formatRef(r, 'apa'), /^Monk, T\. H\. \(2005\)\. The post-lunch dip in performance\. \*Clinics in Sports Medicine\*, \*24\*\(2\), e15–e23\.$/); assert.match(citeText(cn, 'apa', '12'), /王小明，2021.*12/); const b = [P('前' + citeText(cn, 'apa') + '後')]; assert.deepEqual(citedIds(b), ['r2']); assert.notEqual(restyle(b, [cn], 'mla')[0].content, b[0].content);
  const [x] = readRefs('@article{a, title={A Study}, author={Smith, John and Lee, Ann}, year={2020}, journal={J. Test}, volume={3}}'); assert.deepEqual([x.title, x.authors, x.year, x.source], ['A Study', ['Smith, John', 'Lee, Ann'], '2020', 'J. Test']); assert.equal(readRefs('TY  - JOUR\nTI  - T\nAU  - Lee, A\nPY  - 2019\nER  - ')[0].year, '2019');
});
test('自動排版：零碎的文字變成標題和清單，內容一個字都沒少', () => {
  const src = [P('一、背景'), P('這是說明的文字。'), P('- 第一點'), P('- 第二點')], out = autoLayout(src), words = (l) => l.map((b) => b.content).join('').replace(/^[一二、]+|- /g, ''); assert.equal(out[0].type, 'heading'); assert.deepEqual(out.filter((b) => b.type === 'bullet').map((b) => b.content), ['第一點', '第二點']); assert.ok(words(out).includes('這是說明的文字。'));
});
test('劇本：場景表、台詞、長度、讀劇順序，Fountain 來回不變', () => {
  const b = [S('scene', '內景　公車　夜'), S('action', '門開了。'), S('char', '老周'), S('paren', '小聲'), S('line', '這班車只到河堤喔。'), S('char', '小蔓'), S('line', '我知道。'), S('scene', '外景　河堤　清晨'), S('char', '老周'), S('line', '到了。')];
  const sc = scenesOf(b); assert.deepEqual(sc.map((s) => [s.where, s.place, s.time, s.cast]), [['內景', '公車', '夜', ['老周', '小蔓']], ['外景', '河堤', '清晨', ['老周']]]); const cast = castOf(b); assert.deepEqual([cast[0].name, cast[0].lines, cast[0].scenes], ['老周', 2, 2]); assert.ok(lengthOf(b) > 5); assert.deepEqual(speechOf(b).filter((l) => l.kind === 'line').map((l) => [l.who, l.note]), [['老周', '小聲'], ['小蔓', ''], ['老周', '']]);
  const back = fromFountain(toFountain({ title: '末班車', author: '安', parts: [{ title: '', blocks: b }] })); assert.equal(back.title, '末班車'); assert.deepEqual(back.parts[0].blocks.map((x) => [x.type, x.content]), b.map((x) => [x.type, x.content])); assert.equal(afterEnter('film', 's-char', false), 's-line');
});
test('整本攤平：卷、章、場景合在一起；純文字與拆則', () => {
  const s = sectionsOf(book, chapters()); assert.deepEqual(s.map((x) => x.title), ['第一卷　起', '第一章　出發', '第二章　回家']); assert.deepEqual(s[2].blocks.map((x) => x.content), ['雨停了。', '＊', '路上沒有人。']); assert.equal(joined(s)[0].type, 'heading');
  const t = toPlain(s, WAYS[0].opts); assert.ok(t.includes('外面很亮。') && !t.includes('**')); const posts = cutPosts('一句話。'.repeat(300), 280); assert.ok(posts.length > 3 && posts.every((p) => [...p].length <= 300)); assert.equal(posts.join('').replace(/[（(]?\d+\/\d+[）)]?|\s/g, ''), '一句話。'.repeat(300));
});
test('EPUB：基本規則都過，直排從右往左，讀回來一樣', async () => {
  const s = sectionsOf(book, chapters()), bytes = bookEpub(book, s, { author: '安', vertical: true, images: new Map(), now: '2026-12-20T00:00:00Z' }), files = unzip(bytes); assert.deepEqual(lintEpub(files), []); const names = [...(files.keys?.() || Object.keys(files))]; assert.equal(names[0], 'mimetype');
  const opf = toText(files.get ? files.get(names.find((n) => /\.opf$/.test(n))) : files[names.find((n) => /\.opf$/.test(n))]); assert.match(opf, /page-progression-direction="rtl"/); assert.match(opf, /<dc:language>zh-TW/); const back = await readBook({ name: 'a.epub', bytes }); assert.equal(back.title, '雨停以後'); assert.equal(back.author, '安');
});
test('Word：章名用標題樣式，再匯入還是一樣的章節', async () => {
  const s = sectionsOf(book, chapters()), bytes = bookDocx(book, s, { author: '安', cover: true, contents: true, breaks: true, indent: true, images: {} }), files = unzip(bytes), doc = toText(files.get ? files.get('word/document.xml') : files['word/document.xml']); assert.match(doc, /w:pStyle w:val="Heading1"/); assert.match(doc, /w:pStyle w:val="Heading2"/);
  const back = await readBook({ name: '雨停以後.docx', bytes }), v = back.parts.find((p) => p.type === 'volume'); assert.equal(back.parts[0].type, 'volume', '封面的作者名不能變成一章'); assert.deepEqual(v.kids.map((k) => k.title), ['第一章　出發', '第二章　回家']);
});
test('TXT：自動分卷分章，亂碼編碼也讀得到', async () => {
  const text = '星海\n\n第一卷 起航\n\n第一章 出發\n她站在月台上。\n第二章 風\n風很大。\n第二卷 歸來\n第三章 回家\n到了。', back = await readBook({ name: '星海.txt', bytes: new TextEncoder().encode(text) }); assert.deepEqual(back.parts.filter((p) => p.type === 'volume').map((v) => v.kids.length), [2, 1]);
  const big5 = new Uint8Array([0xb2, 0xc4, 0xa4, 0x40, 0xb3, 0xb9, 0x0a, 0xa6, 0x6f, 0xa8, 0xd3, 0xa4, 0x46, 0xa1, 0x43]), r = await readBook({ name: 'a.txt', bytes: big5 }); assert.match(JSON.stringify(r.parts), /她來了。/);
});
test('比較：加、刪、改、搬動分得開；留原本的那一處會換回來', () => {
  const a = ['第一段在這裡。', '第二段說了一些事情。', '第三段很長，講的是另外一件事。', '第四段。'].map((t, i) => ({ id: 'a' + i, type: 'paragraph', content: t, indent: 0 })), b = [a[2], a[0], { ...a[1], content: '第二段說了很多事情。' }, a[3], { id: 'n', type: 'paragraph', content: '新的一段。', indent: 0 }], p = pairsOf(a, b); assert.deepEqual(countKinds(p), { move: 1, edit: 1, add: 1 }); assert.equal(p.rows.filter((x) => x.ghost).length, 1);
  assert.deepEqual(merged(p, new Set(), a).map((x) => x.content), b.map((x) => x.content)); const edit = p.rows.find((x) => x.type === 'edit').n; assert.ok(merged(p, new Set([edit]), a).some((x) => x.content === a[1].content)); assert.deepEqual(merged(p, new Set(p.rows.filter((x) => x.type).map((x) => x.n)), a).map((x) => x.content), a.map((x) => x.content));
});
test('第一個讀者：沒有模型也問得出「他是誰」「什麼時候」', () => {
  const pt = part('a', 'chapter', null, 0, { blocks: ['沈墨把信放下。', '「你確定？」', '「確定。」', '他把椅子拉開。', '門外有人。', '他沒有回頭。'].map((t) => P(t)) }), got = readerAsks({ form: 'novel' }, pt, { people: [{ name: '沈墨' }], parts: [pt], open: [] }).map((x) => x.title); assert.ok(got.includes('沈墨是誰？')); assert.ok(got.includes('現在是什麼時候？'));
});
test('研究室的來源拿來引用：作者、年份、出處都對得上', () => {
  const a = fromSource({ id: 's1', type: 'article', title: 'The post-lunch dip in performance', authors: [{ family: 'Monk', given: 'T. H.' }], date: '2005-04', container: 'Clinics in Sports Medicine', volume: '24', issue: '2', pages: 'e15–e23' }), b = fromSource({ id: 's2', type: 'thesis', title: '夜班護理師的睡眠', authors: [{ family: '王', given: '小明' }, { literal: '李大同' }], date: '2021', publisher: '某大學護理系' });
  assert.match(formatRef(a, 'apa'), /^Monk, T\. H\. \(2005\)\. The post-lunch dip in performance\. \*Clinics in Sports Medicine\*, \*24\*\(2\), e15–e23\.$/); assert.equal(a.from, 's1'); assert.deepEqual([b.type, b.authors, b.year, b.source], ['thesis', ['王小明', '李大同'], '2021', '某大學護理系']); assert.match(formatRef(b, 'apa'), /王小明、李大同（2021）/);
});
