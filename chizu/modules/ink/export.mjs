// 把手寫頁變成檔案：PNG、SVG、PDF（向量，放大不糊）、一小張縮圖。底圖（PDF 頁、圖片）會一起放進去。
import { Look, paintPage, orderOf } from './engine/paint.mjs';
import { marksOf, rowsOf } from './engine/paper.mjs';
import { brushOf, widthOf } from './engine/pens.mjs';
import { isText, pathOf, corePathOf, forceOf, leanOf, textLines, boxOfAll, LEAD } from './engine/strokes.mjs';

const looks = new Map();
/** 不在畫面上也能用的顏色表。匯出一律用白紙黑字，除非那一頁自己選了深色 */
export function lookFor(tone = 'white') {
  const key = tone === 'dark' ? 'dark' : tone === 'here' ? 'here' : 'white'; let l = looks.get(key);
  if (!l) { const n = document.createElement('i'); n.setAttribute('aria-hidden', 'true'); n.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;visibility:hidden'; document.body.append(n); l = new Look(n); l.node = n; looks.set(key, l); }
  if (key !== 'here') { l.node.dataset.mode = key === 'dark' ? 'dark' : 'light'; l.node.dataset.theme = document.documentElement.dataset.theme || ''; }
  l.refresh(); return l;
}
const toneOf = (page, tone) => tone || (page.tone === 'dark' ? 'dark' : 'white');
const backdrop = async (page, width) => (page.bg ? (await import('./backdrop.mjs')).paintBackdrop(page, width) : null);
export const blobOf = (canvas, type = 'image/png', q) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('這張圖太大，瀏覽器存不起來。改成匯出 PDF，或把紙分成幾頁。'))), type, q));

export async function toCanvas(page, { width = 1600, tone, paper = true, fill = true } = {}) {
  const c = document.createElement('canvas'), h = (rowsOf(page) * width) / 1000, k = Math.min(1, 16000 / h, Math.sqrt(16e6 / (width * h))); width = Math.round(width * k); c.width = width; c.height = Math.round((rowsOf(page) * width) / 1000);
  const g = c.getContext('2d'); if (!g) throw new Error('這台裝置現在的記憶體不夠，關掉一些分頁再試一次。'); paintPage(g, page, { width, look: lookFor(toneOf(page, tone)), paper, fill, bg: await backdrop(page, width) }); return c;
}
export const toImage = async (page, o) => blobOf(await toCanvas(page, o));
/** 只有選到的那幾筆，四周留一點邊（給模型看、放進筆記用） */
export async function cropImage(strokes, { pad = 24, max = 1500, tone = 'white' } = {}) {
  const b = boxOfAll(strokes); if (!b) return null; const k = Math.min(3, max / (Math.max(b.w, b.h) + pad * 2)), c = document.createElement('canvas'), look = lookFor(tone); c.width = Math.ceil((b.w + pad * 2) * k); c.height = Math.ceil((b.h + pad * 2) * k);
  const g = c.getContext('2d'), { drawStroke } = await import('./engine/paint.mjs'); g.fillStyle = look.paper; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, (pad - b.x) * k, (pad - b.y) * k); for (const s of orderOf(strokes)) drawStroke(g, s, look, { k }); return blobOf(c);
}

