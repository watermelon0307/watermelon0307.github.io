// 字幕檔的讀寫、檢查與改時間：純文字處理，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../chizu/modules/subtitles/formats.mjs';
import * as C from '../../chizu/modules/subtitles/check.mjs';

const SRT = '\ufeff1\r\n00:00:01,000 --> 00:00:03,500\r\n<i>你好，世界</i>\r\nHello, world\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\n再見\r\nGoodbye\r\n';

test('SRT：讀得回時間與文字，雙語兩行會分成原文與譯文，寫出去再讀一樣', () => {
  const a = F.parseSubs(SRT); assert.equal(a.format, 'srt'); assert.ok(a.bilingual); assert.deepEqual(a.items[0], { t: 1, end: 3.5, text: '你好，世界', tr: 'Hello, world' });
  const b = F.parseSubs(F.toSRT(a.items)); assert.deepEqual(b.items, a.items); assert.equal(F.toSRT(a.items, { show: 'tr' }).includes('你好'), false); assert.ok(F.toSRT(a.items, { first: 'tr' }).indexOf('Hello') < F.toSRT(a.items, { first: 'tr' }).indexOf('你好'));
});
test('SRT：條目之間沒有空行、編號黏在一起也讀得對', () => {
  const a = F.parseSubs('1\n00:00:01,000 --> 00:00:02,000\n第一句\n2\n00:00:02,500 --> 00:00:03,000\n第二句\n101 大樓'); assert.deepEqual(a.items.map((x) => x.text), ['第一句', '第二句\n101 大樓']);
});
test('VTT、ASS、LRC、SBV、TTML、影片網站複製的逐字稿都讀得懂', () => {
  const v = F.parseSubs('WEBVTT\n\nNOTE 這是註解\n不是字幕\n\nintro\n00:01.000 --> 00:02.500 align:start\n<v 小美>你好 <c.red>世界</c>\n\n00:00:03.000 --> 00:00:04.000\n&lt;b&gt;'); assert.deepEqual(v.items, [{ t: 1, end: 2.5, text: '你好 世界', who: '小美' }, { t: 3, end: 4, text: '<b>' }]);
  const s = F.parseSubs('[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.50,0:00:03.00,Default,,0,0,0,,{\\an8}上面，有逗號\\N第二行\nDialogue: 0,0:00:01.50,0:00:03.00,D,,0,0,0,,{\\p1}m 0 0 l 1 1'); assert.deepEqual(s.items, [{ t: 1.5, end: 3, text: '上面，有逗號\n第二行' }]);
  const l = F.parseSubs('[ti:歌]\n[00:01.50][00:10.00]副歌\n[00:05.00]第二句', { name: 'a.lrc' }); assert.deepEqual(l.items.map((x) => [x.t, x.end, x.text]), [[1.5, 5, '副歌'], [5, 10, '第二句'], [10, 14, '副歌']]);
  assert.deepEqual(F.parseSubs('0:00:01.000,0:00:02.000\n第一句\n\n0:00:03.000,0:00:04.000\n第二句\n').items.map((x) => [x.t, x.text]), [[1, '第一句'], [3, '第二句']]); assert.deepEqual(F.parseSubs('<tt><body><p begin="00:00:01.000" end="2.5s">一<br/>二</p></body></tt>').items, [{ t: 1, end: 2.5, text: '一\n二' }]);
  const y = F.parseSubs('0:05\n大家好\n0:12\n今天講光合作用\n1:02:03\n結束'); assert.ok(y.timed); assert.deepEqual(y.items.map((x) => [x.t, x.text]), [[5, '大家好'], [12, '今天講光合作用'], [3723, '結束']]);
  const p = F.parseSubs('只是一篇文章\n沒有時間'); assert.equal(p.timed, false); const q = F.spread(p.items, 10); assert.equal(q[0].t, 0); assert.equal(q[1].end, 10);
});
test('Big5 編碼的字幕不會變亂碼', async () => { const big5 = new Uint8Array([0xa4, 0xa4, 0xa4, 0xe5, 0xa6, 0x72, 0xb9, 0xf5]); assert.equal(await F.readSubFile(new Blob([big5])), '中文字幕'); assert.equal(await F.readSubFile(new Blob(['中文字幕'])), '中文字幕'); });
test('ASS：樣式、雙語順序與特殊字元', () => {
  const a = F.toASS([{ t: 1, end: 2.5, text: '原文{x}', tr: 'Trans' }], { style: { color: '#FFCC00', place: 'top', first: 'tr' } }); assert.match(a, /Style: 原文,Noto Sans TC,58,&H0000CCFF/); assert.match(a, /,8,96,96,54,1/); assert.match(a, /Dialogue: 0,0:00:01\.00,0:00:02\.50,原文,,0,0,0,,\{\\r譯文\}Trans\\N\{\\r原文\}原文x/); assert.equal(F.parseSubs(a).items[0].text, 'Trans\n原文x');
});
test('檢查：重疊、太短、太快、太寬都說得出來，自動修正後不再重疊', () => {
  const l = [{ id: 'a', t: 0, end: 2, text: '這一句話真的非常非常長長到一行放不下要換行才行' }, { id: 'b', t: 1.5, end: 1.8, text: '太快' }, { id: 'c', t: 4, end: 5, text: 'ok' }], kinds = C.checkAll(l).map((x) => x.map((y) => y.kind)); assert.ok(kinds[0].includes('overlap') && kinds[0].includes('wide') && kinds[0].includes('fast')); assert.deepEqual(kinds[1], ['short']); assert.deepEqual(kinds[2], []);
  const f = C.fixAll(l); assert.ok(f.fixed >= 3, String(f.fixed)); for (let i = 1; i < f.items.length; i++) assert.ok(f.items[i].t >= f.items[i - 1].end - 0.001); assert.ok(f.items[1].end - f.items[1].t >= C.MIN - 0.001); assert.equal(f.items[0].text.replace(/\n/g, ''), l[0].text, '不會改字'); assert.equal(f.items[0].text.split('\n').length, 2);
});
test('平移、倍率、兩點對齊、分割、合併', () => {
  const l = [{ id: 'a', t: 1, end: 2, text: '前半句，後半句', tr: 'first half, second half' }, { id: 'b', t: 3, end: 4, text: '下一句' }]; assert.deepEqual(C.shift(l, -1.5).map((x) => x.t), [0, 1.5]); assert.deepEqual(C.shift(l, 1, { from: 2 }).map((x) => x.t), [1, 4]); assert.equal(C.scale(l, 25 / 24)[1].t, 3.125); assert.deepEqual(C.fitTwo(l, [0, 2], [1, 6]).map((x) => x.t), [2, 6]);
  const s = C.split(l, 0); assert.deepEqual(s.slice(0, 2).map((x) => x.text), ['前半句，', '後半句']); assert.equal(s[0].end, s[1].t); assert.notEqual(s[0].id, s[1].id); assert.match(s[1].tr, /second half/); const m = C.merge(s, 0); assert.equal(m.length, 2); assert.equal(m[0].text, '前半句，後半句'); assert.equal(m[0].end, 2);
});
test('逐字稿切成字幕：每條不會太長，時間接得起來', () => {
  const c = C.cuesFrom([{ t: 0, end: 12, text: '光合作用是植物把光能轉成化學能的過程，它發生在葉綠體裡面。過程分成光反應和暗反應兩個階段，光反應需要陽光，暗反應不一定需要。' }, { t: 12, end: 15, text: 'Plants use light energy to make sugar from water and carbon dioxide, and they release oxygen.' }]); assert.ok(c.length >= 4); assert.equal(c[0].t, 0); for (let i = 1; i < c.length; i++) assert.ok(c[i].t >= c[i - 1].end - 0.002, `${i}`); for (const x of c) assert.ok(C.measure(x).lines <= 2 && C.measure(x).line <= C.LIMITS[C.kindOf(x.text)].line + 4, JSON.stringify(x)); assert.ok(c.map((x) => x.text.replace(/\s/g, '')).join('').includes('光反應需要陽光，暗反應不一定需要。'));
});
