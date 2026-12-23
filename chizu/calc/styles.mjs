// 儲存格的樣式：整理成固定寫法、同樣的只存一份，存檔時把相鄰的同樣式合併成一塊。
import { dict } from './dict.mjs';

/**
 * 樣式欄位（都可省略）：
 *   num 格式碼　b 粗體　i 斜體　u 底線　s 刪除線　size 字級　font 字體
 *   color 文字色　bg 底色（#RRGGBB）　align left|center|right　valign top|middle|bottom　wrap 自動換行　indent 縮排
 *   border { t, r, b, l }，值是 '線型 #顏色'，線型有 thin medium thick dashed dotted double hair
 */
const ORDER = ['num', 'b', 'i', 'u', 's', 'size', 'font', 'color', 'bg', 'align', 'valign', 'wrap', 'indent', 'border'];
const FLAGS = new Set(['b', 'i', 'u', 's', 'wrap']);
const ALIASES = dict({ bold: 'b', italic: 'i', underline: 'u', strike: 's', background: 'bg', format: 'num' });
const LINES = new Set(['thin', 'medium', 'thick', 'dashed', 'dotted', 'double', 'hair']);

/** 舊版 Excel 的 64 色調色盤（前 8 色重複一次），XLSX 檔與 [色彩10] 這種格式碼都會用到。 */
export const PALETTE = ('000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 '
  + '9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 '
  + '3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333').split(' ');

const RE_HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** #abc、#AABBCC → '#AABBCC'；其他寫法（例如 CSS 變數）原樣留著。 */
export function hex(color) {
  const s = String(color).trim();
  if (!RE_HEX.test(s)) return s;
  return (s.length === 4 ? '#' + [...s.slice(1)].map((c) => c + c).join('') : s).toUpperCase();
}
function borderOf(border, base = {}) {
  const out = { ...base };
  for (const side of ['t', 'r', 'b', 'l']) {
    if (!(side in border)) continue;
    const v = border[side], [line, color] = typeof v === 'string' ? v.trim().split(/\s+/) : [];
    if (!v) delete out[side]; else out[side] = `${LINES.has(line) ? line : 'thin'}${color ? ' ' + hex(color) : RE_HEX.test(line) ? ' ' + hex(line) : ''}`;
  }
  return Object.keys(out).length ? { ...(out.t && { t: out.t }), ...(out.r && { r: out.r }), ...(out.b && { b: out.b }), ...(out.l && { l: out.l }) } : null;
}

/** 在 base 上面套 patch；值給 null、false、'' 就是拿掉那一項。 */
export function mergeStyle(base, patch) {
  const all = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const k = ALIASES[key] || key;
    if (!ORDER.includes(k)) continue;
    if (value === null || value === undefined || value === false || value === '') delete all[k];
    else if (k === 'border') { const b = borderOf(value, all.border); if (b) all.border = b; else delete all.border; } else all[k] = FLAGS.has(k) ? 1 : k === 'color' || k === 'bg' ? hex(value) : value;
  }
  const out = {};
  for (const k of ORDER) if (all[k] !== undefined) out[k] = all[k];
  return out;
}

/** 樣式表：同樣的樣式共用一個編號。 */
export class StyleTable {
  constructor(list = []) { this.list = []; this.ids = new Map(); for (const s of list) this.add(mergeStyle({}, s || {})); }
  add(style) {
    const key = JSON.stringify(style), old = this.ids.get(key);
    if (old !== undefined) return old;
    this.list.push(Object.freeze(style));
    this.ids.set(key, this.list.length - 1);
    return this.list.length - 1;
  }
  get(id) { return id === null || id === undefined ? PLAIN : this.list[id] || PLAIN; }
}
const PLAIN = Object.freeze({});

/** 每格的樣式編號 → [{ r1, c1, r2, c2, id }]：先找同一欄連續相同的，左右一樣長再併成一塊。順序固定，存檔才穩定。 */
export function styleBlocks(lines) {
  const done = [];
  let open = new Map();
  const cols = lines.reduce((n, l) => Math.max(n, l ? l.length : 0), 0);
  for (let c = 0; c < cols; c++) {
    const next = new Map();
    for (let r = 0; r < lines.length; r++) {
      const id = lines[r]?.[c]?.style ?? null;
      if (id === null) continue;
      const r1 = r;
      while (r + 1 < lines.length && (lines[r + 1]?.[c]?.style ?? null) === id) r++;
      const key = `${r1},${r},${id}`, left = open.get(key);
      if (left) { left.c2 = c; next.set(key, left); open.delete(key); } else next.set(key, { r1, c1: c, r2: r, c2: c, id });
    }
    done.push(...open.values());
    open = next;
  }
  done.push(...open.values());
  return done.sort((a, b) => a.r1 - b.r1 || a.c1 - b.c1);
}
