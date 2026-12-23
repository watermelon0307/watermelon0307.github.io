// 新版 Anki 的牌組檔：cards-new.apkg 是用 Anki 官方程式庫匯出的真檔（做法在 cards-apkg-new.py）；壞掉、太大、缺圖片的在這裡拼出來
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAnki, htmlToMd } from '../../chizu/modules/cards/anki.mjs';
import { unzstd } from '../../chizu/modules/cards/anki-file.mjs';
import { rulesOf } from '../../chizu/modules/cards/anki-css.mjs';
import { unzip, zip } from '../../chizu/fmt/zip.mjs';
const bytes = new Uint8Array(readFileSync(new URL('./cards-new.apkg', import.meta.url))), opt = { now: '2026-12-23T09:00:00+08:00', off: 480 }, got = await readAnki(bytes, opt), parts = unzip(bytes);
const find = (re) => got.cards.filter((c) => re.test(c.front + (c.text || ''))), says = (b, re, more) => assert.rejects(readAnki(b, { ...opt, ...more }), (e) => e.name === 'AnkiError' && re.test(e.message), String(re));

test('讀到的是真正的牌組，不是那張「請更新 Anki」：階層、預設牌組、篩選牌組裡的卡回到原本那副', () => {
  assert.deepEqual(got.decks.map((d) => [d.path.join('/'), d.n]).sort(), [['匯入的卡片', 2], ['地理', 154], ['日文/N5', 1], ['日文/文法/助詞', 2], ['生物', 2]].sort()); assert.equal(got.cards.length, 161); assert.equal(find(/自訂學習/)[0].deck, '日文::文法::助詞');
});
test('範本、填空、雙向、圖片遮罩、標籤', () => {
  const [a] = find(/法國/); assert.deepEqual([a.front, a.back, a.tags], ['法國的**首都**？', '巴黎 Paris', ['國家', '首都/歐洲']]); const both = got.cards.filter((c) => c.type === 'both'); assert.deepEqual(both.map((c) => c.front), ['apple', '蘋果']); assert.equal(both[0].group, both[1].group);
  const cl = find(/玉山/); assert.deepEqual(cl.map((c) => c.back), ['玉山', '3952']); assert.match(cl[0].extra, /!\[\]\(<玉山 1\.png>\)/); const m = got.cards.filter((c) => c.type === 'mask'); assert.deepEqual([m.length, m[0].image, m[0].masks.length], [2, 'cell.png', 2]);
});
test('範本的 CSS：顏色對到最近的一色，粗斜體與底線留著，藏起來的不出現；夜間與手機才算的規則不管', () => {
  const [die] = find(/Katze/), [der] = find(/Hund/); assert.equal(die.front, '[die Katze]{c=strawberry}\n[sound:taberu.mp3]'); assert.equal(die.back, '__*貓*__'); assert.equal(der.front, '[der Hund]{c=sea}'); assert.equal(der.back, '__*狗*__\n[複數 Hunde]{u}'); assert.ok(!got.cards.some((c) => /作者的話/.test(c.back)));
  const md = (h, css = '') => htmlToMd(h, rulesOf(css)); assert.equal(md('<span style="color: rgb(255, 0, 0)">紅</span><font color="#0000ff">藍<br>天</font>'), '[紅]{c=strawberry}[藍]{c=sea}\n[天]{c=sea}'); assert.equal(md('<b>一<br>二 </b>三'), '**一**\n**二** 三'); assert.equal(md('{{c1::<i class="x">甲</i>}}乙', '.x{background:yellow}'), '{{c1::*[甲]{bg=cheese}*}}乙'); assert.equal(md('<p class="a">字</p>', '.b .a, .a:hover, .cloze { color: red }'), '字');
});
test('排程：到期日、FSRS 的記憶狀態、暫停、學到一半、紀錄都接著走', () => {
  const [a] = find(/法國/); assert.deepEqual([a.due.slice(0, 10), a.srs.state, a.srs.stability, a.srs.lapses], ['2026-12-28', 'review', 10, 1]); assert.deepEqual(a.log.map((l) => [l[1], l[3]]), [[3, 0], [3, 2], [1, 2], [3, 3]], '手動改日期的不算一次複習');
  const [ja] = find(/Katze/); assert.deepEqual([ja.srs.stability, ja.srs.difficulty, ja.srs.lastReview.slice(0, 10), ja.due.slice(0, 10)], [31.5, 4.25, '2026-12-13', '2027-01-07']); assert.equal(got.cards.find((c) => c.front === '蘋果').srs.suspended, true); assert.equal(find(/玉山/)[1].srs.state, 'learning'); assert.equal(find(/自訂學習/)[0].due.slice(0, 10), '2026-12-24');
});
test('圖片與聲音：要用時才一個一個解開；檔案裡沒有的先說', async () => {
  assert.deepEqual(got.media.need.sort(), ['cell.png', 'taberu.mp3', '玉山 1.png']); assert.deepEqual(got.media.missing, ['lost.png']); assert.match(got.warnings.join(), /1 個圖片或聲音不在檔案裡/); const m = await got.media.get(got.media.need); assert.deepEqual([m['玉山 1.png'].length, m['玉山 1.png'][1], m['taberu.mp3'].length], [71, 0x50, 3003]);
  const { 0: _, ...less } = parts, cut = await readAnki(zip(less), opt); assert.equal(cut.media.missing.length, 2); const bad = { ...parts, 0: parts[0].slice(0, 30) }, broken = await readAnki(zip(bad), opt); assert.equal(Object.keys(await broken.media.get(broken.media.need)).length, 2, '壞掉的那個跳過，其他照樣拿得到');
  const none = await readAnki(zip({ ...parts, media: new Uint8Array(20) }), opt); assert.equal(none.cards.length, 161, '清單壞了，卡片還是進得來'); assert.equal(none.media.need.length, 0);
});
test('壞掉的檔：說得出原因和下一步', async () => {
  const flip = bytes.slice(); flip[5000] ^= 255; await says(flip, /壞了[\s\S]*重新/); await says(bytes.slice(0, 40000), /下載到一半/); const main = parts['collection.anki21b']; await says(zip({ ...parts, 'collection.anki21b': main.slice(0, 9000) }), /壞了/); const odd = main.slice(); odd.fill(7, 3000, 3400); await says(zip({ ...parts, 'collection.anki21b': odd }), /壞了|讀不出來/); await says(zip({ ...parts, 'collection.anki21b': new Uint8Array(50) }), /壞了/);
  await says(zip({ ...parts, meta: new Uint8Array([8, 4]) }), /更新版的 Anki[\s\S]*支援舊版 Anki/);
});
test('太大的檔：不用整個解開就停下來，說明上限和怎麼辦', async () => {
  await says(bytes, /超過 0 MB|放不下/, { limits: { db: 1e5, media: 1e6 } }); assert.equal((await readAnki(bytes, { ...opt, limits: { db: 3e6, media: 10 } })).cards.length, 161);
  // 40 KB 的檔，解開有 1.3 GB
  const block = [2 + ((131072 << 3) & 255), (131072 >> 5) & 255, 131072 >> 13, 0], bomb = new Uint8Array(6 + 40000); bomb.set([0x28, 0xb5, 0x2f, 0xfd, 0, 0x58]); for (let i = 6; i < bomb.length; i += 4) bomb.set(block, i);
  const t = performance.now(); await assert.rejects(unzstd(bomb, 20e6), /超過 20 MB[\s\S]*一次匯出一個牌組/); assert.ok(performance.now() - t < 1500); const greedy = bomb.slice(0, 50); greedy[5] = 0xf8; await assert.rejects(unzstd(greedy, 20e6), /放不下/, '檔頭要很大的工作區也不給');
});
