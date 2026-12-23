// 兩支筆：螢幕與 PNG 用瀏覽器的 canvas，SVG 用這裡的 SvgPen。介面一樣，所以同一段繪圖程式能輸出兩種格式。
//   const pen = new SvgPen(); 畫圖(pen); pen.toString({ x, y, w, h, title, background })
// 圖示從 icons/sprite.svg 取出路徑來畫（canvas 不能用 <use>）：先 loadIcons()，好了之後 drawIcon 才有東西。
const SPRITE = new URL('../icons/sprite.svg', import.meta.url).href;
export const spriteUrl = (name) => SPRITE + '#' + name;

// ---------- 圖示 ----------
const icons = new Map();
let sheet = '', loading = null;
export const iconsReady = () => !!sheet;
export function loadIcons() {
  loading ||= fetch(SPRITE).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then((t) => { sheet = t; }).catch(() => { loading = null; });       // 離線拿不到：這次先沒有圖示，下次再試
  return loading;
}
const BOX = 24;                                                                  // sprite 裡的圖示全部是 24×24 的線條
export function iconPaths(name) {
  if (!sheet || !isIconName(name)) return null;
  if (icons.has(name)) return icons.get(name);
  const from = sheet.indexOf(`<symbol id="${name}"`), body = from < 0 ? '' : sheet.slice(from, sheet.indexOf('</symbol>', from)), list = [...body.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
  icons.set(name, list.length ? { list } : null);
  return icons.get(name);
}
export const isIconName = (s) => typeof s === 'string' && /^[a-z][a-z0-9-]*$/.test(s);

// 以 (x, y) 為中心畫一個圖示；表情符號就當文字畫。theme 用到字型與圖示線條的粗細
export function drawIcon(pen, name, x, y, size, color, theme) {
  if (!name) return;
  if (!isIconName(name)) {
    pen.font = `400 ${size * 0.92}px ${theme?.font.ui || 'sans-serif'}`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = color;
    pen.fillText([...String(name)].slice(0, 8).join(''), x, y + size * 0.05);
    return;
  }
  const icon = iconPaths(name), k = size / BOX, line = theme?.stroke || 1.75, left = x - size / 2, top = y - size / 2;
  if (!icon) return;
  if (pen.strokeD) { pen.strokeD(icon.list, left, top, k, color, line); return; }
  // 每一段要各自解析再合起來：有些段落用相對座標開頭，直接把字串接在一起會跑掉
  if (!icon.path) { icon.path = new Path2D(); for (const d of icon.list) icon.path.addPath(new Path2D(d)); }
  pen.save(); pen.translate(left, top); pen.scale(k, k); pen.setLineDash([]); pen.strokeStyle = color; pen.lineWidth = line; pen.lineCap = pen.lineJoin = 'round'; pen.stroke(icon.path); pen.restore();
}

// ---------- SVG 筆：只做我們用得到的 canvas 介面（等比縮放、平移，沒有旋轉） ----------
const num = (v) => String(Math.round(v * 100) / 100);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const START = { globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', font: '400 10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', dash: [] };
const ANCHOR = { center: 'middle', right: 'end', end: 'end' };

export class SvgPen {
  constructor() { Object.assign(this, START, { out: [], d: '', k: 1, ox: 0, oy: 0, stack: [] }); }
  save() { this.stack.push({ k: this.k, ox: this.ox, oy: this.oy, ...Object.fromEntries(Object.keys(START).map((n) => [n, this[n]])) }); }
  restore() { Object.assign(this, this.stack.pop()); }
  translate(x, y) { this.ox += x * this.k; this.oy += y * this.k; }
  scale(k) { this.k *= k; }
  x(v) { return num(v * this.k + this.ox); }
  y(v) { return num(v * this.k + this.oy); }

  beginPath() { this.d = ''; }
  moveTo(x, y) { this.d += `M${this.x(x)} ${this.y(y)}`; }
  lineTo(x, y) { this.d += `${this.d ? 'L' : 'M'}${this.x(x)} ${this.y(y)}`; }
  quadraticCurveTo(a, b, x, y) { this.d += `Q${this.x(a)} ${this.y(b)} ${this.x(x)} ${this.y(y)}`; }
  bezierCurveTo(a, b, c, d, x, y) { this.d += `C${this.x(a)} ${this.y(b)} ${this.x(c)} ${this.y(d)} ${this.x(x)} ${this.y(y)}`; }
  closePath() { this.d += 'Z'; }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  arc(x, y, r, from, to, back = false) {
    let turn = to - from; const full = 2 * Math.PI;
    if (back ? turn <= -full : turn >= full) turn = back ? -full : full; else turn = back ? -(((-turn % full) + full) % full) : ((turn % full) + full) % full;
    const R = num(r * this.k), at = (t) => [x + r * Math.cos(t), y + r * Math.sin(t)], steps = Math.max(1, Math.ceil(Math.abs(turn) / 3)), sweep = back ? 0 : 1;
    const a = at(from);
    if (this.d && !this.d.endsWith('Z')) this.lineTo(...a); else this.moveTo(...a);
    for (let i = 1; i <= steps; i++) { const p = at(from + (turn * i) / steps); this.d += `A${R} ${R} 0 0 ${sweep} ${this.x(p[0])} ${this.y(p[1])}`; }
  }
  roundRect(x, y, w, h, r) {
    const [a, b, c, d] = (Array.isArray(r) ? (r.length === 1 ? [r[0], r[0], r[0], r[0]] : r) : [r, r, r, r]).map((v) => Math.min(v, w / 2, h / 2));
    const corner = (q, px, py) => { if (q) this.d += `A${num(q * this.k)} ${num(q * this.k)} 0 0 1 ${this.x(px)} ${this.y(py)}`; };
    this.moveTo(x + a, y); this.lineTo(x + w - b, y); corner(b, x + w, y + b); this.lineTo(x + w, y + h - c); corner(c, x + w - c, y + h);
    this.lineTo(x + d, y + h); corner(d, x, y + h - d); this.lineTo(x, y + a); corner(a, x + a, y); this.closePath();
  }
  setLineDash(list) { this.dash = list; }

  alpha(kind) { return this.globalAlpha < 1 ? ` ${kind}="${num(this.globalAlpha)}"` : ''; }
  strokeAttrs() {
    const w = num(this.lineWidth * this.k), dash = this.dash.length ? ` stroke-dasharray="${this.dash.map((v) => num(v * this.k)).join(' ')}"` : '';
    return `stroke="${this.strokeStyle}" stroke-width="${w}"${this.lineCap === 'butt' ? '' : ` stroke-linecap="${this.lineCap}"`}${this.lineJoin === 'miter' ? '' : ` stroke-linejoin="${this.lineJoin}"`}${dash}`;
  }
  fill() { if (this.d) this.out.push(`<path d="${this.d}" fill="${this.fillStyle}"${this.alpha('fill-opacity')}/>`); }
  stroke() { if (this.d) this.out.push(`<path d="${this.d}" fill="none" ${this.strokeAttrs()}${this.alpha('stroke-opacity')}/>`); }
  fillRect(x, y, w, h) { const d = this.d; this.d = ''; this.rect(x, y, w, h); this.fill(); this.d = d; }
  strokeD(list, x, y, k, color, width) { this.out.push(`<g transform="translate(${this.x(x)} ${this.y(y)}) scale(${Math.round(k * this.k * 1e5) / 1e5})" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${this.alpha('opacity')}>${list.map((d) => `<path d="${d}"/>`).join('')}</g>`); }

  text(s, x, y, paint) {
    const m = /^(\S+) ([\d.]+)px (.+)$/.exec(this.font) || [0, '400', '10', 'sans-serif'], size = m[2] * this.k, drop = { middle: 0.35, top: 0.8, hanging: 0.8, bottom: -0.2 }[this.textBaseline] || 0;
    this.out.push(`<text x="${this.x(x)}" y="${num(y * this.k + this.oy + drop * size)}" font-family="${esc(m[3])}" font-weight="${m[1]}" font-size="${num(size)}"${ANCHOR[this.textAlign] ? ` text-anchor="${ANCHOR[this.textAlign]}"` : ''} ${paint}>${esc(s)}</text>`);
  }
  fillText(s, x, y) { this.text(s, x, y, `fill="${this.fillStyle}"${this.alpha('fill-opacity')}`); }
  strokeText(s, x, y) { this.text(s, x, y, `fill="none" ${this.strokeAttrs()}${this.alpha('stroke-opacity')}`); }
  // 一整組東西一起變淡：裡面互相重疊也不會越疊越深
  group(alpha, draw) { this.out.push(`<g opacity="${num(alpha)}">`); draw(this); this.out.push('</g>'); }

  toString({ x = 0, y = 0, w = 100, h = 100, title = '', background = '' } = {}) {
    const back = background ? `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${background}"/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${num(x)} ${num(y)} ${num(w)} ${num(h)}" width="${num(w)}" height="${num(h)}" role="img">${title ? `<title>${esc(title)}</title>` : ''}${back}${this.out.join('')}</svg>`;
  }
}

// ---------- 存成圖片 ----------
const AREA = 16777216, SIDE = 8192;                                              // iOS Safari 的畫布面積上限
export const exportScale = (w, h, want) => Math.min(want, Math.sqrt(AREA / (w * h)), SIDE / w, SIDE / h);
export async function toPng({ w, h, scale = 2, background, draw }) {
  const k = exportScale(w, h, scale), c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(w * k)); c.height = Math.max(1, Math.floor(h * k));
  const pen = c.getContext('2d');
  if (!pen) throw new Error('這台裝置的記憶體不夠，存不了圖片。可以改存 SVG。');
  if (background) { pen.fillStyle = background; pen.fillRect(0, 0, c.width, c.height); }
  pen.scale(k, k); draw(pen, k);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
  c.width = c.height = 0;
  if (!blob) throw new Error('圖片太大，存不起來。可以改存 SVG，或先縮小範圍。');
  return blob;
}
export function download(data, name, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 20000);
}
// 檔名不能有的字換掉；空的就給預設
export const fileName = (title, ext, fallback) => `${String(title || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || fallback}.${ext}`;
