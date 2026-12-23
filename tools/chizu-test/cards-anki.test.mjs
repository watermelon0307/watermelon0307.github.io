// 讀 Anki 檔：用 Python 的 sqlite3 做的小檔案（cards-apkg.py），對照每一種卡片、排程、媒體
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAnki, htmlToMd, fromSm2 } from '../../chizu/modules/cards/anki.mjs';
import { openSqlite, columnsOf } from '../../chizu/modules/cards/sqlite.mjs';
import { unzip, zip } from '../../chizu/fmt/zip.mjs';
const bytes = new Uint8Array(readFileSync(new URL('./cards-small.apkg', import.meta.url))), NOW = '2026-12-23T09:00:00+08:00', got = await readAnki(bytes, { now: NOW, off: 480 });
const find = (re) => got.cards.filter((c) => re.test(c.front + c.text));

test('SQLite：多頁的表、接到別頁的長內容、整數主鍵', () => {
  const db = openSqlite(unzip(bytes)['collection.anki2']), notes = [...db.rows('notes')]; assert.equal(notes.length, 308); assert.equal(notes[0].id, 501); assert.equal(notes.find((n) => n.id === 508).flds.length > 6000, true); assert.equal(new Set(notes.map((n) => n.id)).size, 308); assert.throws(() => [...db.rows('沒有')], /沒有/);
  assert.deepEqual(columnsOf('CREATE TABLE t (`a` text not null, [b c] integer, n decimal(5,2), primary key (`a`, n)) without rowid'), { cols: ['a', 'b c', 'n'], rowid: null, stored: ['a', 'n', 'b c'] });
});
test('牌組：巢狀、預設牌組換個名字、篩選牌組裡的卡回到原本那副', () => {
  assert.deepEqual(got.decks.map((d) => [d.path.join('/'), d.n]).sort(), [['日文/N5', 2], ['日文/文法', 1], ['生物', 306], ['匯入的卡片', 2]].sort()); assert.equal(got.cards.length, 311);
});
test('內容：粗體、空白、雙向、填空、條件欄位、打字、公式、清單', () => {
  const [a] = find(/法國/); assert.equal(a.front, '法國的**首都**？\n（*歐洲*）'); assert.equal(a.back, '巴黎 Paris'); assert.deepEqual(a.tags, ['國家', '首都/歐洲']);
  const both = got.cards.filter((c) => c.type === 'both'); assert.deepEqual(both.map((c) => c.front), ['apple', '蘋果']); assert.equal(both[0].group, both[1].group);
  const cl = find(/玉山/); assert.equal(cl.length, 2); assert.equal(cl[1].front, '台灣最高的山是玉山，海拔 [數字] 公尺'); assert.equal(cl[0].back, '玉山'); assert.match(cl[0].extra, /!\[\]\(<mountain 1\.png>\)/);
  const [ja] = find(/食べる/); assert.equal(ja.front, '食べる\n[sound:taberu.mp3]'); assert.equal(ja.back, '*たべる*\n吃'); assert.equal(find(/テレビ/)[0].back, '電視（沒有讀音）'); const [ty] = find(/1\+1/); assert.deepEqual([ty.type, ty.front, ty.back, ty.extra], ['type', '1+1 = ?', '2', '']); assert.equal(find(/長內容/)[0].back, '面積 $\\pi r^2$\n\n- 一\n- 二');
});
test('圖片遮罩：方形、橢圓都變成框，兩張共用同一張圖', () => { const m = got.cards.filter((c) => c.type === 'mask'); assert.equal(m.length, 2); assert.equal(m[0].image, 'cell.png'); assert.equal(m[0].masks.length, 2); assert.deepEqual([m[1].ord, m[0].masks[1].w], ['m2', 0.2]); assert.equal(m[0].front, '細胞'); });
test('排程：到期日、穩定度、暫停、紀錄都搬過來', () => {
  const [a] = find(/法國/); assert.equal(a.due.slice(0, 10), '2026-12-28'); assert.equal(a.srs.state, 'review'); assert.equal(a.srs.lapses, 1); assert.equal(a.srs.stability, 10); assert.equal(a.log.length, 5); assert.deepEqual(a.log.map((l) => [l[1], l[3]]), [[3, 0], [3, 1], [3, 2], [1, 2], [3, 3]]);
  const [ja] = find(/食べる/); assert.deepEqual([ja.srs.stability, ja.srs.difficulty], [31.5, 4.25]); const both = got.cards.filter((c) => c.type === 'both'); assert.deepEqual([both[0].srs, both[1].srs.suspended, both[1].srs.lapses], [null, true, 7]); assert.ok(both[1].srs.difficulty > a.srs.difficulty, '容易度低的比較難'); assert.equal(find(/1\+1/)[0].due.slice(0, 10), '2026-12-24', '篩選牌組用原本的到期日'); const d = fromSm2(10, 2500); assert.ok(d.difficulty >= 1 && d.difficulty <= 10);
});
test('媒體要用時才拿；檔案不對說得出原因', async () => {
  assert.deepEqual(got.media.need.sort(), ['cell.png', 'mountain 1.png', 'taberu.mp3']); assert.equal((await got.media.get(['cell.png']))['cell.png'][1], 0x50); assert.deepEqual(got.warnings, []);
  const says = (b, re) => assert.rejects(readAnki(b, {}), (e) => e.name === 'AnkiError' && re.test(e.message)), db = unzip(bytes)['collection.anki2'];
  await says(new Uint8Array([1, 2, 3, 4]), /打不開/); await says(bytes.slice(0, 9000), /打不開/); await says(zip({ 'a.txt': new Uint8Array(5) }), /找不到/); await says(db.slice(0, 5000), /不完整|讀不/);
  assert.equal((await readAnki(zip({ 'collection.anki21': db, 'collection.anki2': new Uint8Array(50) }), {})).cards.length, 311, '兩個都有的時候，真正的牌組在 anki21');
  assert.equal(htmlToMd('<ruby>漢字<rt>かんじ</rt></ruby>&amp;<u>底線</u>'), '漢字[かんじ]&[底線]{u}');
});
