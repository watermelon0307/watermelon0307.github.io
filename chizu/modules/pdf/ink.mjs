// 把批註真的寫進 PDF：做成別的軟體認得的批註，或直接印在頁面上；掃描檔加看不見的文字層。
import { pdfLib, openDoc, saveDoc } from './edit.mjs';
import { strokeOutline, toPoints } from '../../canvas/ink.mjs';
// 印在白紙上的顏色：不跟主題換，畫面看到的和匯出的才會一樣。淺的給螢光筆，深的給線條和手寫
export const FILL = { cheese: '#ffd66b', matcha: '#bfe08f', sea: '#a6d3f2', strawberry: '#ffbcc6', taro: '#cbbff5' };
export const LINE = { cheese: '#c07a12', matcha: '#4b8a35', sea: '#2b72b8', strawberry: '#cf3f58', taro: '#7258c4', ink: '#2b2622' };
const thin = (m) => m.type !== 'highlight' && m.type !== 'note';
export const colorOf = (m) => (thin(m) ? LINE[m.color] || LINE.ink : FILL[m.color] || FILL.cheese);
export const rgbOf = (m) => { const h = colorOf(m); return [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) / 2.55) / 100); };
const n = (v) => +(+v).toFixed(2), bounds = (pts, pad = 0) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [n(a - pad), n(b - pad), n(c + pad), n(d + pad)]; };
const poly = (pts) => pts.map(([x, y], i) => `${n(x)} ${n(y)} ${i ? 'l' : 'm'}`).join(' ') + ' h';
/** 筆跡 → 有粗細的外框（和畫面上看到的一樣） */
export const strokeShapes = (m) => (m.strokes || []).map((s) => strokeOutline(toPoints(s.pts), { size: s.size || m.width || 2, thinning: .45 }).map((p) => (Array.isArray(p) ? p : [p.x, p.y])));
/** 箭頭的三個點 */
export function arrowHead([x1, y1, x2, y2], w = 2) { const a = Math.atan2(y2 - y1, x2 - x1), s = Math.max(8, w * 4.5), p = (d) => [x2 - s * Math.cos(a + d), y2 - s * Math.sin(a + d)]; return [p(.45), [x2, y2], p(-.45)]; }

