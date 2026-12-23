// 讀 EPUB：樣本全部在這裡產生，涵蓋轉檔軟體常見的怪樣子
import test from 'node:test';
import assert from 'node:assert/strict';
import { readEpub, EpubError } from '../../chizu/fmt/epub.mjs';
import { zip } from '../../chizu/fmt/zip.mjs';

const PNG = (w, h) => { const b = new Uint8Array(33); b.set([0x89, 0x50, 0x4E, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]); new DataView(b.buffer).setUint32(16, w); new DataView(b.buffer).setUint32(20, h); return b; };
const JPG = () => new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xFF, 0xC0, 0, 17, 8, 3, 132, 2, 88, 3, 1, 0x22, 0, 0xFF, 0xD9]);
const CONTAINER = (p) => `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${p}" media-type="application/oebps-package+xml"/></rootfiles></container>`;
const page = (body, head = '', attrs = '') => `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title/>${head}</head><body${attrs}>${body}</body></html>`;
const para = (n, tag) => Array.from({ length: n }, (_, i) => `<p>${tag}第${i}段，雨下了一整夜，巷口的燈還亮著。</p>`).join('');

// parts：[{ id, href, type?, body | bytes, props?, linear?, spine:false }]
function book({ dir = 'OEBPS/', parts, meta = '', toc, nav, spine = '', extra = {}, version = '2.0', opf = 'content.opf' }) {
  const type = (p) => p.type || (/\.png$/i.test(p.href) ? 'image/png' : /\.jpe?g$/i.test(p.href) ? 'image/jpeg' : /\.css$/.test(p.href) ? 'text/css' : 'application/xhtml+xml');
  const points = (list) => list.map((t, i) => `<navPoint id="n${i}" playOrder="${i}"><navLabel><text>${t[0]}</text></navLabel><content src="${t[1]}"/>${t[2] ? points(t[2]) : ''}</navPoint>`).join('');
  const files = { mimetype: 'application/epub+zip', 'META-INF/container.xml': CONTAINER(dir + opf) };
  files[dir + opf] = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="${version}" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">${meta}</metadata><manifest>${parts.map((p) => `<item id="${p.id}" href="${encodeURI(p.href)}" media-type="${type(p)}"${p.props ? ` properties="${p.props}"` : ''}/>`).join('')}${toc ? '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>' : ''}</manifest><spine${toc ? ' toc="ncx"' : ''}${spine}>${parts.filter((p) => type(p).includes('html') && p.spine !== false).map((p) => `<itemref idref="${p.id}"${p.linear === false ? ' linear="no"' : ''}/>`).join('')}</spine></package>`;
  if (toc) files[dir + 'toc.ncx'] = `<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>${points(toc)}</navMap></ncx>`;
  for (const p of parts) files[p.zip || dir + p.href] = p.bytes || p.body;
  return zip({ ...files, ...extra });
}
const titles = (r) => r.chapters.map((c) => c.title), tree = (r) => r.toc.map((t) => '  '.repeat(t.depth) + t.title + '→' + t.chapter + (t.anchor && '#' + t.anchor));

