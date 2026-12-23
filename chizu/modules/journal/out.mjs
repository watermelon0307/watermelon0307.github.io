// 匯出：把一頁畫成圖。先在畫面外排好同一頁，再照每個字真正的位置畫到 canvas，換行才會和看到的一樣。
import { html, render } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { PageView, W, H, photoRect, filterOf } from './page.mjs';
import { paperOf, artURL, texture, washOf } from './papers.mjs';
import { layers } from './dusk.mjs';
import { frameGeo } from './tapes.mjs';
import { styleOf, wakeFonts } from './styles.mjs';
import { drawStamp } from './stamps.mjs';

const tick = () => new Promise((ok) => { const t = setTimeout(ok, 90); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); ok(); })); });       // 分頁在背景時 rAF 不會來
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
async function imageOf(src) { const im = new Image(); im.src = src; await im.decode(); return im; }
const NS = 'xmlns="http://www.w3.org/2000/svg"', withNS = (s) => (s.includes('xmlns=') ? s : s.replace('<svg', `<svg ${NS}`)), urlOf = (s) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);

// ---------- 紙 ----------
async function drawPaper(c, page) {
  const p = paperOf(page.paper); c.fillStyle = p.base; c.fillRect(0, 0, W, H); const [t, w, a] = await Promise.all([p.tex ? texture(p.tex) : null, washOf(p.id), artURL(p.id) ? imageOf(artURL(p.id)) : null]);
  if (t) for (let y = 0; y < H; y += 200) for (let x = 0; x < W; x += 200) c.drawImage(t.canvas, x, y, 200, 200); if (w) c.drawImage(w.canvas, 0, 0, W, H); if (a) c.drawImage(a, 0, 0, W, H);
}

