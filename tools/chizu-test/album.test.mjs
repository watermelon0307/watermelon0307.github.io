// 相冊：讀照片裡的資料、分享時拿掉地點、排照片牆、找照片、餘溫的相冊只讀不改
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
import { cameraLine, readExif, shotAt, stripJpeg } from '../../chizu/modules/album/exif.mjs';
import { justify } from '../../chizu/modules/album/rows.mjs';

// ---------- 做一段真的 EXIF：手機拍的照片裡就是這個樣子 ----------
const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255], A = (s) => ({ type: 2, count: s.length + 1, bytes: [...Buffer.from(s + '\0')] }), S = (n) => ({ type: 3, count: 1, bytes: [n & 255, n >> 8] }), L = (n) => ({ type: 4, count: 1, bytes: u32(n) }), R = (...p) => ({ type: 5, count: p.length, bytes: p.flatMap(([a, b]) => [...u32(a), ...u32(b)]) });
function dir(at, list) { const head = 2 + list.length * 12 + 4, tail = [], out = [list.length & 255, list.length >> 8]; for (const [tag, x] of list) { const big = x.bytes.length > 4; out.push(tag & 255, tag >> 8, x.type, 0, ...u32(x.count), ...(big ? u32(at + head + tail.length) : [...x.bytes, 0, 0, 0, 0].slice(0, 4))); if (big) tail.push(...x.bytes); } return [...out, 0, 0, 0, 0, ...tail]; }
function exif({ at = '2026:05:03 18:04:05', turn = 6 } = {}) {
  const deg = (...d) => R(...d.map((n) => [n, 1])), first = (e, g) => dir(8, [[0x010f, A('Apple')], [0x0110, A('iPhone 15')], [0x0112, S(turn)], [0x8769, L(e)], [0x8825, L(g)]]), shot = (x) => dir(x, [[0x829a, R([1, 120])], [0x829d, R([16, 10])], [0x8827, S(64)], [0x9003, A(at)], [0x9011, A('+08:00')], [0xa405, S(24)]]);
  const e = 8 + first(0, 0).length, g = e + shot(e).length; return [0x49, 0x49, 42, 0, 8, 0, 0, 0, ...first(e, g), ...shot(e), ...dir(g, [[1, A('N')], [2, deg(25, 2, 0)], [3, A('E')], [4, deg(121, 31, 12)]])];
}
const withExif = (jpeg, o) => { const t = exif(o), n = t.length + 8; return Uint8Array.from([...jpeg.slice(0, 2), 0xff, 0xe1, n >> 8, n & 255, ...Buffer.from('Exif\0\0'), ...t, ...jpeg.slice(2)]); };
const BODY = [0xff, 0xd8, 0xff, 0xdb, 0, 4, 1, 2, 0xff, 0xda, 0, 4, 9, 9, 0x12, 0xff, 0, 0x34, 0xff, 0xd9];

test('讀得到拍攝時間、時區、地點、相機', () => {
  const x = readExif(withExif(BODY)); assert.equal(shotAt(x), '2026-05-03T18:04:05+08:00'); assert.deepEqual([x.lat, x.lng, x.turn], [25.033333, 121.52, 6]); assert.equal(cameraLine(x), 'Apple iPhone 15・24mm・f/1.6・1/120 秒・ISO 64');
  assert.equal(shotAt({ at: '0000:00:00 00:00:00' }), null);
});
test('資料殘缺或亂寫時當作沒有，不會壞掉', () => { const all = withExif(BODY); for (let n = 0; n < all.length; n += 7) assert.doesNotThrow(() => readExif(all.slice(0, n))); assert.deepEqual(readExif(Uint8Array.from([1, 2, 3])), {}); });
test('分享用的 JPEG：時間地點相機全拿掉，留下哪邊朝上，影像本身一個位元組都不動', () => {
  const second = withExif(BODY), out = stripJpeg(Uint8Array.from([...withExif(BODY), ...second])), x = readExif(out); assert.deepEqual(Object.keys(x), ['turn']); assert.equal(x.turn, 6);
  assert.ok(!Buffer.from(out).includes('iPhone') && !Buffer.from(out).includes('2026:05')); assert.deepEqual([...out.slice(-10)], BODY.slice(-10)); assert.equal(stripJpeg(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), null);
});
test('照片牆每一列剛好填滿，順序不變', () => {
  const ratios = Array.from({ length: 200 }, (_, i) => [1.5, 0.67, 1, 1.78, 2.6][(i * 7) % 5]), rows = justify(ratios, 390, { row: 120, gap: 3 }); assert.deepEqual(rows.flatMap((r) => r.at), ratios.map((_, i) => i));
  for (const r of rows.slice(0, -1)) { const w = r.at.reduce((n, i) => n + ratios[i] * r.h, 0) + 3 * (r.at.length - 1); assert.ok(Math.abs(w - 390) < 2, String(w)); }
});