/** 一處批註 → 要畫的指令與範圍。座標就是頁面座標（點） */
function draw(m) {
  const c = rgbOf(m).join(' '), q = m.quads || [], w = m.width || 2;
  if (m.type === 'highlight') return { box: bounds(q.flatMap(([a, b, x, y]) => [[a, b], [x, y]])), ops: `/Gs gs ${c} rg ` + q.map(([a, b, x, y]) => `${n(a)} ${n(b)} ${n(x - a)} ${n(y - b)} re f`).join(' '), multiply: true };
  if (m.type === 'underline' || m.type === 'strike') return { box: bounds(q.flatMap(([a, b, x, y]) => [[a, b], [x, y]]), 1), ops: `${c} RG 1.4 w ` + q.map(([a, b, x, y]) => { const at = m.type === 'strike' ? b + (y - b) * .45 : b + .6; return `${n(a)} ${n(at)} m ${n(x)} ${n(at)} l S`; }).join(' ') };
  if (m.type === 'ink' || m.type === 'sign') { const shapes = strokeShapes(m).filter((s) => s.length > 2); if (!shapes.length) return null; return { box: bounds(shapes.flat(), 1), ops: `${c} rg ` + shapes.map((s) => poly(s) + ' f').join(' ') }; }
  if (m.type === 'box') { const [a, b, x, y] = m.box; return { box: bounds([[a, b], [x, y]], w), ops: `${c} RG ${w} w ${n(a)} ${n(b)} ${n(x - a)} ${n(y - b)} re S` }; }
  if (m.type === 'arrow') { const [a, b, x, y] = m.box, h = arrowHead(m.box, w); return { box: bounds([[a, b], ...h], w + 1), ops: `${c} RG ${w} w 1 J 1 j ${n(a)} ${n(b)} m ${n(x)} ${n(y)} l S ${n(h[0][0])} ${n(h[0][1])} m ${n(x)} ${n(y)} l ${n(h[2][0])} ${n(h[2][1])} l S` }; }
  if (m.type === 'note') { const [x, y] = m.at || [40, 40]; return { box: [n(x), n(y - 20), n(x + 20), n(y)], ops: `${c} rg .35 .3 .25 RG .8 w ${n(x + 1)} ${n(y - 15)} 18 14 re B ${n(x + 5)} ${n(y - 15)} m ${n(x + 5)} ${n(y - 19)} l ${n(x + 9)} ${n(y - 15)} l b ${n(x + 4)} ${n(y - 5.5)} m ${n(x + 16)} ${n(y - 5.5)} l S ${n(x + 4)} ${n(y - 9.5)} m ${n(x + 12)} ${n(y - 9.5)} l S` }; }
  return null;
}
const SUB = { highlight: 'Highlight', underline: 'Underline', strike: 'StrikeOut', ink: 'Ink', box: 'Square', arrow: 'Line', note: 'Text', stamp: 'Stamp', sign: 'Stamp' };
/** marks 寫進去。flat：印在頁面上（別人不能再改）；images：Map(批註編號 → PNG 位元組)，圖章用圖片。→ { bytes, written, skipped } */
export async function writeMarks(bytes, marks, { flat = false, images = new Map(), password, author = '' } = {}) {
  const L = await pdfLib(), { PDFName: N, PDFHexString, PDFArray } = L, doc = await openDoc(bytes, password), ctx = doc.context, pages = doc.getPages(); let written = 0, skipped = 0;
  for (const m of marks) {
    const page = pages[(m.page || 0) - 1]; if (!page) { skipped++; continue; } let d = draw(m), res = {}; const png = images.get(m.id);
    if (m.type === 'stamp' && png) { const img = await doc.embedPng(png), [a, b, x, y] = m.box; const t = (((m.turn || 0) % 360) * Math.PI) / 180, cos = Math.round(Math.cos(t)), sin = Math.round(Math.sin(t)), side = !!sin, w = side ? y - b : x - a, h = side ? x - a : y - b, cx = (a + x) / 2, cy = (b + y) / 2; d = { box: [n(a), n(b), n(x), n(y)], ops: `q ${cos} ${sin} ${-sin} ${cos} ${n(cx)} ${n(cy)} cm ${n(w)} 0 0 ${n(h)} ${n(-w / 2)} ${n(-h / 2)} cm /Im Do Q` }; res = { XObject: { Im: img.ref } }; }
    if (!d) { skipped++; continue; } if (d.multiply) res = { ExtGState: { Gs: { BM: 'Multiply', ca: .75 } } };
    const form = ctx.register(ctx.flateStream(d.ops, { Type: 'XObject', Subtype: 'Form', BBox: d.box, Resources: res, ...(d.multiply && { Group: { S: 'Transparency' } }) })); written++;
    if (flat && m.type !== 'note') { const key = page.node.newXObject('Mk', form); page.pushOperators(L.pushGraphicsState(), L.drawObject(key), L.popGraphicsState()); continue; }
    const a = ctx.obj({ Type: 'Annot', Subtype: SUB[m.type], Rect: d.box, C: rgbOf(m), F: 4, P: page.ref, AP: { N: form }, ...(m.type === 'highlight' && { CA: .75 }), ...(m.type === 'ink' && { InkList: (m.strokes || []).map((s) => toPoints(s.pts).flatMap((p) => [n(p.x), n(p.y)])) }), ...(m.type === 'arrow' && { L: m.box.map(n), LE: ['None', 'OpenArrow'], BS: { W: m.width || 2 } }), ...(m.type === 'box' && { BS: { W: m.width || 2 } }), ...(m.type === 'note' && { Name: 'Comment', Open: false }) });
    if (m.quads && SUB[m.type] && !m.box) a.set(N.of('QuadPoints'), ctx.obj(m.quads.flatMap(([x1, y1, x2, y2]) => [x1, y2, x2, y2, x1, y1, x2, y1].map(n)))); const say = String(m.note || '').trim(); if (say) a.set(N.of('Contents'), PDFHexString.fromText(say)); a.set(N.of('NM'), PDFHexString.fromText(m.id)); if (author) a.set(N.of('T'), PDFHexString.fromText(author)); a.set(N.of('M'), L.PDFString.fromDate(new Date(m.updatedAt || Date.now())));
    const ref = ctx.register(a), list = page.node.lookupMaybe(N.of('Annots'), PDFArray); if (list) list.push(ref); else page.node.set(N.of('Annots'), ctx.obj([ref]));
  }
  return { bytes: await saveDoc(doc, password), written, skipped };
}