// ---------- 字 ----------
const rise = new Map();
/** 這種字的基線離字框上緣多遠。直接問排版引擎，和畫面差不到半個像素 */
function ascentOf(cs) {
  const key = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' '); if (rise.has(key)) return rise.get(key);
  const d = document.createElement('div'); d.style.cssText = `position:fixed;left:-9999px;top:0;white-space:nowrap;line-height:2`; Object.assign(d.style, { fontStyle: cs.fontStyle, fontWeight: cs.fontWeight, fontSize: cs.fontSize, fontFamily: cs.fontFamily }); d.innerHTML = 'x<i style="display:inline-block;width:0;height:0"></i>'; document.body.append(d); const r = document.createRange(); r.selectNodeContents(d.firstChild); const v = d.lastChild.getBoundingClientRect().bottom - r.getBoundingClientRect().top; d.remove(); rise.set(key, v); return v;
}
const LATIN = /[\u0021-\u024f\u2018-\u201d]/, TURN = /[「」『』（）()《》〈〉【】—…～ー\-]/, CORNER = /[、。，．]/;
/** 一段字切成一次畫的單位：英數字整個字一起，中文一個一個 */
function pieces(text) { const out = []; let i = 0; while (i < text.length) { let j = i + (text.codePointAt(i) > 0xffff ? 2 : 1); if (LATIN.test(text[i])) while (j < text.length && LATIN.test(text[j])) j++; out.push([i, j]); i = j; } return out; }
function drawWords(c, tx, box) {
  const walk = document.createTreeWalker(tx, NodeFilter.SHOW_TEXT), range = document.createRange(); let n;
  while ((n = walk.nextNode())) {
    if (!n.data.trim() || n.parentElement.closest('svg')) continue; const cs = getComputedStyle(n.parentElement), size = parseFloat(cs.fontSize), up = ascentOf(cs), vert = cs.writingMode.startsWith('vertical'), spaced = parseFloat(cs.letterSpacing) > 0; let o = 1, li = null; for (let p = n.parentElement; p && !p.classList.contains('jn-el'); p = p.parentElement) { o *= +getComputedStyle(p).opacity; if (p.classList.contains('is-done')) li = p; }
    c.save(); c.globalAlpha *= o; c.fillStyle = cs.color; c.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`; const strike = new Map();
    const put = (a, b) => {
      range.setStart(n, a); range.setEnd(n, b); const rs = range.getClientRects(); if (!rs.length) return; if (rs.length > 1 && b - a > 1) { for (let i = a; i < b; i++) put(i, i + 1); return; }                                         // 太長的英文字被切成兩行
      const r = rs[0], s = n.data.slice(a, b), x = r.left - box.left, y = r.top - box.top; if (!s.trim()) return; if (li) { const k = Math.round(r.top), q = strike.get(k) || [x, x + r.width, y + r.height * 0.54]; q[0] = Math.min(q[0], x); q[1] = Math.max(q[1], x + r.width); strike.set(k, q); }
      if (!vert) return c.fillText(s, x, y + up); c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.translate(x + r.width / 2, y + r.height / 2); if (LATIN.test(s) || TURN.test(s)) c.rotate(Math.PI / 2); else if (CORNER.test(s)) c.translate(size * 0.58, -size * 0.58); c.fillText(s, 0, 0); c.restore();
    };
    for (const [a, b] of pieces(n.data)) if (spaced && b - a > 1) for (let i = a; i < b; i++) put(i, i + 1); else put(a, b);
    if (strike.size) { c.lineWidth = 0.8; c.strokeStyle = cs.color; for (const [a, b, y] of strike.values()) { c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); } } c.restore();
  }
}

// ---------- 照片 ----------
async function drawPhoto(c, el, K) {
  const g = frameGeo(el.frame, el.w, el.h), b = await blobs.blob(el.blob), lift = (on) => { c.shadowColor = on ? 'rgba(74,52,32,.3)' : 'transparent'; c.shadowBlur = on ? 3.4 * K : 0; c.shadowOffsetY = on ? 1 * K : 0; };
  if (g.shadow) { lift(true); c.fillStyle = g.paper || '#EDE7DD'; c.fill(new Path2D(g.out || g.clip)); lift(false); } else if (g.out) { c.fillStyle = g.paper || '#fff'; c.fill(new Path2D(g.out)); }
  c.save(); const clip = new Path2D(g.clip); c.clip(clip); c.fillStyle = '#EDE7DD'; c.fill(clip); const p = photoRect(el, g.box), m = filterOf(el.look);
  if (b) { const url = URL.createObjectURL(b); try { let im = await imageOf(url); if (m) { const [bx, by, bw, bh] = g.box, t = canvasOf(bw * K, bh * K), x = t.getContext('2d'); x.scale(K, K); x.drawImage(im, p.x - bx, p.y - by, p.w, p.h); tint(x, t, m); c.drawImage(t, bx, by, bw, bh); im = null; } else c.drawImage(im, p.x, p.y, p.w, p.h); } catch { /* 這張打不開就留底色，其他的照樣匯出 */ } finally { URL.revokeObjectURL(url); } }
  c.restore(); if (g.over) c.drawImage(await imageOf(urlOf(`<svg ${NS} width="${el.w * K}" height="${el.h * K}" viewBox="0 0 ${el.w} ${el.h}" fill="none">${g.over}</svg>`)), 0, 0, el.w, el.h);
}
function tint(x, t, m) { const d = x.getImageData(0, 0, t.width, t.height), a = d.data; for (let i = 0; i < a.length; i += 4) { const r = a[i], g = a[i + 1], b = a[i + 2]; a[i] = m[0] * r + m[1] * g + m[2] * b + m[3] * 255; a[i + 1] = m[4] * r + m[5] * g + m[6] * b + m[7] * 255; a[i + 2] = m[8] * r + m[9] * g + m[10] * b + m[11] * 255; } x.putImageData(d, 0, 0); }

// ---------- 一整頁 ----------
const M = 26;                                                                          // 圖案會超出自己的框一點（影子、葉子、撕邊），外面多留一圈
/** 畫一頁。K＝放大幾倍（3 倍＝1200×1680） */
export async function pageCanvas(page, K = 3) {
  const host = document.createElement('div'); host.className = 'jn-outbox'; host.setAttribute('aria-hidden', 'true'); document.body.append(host); const out = canvasOf(W * K, H * K), c = out.getContext('2d'); c.scale(K, K);
  try {
    await wakeFonts([...new Set((page.elements || []).map((e) => e.font).filter(Boolean)), styleOf(page.style).pen, styleOf(page.style).small, styleOf(page.style).num]).catch(() => {});
    render(html`<${PageView} page=${page} w=${W} mode="out" />`, host); await tick(); await document.fonts?.ready; await tick(); const root = host.querySelector('.jn-page'), nodes = [...root.querySelectorAll(':scope > .jn-el')]; for (const n of nodes) n.style.transform = 'none'; await drawPaper(c, page);
    let pile = ''; const flush = async () => { if (!pile) return; const s = pile; pile = ''; c.drawImage(await imageOf(urlOf(`<svg ${NS} width="${W * K}" height="${H * K}" viewBox="0 0 ${W} ${H}">${s}</svg>`)), 0, 0, W, H); };
    const byId = new Map(layers(page.elements || [], paperOf(page.paper), page.style).map(([e]) => [e.id, e]));
    for (const n of nodes) {
      const el = byId.get(n.dataset.el); if (!el || el.hide || (el.t === 'photo' && !el.blob)) continue; const pics = [...n.querySelectorAll('.jn-svg, .jn-mk')], words = [...n.querySelectorAll('.jn-tx')].filter((x) => x.textContent.trim()), lift = n.querySelector('.has-lift, .has-edge'), t = `translate(${el.x} ${el.y})${el.r ? ` rotate(${el.r} ${el.w / 2} ${el.h / 2})` : ''}${el.flip ? ` translate(${el.w} 0) scale(-1 1)` : ''}`;
      // 沒有字、沒有影子的線條和圖案先疊著，一次畫完快很多
      if (!words.length && !lift && el.t !== 'photo' && el.t !== 'stamp') { pile += pics.map((p) => `<g transform="${t}"${el.o != null ? ` opacity="${+el.o}"` : ''}>${withNS(p.innerHTML)}</g>`).join(''); continue; }
      await flush(); c.save(); if (el.o != null) c.globalAlpha = +el.o; c.translate(el.x + el.w / 2, el.y + el.h / 2); if (el.r) c.rotate((el.r * Math.PI) / 180); if (el.flip) c.scale(-1, 1); c.translate(-el.w / 2, -el.h / 2); const box = n.getBoundingClientRect();
      if (el.t === 'photo') await drawPhoto(c, el, K);
      else if (el.t === 'stamp') { const s = canvasOf(1, 1); s.style.width = el.w + 'px'; await drawStamp(s, el, el.date || page.date, K); c.drawImage(s, 0, 0, el.w, el.h); }
      for (const p of pics) { const r = p.getBoundingClientRect(), g = p.firstElementChild; if (!g) continue; const w = +g.getAttribute('width') || r.width, h = +g.getAttribute('height') || r.height, up = p.classList.contains('has-lift') ? [1.6, 1] : p.classList.contains('has-edge') ? [0.9, 0.7] : null; if (up) { c.shadowColor = 'rgba(74,52,32,.28)'; c.shadowBlur = up[0] * 2 * K; c.shadowOffsetY = up[1] * K; } c.drawImage(await imageOf(urlOf(`<svg ${NS} width="${(w + 2 * M) * K}" height="${(h + 2 * M) * K}" viewBox="${-M} ${-M} ${w + 2 * M} ${h + 2 * M}">${withNS(p.innerHTML)}</svg>`)), r.left - box.left - M, r.top - box.top - M, w + 2 * M, h + 2 * M); c.shadowColor = 'transparent'; }
      for (const tx of words) drawWords(c, tx, box); c.restore();
    }
    await flush(); return out;
  } finally { render(null, host); host.remove(); }
}
export const toBlob = (c, type = 'image/png', q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('這張圖太大，這台裝置存不下來。'))), type, q));
export const pageImage = async (page, { k = 3.6, type = 'image/png' } = {}) => toBlob(await pageCanvas(page, k), type, 0.9);

// ---------- 一個月一張長圖 ----------
/** 每天一頁，照日期排兩欄或三欄 */
export async function monthImage(pages, { title, sub = '', style = 'cream', onStep, signal } = {}) {
  const st = styleOf(style), n = pages.length, cols = n < 2 ? 1 : n > 14 ? 3 : 2, width = 1080, pad = 56, gap = 28, cw = cols === 1 ? 720 : (width - 2 * pad - gap * (cols - 1)) / cols, ch = (cw * H) / W, head = 250, rows = Math.ceil(n / cols), out = canvasOf(width, head + rows * (ch + gap) + pad), c = out.getContext('2d');
  c.fillStyle = st.tint; c.fillRect(0, 0, out.width, out.height); await wakeFonts([st.num, st.pen]).catch(() => {}); await document.fonts?.load("200 90px 'JN Jost'").catch(() => {}); c.fillStyle = st.ink; c.font = "200 104px 'JN Jost','Noto Sans TC',sans-serif"; c.fillText(title, pad - 4, 152); c.fillStyle = st.soft; c.font = "300 26px 'JN Jost','Noto Sans TC','PingFang TC',sans-serif"; c.fillText(sub, pad, 200);
  for (let i = 0; i < n; i++) {
    if (signal?.aborted) throw new Error('停下來了'); const p = await pageCanvas(pages[i], cw / W), x = (cols === 1 ? (width - cw) / 2 : pad + (i % cols) * (cw + gap)), y = head + Math.floor(i / cols) * (ch + gap); c.save(); c.shadowColor = 'rgba(74,52,32,.22)'; c.shadowBlur = 18; c.shadowOffsetY = 6; c.drawImage(p, x, y, cw, ch); c.restore(); onStep?.(i + 1, n);
  } return toBlob(out, 'image/jpeg', 0.9);
}

// ---------- PDF ----------
const enc = new TextEncoder(), hex = (s) => '<FEFF' + [...s].flatMap((ch) => { const u = []; for (let i = 0; i < ch.length; i++) u.push(ch.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase()); return u; }).join('') + '>';
/** 一頁一張圖的 PDF。imgs：[{ bytes, w, h }]；紙張是 A5 差不多大，5:7 */
export function pdfOf(imgs, title = '手帳') {
  const parts = [], at = [], n = imgs.length; let len = 0; const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }, obj = (i, head, body) => { at[i] = len; put(`${i} 0 obj\n${head}\n`); if (body) { put('stream\n'); put(body); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n'); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${n} /Kids [${imgs.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`); obj(3, `<< /Title ${hex(title)} >>`);
  imgs.forEach((m, i) => { const a = 4 + i * 3, w = 420, h = Math.round((w * m.h) / m.w), s = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /I Do Q`); obj(a, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${a + 1} 0 R /Resources << /XObject << /I ${a + 2} 0 R >> >> >>`); obj(a + 1, `<< /Length ${s.length} >>`, s); obj(a + 2, `<< /Type /XObject /Subtype /Image /Width ${m.w} /Height ${m.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${m.bytes.length} >>`, m.bytes); });
  const start = len, total = 4 + n * 3; put(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF`); return new Blob(parts, { type: 'application/pdf' });
}
/** 整本成 PDF。draws：每一頁怎麼畫（封面、內頁都一樣是回傳 canvas 的函式） */
export async function bookPDF(draws, title, { onStep, signal } = {}) {
  const imgs = []; for (const d of draws) { if (signal?.aborted) throw new Error('停下來了'); const c = await d(), b = await toBlob(c, 'image/jpeg', 0.88); imgs.push({ bytes: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height }); c.width = c.height = 1; onStep?.(imgs.length, draws.length); } return pdfOf(imgs, title);
}