test('EPUB 2：中文檔名、上層資料夾的圖、跨章連結、空標籤不會吃掉整頁', () => {
  const r = readEpub(book({
    meta: '<dc:title>雨夜書店</dc:title><dc:creator opf:role="aut">林某</dc:creator><dc:creator opf:role="aut">陳某</dc:creator><dc:contributor opf:role="trl">譯者</dc:contributor><dc:contributor opf:role="bkp">calibre</dc:contributor><dc:language>zh-TW</dc:language><dc:identifier id="uid">urn:isbn:978-957-00-0000-1</dc:identifier><dc:date>2024-03-01T00:00:00+00:00</dc:date><dc:description>&lt;p&gt;第一段&lt;/p&gt;&lt;p&gt;第二段&lt;/p&gt;</dc:description><dc:subject>小說, 書店</dc:subject><meta name="calibre:series" content="雨夜系列"/><meta name="calibre:series_index" content="2"/>',
    toc: [['第一章 傘', 'Text/第一章.xhtml'], ['第二章 燈', 'Text/ch%202.xhtml', [['第一節', 'Text/ch%202.xhtml#s1']]]],
    parts: [{ id: 'a', href: 'Text/第一章.xhtml', body: page(`<h1><a id="top"/>第一章<br/>傘</h1><p><a id="p1"/>第一段 <a href="ch%202.xhtml#s1">看第二章</a>、<a href="#p1">本頁</a>、<a href="https://example.com/">外部</a></p><p><img src="../Images/圖%201.png" alt="燈"/><img src="../Images/none.png" alt="不見的圖"/></p>`) },
      { id: 'b', href: 'Text/ch 2.xhtml', body: page('<h1>第二章</h1><p>甲</p><h2 id="s1">第一節</h2><p>乙</p>') }, { id: 'i', href: 'Images/圖 1.png', bytes: PNG(320, 200) }]
  }));
  assert.equal(r.meta.title, '雨夜書店'); assert.equal(r.meta.author, '林某、陳某'); assert.deepEqual(r.meta.translators, ['譯者']);
  assert.equal(r.meta.isbn, '9789570000001'); assert.equal(r.meta.published, '2024-03-01'); assert.equal(r.meta.description, '第一段\n第二段');
  assert.deepEqual(r.meta.subjects, ['小說', '書店']); assert.equal(r.meta.series, '雨夜系列'); assert.equal(r.meta.seriesIndex, 2); assert.equal(r.meta.language, 'zh-Hant');
  assert.deepEqual(titles(r), ['第一章 傘', '第二章 燈']);
  assert.deepEqual(tree(r), ['第一章 傘→ch1', '第二章 燈→ch2', '  第一節→ch2#u2-s1']);
  assert.deepEqual(r.images.map((i) => [i.path, i.mime, i.w, i.h]), [['OEBPS/Images/圖 1.png', 'image/png', 320, 200]]);
  const html = r.chapters[0].html;
  assert.ok(html.includes('href="chizu:chapter/ch2#u2-s1">看第二章'), html); assert.ok(html.includes('href="#u1-p1"')); assert.ok(html.includes('rel="noopener'));
  assert.ok(html.includes(`src="chizu:blob/${r.images[0].id}"`)); assert.ok(html.includes('不見的圖')); assert.match(r.images[0].id, /^blob_[0-9A-Z]{26}$/);
  assert.equal(r.chapters[0].text, '第一章\n傘\n第一段 看第二章、本頁、外部');
  assert.match(r.warnings[0], /none\.png/);
});

test('EPUB 3：nav 目錄、地標、作者角色、從右往左、直排、書封', () => {
  const r = readEpub(book({
    version: '3.0', dir: '', spine: ' page-progression-direction="rtl"',
    meta: '<dc:title id="t1">副標</dc:title><dc:title id="t2">主標</dc:title><meta refines="#t1" property="title-type">subtitle</meta><meta refines="#t2" property="title-type">main</meta><dc:creator id="c1">作者</dc:creator><meta refines="#c1" property="role" scheme="marc:relators">aut</meta><dc:language>ja</dc:language>',
    parts: [{ id: 'nav', href: 'nav.xhtml', props: 'nav', body: page('<nav epub:type="landmarks"><ol><li><a epub:type="cover" href="c.xhtml">x</a></li></ol></nav><nav epub:type="toc"><h1>目次</h1><ol><li><a href="1.xhtml">一</a></li><li><span>第二部</span><ol><li><a href="2.xhtml"><ruby>二<rt>に</rt></ruby></a></li></ol></li></ol></nav>') },
      { id: 'c', href: 'c.xhtml', body: page('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 600 900"><image width="600" height="900" xlink:href="img/cover.jpg"/></svg>') },
      { id: 'x1', href: '1.xhtml', body: page('<h1>一</h1><p><ruby>漢字<rp>(</rp><rt>かんじ</rt><rp>)</rp></ruby>を読む</p>', '<style>body{-epub-writing-mode:vertical-rl}</style>') }, { id: 'x2', href: '2.xhtml', body: page('<h1>二</h1><p>本文</p><aside epub:type="footnote" id="f">註</aside><p>字<a epub:type="noteref" href="#f">1</a></p>') },
      { id: 'cov', href: 'img/cover.jpg', props: 'cover-image', bytes: JPG() }]
  }));
  assert.equal(r.meta.title, '主標'); assert.equal(r.meta.subtitle, '副標'); assert.equal(r.meta.author, '作者');
  assert.equal(r.meta.direction, 'rtl'); assert.equal(r.meta.writing, 'vertical'); assert.equal(r.meta.language, 'ja');
  assert.deepEqual(titles(r), ['目錄', '封面', '一', '二']);
  assert.deepEqual(tree(r), ['一→ch3', '第二部→ch4', '  二→ch4']);
  assert.equal(r.meta.cover, r.images[0].id); assert.deepEqual([r.images[0].w, r.images[0].h], [600, 900]);
  assert.ok(r.chapters[1].html.includes('chizu:blob/' + r.meta.cover));
  assert.equal(r.chapters[2].text, '一\n漢字を読む', '假名標音不進純文字');
  assert.ok(r.chapters[2].html.includes('<rt>かんじ</rt>'));
  assert.equal(r.chapters[3].text, '二\n本文\n註\n字');
});