// ---------- SVG ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), n2 = (v) => Math.round(v * 100) / 100;
// 格線的顏色是半透明的，只取前三個數字會變成全黑：先跟底下的紙混好
const nums = (rgb) => (rgb || '').match(/[\d.]+/g), hex = (rgb, under) => { const v = nums(rgb), a = under ? +(v?.[3] ?? 1) : 1, u = a < 1 && nums(under); return v ? '#' + v.slice(0, 3).map((x, i) => Math.round(u ? +x * a + +u[i] * (1 - a) : +x).toString(16).padStart(2, '0')).join('') : '#333333'; };
/** 一筆要畫成哪幾塊：PDF 和 SVG 共用。[{ d, color, alpha, width? }] */
export function inkParts(s, look) {
  const br = brushOf(s.b), color = hex(look.color(s.b, s.c)); if (br.flat) return [{ d: pathOf(s), color, alpha: br.alpha, width: widthOf(s) }];
  if (br.grain) { const f = forceOf(s), l = leanOf(s); return [{ d: pathOf(s), color, alpha: n2((0.42 + f * 0.3) * (1 - l * 0.42)) }, { d: corePathOf(s), color, alpha: n2(Math.min(0.6, f * 0.7) * (1 - l * 0.85)) }]; }
  return [{ d: pathOf(s), color, alpha: br.alpha }];
}
export async function toSVG(page, { tone, paper = true, fill = true } = {}) {
  const look = lookFor(toneOf(page, tone)), H = n2(rowsOf(page)), line = hex(look.line, look.paper), strong = hex(look.lineStrong, look.paper), out = []; if (fill) out.push(`<rect width="1000" height="${H}" fill="${hex(look.paper)}"/>`);
  if (page.bg) { const c = await backdrop(page, 1600); out.push(`<image width="1000" height="${H}" preserveAspectRatio="none" href="${toURL(c)}"/>`); } else if (paper && page.paper) {
    const m = marksOf(page.paper, rowsOf(page)); for (const st of [false, true]) { const l = m.lines.filter((x) => !!x[4] === st); if (l.length) out.push(`<path d="${l.map(([a, b, c, d]) => `M${n2(a)} ${n2(b)}L${n2(c)} ${n2(d)}`).join('')}" stroke="${st ? strong : line}" stroke-width="1.1" fill="none"/>`); }
    if (m.dots) out.push(`<defs><pattern id="d" width="${m.dots}" height="${m.dots}" patternUnits="userSpaceOnUse"><circle cx="${m.dots / 2}" cy="${m.dots / 2}" r="1.6" fill="${strong}"/></pattern></defs><rect x="${m.dots / 2}" y="${m.dots / 2}" width="${1000 - m.dots}" height="${H - m.dots}" fill="url(#d)"/>`);
    for (const [x, y, s] of m.boxes) out.push(`<rect x="${n2(x)}" y="${n2(y)}" width="${s}" height="${s}" rx="4" fill="none" stroke="${strong}" stroke-width="1.5"/>`); for (const w of m.words) out.push(`<text x="${w.x}" y="${n2(w.y)}" font-size="${w.size}" font-family="sans-serif" fill="${hex(look.words)}">${esc(w.text)}</text>`);
  }
  for (const s of orderOf(page.strokes || [])) {
    if (isText(s)) { textLines(s, look.font).forEach((t, i) => t && out.push(`<text x="${n2(s.x)}" y="${n2(s.y + s.s * (1.08 + i * LEAD))}" font-size="${s.s}" font-family="sans-serif" fill="${hex(look.color('pen', s.c))}">${esc(t)}</text>`)); continue; }
    for (const p of inkParts(s, look)) out.push(p.width ? `<path d="${p.d}" fill="none" stroke="${p.color}" stroke-width="${p.width}" stroke-linejoin="round" opacity="${p.alpha}"/>` : `<path d="${p.d}" fill="${p.color}"${p.alpha < 1 ? ` opacity="${p.alpha}"` : ''}/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ${H}" width="1000" height="${H}">${out.join('')}</svg>`;
}
const toURL = (c) => { if (c.toDataURL) return c.toDataURL('image/jpeg', 0.88); const k = document.createElement('canvas'); k.width = c.naturalWidth || c.width; k.height = c.naturalHeight || c.height; k.getContext('2d').drawImage(c, 0, 0); return k.toDataURL('image/jpeg', 0.88); };

// ---------- PDF ----------
/** 好幾頁 → 一個 PDF。筆跡是向量；打的字用遮罩圖（不用附字型檔，任何裝置開起來都一樣） */
export async function toPDF(pages, { title = '手寫', onProgress } = {}) {
  const pdf = new Pdf(), ids = [], tree = pdf.next(), f = 595.28 / 1000;
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i], look = lookFor(toneOf(page)), H = rowsOf(page), res = { images: [], alphas: new Set() }, out = [`${n2(f * 10000) / 10000} 0 0 ${-n2(f * 10000) / 10000} 0 ${n2(H * f)} cm`]; onProgress?.(i + 1, pages.length); await new Promise((r) => setTimeout(r));
    const rgb = (h) => [1, 3, 5].map((k) => n2(parseInt(h.slice(k, k + 2), 16) / 255)).join(' '), gs = (a, mul) => { const k = `A${Math.round(a * 100)}${mul ? 'm' : ''}`; res.alphas.add(k); return `/${k} gs`; }, pic = async (image, x, y, w, h) => { const name = `I${res.images.length}`; res.images.push([name, await image]); out.push(`q ${n2(w)} 0 0 ${-n2(h)} ${n2(x)} ${n2(y + h)} cm /${name} Do Q`); };
    out.push(`${rgb(hex(look.paper))} rg 0 0 1000 ${n2(H)} re f`);
    const words = (text, size, color) => pdf.mask(text, size, look.font, color.replace('#', ''));
    if (page.bg) await pic(pdf.jpeg(await backdrop(page, 1700)), 0, 0, 1000, H); else if (page.paper) {
      const m = marksOf(page.paper, H); out.push('1 w'); for (const st of [false, true]) { out.push(`${rgb(hex(st ? look.lineStrong : look.line, look.paper))} RG`); for (const [a, b, c, d, s] of m.lines) if (!!s === st) out.push(`${n2(a)} ${n2(b)} m ${n2(c)} ${n2(d)} l S`); }
      if (m.dots) { out.push(`${rgb(hex(look.lineStrong, look.paper))} RG 1 J 3 w`); for (let y = m.dots; y < H; y += m.dots) out.push(`[0 ${m.dots}] 0 d ${m.dots} ${y} m ${1000 - m.dots} ${y} l S`); out.push('[] 0 d 0 J'); }
      for (const [x, y, s] of m.boxes) out.push(`1.4 w ${n2(x)} ${n2(y)} ${s} ${s} re S`); for (const w of m.words) { const t = words(w.text, w.size, hex(look.words)); await pic(t.image, w.x, w.y - w.size * 1.08, t.w, t.h); }
    }
    for (const s of orderOf(page.strokes || [])) {
      if (isText(s)) { const list = textLines(s, look.font); for (let n = 0; n < list.length; n++) if (list[n]) { const t = words(list[n], s.s, hex(look.color('pen', s.c))); await pic(t.image, s.x, s.y + s.s * n * LEAD, t.w, t.h); } continue; }
      for (const p of inkParts(s, look)) out.push(gs(p.alpha, !!p.width), p.width ? `${rgb(p.color)} RG ${n2(p.width)} w 1 j ${ops(p.d)} S` : `${rgb(p.color)} rg ${ops(p.d)} f`);
    }
    const body = await pdf.stream(out.join('\n')); const ext = [...res.alphas].map((k) => { const a = parseInt(k.slice(1), 10) / 100; return `/${k} << /ca ${a} /CA ${a}${k.endsWith('m') ? ' /BM /Multiply' : ''} >>`; }).join(' ');
    ids.push(pdf.add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 595.28 ${n2(H * f)}] /Contents ${body} 0 R /Resources << /ExtGState << ${ext} >> /XObject << ${res.images.map(([k, id]) => `/${k} ${id} 0 R`).join(' ')} >> >> >>`));
  }
  pdf.add(`<< /Type /Pages /Count ${ids.length} /Kids [${ids.map((i) => `${i} 0 R`).join(' ')}] >>`, tree); return pdf.finish(tree, title);
}
/** SVG 的路徑 → PDF 的指令（二次曲線換成三次） */
export function ops(d) {
  const t = d.match(/[MLQCZ]|-?\d*\.?\d+(?:e-?\d+)?/g) || [], out = []; let i = 0, x = 0, y = 0, cmd = ''; const num = () => +t[i++];
  while (i < t.length) {
    if (/[MLQCZ]/.test(t[i])) cmd = t[i++]; if (cmd === 'Z') { out.push('h'); continue; }
    if (cmd === 'M' || cmd === 'L') { x = num(); y = num(); out.push(`${x} ${y} ${cmd === 'M' ? 'm' : 'l'}`); if (cmd === 'M') cmd = 'L'; }
    else if (cmd === 'Q') { const a = num(), b = num(), u = num(), v = num(); out.push(`${n2(x + ((a - x) * 2) / 3)} ${n2(y + ((b - y) * 2) / 3)} ${n2(u + ((a - u) * 2) / 3)} ${n2(v + ((b - v) * 2) / 3)} ${u} ${v} c`); x = u; y = v; }
    else { const v = Array.from({ length: 6 }, num); out.push(v.join(' ') + ' c'); [x, y] = v.slice(4); }
  }
  return out.join('\n');
}
const enc = new TextEncoder();
async function deflate(bytes) { if (typeof CompressionStream === 'undefined') return null; return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); }
class Pdf {
  constructor() { this.objects = []; this.masks = new Map(); }
  next() { this.objects.push(null); return this.objects.length; }
  add(body, id = this.next()) { this.objects[id - 1] = typeof body === 'string' ? [enc.encode(body)] : body; return id; }
  async stream(data, dict = '') { const raw = typeof data === 'string' ? enc.encode(data) : data, zip = await deflate(raw), bytes = zip || raw; return this.add([enc.encode(`<< ${dict} /Length ${bytes.length}${zip ? ' /Filter /FlateDecode' : ''} >>\nstream\n`), bytes, enc.encode('\nendstream')]); }
  async jpeg(pic) { const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(pic, 0, 0); const bytes = new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.86)).arrayBuffer()); return this.add([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`), bytes, enc.encode('\nendstream')]); }
  // 一行字 → 單色圖加透明遮罩
  mask(text, size, font, color) {
    const key = `${text} ${size} ${color}`, had = this.masks.get(key); if (had) return had; const k = Math.max(2, 72 / size), c = document.createElement('canvas'), g = c.getContext('2d'); g.font = `${size * k}px ${font}`; c.width = Math.ceil(g.measureText(text).width) + 4; c.height = Math.ceil(size * k * LEAD); g.font = `${size * k}px ${font}`; g.fillText(text, 0, size * k * 1.08);
    const px = g.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3];
    const image = this.stream(a, `/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceGray /BitsPerComponent 8`).then((m) => this.stream(Uint8Array.from(color.match(/../g).map((x) => parseInt(x, 16))), `/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask ${m} 0 R`)), got = { image, w: c.width / k, h: c.height / k }; this.masks.set(key, got); return got;
  }
  finish(tree, title) {
    const cat = this.add(`<< /Type /Catalog /Pages ${tree} 0 R >>`), utf = [...`\ufeff${title}`].flatMap((ch) => [...ch].length ? Array.from({ length: ch.length }, (_, i) => ch.charCodeAt(i).toString(16).padStart(4, '0')) : []).join(''), info = this.add(`<< /Title <${utf}> /Producer (CHIZU) >>`), parts = [enc.encode('%PDF-1.5\n%\u00e2\u00e3\n')], at = []; let n = parts[0].length;
    const put = (b) => { parts.push(b); n += b.length; }; this.objects.forEach((o, i) => { at.push(n); put(enc.encode(`${i + 1} 0 obj\n`)); for (const b of o) put(b); put(enc.encode('\nendobj\n')); }); const start = n;
    put(enc.encode(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((x) => String(x).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${at.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${start}\n%%EOF`)); return new Blob(parts, { type: 'application/pdf' });
  }
}
