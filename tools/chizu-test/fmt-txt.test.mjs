// TXT 小說自動分章：各種排版、編碼、沒有章名的檔案
import test from 'node:test';
import assert from 'node:assert/strict';
import { txtToChapters, chapterTitle } from '../../chizu/fmt/txt.mjs';

const line = (n, i = 0) => '雨下了一整夜，巷口的燈還亮著，他把傘收起來，站在門口聽水落在鐵皮屋簷上的聲音。'.repeat(n) + `（${i}）`;
const body = (paras, n = 3, tag = 0) => Array.from({ length: paras }, (_, i) => '　　' + line(n, `${tag}-${i}`)).join('\n');
const titles = (r) => r.chapters.map((c) => c.title), tree = (r) => r.toc.map((t) => '  '.repeat(t.depth) + t.title + '→' + t.chapter);

test('哪些行是章名、哪些是內文', () => {
  const yes = ['第一章 開始', '第一章開始', '第一回 靈根育孕源流出　心性修持大道生', '第１２章　再見', '第一百二十章 你是誰？', '【第三章】夜', '第三話 出發', '正文 第一章 風', '第3節 小結', '第十二集', '卷一', '卷一 起風', '上卷', '序', '序章：雨', '楔子', '番外', '番外一 冬', '後記', '尾聲', '第一部 少年', 'Chapter 1', 'CHAPTER I.', 'Chapter One: The Boy', 'Chapter Twenty-One', 'Part Two', 'Act III', 'Prologue', 'Epilogue: After'];
  const no = ['第一章就說過了。', '第一回見到他，我就知道', '第二天，他走了', '第一部分是準備材料', '第三節課開始了', '第二回合他輸了', '第一次', '後記得要帶傘', '序曲響起時，大家都站了起來。', 'Part of the plan', 'Book one of the series is good.', 'Chapter 3 explains how the engine works in detail, and why.', '第一章，他把書闔上，看著窗外，想了很久很久，還是沒有想出來到底是哪裡出了問題', '一般的一行字', ''];
  for (const s of yes) assert.ok(chapterTitle(s), '應該是章名：' + s);
  for (const s of no) assert.equal(chapterTitle(s), null, '不該是章名：' + s);
});

test('一般小說：書名、作者、卷、章、重複的章名、開頭的目錄', () => {
  const src = `《雨夜書店》\n作者：林某\n\n目錄\n第一卷 起\n第一章 傘\n第二章 燈\n第二卷 落\n第三章 門\n\n第一卷 起\n\n第一章 傘\n第一章 傘\n${body(6, 3, 1)}\n\n第二章 燈\n${body(5, 3, 2)}\n＊＊＊\n${body(2, 3, 3)}\n\n第二卷 落\n第三章 門\n${body(5, 3, 4)}\n\n後記\n謝謝看到這裡。`;
  const r = txtToChapters(src);
  assert.deepEqual(r.meta, { title: '雨夜書店', author: '林某' });
  assert.equal(r.how, 'titles');
  assert.deepEqual(titles(r), ['開頭', '第一章 傘', '第二章 燈', '第三章 門', '後記']);
  assert.deepEqual(tree(r), ['開頭→ch1', '第一卷 起→ch2', '  第一章 傘→ch2', '  第二章 燈→ch3', '第二卷 落→ch4', '  第三章 門→ch4', '後記→ch5']);
  assert.match(r.chapters[1].html, /^<h2>第一章 傘<\/h2><p>雨下了/);
  assert.equal(r.chapters[1].text.match(/第一章/g), null);
  assert.match(r.chapters[2].html, /<\/p><hr><p>/);
  assert.equal(r.chapters[4].text, '謝謝看到這裡。');
});

test('英文書：固定寬度折行會接回來，CHAPTER 下一行才是名字', () => {
  const words = 'It was a bright cold day in the town and the clocks were striking thirteen when the old postman came up the hill with a letter that nobody had expected to receive'.split(' ');
  const wrap = (s, w) => { const out = ['']; for (const x of s.split(' ')) { if ((out.at(-1) + ' ' + x).length > w) out.push(x); else out[out.length - 1] = (out.at(-1) + ' ' + x).trim(); } return out.join('\n'); };
  const para = (k) => wrap(Array.from({ length: 6 }, (_, i) => words.slice((i + k) % 7).join(' ')).join('. ') + '.', 70);
  const src = `Title: The Letter\nAuthor: A. Writer\n\nCHAPTER I.\nDown the Hill\n\n${para(1)}\n\n${para(2)}\n\nCHAPTER II.\nThe Door\n\n${para(3)}\n\n${para(4)}\n`;
  const r = txtToChapters(src);
  assert.deepEqual(r.meta, { title: 'The Letter', author: 'A. Writer' });
  assert.deepEqual(titles(r), ['開頭', 'CHAPTER I Down the Hill', 'CHAPTER II The Door']);
  assert.equal(r.chapters[1].text.split('\n').length, 2, '兩段就是兩段，不是二十行');
  assert.ok(!/[a-z][A-Z]/.test(r.chapters[1].text), '接起來時單字之間要有空格');
});