// ---------- 在瀏覽器裡 ----------
let page, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/album' }); ready(); await closed; }).catch(no)); });
after(() => finish());
const paint = (color, x = 40) => page.evaluate(async ([color, x]) => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 320, 200); g.fillStyle = '#ffffff'; g.fillRect(x, 40, 30, 60); const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); return [...new Uint8Array(await b.arrayBuffer())]; }, [color, x]);
const put = (bytes, name = 'IMG_1.jpg') => page.evaluate(async ([bytes, name]) => { const { bringIn } = await import('/chizu/modules/album/bring.mjs'), { store } = await import('/chizu/core/store.mjs'), r = await bringIn([new File([Uint8Array.from(bytes)], name, { type: 'image/jpeg' })]); return { ...r, o: r.ids[0] ? store.get(r.ids[0]) : null }; }, [[...bytes], name]);
let sea;

test('匯入：帶著拍攝時間和地點；同一張再放一次不會變成兩張', async () => {
  const file = withExif(await paint('#3a7bd0'), { turn: 1 }), a = await put(file), again = await put(file, 'IMG_1 (1).jpg'); sea = a.o; assert.equal(a.o.takenAt, '2026-05-03T18:04:05+08:00'); assert.equal(a.o.spot.lat, 25.033333); assert.deepEqual([again.ids.length, again.had], [0, [a.o.id]]);
  const bad = await put([1, 2, 3, 4], '壞掉.jpg'); assert.equal(bad.ids.length, 0); assert.equal(bad.bad.length, 1); assert.match(bad.bad[0], /壞掉/);
});
test('分享預設拿掉時間地點，打開開關才一起給', async () => {
  const x = await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'), { cleanFile } = await import('/chizu/modules/album/share.mjs'), { readExif } = await import('/chizu/modules/album/exif.mjs'), o = store.get(id), read = async (f) => readExif(new Uint8Array(await f.arrayBuffer())), safe = await cleanFile(o); return { safe: await read(safe), name: safe.name, small: await read(await cleanFile(o, { side: 160 })), kept: await read(await cleanFile(o, { keep: true })) }; }, sea.id);
  assert.deepEqual([x.safe.lat, x.safe.at, x.safe.make, x.small.lat, x.small.at], [undefined, undefined, undefined, undefined, undefined]); assert.equal(x.kept.lat, 25.033333); assert.equal(x.name, '照片.jpg');
});
test('找照片：說的時間、地點、顏色、標籤都算數', async () => {
  const red = (await put(await paint('#c02a2a', 90), 'b.jpg')).o.id, green = (await put(await paint('#2f8a45', 150), 'c.jpg')).o.id;
  await page.evaluate(async ([sea, red, green]) => { const { store } = await import('/chizu/core/store.mjs'); store.update(sea, { takenAt: '2025-07-10T09:00:00+08:00', spot: { name: '台南' }, tags: ['海'] }); store.update(red, { takenAt: '2026-01-02T19:30:00+08:00', note: '阿嬤的紅包', pinned: true }); store.update(green, { takenAt: '2026-04-04T12:00:00+08:00', spot: { name: '陽明山' } }); }, [sea.id, red, green]);
  const find = (t) => page.evaluate(async (t) => { const { search } = await import('/chizu/modules/album/find.mjs'), { photos } = await import('/chizu/modules/album/data.mjs'); return search(t, photos(), '2026-12-23').map((o) => o.id); }, t);
  for (const [t, ids] of [['去年夏天在台南', [sea.id]], ['藍色照片', [sea.id]], ['晚上拍的照片', [red]], ['最愛的', [red]], ['紅包', [red]], ['2026-04-01到2026-04-30', [green]], ['今年4月', [green]], ['海', [sea.id]], ['沒有這種東西', []]]) assert.deepEqual(await find(t), ids, t);
});
test('手機上的照片牆看得到照片、沒有左右超出', async () => { await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/album'))); await page.waitForFunction(() => document.querySelectorAll('.al-th img').length >= 3); assert.deepEqual(await overflow(page), []); });
test('餘溫的相冊：沒有就說沒有，也不會建出空的；有的話只讀，私密和刪掉的不出現', async () => {
  const look = () => page.evaluate(async () => { const { listWarmth, warmthThumb } = await import('/chizu/modules/album/warmth.mjs'), list = await listWarmth(); return { ids: list && list.map((p) => p.id), thumb: list ? (await warmthThumb('p1'))?.size || 0 : 0, db: (await indexedDB.databases()).filter((d) => d.name === 'warmth-album') }; });
  assert.deepEqual(await look(), { ids: null, thumb: 0, db: [] });
  await page.evaluate(() => new Promise((ok, no) => { const rq = indexedDB.open('warmth-album', 3); rq.onupgradeneeded = () => { rq.result.createObjectStore('photos', { keyPath: 'id' }); rq.result.createObjectStore('blobs'); }; rq.onerror = () => no(rq.error); rq.onsuccess = () => { const db = rq.result, t = db.transaction(['photos', 'blobs'], 'readwrite'), p = t.objectStore('photos'); p.put({ id: 'p1', at: 5 }); p.put({ id: 'p2', at: 6, priv: 1 }); p.put({ id: 'p3', at: 7, del: 1 }); t.objectStore('blobs').put(new Blob(['12345'], { type: 'image/jpeg' }), 't:p1'); t.oncomplete = () => { db.close(); ok(); }; }; }));
  assert.deepEqual(await look(), { ids: ['p1'], thumb: 5, db: [{ name: 'warmth-album', version: 3 }] });
});
test('整段操作沒有丟出錯誤', () => assert.deepEqual(page.errors, []));