test('一章被拆成好幾個檔 → 併回同一章；整本一個檔 → 照目錄切開', () => {
  const split = readEpub(book({
    toc: [['第一章', 'a_split_000.html'], ['第二章', 'b_split_000.html#c2']],
    parts: [{ id: 'a0', href: 'a_split_000.html', body: page('<h2 id="x">第一章</h2>' + para(9, '甲')) }, { id: 'a1', href: 'a_split_001.html', body: page('<p id="x">後半段，<a href="a_split_000.html">回到章首</a></p>') },
      { id: 'b0', href: 'b_split_000.html', body: page('<p>還是第一章的結尾。</p>' + para(20, '乙') + '<h2 id="c2">第二章</h2>' + para(20, '丙')) }, { id: 'n', href: 'n.html', body: page('<h2>沒寫進目錄的附錄</h2><p>內容</p>') }]
  }));
  assert.deepEqual(titles(split), ['第一章', '第二章', '沒寫進目錄的附錄']);
  assert.ok(split.chapters[0].text.endsWith('乙第19段，雨下了一整夜，巷口的燈還亮著。'));
  assert.ok(split.chapters[1].text.startsWith('第二章\n丙第0段'));
  assert.ok(split.chapters[0].html.includes('id="u1-x"') && split.chapters[0].html.includes('id="u2-x"'), '不同檔案的同名錨點不會撞');
  assert.ok(split.chapters[0].html.includes('href="chizu:chapter/ch1"'));

  const one = readEpub(book({
    toc: [['雨夜書店', 'all.html', [['第一章', 'all.html#c1'], ['第二章', 'all.html#c2'], ['第三章', 'all.html#c3']]]],
    parts: [{ id: 'a', href: 'all.html', body: page('<div><h1>雨夜書店</h1><p>獻給雨天。</p><div class="s"><h2><a id="c1"></a>第一章</h2>' + para(200, '甲') + '</div><div class="s"><h2 id="c2">第二章</h2>' + para(200, '乙') + '<p>見<a href="#c1">第一章</a></p></div><p id="c3">第三章</p>' + para(200, '丙') + '</div>') }]
  }));
  assert.deepEqual(titles(one), ['雨夜書店', '第一章', '第二章', '第三章']);
  assert.deepEqual(tree(one), ['雨夜書店→ch1', '  第一章→ch2', '  第二章→ch3', '  第三章→ch4']);
  assert.equal(one.chapters[0].text, '雨夜書店\n獻給雨天。');
  assert.ok(one.chapters[1].text.startsWith('第一章\n甲第0段') && one.chapters[1].text.endsWith('甲第199段，雨下了一整夜，巷口的燈還亮著。'));
  assert.ok(one.chapters[2].html.includes('href="chizu:chapter/ch2#u1-c1"'));
  assert.ok(!/<h2><\/h2>/.test(one.chapters.map((c) => c.html).join('')), '不留空標題');
});

test('樣式表的 class 粗體、置中會留下，顏色字級不留', () => {
  const r = readEpub(book({ toc: [['一', 'a.html'], ['二', 'b.html']], parts: [{ id: 'css', href: 'css/s.css', body: '/* x */ .b1, .none .b1 {font-weight: bold; font-size: 2em} p.mid{text-align:center;color:#111} .it {font-style:italic} .n{font-weight:normal}' }, { id: 'a', href: 'a.html', body: page('<p class="mid">置中<span class="b1">粗</span><i class="n">x</i><span class="it" style="color:red">斜</span></p>', '<link rel="stylesheet" type="text/css" href="css/s.css"/>') }, { id: 'b', href: 'b.html', body: page('<p>二</p>') }] }));
  assert.equal(r.chapters[0].html, '<p style="text-align:center">置中<span style="font-weight:bold">粗</span><i>x</i><span style="font-style:italic">斜</span></p>');
});

test('漫畫：整頁圖片併成一段一段，不會一頁一章，也不會全塞進封面', () => {
  const n = 60, pages = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, href: `p${i}.xhtml`, body: page(`<div><img src="i/${i}.png"/></div>`) })), imgs = Array.from({ length: n }, (_, i) => ({ id: 'i' + i, href: `i/${i}.png`, bytes: PNG(800, 1200) }));
  const r = readEpub(book({ meta: '<meta property="rendition:layout">pre-paginated</meta><meta name="cover" content="i0"/>', toc: [['表紙', 'p0.xhtml'], ['奥付', 'p59.xhtml']], parts: [...pages, ...imgs] }));
  assert.equal(r.meta.layout, 'fixed'); assert.equal(r.images.length, n); assert.equal(r.meta.cover, r.images[0].id);
  assert.deepEqual(titles(r), ['表紙', '第 2–25 頁', '第 26–49 頁', '第 50–59 頁', '奥付']);
  const long = readEpub(book({ toc: [['第一話', 'p0.xhtml'], ['第二話', 'p30.xhtml']], parts: [...pages, ...imgs] }));
  assert.deepEqual(titles(long), ['第一話', '第二話']);
  assert.equal(long.chapters[0].html.match(/<img/g).length, 30);
});