test('中文硬折行：接回來不多空格', () => {
  const text = line(4, 1), rows = text.match(/.{1,35}/g).join('\n'), src = `第一章 傘\n\n${Array.from({ length: 8 }, () => rows).join('\n\n')}\n\n第二章 燈\n\n${Array.from({ length: 8 }, () => rows).join('\n\n')}`;
  const r = txtToChapters(src);
  assert.deepEqual(titles(r), ['第一章 傘', '第二章 燈']);
  assert.equal(r.chapters[0].text.split('\n')[0], text);
});

test('只有編號的章、條列不會被當成章', () => {
  const src = Array.from({ length: 6 }, (_, i) => `${String(i + 1).padStart(3, '0')}\n${body(6, 3, i)}`).join('\n\n');
  const r = txtToChapters(src);
  assert.equal(r.how, 'numbers');
  assert.deepEqual(titles(r), ['001', '002', '003', '004', '005', '006']);
  const zh = txtToChapters(['一', '二', '三', '四'].map((n, i) => `${n}、${'春夏秋冬'[i]}天\n${body(6, 3, i)}`).join('\n'));
  assert.deepEqual(titles(zh), ['一、春天', '二、夏天', '三、秋天', '四、冬天']);
  const list = txtToChapters('準備材料：\n1. 麵粉\n2. 糖\n3. 蛋\n4. 牛奶\n' + body(5));
  assert.equal(list.how, 'length');
  assert.deepEqual(titles(list), ['全文']);
});

test('沒有章名：按長度切在段落之間，一個字都不少', () => {
  const src = Array.from({ length: 200 }, (_, i) => line(2, i)).join('\n'), r = txtToChapters(src);
  assert.equal(r.how, 'length');
  assert.ok(r.chapters.length >= 2 && r.chapters.length <= 5, String(r.chapters.length));
  assert.equal(r.chapters.map((c) => c.text).join('\n'), src);
  assert.equal(r.chapters[1].title, '第 2 部分');
  const one = '這是一段完全沒有換行的長文章，它一直寫下去。'.repeat(1500), long = txtToChapters(one);
  assert.ok(long.chapters.length > 3);
  assert.equal(long.chapters.map((c) => c.text).join('').replace(/\n/g, ''), one);
  assert.ok(long.chapters.every((c) => /。$/.test(c.text)), '切在句子結尾');
});

test('編碼：UTF-8、UTF-16、Big5、GBK 都讀得對', () => {
  // 位元組由 Python 的 cp950、gb18030、cp932 編碼器產生
  const old = { big5: ['b2c4a440b3b920b3ca0aa140a140a455ab42a446a141abd1a466aababf4fc1d9ab47b5dba1430a0ab2c4a447b3b920bf4f0aa140a140a4d1ab47a446a1430a', '第一章 傘', '下雨了，巷口的燈還亮著。'], gbk: ['b5dad2bbd5c220c9a10aa1a1a1a1cfc2d3eac1cba3accfefbfdab5c4b5c6bbb9c1c1d7c5a1a30a0ab5dab6fed5c220b5c60aa1a1a1a1ccecc1c1c1cba1a30a', '第一章 伞', '下雨了，巷口的灯还亮着。'], sjis: ['91e688ea8fcd208e500a81408140894a82aa8d7e82c182c482a282bd81420a0a91e693f18fcd2093940a8140814096e982aa96be82af82bd81420a', '第一章 傘', '雨が降っていた。'] };
  for (const [hex, title, text] of Object.values(old)) { const r = txtToChapters(new Uint8Array(Buffer.from(hex, 'hex'))); assert.equal(r.chapters[0].title, title); assert.equal(r.chapters[0].text, text); }
  const src = '第一章 傘\n　　下雨了。\n\n第二章 燈\n　　天亮了。';
  for (const bytes of [Buffer.from(src), Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(src)]), Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(src, 'utf16le')]), Buffer.from(src, 'utf16le')]) assert.deepEqual(titles(txtToChapters(new Uint8Array(bytes))), ['第一章 傘', '第二章 燈']);
  const cut = Buffer.from(src + '最後一個字被切斷'.repeat(40)).subarray(0, -1);
  assert.match(txtToChapters(new Uint8Array(cut)).chapters[1].text, /天亮了。/, '尾巴壞一個位元組不會整份變亂碼');
});

test('檔名當書名、空檔案、跳脫、沒有腳本', () => {
  assert.deepEqual(txtToChapters('內容', { name: '下載/《山海》作者：某人.txt' }).meta, { title: '山海', author: '某人' });
  assert.deepEqual(txtToChapters('內容', { name: '讀書筆記.txt' }).meta, { title: '讀書筆記', author: '' });
  assert.deepEqual(txtToChapters('').chapters, []);
  assert.equal(txtToChapters('<script>alert(1)</script> & <b>粗</b>').chapters[0].html, '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &lt;b&gt;粗&lt;/b&gt;</p>');
});

test('大檔：三百萬字在兩秒內', () => {
  const one = body(20, 4), src = Array.from({ length: 900 }, (_, i) => `第${i + 1}章 標題${i}\n${one}`).join('\n\n'), t = performance.now(), r = txtToChapters(src), ms = performance.now() - t;
  assert.equal(r.chapters.length, 900);
  assert.ok(ms < 2000, `${src.length} 字花了 ${Math.round(ms)}ms`);
});
