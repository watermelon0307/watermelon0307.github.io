// 閱讀器、PDF、閱讀燈的測試共用：現做小檔案、放進 App、選字
import * as E from '../../chizu/modules/pdf/edit.mjs';
import { zip } from '../../chizu/fmt/zip.mjs';

const LINES = ['The quick brown fox jumps over the lazy dog.', 'A bowl of warm soy milk waits on the counter.', 'Nobody is in a hurry this morning.'];
/** 幾頁英文字，每頁有標題（內建字型沒有中文）；form：第一頁加一格文字欄和一個勾選 */
export async function makePdf({ pages = 4, form = false } = {}) {
  const L = await E.pdfLib(), doc = await L.PDFDocument.create(), font = await doc.embedFont(L.StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) { const p = doc.addPage([595.28, 841.89]); p.drawText('Chapter ' + i, { x: 72, y: 760, size: 26, font }); LINES.forEach((t, k) => p.drawText(t, { x: 72, y: 710 - k * 24, size: 13, font })); }
  if (form) { const f = doc.getForm(), p = doc.getPage(0); f.createTextField('name').addToPage(p, { x: 72, y: 560, width: 200, height: 24 }); f.createCheckBox('agree').addToPage(p, { x: 72, y: 520, width: 16, height: 16 }); }
  return doc.save();
}
export function makeEpub() {
  const page = (t, body) => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${t}</title><style>p{color:red}</style></head><body><h1>${t}</h1>${body}</body></html>`;
  return zip({
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="O/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'O/book.opf': '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">x</dc:identifier><dc:title>雨の朝</dc:title><dc:creator>林一</dc:creator><dc:language>ja</dc:language></metadata><manifest><item id="n" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/></manifest><spine page-progression-direction="rtl"><itemref idref="a"/><itemref idref="b"/></spine></package>',
    'O/nav.xhtml': '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="a.xhtml">一章</a></li><li><a href="b.xhtml">二章</a></li></ol></nav></body></html>',
    'O/a.xhtml': page('一章', '<p><ruby>雨<rt>あめ</rt></ruby>が降る。</p><script>alert(1)</script><p onclick="x()">静かな朝だ。</p>'),
    'O/b.xhtml': page('二章', '<p>店が開く。</p>')
  });
}
/** 小說：三章，每章幾段 */
export const STORY = ['第一章　開店', '第二章　舊報紙', '第三章　小火'].map((t, i) => t + '\n\n' + Array.from({ length: 14 }, (_, k) => `　　這是第${'一二三'[i]}章的第 ${k + 1} 段。巷口的路燈還亮著，豆漿店的鐵門拉起來了。${k === 2 ? '不急，慢慢來，豆漿要用小火。' : '老闆把鍋子放好，等第一個客人。'}`).join('\n')).join('\n\n');

export const go = (page, hash) => page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash);
export const objs = (page, kind) => page.evaluate((k) => import('/chizu/core/store.mjs').then((m) => m.store.all(k)), kind);
export const addFile = (page, bytes, name, opts = {}) => page.evaluate(async ([b, n, o]) => (await (await import('/chizu/modules/reader/data.mjs')).addBook(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], n), o)).id, [Buffer.from(bytes).toString('base64'), name, opts]);
/** 在畫面上選一段字 */
export const pick = (page, root, text) => page.evaluate(([q, t]) => { for (const el of document.querySelectorAll(q)) { const w = document.createTreeWalker(el, 4); while (w.nextNode()) { const i = w.currentNode.data.indexOf(t); if (i < 0) continue; const r = document.createRange(); r.setStart(w.currentNode, i); r.setEnd(w.currentNode, i + t.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; } } return false; }, [root, text]);
/** 等到條件成立，回傳那個值 */
export async function until(fn, ms = 6000) { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 80)); } }
export const mine = (page) => page.errors.filter((e) => /modules\/(?:pdf|reader|lamp)\//.test(e));
