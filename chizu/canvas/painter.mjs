// 匯出用的畫具：畫法只寫一次，後面接 canvas（PNG）或 SVG 字串。
// 使用端替自己的節點寫 draw(node, painter, ctx) 時拿到的就是這個。座標是節點自己的：左上角 0,0，已經轉好角度。
//
//   顏色收顏色名（'taro'、'accent-soft'）、色碼或 'none'。
//   path(d, 樣式)　rect(x, y, w, h, { radius, …樣式 })　circle(x, y, r, 樣式)　line(x1, y1, x2, y2, 樣式)　　樣式：{ fill, stroke, width, dash, opacity, shadow:true }
//   text(字, x, y, { size, font, weight, bold, italic, color, align, opacity })　一行字，y 是這行的中線
//   textBox(字, { x, y, w, h }, { …同上, valign, lineHeight, maxLines, wrap })　自動換行，放不下會切掉；回傳文字的高度
//   image(圖, x, y, w, h, { crop, gray, flipX, flipY, opacity, radius, mask })　圖用 await ctx.load(Blob 或網址) 取得
//   save() restore() translate(x, y) rotate(度) scale(x, y) clip(d)　measure(字, 樣式) → 寬度
import { wrapText, clampLines, makeMeasure } from './text.mjs';
import { fontVar, parseRGB } from './theme.mjs';

const n3 = (v) => Math.round(v * 1000) / 1000 || 0;
const LINE = 1.4;

/** 圓角矩形的路徑。r 給一個數字，或四個角 [左上, 右上, 右下, 左下] */
export function rectPath(x, y, w, h, r = 0) {
  const [a, b, c, d] = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.max(0, Math.min(v || 0, w / 2, h / 2)));
  const corner = (q, ex, ey) => (q ? `A${n3(q)} ${n3(q)} 0 0 1 ${n3(ex)} ${n3(ey)}` : '');
  return `M${n3(x + a)} ${n3(y)}H${n3(x + w - b)}${corner(b, x + w, y + b)}V${n3(y + h - c)}${corner(c, x + w - c, y + h)}H${n3(x + d)}${corner(d, x, y + h - d)}V${n3(y + a)}${corner(a, x + a, y)}Z`;
}
export const circlePath = (x, y, r) => `M${n3(x - r)} ${n3(y)}A${n3(r)} ${n3(r)} 0 1 1 ${n3(x + r)} ${n3(y)}A${n3(r)} ${n3(r)} 0 1 1 ${n3(x - r)} ${n3(y)}Z`;

class Painter {
  constructor(theme) { this.theme = theme; this.pen = document.createElement('canvas').getContext('2d'); this.metrics = new Map(); this.depth = 0; }

