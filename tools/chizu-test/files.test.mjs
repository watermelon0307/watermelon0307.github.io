// 檔案櫃的純邏輯：改名、自動資料夾、雜湊與相似、拍攝時間、PSD、ZIP。
import test from 'node:test';
import assert from 'node:assert/strict';
import { typeOf, viewFor, splitName, sizeText } from '../../chizu/modules/files/types.mjs';
import { plan, newRule, wrongWith, changedPart } from '../../chizu/modules/files/rename.mjs';
import { matches, sayRule } from '../../chizu/modules/files/rules.mjs';
import { lookOf, distance, likeGroups, sameGroups, bestOf, hashBlob } from '../../chizu/modules/files/hash.mjs';
import { exifDate, nameDate, readPsd, psdPixels } from '../../chizu/modules/files/bits.mjs';
import { openZip, takeOut, packZip } from '../../chizu/modules/files/zipread.mjs';
import { zip } from '../../chizu/fmt/zip.mjs';

const at = '2026-12-01T10:00:00+08:00', row = (name, more) => ({ id: name, name, at, ...more });
const names = (rows, rules, opt) => plan(rows, rules, opt).map((x) => x.to);

test('種類先看副檔名，再看系統給的型別', () => {
  assert.equal(typeOf('企劃書.PDF'), 'pdf'); assert.equal(typeOf('沒有副檔名', 'image/png'), 'image'); assert.equal(typeOf('main.rs', 'application/octet-stream'), 'code'); assert.equal(typeOf('怪東西.zzz'), 'other');
  assert.equal(viewFor('表.csv'), 'table'); assert.equal(viewFor('讀我.md'), 'md'); assert.equal(viewFor('角色.psd'), 'psd'); assert.equal(viewFor('錄音', 'audio/mpeg'), 'audio');
  assert.deepEqual(splitName('封面.final.png'), ['封面.final', 'png']); assert.deepEqual(splitName('沒有副檔名'), ['沒有副檔名', '']); assert.equal(sizeText(2400000), '2.4 MB'); assert.equal(sizeText(999999), '1 MB');
});
test('改名規則疊加，副檔名留著', () => {
  const rows = [row('IMG_0001.JPG', { taken: '2026-05-12T09:00:00' }), row('IMG_0002.JPG', { taken: '2026-05-13T09:00:00' })];
  const rules = [{ ...newRule('whole'), text: '旅行' }, { ...newRule('number'), pad: 2, sep: '-' }, { ...newRule('date'), form: 'YYYYMMDD', sep: '_' }, newRule('ext')];
  assert.deepEqual(names(rows, rules), ['20260512_旅行-01.jpg', '20260513_旅行-02.jpg']);
  assert.deepEqual(names([row('報告 (1).docx'), row('報告 - 複製.docx')], [newRule('clean')]), ['報告.docx', '報告 2.docx']);
  assert.deepEqual(names([row('a.b/c.txt')], [{ ...newRule('replace'), find: 'a', to: 'x:' }]), ['x .b c.txt']);
});
test('撞名、清空、寫錯的規則會說', () => {
  const two = [row('一.png'), row('二.png')], same = [{ ...newRule('whole'), text: '圖' }];
  assert.deepEqual(plan(two, same, { dedupe: false }).map((x) => x.problem), ['', 'clash']); assert.deepEqual(names(two, same), ['圖.png', '圖 2.png']); assert.deepEqual(names(two, same, { others: ['圖.PNG'] }), ['圖 2.png', '圖 3.png']);
  assert.equal(plan([row('abc.txt')], [{ ...newRule('replace'), find: 'abc', to: '' }])[0].problem, 'empty');
  assert.match(wrongWith({ ...newRule('regex'), find: '(a' }), /右括號/); assert.deepEqual(names([row('第12話.srt')], [{ ...newRule('regex'), find: '第(\\d+)話', to: 'EP$1' }]), ['EP12.srt']);
  assert.deepEqual(changedPart('舊名字.png', '新名字.png'), ['', '新', '名字.png']);
});
test('自動資料夾：全部符合或任一符合，沒填完的條件不算', () => {
  const r = { type: 'image', title: '角色設定稿.png', base: '角色設定稿', tags: ['OC'], at: new Date().toISOString(), size: 12e6, owners: [{ kind: 'note' }], star: true, text: '' };
  const rule = (items, any) => ({ any, items }); assert.ok(matches(rule([{ f: 'type', op: 'is', v: 'image' }, { f: 'tag', op: 'is', v: 'oc' }, { f: 'size', op: 'over', v: 10 }]), r)); assert.ok(!matches(rule([{ f: 'type', op: 'is', v: 'pdf' }]), r));
  assert.ok(matches(rule([{ f: 'type', op: 'is', v: 'pdf' }, { f: 'from', op: 'is', v: 'note' }], true), r)); assert.ok(!matches(rule([{ f: 'name', op: 'has', v: '' }]), r)); assert.ok(matches(rule([{ f: 'name', op: 'ends', v: '定稿' }, { f: 'date', op: 'last', v: 7 }]), r));
  assert.equal(sayRule(rule([{ f: 'type', op: 'is', v: 'image' }, { f: 'date', op: 'last', v: 30 }])), '圖片、最近 30 天加的');
});
test('雜湊與相似圖', async () => {
  const big = new Blob([new Uint8Array(9e6).fill(7)]), again = new Blob([new Uint8Array(9e6).fill(7)]), other = new Uint8Array(9e6).fill(7); other[8999999] = 8;
  assert.equal(await hashBlob(big), await hashBlob(again)); assert.notEqual(await hashBlob(big), await hashBlob(new Blob([other])));
  const g = (f) => lookOf(Float64Array.from({ length: 81 }, (_, i) => f(i % 9, Math.floor(i / 9)))), wave = (x, y) => 120 + 90 * Math.sin(x * 1.7) * Math.cos(y * 1.1), a = g(wave), b = g((x, y) => wave(x, y) * 0.9 + 8), c = g((x, y) => 30 * x + 5 * y), white = g(() => 250);
  assert.ok(distance(a.look, b.look) < 6); assert.ok(distance(a.look, c.look) > 30); assert.ok(white.flat);
  assert.deepEqual(likeGroups([{ id: 1, ...a }, { id: 2, ...c }, { id: 3, ...b }, { id: 4, ...white }]).map((l) => l.map((x) => x.id)), [[1, 3]]);
  assert.equal(sameGroups([{ id: 1, hash: 'x' }, { id: 2, hash: 'y' }, { id: 3, hash: 'x' }]).length, 1); assert.equal(bestOf([{ id: 'a', owners: [], w: 100, h: 100, size: 9, at: '1' }, { id: 'b', owners: [{}], w: 10, h: 10, size: 1, at: '2' }]).id, 'b');
});