// ── 看不見的文字層 ──
/** 一個沒有字形、只有對照表的字型：畫面上什麼都看不到，但選得到、搜尋得到、複製得出來 */
function ghostFont(ctx, L, chars) {
  const code = new Map([...chars].map((c, i) => [c, i + 1])), hex = (v) => v.toString(16).padStart(4, '0'), utf16 = (c) => [...Array(c.length)].map((_, i) => hex(c.charCodeAt(i))).join(''), rows = [...code].map(([c, k]) => `<${hex(k)}> <${utf16(c)}>`), blocks = [];
  for (let i = 0; i < rows.length; i += 100) blocks.push(`${Math.min(100, rows.length - i)} beginbfchar\n${rows.slice(i, i + 100).join('\n')}\nendbfchar`);
  const map = ctx.register(ctx.flateStream(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Ghost def /CMapType 2 def 1 begincodespacerange <0000> <ffff> endcodespacerange\n${blocks.join('\n')}\nendcmap CMapName currentdict /CMap defineresource pop end end`, {}));
  const info = L.PDFString.of('Adobe'), order = L.PDFString.of('Identity'), desc = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: 'ChizuGhost', Flags: 4, FontBBox: [0, -200, 1000, 800], ItalicAngle: 0, Ascent: 800, Descent: -200, CapHeight: 700, StemV: 80 }));
  const cid = ctx.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'ChizuGhost', DW: 1000, FontDescriptor: desc, CIDToGIDMap: 'Identity' }), sys = ctx.obj({ Supplement: 0 }); sys.set(L.PDFName.of('Registry'), info); sys.set(L.PDFName.of('Ordering'), order); cid.set(L.PDFName.of('CIDSystemInfo'), sys);
  return { ref: ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'ChizuGhost', Encoding: 'Identity-H', DescendantFonts: [ctx.register(cid)], ToUnicode: map })), encode: (t) => [...t].map((c) => hex(code.get(c) || 0)).join('') };
}
/** layers：[{ page（1 起算）, w, h（辨識用的圖片大小）, lines:[{ text, x, y, w, h }] }]，座標從圖片左上角算 */
export async function addTextLayer(bytes, layers, { password } = {}) {
  const L = await pdfLib(), { seenBox } = await import('./edit.mjs'), doc = await openDoc(bytes, password), ctx = doc.context, pages = doc.getPages(), chars = new Set(layers.flatMap((l) => l.lines.flatMap((x) => [...x.text]))); if (!chars.size) return { bytes, lines: 0 };
  const font = ghostFont(ctx, L, chars); let count = 0;
  for (const l of layers) {
    const page = pages[l.page - 1]; if (!page || !l.lines.length) continue; const key = page.node.newFontDictionary('Ghost', font.ref), v = seenBox(page), kx = v.w / l.w, ky = v.h / l.h, rad = (v.r * Math.PI) / 180, cos = n(Math.cos(rad)), sin = n(Math.sin(rad));
    const ops = l.lines.filter((x) => x.text.trim()).map((x) => { const size = Math.max(2, x.h * ky * .82), len = [...x.text].length, z = Math.max(1, ((x.w * kx) / (len * size)) * 100), [px, py] = v.at(x.x * kx, v.h - (x.y + x.h * .84) * ky); count++; return `${key.toString()} ${n(size)} Tf ${n(z)} Tz ${cos} ${sin} ${n(-sin)} ${cos} ${n(px)} ${n(py)} Tm <${font.encode(x.text)}> Tj`; }).join('\n');
    const stream = ctx.register(ctx.flateStream(`q BT 3 Tr\n${ops}\nET Q`)); page.node.normalize?.(); page.node.addContentStream(stream);
  }
  return { bytes: await saveDoc(doc, password), lines: count };
}