  // 已經算好的顏色（rgb、color）直接用，其他的當顏色名或色碼
  ink(v) { return !v || v === 'none' ? null : /^(rgba?|color)\(/.test(v) ? v : this.theme.color(v, null); }
  fontOf({ font, weight, bold }) { return { family: this.theme.font(fontVar(font)), weight: weight || (bold ? 700 : 400) }; }
  sizer(style = {}) { const { family, weight } = this.fontOf(style); return makeMeasure(this.pen, family, weight); }
  measure(text, style = {}) { return this.sizer(style)(String(text)) * (style.size || 14); }
  // 字的中線到基線的距離：照瀏覽器排版的方式用字型自己的上下高度算，匯出和畫面才會落在同一個位置
  drop({ family, weight }) {
    const key = weight + '|' + family;
    let v = this.metrics.get(key);
    if (v === undefined) { this.pen.font = `${weight} 100px ${family}`; const m = this.pen.measureText('國Hg'), up = m.fontBoundingBoxAscent ?? 88, down = m.fontBoundingBoxDescent ?? 24; this.metrics.set(key, (v = (up - down) / 200)); }
    return v;
  }

  rect(x, y, w, h, { radius = 0, ...style } = {}) { this.path(rectPath(x, y, w, h, radius), { ...style, box: { x, y, w, h, radius } }); }
  circle(x, y, r, style) { this.path(circlePath(x, y, r), style); }
  line(x1, y1, x2, y2, style = {}) { this.path(`M${n3(x1)} ${n3(y1)}L${n3(x2)} ${n3(y2)}`, { stroke: 'ink-3', ...style, fill: null }); }

  text(value, x, y, style = {}) {
    const size = style.size || 14, f = this.fontOf(style);
    this.glyphs(String(value), x, y + this.drop(f) * size, { ...f, size, italic: !!style.italic, color: this.ink(style.color || 'ink') || 'transparent', align: style.align || 'left', opacity: style.opacity ?? 1 });
  }

  textBox(value, box, style = {}) {
    const size = style.size || 14, step = size * (style.lineHeight || LINE), m = this.sizer(style), text = String(value ?? '');
    if (!text) return 0;
    let lines = style.wrap === false ? text.split('\n') : wrapText(text, box.w / size, m);
    if (style.wrap === false && style.maxLines) lines = lines.map((l) => (m(l) * size > box.w ? clampLines([l, ''], 1, box.w / size, m)[0] : l));
    if (style.maxLines) lines = clampLines(lines, style.maxLines, box.w / size, m);
    const tall = lines.length * step, over = tall > box.h + 0.5, top = box.y + (style.valign === 'middle' ? (box.h - tall) / 2 : style.valign === 'bottom' ? box.h - tall : 0), x = box.x + ({ center: 0.5, right: 1 }[style.align] || 0) * box.w;
    if (over) { this.save(); this.clip(rectPath(box.x, box.y, box.w, box.h)); }
    lines.forEach((l, i) => { if (l) this.text(l, x, top + (i + 0.5) * step, style); });
    if (over) this.restore();
    return tall;
  }

  /** 使用端的畫法中途出錯時，把還沒收掉的 save 收乾淨 */
  unwind(depth) { while (this.depth > depth) this.restore(); }
}

// ——— PNG ———
export class CanvasPainter extends Painter {
  constructor(ctx, theme, scale) { super(theme); this.ctx = ctx; this.k = scale; this.stack = []; }
  save() { this.depth++; this.stack.push(null); this.ctx.save(); }
  restore() {
    if (!this.depth) return;
    this.depth--;
    const layer = this.stack.pop();
    if (layer) { const { ctx, canvas, pad, w, h, opacity } = layer; this.ctx = ctx; ctx.globalAlpha *= opacity; ctx.drawImage(canvas, -pad, -pad, w, h); canvas.width = canvas.height = 1; }
    this.ctx.restore();
  }
  /** 整組一起變淡：先畫在另一張再貼上來，重疊的地方才不會透出底下的線 */
  fade(w, h, opacity) {
    if (opacity >= 1) return this.save();
    const pad = 24, W = w + pad * 2, H = h + pad * 2, pw = Math.ceil(W * this.k), ph = Math.ceil(H * this.k);
    this.save();
    if (pw * ph > 24e6) { this.ctx.globalAlpha *= opacity; return; }
    const canvas = document.createElement('canvas'), next = canvas.getContext('2d');
    canvas.width = pw; canvas.height = ph;
    next.setTransform(pw / W, 0, 0, ph / H, (pad * pw) / W, (pad * ph) / H);
    this.stack[this.stack.length - 1] = { ctx: this.ctx, canvas, pad, w: W, h: H, opacity };
    this.ctx = next;
  }
  translate(x, y) { this.ctx.translate(x, y); }
  rotate(deg) { this.ctx.rotate((deg * Math.PI) / 180); }
  scale(x, y = x) { this.ctx.scale(x, y); }
  clip(d, rule) { this.ctx.clip(new Path2D(d), rule || 'nonzero'); }

