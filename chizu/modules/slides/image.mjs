// 投影片 → PNG。先讓瀏覽器真的排一次版，再把每樣東西照量到的位置畫到畫布上，所以和看到的一樣，也不挑瀏覽器。
import { assetsOf } from './ready.mjs';
import { paint } from './paint.mjs';
import { sceneOf } from './scene.mjs';

const clear = (c) => !c || c === 'transparent' || /,\s*0\)$/.test(c), load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('有一張圖畫不出來')); i.src = src; });
const cut = (s) => (typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : [...s]);
export async function slideCanvas(deck, i, { scale = 2 } = {}) {
  const sc = sceneOf(deck, i), a = await assetsOf([sc]), host = document.createElement('div'); host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${sc.W}px;height:${sc.H}px;overflow:hidden;font-kerning:normal;color:${sc.C.ink};line-height:1.5`; host.innerHTML = paint(sc, a); document.body.append(host);
  try {
    await Promise.all([...host.querySelectorAll('img')].map((x) => x.decode().catch(() => 0))); await fontsFor(host); const c = document.createElement('canvas'); c.width = Math.round(sc.W * scale); c.height = Math.round(sc.H * scale);
    const g = c.getContext('2d'), b = host.getBoundingClientRect(), o = { g, scale, at: (r) => ({ x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }), alpha: 1, lines: [] }; g.scale(scale, scale); g.fillStyle = sc.bg; g.fillRect(0, 0, sc.W, sc.H); g.fontKerning = 'normal';
    for (const el of host.children) { const rot = +(/rotate\(([-\d.]+)deg\)/.exec(el.style.transform)?.[1] || 0); g.save(); if (rot) { el.style.transform = 'none'; const r = o.at(el.getBoundingClientRect()), x = r.x + r.w / 2, y = r.y + r.h / 2; g.translate(x, y); g.rotate((rot * Math.PI) / 180); g.translate(-x, -y); } await draw(el, o); g.restore(); }
    return c;
  } finally { host.remove(); }
}
/** 畫面外的字也要等字體切片下載完，不然第一次會用到替代字 */
async function fontsFor(host) { const jobs = new Map(); for (const el of host.querySelectorAll('*')) { const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(''); if (!t.trim()) continue; const s = getComputedStyle(el), k = `${s.fontStyle} ${s.fontWeight} 20px ${s.fontFamily}`; jobs.set(k, (jobs.get(k) || '') + t); } await Promise.all([...jobs].map(([f, t]) => document.fonts.load(f, t).catch(() => 0))); await document.fonts.ready; }
export async function slidePng(deck, i, opts) { const c = await slideCanvas(deck, i, opts); return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('圖太大，這台裝置存不下來'))), 'image/png')); }

function box(g, r, rad) { const R = Math.min(rad, r.w / 2, r.h / 2); g.beginPath(); if (R > 0) { g.moveTo(r.x + R, r.y); g.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, R); g.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, R); g.arcTo(r.x, r.y + r.h, r.x, r.y, R); g.arcTo(r.x, r.y, r.x + r.w, r.y, R); g.closePath(); } else g.rect(r.x, r.y, r.w, r.h); }
const radius = (cs, r) => (cs.borderTopLeftRadius.endsWith('%') ? (Math.min(r.w, r.h) * parseFloat(cs.borderTopLeftRadius)) / 100 : parseFloat(cs.borderTopLeftRadius) || 0);
async function draw(el, o) {
  const cs = getComputedStyle(el), g = o.g; if (cs.visibility === 'hidden' || cs.display === 'none') return; const alpha = (g.globalAlpha = o.alpha * +cs.opacity), tag = el.tagName.toLowerCase();
  if (tag === 'svg') return drawSvg(el, o, alpha); if (tag === 'img') return drawImg(el, cs, o); if (tag === 'br') return;
  const rects = (cs.display === 'inline' ? [...el.getClientRects()] : [el.getBoundingClientRect()]).map(o.at), stops = cs.backgroundImage.startsWith('linear') ? [...cs.backgroundImage.matchAll(/(rgba?\([^)]*\))\s+([\d.]+)%/g)] : null, round = cs.borderTopLeftRadius === '50%';
  for (const r of rects) {
    const rad = radius(cs, r), path = () => { if (round) { g.beginPath(); g.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2); } else box(g, r, rad); }, sh = /(rgba?\([^)]+\)) ([-\d.]+)px ([-\d.]+)px ([\d.]+)px/.exec(cs.boxShadow);
    if (stops?.length || !clear(cs.backgroundColor)) { g.save(); if (sh) { g.shadowColor = sh[1]; g.shadowOffsetX = sh[2] * o.scale; g.shadowOffsetY = sh[3] * o.scale; g.shadowBlur = sh[4] * o.scale; } if (stops?.length) { const f = g.createLinearGradient(0, r.y, 0, r.y + r.h); stops.forEach(([, c, p]) => f.addColorStop(p / 100, c)); g.fillStyle = f; } else g.fillStyle = cs.backgroundColor; path(); g.fill(); g.restore(); }
    edges(g, r, cs, rad, round);
  }
  const deco = cs.textDecorationLine !== 'none' ? [...o.lines, { over: cs.textDecorationLine.includes('through'), c: cs.textDecorationColor }] : o.lines;
  for (const n of el.childNodes) { if (n.nodeType === 3) drawText(n, cs, { ...o, lines: deco }); else if (n.nodeType === 1) await draw(n, { ...o, alpha, lines: deco }); g.globalAlpha = alpha; }
}
/** 四邊一樣就描一圈（圓角也對），不一樣就各畫各的 */
function edges(g, r, cs, rad, round) {
  const side = (s) => ({ w: cs[`border${s}Style`] === 'none' ? 0 : parseFloat(cs[`border${s}Width`]) || 0, c: cs[`border${s}Color`], d: cs[`border${s}Style`] === 'dashed' }), [t, e, b, l] = ['Top', 'Right', 'Bottom', 'Left'].map(side); if (!(t.w || e.w || b.w || l.w)) return; g.save();
  if (t.w && [e, b, l].every((x) => x.w === t.w && x.c === t.c)) { g.strokeStyle = t.c; g.lineWidth = t.w; if (t.d) g.setLineDash([t.w * 3, t.w * 3]); const q = { x: r.x + t.w / 2, y: r.y + t.w / 2, w: r.w - t.w, h: r.h - t.w }; if (round) { g.beginPath(); g.ellipse(q.x + q.w / 2, q.y + q.h / 2, q.w / 2, q.h / 2, 0, 0, Math.PI * 2); } else box(g, q, Math.max(0, rad - t.w / 2)); g.stroke(); }
  else for (const [x, a] of [[t, [r.x, r.y, r.w, t.w]], [b, [r.x, r.y + r.h - b.w, r.w, b.w]], [l, [r.x, r.y, l.w, r.h]], [e, [r.x + r.w - e.w, r.y, e.w, r.h]]]) if (x.w && !clear(x.c)) { g.fillStyle = x.c; g.fillRect(...a); } g.restore();
}
function drawImg(el, cs, { g, at }) {
  const r = at(el.getBoundingClientRect()), iw = el.naturalWidth, ih = el.naturalHeight; if (!iw || !ih) return; const k = cs.objectFit === 'contain' ? Math.min(r.w / iw, r.h / ih) : Math.max(r.w / iw, r.h / ih), [fx, fy] = cs.objectPosition.split(' ').map((v) => parseFloat(v) / 100), w = iw * k, h = ih * k;
  g.save(); box(g, r, radius(cs, r)); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(el, r.x + (r.w - w) * fx, r.y + (r.h - h) * fy, w, h); g.restore();
}
async function drawSvg(el, o, alpha) {
  const r = o.at(el.getBoundingClientRect()), vb = (el.getAttribute('viewBox') || `0 0 ${r.w} ${r.h}`).split(/[\s,]+/).map(Number), same = Math.abs(vb[2] - r.w) < 1.5 && Math.abs(vb[3] - r.h) < 1.5, pad = same ? 40 : 0, copy = el.cloneNode(true); copy.querySelectorAll('text').forEach((t) => t.remove());
  const cs = getComputedStyle(el); copy.style.cssText = `color:${cs.color}`; copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('viewBox', [vb[0] - pad, vb[1] - pad, vb[2] + pad * 2, vb[3] + pad * 2].join(' ')); copy.setAttribute('width', (r.w + pad * 2) * o.scale); copy.setAttribute('height', (r.h + pad * 2) * o.scale);
  const img = await load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy))); o.g.globalAlpha = alpha; o.g.drawImage(img, r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2); const b = o.at({ left: 0, top: 0, width: 0, height: 0 });
  // 圖表裡的字另外畫：圖片裡的 SVG 用不到網頁載進來的字體
  for (const t of el.querySelectorAll('text')) for (const n of t.querySelector('tspan') ? t.querySelectorAll('tspan') : [t]) { if (!n.textContent.trim() || n.querySelector('tspan')) continue; const s = getComputedStyle(n), p = n.getStartPositionOfChar(0), m = n.getScreenCTM(), g = o.g; g.save(); g.translate(m.a * p.x + m.c * p.y + m.e + b.x, m.b * p.x + m.d * p.y + m.f + b.y); g.rotate(Math.atan2(m.b, m.a) + (n.getRotationOfChar(0) * Math.PI) / 180); const k = Math.hypot(m.a, m.b); g.scale(k, k); g.globalAlpha = alpha * +s.opacity * +s.fillOpacity; g.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; g.textBaseline = 'alphabetic'; if (s.stroke !== 'none' && /stroke/.test(s.paintOrder)) { g.strokeStyle = s.stroke; g.lineWidth = parseFloat(s.strokeWidth); g.lineJoin = 'round'; g.strokeText(n.textContent, 0, 0); } g.fillStyle = s.fill; g.fillText(n.textContent, 0, 0); g.restore(); }
}
function drawText(node, cs, o) {
  const s = node.data; if (!s.trim()) return; const g = o.g, range = document.createRange(), size = parseFloat(cs.fontSize), track = parseFloat(cs.letterSpacing) || 0, whole = !track || 'letterSpacing' in g; g.save(); g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color; g.textBaseline = 'alphabetic'; if (track && whole) g.letterSpacing = cs.letterSpacing;
  const m = g.measureText('國x'), asc = m.fontBoundingBoxAscent, up = asc / (asc + m.fontBoundingBoxDescent), rows = []; let i = 0;
  for (const ch of cut(s)) { range.setStart(node, i); range.setEnd(node, (i += ch.length)); if (/^[\n\u200b]$/.test(ch)) continue; const r = [...range.getClientRects()].filter((q) => q.width > 0).pop(); if (!r) continue; const q = o.at(r), last = rows[rows.length - 1]; if (last && Math.abs(last.y - q.y) < q.h * 0.4 && q.x >= last.x) { last.t += ch; last.w = q.x + q.w - last.x; last.chars.push([ch, q.x]); } else rows.push({ t: ch, x: q.x, y: q.y, w: q.w, h: q.h, chars: [[ch, q.x]] }); }
  for (const r of rows) { const y = r.y + r.h * up; if (whole) g.fillText(r.t, r.x, y); else for (const [ch, x] of r.chars) g.fillText(ch, x, y); for (const l of o.lines) { g.fillStyle = l.c; const h = Math.max(1, size * 0.06); g.fillRect(r.x, l.over ? y - size * 0.3 : y + size * 0.16, r.w, h); g.fillStyle = cs.color; } } g.restore();
}