const u16 = (n) => [n >> 8 & 255, n & 255], u32 = (n) => [n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255], str = (s) => [...s].map((c) => c.charCodeAt(0));
test('拍攝時間：照片裡寫的優先，再看檔名', () => {
  const date = str('2026:05:12 10:11:12\0'), tiff = [...str('MM'), 0, 42, ...u32(8), ...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(26), ...u32(0), ...u16(1), ...u16(0x9003), ...u16(2), ...u32(20), ...u32(44), ...u32(0), ...date];
  assert.equal(exifDate(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 80, ...str('Exif\0\0'), ...tiff])), '2026-05-12T10:11:12'); assert.equal(exifDate(new Uint8Array(200)), '');
  assert.equal(nameDate('IMG_20260512_101112.jpg'), '2026-05-12T10:11:12'); assert.equal(nameDate('Screenshot 2026-05-12.png'), '2026-05-12T00:00:00'); assert.equal(nameDate('訂單 1202605129.pdf'), '');
});
test('PSD：圖層名稱、群組、合成圖', async () => {
  const uni = (s) => { const b = [...u32(s.length), ...[...s].flatMap((c) => u16(c.charCodeAt(0)))]; return b.length % 4 ? [...b, 0, 0] : b; }, tag = (k, d) => [...str('8BIM' + k), ...u32(d.length), ...d];
  const layer = (name, { hidden = 0, part } = {}) => { const more = [...tag('luni', uni(name)), ...(part ? tag('lsct', u32(part)) : [])], extra = [...u32(0), ...u32(0), 0, 0, 0, 0, ...more]; return [...u32(0), ...u32(0), ...u32(2), ...u32(3), ...u16(0), ...str('8BIMnorm'), 255, 0, hidden, 0, ...u32(extra.length), ...extra]; };
  const recs = [layer('背景'), layer('</Layer group>', { part: 3 }), layer('線稿', { hidden: 2 }), layer('角色', { part: 1 })], info = [...u16(recs.length), ...recs.flat()], jpeg = [0xff, 0xd8, 0xff, 0xd9], res = [...str('8BIM'), ...u16(1036), 0, 0, ...u32(32), ...u32(1), ...Array(24).fill(0), ...jpeg];
  const rows = (v) => [[2, v, v + 1, v + 2], [0xfe, v]], plane = [10, 100, 200].map(rows), sect = [...u32(info.length), ...info, ...u32(0)];
  const psd = new Blob([new Uint8Array([...str('8BPS'), ...u16(1), 0, 0, 0, 0, 0, 0, ...u16(3), ...u32(2), ...u32(3), ...u16(8), ...u16(3), ...u32(0), ...u32(res.length), ...res, ...u32(sect.length), ...sect, ...u16(1), ...plane.flat().flatMap((r) => u16(r.length)), ...plane.flat(2)])]);
  const p = await readPsd(psd); assert.deepEqual([p.w, p.h, p.mode], [3, 2, 3]); assert.deepEqual(p.layers.map((l) => [l.name, l.depth, l.group, l.hidden]), [['角色', 0, true, false], ['線稿', 1, false, true], ['背景', 0, false, false]]); assert.equal(p.thumb.size, 4);
  const img = await psdPixels(psd, p); assert.deepEqual([...img.data.slice(4, 8)], [11, 101, 201, 255]); assert.deepEqual([...img.data.slice(12, 16)], [10, 100, 200, 255]); await assert.rejects(() => readPsd(new Blob(['不是 PSD'.repeat(20)])), /不是 PSD/);
});
test('ZIP：只看目錄、取出一個、打包後讀得回來', async () => {
  const z = new Blob([zip({ '資料/說明.txt': '你好', 'a.json': '{"a":1}' })]), list = await openZip(z); assert.deepEqual(list.map((e) => e.name).sort(), ['a.json', '資料/說明.txt'].sort()); const f = await takeOut(z, list.find((e) => /說明/.test(e.name))); assert.equal(await f.text(), '你好'); assert.equal(f.name, '說明.txt');
  const front = new Blob([new Uint8Array(500), z]), shifted = await openZip(front); assert.equal(await (await takeOut(front, shifted.find((e) => e.name === 'a.json'))).text(), '{"a":1}');
  const packed = await packZip([{ name: '一.txt', blob: new Blob(['甲'.repeat(5000)]) }, { name: '一.txt', blob: new Blob(['乙']) }, { name: '空.png', blob: new Blob([]) }]), back = await openZip(packed); assert.deepEqual(back.map((e) => e.name), ['一.txt', '一 2.txt', '空.png']); assert.equal(await (await takeOut(packed, back[1])).text(), '乙'); assert.ok(packed.size < 2000);
  await assert.rejects(() => openZip(new Blob(['這不是壓縮檔'])), /ZIP/);
});