  path(d, { fill, stroke, width = 1.5, dash, opacity = 1, shadow, box } = {}) {
    const { ctx } = this, p = new Path2D(d), inside = this.ink(fill), line = this.ink(stroke);
    if (shadow && inside) this.shadow(d, box);
    ctx.save();
    ctx.globalAlpha *= opacity;
    if (inside) { ctx.fillStyle = inside; ctx.fill(p); }
    if (line && width > 0) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.setLineDash(dash || []); ctx.stroke(p); }
    ctx.restore();
  }
  // 只要影子不要本體：本體畫在畫面外很遠的地方，影子位移回來
  shadow(d, box) {
    const { ctx } = this, FAR = 20000;
    for (const s of this.theme.shadow()) {
      const p = new Path2D(box ? rectPath(box.x - s.spread, box.y - s.spread, box.w + s.spread * 2, box.h + s.spread * 2, box.radius) : d), t = ctx.getTransform(), k = Math.hypot(t.a, t.b);
      ctx.save();
      ctx.shadowColor = s.color; ctx.shadowBlur = s.blur * k; ctx.shadowOffsetX = FAR + t.a * s.x + t.c * s.y; ctx.shadowOffsetY = t.b * s.x + t.d * s.y;
      ctx.setTransform(t.a, t.b, t.c, t.d, t.e - FAR, t.f); ctx.fillStyle = '#000'; ctx.fill(p);
      ctx.restore();
    }
  }
  glyphs(value, x, y, { family, weight, size, italic, color, align, opacity }) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha *= opacity; ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
    ctx.restore();
  }
  image(pic, x, y, w, h, { crop = { x: 0, y: 0, w: 1, h: 1 }, gray, flipX, flipY, opacity = 1, radius = 0, mask } = {}) {
    if (!pic?.img) return;
    const { ctx } = this, W = pic.img.naturalWidth || pic.img.width || pic.w, H = pic.img.naturalHeight || pic.img.height || pic.h, from = [crop.x * W, crop.y * H, Math.max(1, crop.w * W), Math.max(1, crop.h * H)];
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1); ctx.translate(-w / 2, -h / 2);
    if (mask || radius) ctx.clip(new Path2D(mask || rectPath(0, 0, w, h, radius)));
    ctx.globalAlpha *= opacity; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (!gray) ctx.drawImage(pic.img, ...from, 0, 0, w, h);
    else { const g = grayCopy(pic.img, from, Math.ceil(w * this.k), Math.ceil(h * this.k)); ctx.drawImage(g, 0, 0, w, h); g.width = g.height = 1; }
    ctx.restore();
  }
}
// 灰階自己算，不用 ctx.filter：Safari 到現在還有很多版本不支援。比例和 CSS 的 grayscale() 一樣
function grayCopy(img, from, w, h) {
  const c = document.createElement('canvas'), k = Math.min(1, 4000 / Math.max(w, h));
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, ...from, 0, 0, c.width, c.height);
  const px = ctx.getImageData(0, 0, c.width, c.height), { data } = px;
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
  ctx.putImageData(px, 0, 0);
  return c;
}

// ——— SVG ———
// XML 不收的控制字元要拿掉，不然整個檔案打不開
export const escapeXml = (v) => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hex2 = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');

export class SvgPainter extends Painter {
  constructor(theme) { super(theme); this.out = []; this.defs = []; this.known = new Map(); this.open = [0]; this.count = 0; }
  save() { this.depth++; this.open.push(0); }
  restore() { if (!this.depth) return; this.depth--; this.out.push('</g>'.repeat(this.open.pop())); }
  g(attrs) { this.out.push(`<g ${attrs}>`); this.open[this.open.length - 1]++; }
  fade(w, h, opacity) { this.save(); if (opacity < 1) this.g(`opacity="${n3(opacity)}"`); }
  translate(x, y) { this.g(`transform="translate(${n3(x)} ${n3(y)})"`); }
  rotate(deg) { this.g(`transform="rotate(${n3(deg)})"`); }
  scale(x, y = x) { this.g(`transform="scale(${n3(x)} ${n3(y)})"`); }
  // 一樣的定義（裁切、模糊）只寫一次
  def(key, make) { let id = this.known.get(key); if (!id) { id = 'd' + ++this.count; this.known.set(key, id); this.defs.push(make(id)); } return id; }
  clip(d, rule) { const id = this.def('clip' + (rule || '') + d, (i) => `<clipPath id="${i}"><path d="${d}"${rule ? ` clip-rule="${rule}"` : ''}/></clipPath>`); this.g(`clip-path="url(#${id})"`); }