test('沒有目錄、沒有書脊、大小寫對不上、編碼不是 UTF-8 也讀得出來', () => {
  const none = readEpub(zip({ 'META-INF/container.xml': CONTAINER('OPS/x.opf'), 'OPS/x.opf': '<package><metadata/><manifest><item id="a" href="A.XHTML" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/></manifest><spine/></package>', 'OPS/a.xhtml': page('<h2>前面</h2><p>一</p>'), 'OPS/b.xhtml': page('<p>沒有標題的一段文字，長度超過二十四個字的時候要截短才行。</p>') }));
  assert.deepEqual(titles(none), ['前面', '沒有標題的一段文字，長度超過二十四個字的時候要截…']);
  assert.deepEqual(tree(none), ['前面→ch1', '沒有標題的一段文字，長度超過二十四個字的時候要截…→ch2']);
  const bare = readEpub(zip({ 'b/10.html': '<h1>十</h1>', 'b/2.html': '<h1>二</h1>', 'b/book.opf': '<package></package>' }));
  assert.deepEqual(titles(bare), ['二', '十']);
  const gbk = Buffer.concat([Buffer.from('<?xml version="1.0" encoding="gb2312"?><html><body><p>'), Buffer.from('b5dad2bbd5c220c9a1a3accfc2d3eac1cba3accfefbfdab5c4b5c6bbb9c1c1d7c5a1a3', 'hex'), Buffer.from('</p></body></html>')]);
  assert.equal(readEpub(book({ parts: [{ id: 'a', href: 'a.html', bytes: new Uint8Array(gbk) }] })).chapters[0].text, '第一章 伞，下雨了，巷口的灯还亮着。');
});

test('讀不了的檔案：講清楚原因', () => {
  const say = (bytes, re) => assert.throws(() => readEpub(bytes), (e) => e instanceof EpubError && re.test(e.message) || assert.fail(e.message));
  const text = (s) => new TextEncoder().encode(s);
  say(text('%PDF-1.7 ' + ' '.repeat(100)), /PDF/);
  say(text('x'.repeat(60) + 'BOOKMOBI' + 'x'.repeat(50)), /Kindle/);
  say(text('隨便一個文字檔'.repeat(20)), /不是 EPUB/);
  say(zip({ 'a.txt': 'x' }), /目錄/);
  const full = book({ parts: [{ id: 'a', href: 'a.html', body: page('<p>x</p>') }] });
  say(full.subarray(0, full.length - 60), /不完整|下載/);
  const enc = (algo, uri) => ({ 'META-INF/encryption.xml': `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="${algo}"/><enc:CipherData><enc:CipherReference URI="${uri}"/></enc:CipherData></enc:EncryptedData></encryption>` });
  const parts = [{ id: 'a', href: 'a.html', body: page('<p>正文</p>') }];
  say(book({ parts, extra: enc('http://www.w3.org/2001/04/xmlenc#aes128-cbc', 'OEBPS/a.html') }), /防拷/);
  assert.equal(readEpub(book({ parts, extra: enc('http://www.idpf.org/2008/embedding', 'OEBPS/f.otf') })).chapters[0].text, '正文', '只有字型混淆不算防拷');
});

test('書裡的程式與追蹤圖不會進來', () => {
  const r = readEpub(book({ parts: [{ id: 'a', href: 'a.html', body: page('<p onclick="x()">字</p><script>alert(1)</script><a href="javascript:alert(1)">點</a><img src="https://track.example/p.gif" alt="外圖"/><iframe src="x.html"></iframe><img src="x.svg" onerror="x()"/>') }, { id: 'x', href: 'x.svg', type: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="20"><script>alert(1)</script></svg>' }] }));
  const h = r.chapters[0].html;
  assert.ok(!/script|onclick|onerror|javascript|iframe|track\.example/.test(h), h);
  assert.ok(h.includes('外圖'));
  assert.deepEqual([r.images[0].mime, r.images[0].w, r.images[0].h], ['image/svg+xml', 10, 20]);
});

test('大書：三百章、一百五十萬字在三秒內', () => {
  const parts = Array.from({ length: 300 }, (_, i) => ({ id: 'c' + i, href: `c${i}.xhtml`, body: page(`<h1>第${i + 1}章</h1>` + para(200, '甲')) })), bytes = book({ toc: parts.map((p, i) => [`第${i + 1}章`, p.href]), parts }), t = performance.now(), r = readEpub(bytes), ms = performance.now() - t;
  assert.equal(r.chapters.length, 300);
  assert.ok(ms < 3000, `花了 ${Math.round(ms)}ms`);
});
