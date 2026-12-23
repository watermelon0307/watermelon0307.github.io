// 書的解析與閱讀邏輯（不開瀏覽器）：編碼、分章、EPUB、詞組、搜尋
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePack } from '../../chizu/modules/reader/pack.mjs';
import { textAt, searchPack, phrasesOf, phraseMs, sentencesIn, shareOf, whereOf } from '../../chizu/modules/reader/logic.mjs';
import { makeEpub, STORY } from './reader-kit.mjs';

/** 把字寫成舊編碼：先列出每一組位元組是什麼字，再反過來查 */
function encode(text, label) { const map = new Map(), d = new TextDecoder(label); for (let a = 0x81; a < 0xff; a++) for (let b = 0x40; b < 0xff; b++) { const c = d.decode(Uint8Array.of(a, b)); if (c.length === 1 && c !== '\ufffd' && !map.has(c)) map.set(c, [a, b]); } return Uint8Array.from([...text].flatMap((c) => (c.charCodeAt(0) < 128 ? [c.charCodeAt(0)] : map.get(c) || [63]))); }
const pack = (text, name = 'a.txt') => makePack(typeof text === 'string' ? new TextEncoder().encode(text) : text, { format: name.split('.').pop(), name });

test('純文字：自動看出 Big5、GBK、Shift_JIS、UTF-8，並照「第幾章」分章', async () => {
  for (const [label, text, want] of [['big5', STORY, '豆漿店的鐵門'], ['gbk', '第一章 开店\n\n' + '巷口的路灯还亮着，豆浆店的铁门拉起来了。\n'.repeat(12) + '\n第二章 旧报纸\n\n' + '老板把锅子放好，等第一个客人。\n'.repeat(12), '豆浆店的铁门'], ['shift_jis', '第一章\n\n' + '雨が静かに降っている。店の明かりがついた。\n'.repeat(12) + '\n第二章\n\n' + 'おばあさんは豆乳をゆっくり混ぜる。\n'.repeat(12), '静かに降って']]) { const p = await pack(encode(text, label)); assert.ok(p.chapters.length >= 2, label + ' 要分章'); assert.ok(textAt(p, 0).includes(want), label + ' 沒有亂碼'); }
  const u = await pack('\ufeff' + STORY); assert.deepEqual(u.chapters.map((c) => c.title.replace(/\s+/g, '')), ['第一章開店', '第二章舊報紙', '第三章小火']);
});
test('EPUB：書名、作者、目錄、讀音留著，程式和樣式拿掉', async () => { const p = await makePack(makeEpub(), { format: 'epub', name: 'a.epub' }); assert.equal(p.meta.title, '雨の朝'); assert.deepEqual(p.toc.map((t) => t.title), ['一章', '二章']); assert.match(p.chapters[0].html, /<rt>あめ<\/rt>/); assert.doesNotMatch(p.chapters.map((c) => c.html).join(''), /script|onclick|color:red/); });
test('短文章整篇連著讀，標題當目錄，讀到哪一節也分得出來；長的才分章', async () => {
  const p = await pack('# 開場\n\n大家好。\n\n## 問題\n\n哪一段？', 'a.md'); assert.equal(p.chapters.length, 1); assert.deepEqual(p.toc.map((t) => [t.title, t.depth]), [['開場', 0], ['問題', 1]]); assert.match(p.chapters[0].html, /開場/); const t = textAt(p, 0); assert.equal(whereOf(p, 0, 0), '開場'); assert.equal(whereOf(p, 0, t.indexOf('哪一段')), '問題');
  const long = await pack('# 一\n\n' + '很長的一段話。'.repeat(1200) + '\n\n# 二\n\n' + '另外一段。'.repeat(1200), 'b.md'); assert.deepEqual(long.chapters.map((c) => c.title), ['一', '二']);
});
test('沒有章節的長文會切開，不會一次排完；進度照字數算', async () => { const p = await pack('一段沒有標題的文字。'.repeat(20).concat('\n').repeat(400)); assert.ok(p.chapters.length > 3); assert.ok(Math.max(...p.chapters.map((c) => c.len)) < 40000); assert.equal(shareOf(p, 0, 0), 0); assert.ok(Math.abs(shareOf(p, p.chapters.length - 1, p.chapters.at(-1).len) - 1) < 1e-6); });
test('搜尋：找得到每一處和位置', async () => { const p = await pack(STORY), r = searchPack(p, '小火', { max: 50 }), hits = r.hits || r; assert.ok(hits.length >= 3); for (const h of hits) assert.equal(textAt(p, h.c).slice(h.from, h.to), '小火'); });
test('詞組：不會切在標點後面才斷，字多的停久一點；句子接得回原文', () => { const t = '不急，慢慢來，豆漿要用小火。他說：「早安。」', p = phrasesOf(t); assert.equal(p[0].text, '不急，'); assert.ok(p.every((x) => t.slice(x.from, x.to).trim() === x.text && x.text.length <= 12)); assert.ok(phraseMs({ size: 8, pause: 1 }, 200) > phraseMs({ size: 3, pause: 0 }, 200)); assert.equal(sentencesIn(t).map((s) => t.slice(s.from, s.to)).join('').replace(/\s/g, ''), t); });
