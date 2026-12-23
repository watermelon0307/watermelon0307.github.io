// 音樂檔裡寫的資料、離線分章。純計算，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { tagsOf } from '../../chizu/modules/media/engine/tags.mjs';
import { oldText } from '../../chizu/modules/media/engine/bytes.mjs';
import { autoChapters } from '../../chizu/modules/media/logic.mjs';

const bytes = (...l) => new Uint8Array(l.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : x instanceof Uint8Array ? [...x] : x)));
const be = (n, size = 4) => Array.from({ length: size }, (_, i) => Math.floor(n / 256 ** (size - 1 - i)) & 255), le = (n) => be(n).reverse();
const utf8 = (s) => new TextEncoder().encode(s), utf16 = (s) => bytes([0xff, 0xfe], [...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]));
const frame = (id, ...body) => { const b = bytes(...body); return bytes(id, be(b.length), [0, 0], b); };
const id3 = (...frames) => { const b = bytes(...frames), n = b.length; return new Blob([bytes('ID3', [3, 0, 0], [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127], b), new Uint8Array(400)]); };
const PNG = bytes([0x89], 'PNG', [1, 2, 3]);

test('MP3：曲名、專輯、第幾首、封面、播客章節都讀得到', async () => {
  const chap = (id, ms, title) => frame('CHAP', id, [0], be(ms), be(ms + 1000), be(0xffffffff), be(0xffffffff), frame('TIT2', [3], utf8(title)));
  const t = await tagsOf(id3(frame('TIT2', [1], utf16('夜航星')), frame('TPE1', [3], utf8('不才')), frame('TALB', [0], bytes([0xa4, 0xa4, 0xa4, 0xe5])), frame('TRCK', [0], '3/12'), frame('APIC', [0], 'image/png', [0], [3], '封'.length ? [0] : [], PNG), chap('b', 60000, '第二段'), chap('a', 0, '開場')));
  assert.equal(t.title, '夜航星'); assert.equal(t.artist, '不才'); assert.equal(t.album, '中文'); assert.equal(t.track, 3);
  assert.equal(t.cover.type, 'image/png'); assert.deepEqual(new Uint8Array(await t.cover.arrayBuffer()), PNG); assert.deepEqual(t.chapters, [{ t: 0, title: '開場' }, { t: 60, title: '第二段' }]);
});
test('M4A 和 FLAC 的資料也讀得到，壞掉或沒有標籤的回 null', async () => {
  const box = (type, ...body) => { const b = bytes(...body); return bytes(be(b.length + 8), type, b); }, data = (...v) => box('data', be(1), be(0), ...v);
  const m4a = new Blob([box('ftyp', 'M4A ', be(0)), box('moov', box('udta', box('meta', be(0), box('ilst', box('\xa9nam', data(utf8('晨歌'))), box('\xa9alb', data(utf8('四季'))), box('trkn', data([0, 0, 0, 7, 0, 9, 0, 0]))))))]);
  assert.deepEqual(await tagsOf(m4a), { title: '晨歌', album: '四季', track: 7 });
  const note = (s) => bytes(le(utf8(s).length), utf8(s)), vorbis = bytes(le(0), le(3), note('TITLE=雨聲'), note('ALBUM=四季'), note('tracknumber=02'));
  assert.deepEqual(await tagsOf(new Blob([bytes('fLaC', [0x84], be(vorbis.length, 3), vorbis)])), { title: '雨聲', album: '四季', track: 2 });
  assert.equal(await tagsOf(new Blob([bytes('RIFF', be(20), 'WAVEfmt ')])), null); assert.equal(await tagsOf(new Blob(['ID3', new Uint8Array([3, 0, 0, 0, 0, 9, 9]), 'TIT2壞掉'])), null);
});
test('沒寫編碼的舊文字：Big5、簡體、西文都不變亂碼', () => {
  assert.equal(oldText(bytes([0xa4, 0xa4, 0xa4, 0xe5, 0xa6, 0x72, 0xb9, 0xf5])), '中文字幕'); assert.equal(oldText(bytes([0xce, 0xd2, 0xb5, 0xc4])), '我的');
  assert.equal(oldText(bytes('Bj', [0xf6], 'rk')), 'Björk'); assert.equal(oldText(bytes('Beyonc', [0xe9])), 'Beyoncé'); assert.equal(oldText(utf8('夜航星')), '夜航星');
});
test('離線分章：講的人說「接下來看…」的地方一定切，標題就用他說的', () => {
  const say = ['大家好，今天要講的是光合作用。', '光合作用是植物把光能轉成化學能的過程。', '它發生在葉綠體裡面。', '葉綠體裡有葉綠素。', '所以葉子看起來是綠色的。', '植物靠這個過程製造葡萄糖。', '接下來我們看光反應。', '光反應需要陽光。', '水會被分解，放出氧氣。', '光反應會產生能量。', '這個等一下會用到。', '速度跟光的強度有關。', '再來看暗反應。', '暗反應不需要光。', '它會用掉二氧化碳。', '最後做出葡萄糖。', '這叫做卡爾文循環。', '兩個反應要一起記。', '考試常常會考。', '回家記得複習。'],
    l = autoChapters(say.map((text, i) => ({ t: i * 4, end: i * 4 + 3.8, text })), 100);
  for (const [t, title] of [[24, '光反應'], [48, '暗反應']]) assert.ok(l.some((c) => c.t === t && c.title === title), JSON.stringify(l)); assert.equal(l[0].t, 0);
});