  // 別的軟體看不懂新的顏色寫法，也多半不收帶透明度的色碼：一律拆成 #RRGGBB 加透明度
  paint(name, color) {
    if (!color) return ` ${name}="none"`;
    const c = parseRGB(color);
    return c ? ` ${name}="#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}"${c.a < 1 ? ` ${name}-opacity="${n3(c.a)}"` : ''}` : ` ${name}="${escapeXml(color)}"`;
  }
  path(d, { fill, stroke, width = 1.5, dash, opacity = 1, shadow, box } = {}) {
    const inside = this.ink(fill), line = width > 0 ? this.ink(stroke) : null;
    if (!inside && !line) return;
    if (shadow && inside) this.shadow(d, box);
    this.out.push(`<path d="${escapeXml(d)}"${this.paint('fill', inside)}${line ? `${this.paint('stroke', line)} stroke-width="${n3(width)}" stroke-linecap="round" stroke-linejoin="round"${dash?.length ? ` stroke-dasharray="${dash.map(n3).join(' ')}"` : ''}` : ''}${opacity < 1 ? ` opacity="${n3(opacity)}"` : ''}/>`);
  }
  shadow(d, box) {
    for (const s of this.theme.shadow()) {
      const blur = this.def('blur' + s.blur, (i) => `<filter id="${i}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${n3(s.blur / 2)}"/></filter>`);
      this.out.push(`<path d="${box ? rectPath(box.x - s.spread, box.y - s.spread, box.w + s.spread * 2, box.h + s.spread * 2, box.radius) : escapeXml(d)}" transform="translate(${n3(s.x)} ${n3(s.y)})"${this.paint('fill', s.color)} filter="url(#${blur})"/>`);
    }
  }
  glyphs(value, x, y, { family, weight, size, italic, color, align, opacity }) {
    const anchor = { center: 'middle', right: 'end' }[align];
    this.out.push(`<text x="${n3(x)}" y="${n3(y)}" xml:space="preserve" font-family="${escapeXml(family)}" font-size="${n3(size)}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''}${anchor ? ` text-anchor="${anchor}"` : ''}${this.paint('fill', color)}${opacity < 1 ? ` opacity="${n3(opacity)}"` : ''}>${escapeXml(value)}</text>`);
  }
  image(pic, x, y, w, h, { crop = { x: 0, y: 0, w: 1, h: 1 }, gray, flipX, flipY, opacity = 1, radius = 0, mask } = {}) {
    if (!pic?.href) return;
    const whole = crop.x === 0 && crop.y === 0 && crop.w === 1 && crop.h === 1;
    this.save();
    this.translate(x, y);
    if (flipX || flipY) this.g(`transform="translate(${flipX ? n3(w) : 0} ${flipY ? n3(h) : 0}) scale(${flipX ? -1 : 1} ${flipY ? -1 : 1})"`);
    if (mask || radius || !whole) this.clip(mask || rectPath(0, 0, w, h, radius));
    const filter = gray ? ` filter="url(#${this.def('gray', (i) => `<filter id="${i}" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/></filter>`)})"` : '';
    this.out.push(`<image x="${n3((-crop.x * w) / crop.w)}" y="${n3((-crop.y * h) / crop.h)}" width="${n3(w / crop.w)}" height="${n3(h / crop.h)}" preserveAspectRatio="none"${opacity < 1 ? ` opacity="${n3(opacity)}"` : ''}${filter} xlink:href="${escapeXml(pic.href)}"/>`);
    this.restore();
  }
  toString({ box, title }) {
    this.unwind(0);
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${n3(box.w)}" height="${n3(box.h)}" viewBox="${n3(box.x)} ${n3(box.y)} ${n3(box.w)} ${n3(box.h)}">${title ? `\n<title>${escapeXml(title)}</title>` : ''}${this.defs.length ? `\n<defs>${this.defs.join('')}</defs>` : ''}\n${this.out.join('\n')}\n</svg>\n`;
  }
}
