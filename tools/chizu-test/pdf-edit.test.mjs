// PDF 改檔案（不開瀏覽器）：整理頁面、合併、拆分、密碼、把批註寫進檔案、文字層
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../chizu/modules/pdf/edit.mjs';
import { writeMarks, addTextLayer } from '../../chizu/modules/pdf/ink.mjs';
import { packPoints } from '../../chizu/canvas/inkpack.mjs';
import { makePdf } from './reader-kit.mjs';

const load = async (bytes, password) => { const L = await E.pdfLib(), doc = await E.openDoc(bytes, password); return { L, doc, kinds: doc.getPages().map((p) => { const a = p.node.Annots(); return a ? a.asArray().map((r) => String(doc.context.lookup(r).get(L.PDFName.of('Subtype')))) : []; }) }; };

test('整理頁面：換順序、刪頁、轉向、插空白，並告訴外面每一頁原本是哪一頁', async () => {
  const src = await makePdf(), r = await E.arrange(src, [{ from: 2 }, { from: 0, turn: 90 }, { blank: true, size: [595, 842] }]);
  assert.deepEqual(r.map, [2, 0, -1]); const { doc } = await load(r.bytes); assert.equal(doc.getPageCount(), 3); assert.equal(doc.getPage(1).getRotation().angle, 90); assert.ok(r.bytes.length < src.length + 400, '刪掉的頁不會留在檔案裡');
});
test('合併：可以只拿幾頁，目錄用檔名；有密碼的說清楚是哪一份', async () => {
  const a = await makePdf(), r = await E.merge([{ bytes: a, title: '甲', pages: [0, 1] }, { bytes: await makePdf({ pages: 1, form: true }), title: '乙' }], { title: '合起來', outline: true }); assert.equal(r.pages, 3); assert.deepEqual(r.parts.map((p) => [p.title, p.start, p.count]), [['甲', 0, 2], ['乙', 2, 1]]);
  const locked = (await E.protect(a, { open: 'cheese' })).bytes; await assert.rejects(E.merge([{ bytes: a, title: '甲' }, { bytes: locked, title: '有鎖的' }]), /有鎖的.*密碼/);
});
test('拆分與頁數寫法：超過範圍、看不懂的字都有白話訊息', async () => {
  const list = E.parseRanges('1-2, 4', 4); assert.deepEqual(list, [[0, 1], [3]]); assert.equal((await E.split(await makePdf(), list)).length, 2); assert.throws(() => E.parseRanges('1-99', 4), /超過範圍/); assert.throws(() => E.parseRanges('abc', 4), /看不懂/); assert.deepEqual(E.everyN(5, 2), [[0, 1], [2, 3], [4]]);
});
test('密碼：加上之後沒有密碼打不開，密碼錯會說，拿掉之後恢復', async () => {
  const src = await makePdf({ pages: 2 }), locked = (await E.protect(src, { open: '豆漿' })).bytes; await assert.rejects(E.openDoc(locked), (e) => e.code === 'password'); await assert.rejects(E.openDoc(locked, 'x'), /密碼不對/); const back = (await E.unprotect(locked, '豆漿')).bytes; assert.equal((await load(back)).doc.getPageCount(), 2); assert.equal(Buffer.from(back).includes('/Encrypt'), false);
  const L = await E.pdfLib(), d = await L.PDFDocument.load(src); d.encrypt({ userPassword: '', ownerPassword: 'boss', permissions: { modifying: false } }); await assert.rejects(E.openDoc(await d.save()), /作者設了限制/);
});
const MARKS = [
  { id: '1', type: 'highlight', page: 1, color: 'cheese', text: 'quick', note: '重點', quads: [[72, 700, 160, 722]] }, { id: '2', type: 'underline', page: 1, color: 'sea', quads: [[72, 676, 160, 698]] }, { id: '3', type: 'strike', page: 1, color: 'berry', quads: [[72, 652, 160, 674]] },
  { id: '4', type: 'ink', page: 2, color: 'ink', width: 2, strokes: [{ size: 2, pts: packPoints([{ x: 80, y: 500, p: .5 }, { x: 120, y: 520, p: .5 }, { x: 180, y: 480, p: .5 }]) }] }, { id: '5', type: 'box', page: 2, color: 'berry', width: 2, box: [80, 300, 200, 380] }, { id: '6', type: 'arrow', page: 2, color: 'berry', width: 2, box: [220, 300, 320, 380] }, { id: '7', type: 'note', page: 2, color: 'cheese', note: '便條', at: [500, 700] }
];
test('批註寫進 PDF：別的軟體看得到、改得了；印在紙上的那種只剩便條還是批註', async () => {
  const src = await makePdf({ pages: 2 }), a = await writeMarks(src, MARKS, { flat: false, author: '我' }); assert.equal(a.written, 7); const { kinds } = await load(a.bytes); assert.deepEqual(kinds[0].sort(), ['/Highlight', '/StrikeOut', '/Underline']); assert.deepEqual(kinds[1].sort(), ['/Ink', '/Line', '/Square', '/Text']);
  const b = await writeMarks(src, MARKS, { flat: true }); assert.deepEqual((await load(b.bytes)).kinds.flat(), ['/Text']);
});
test('掃描檔加上看不見的文字層；圖片做成 PDF', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'), r = await E.fromImages([{ bytes: new Uint8Array(png), kind: 'png', w: 400, h: 300 }], { size: 'a4', margin: 28 }); assert.equal(r.pages, 1); const t = await addTextLayer(r.bytes, [{ page: 1, w: 400, h: 300, lines: [{ text: '會議紀錄', x: 20, y: 20, w: 120, h: 24 }, { text: 'Budget', x: 20, y: 60, w: 100, h: 24 }] }]); assert.equal(t.lines, 2); assert.ok(t.bytes.length > r.bytes.length);
});
