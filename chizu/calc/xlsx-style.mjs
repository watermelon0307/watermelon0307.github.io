// XLSX 的樣式表 ↔ 我們的樣式（顏色、字體、框線、數字格式）。
import { dict } from './dict.mjs';
import { HEAD, child, childrenOf, dig, no, tag, yes } from './xml.mjs';
import { PALETTE, hex, mergeStyle } from './styles.mjs';

/** 內建格式編號；27 以後是繁體中文版 Excel 的日期。 */
const BUILT_IN = {
  1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??', 14: 'yyyy/m/d', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy',
  18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy/m/d h:mm', 37: '#,##0;-#,##0', 38: '#,##0;[Red]-#,##0', 39: '#,##0.00;-#,##0.00', 40: '#,##0.00;[Red]-#,##0.00',
  41: '#,##0;-#,##0;"-"', 42: '"$"#,##0;-"$"#,##0;"-"', 43: '#,##0.00;-#,##0.00;"-"', 44: '"$"#,##0.00;-"$"#,##0.00;"-"', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0', 48: '##0.0E+0', 49: '@',
  27: '[$-404]e/m/d', 28: '[$-404]e"年"m"月"d"日"', 29: '[$-404]e"年"m"月"d"日"', 30: 'm/d/yy', 31: 'yyyy"年"m"月"d"日"', 32: 'hh"時"mm"分"', 33: 'hh"時"mm"分"ss"秒"', 34: '上午/下午hh"時"mm"分"', 35: '上午/下午hh"時"mm"分"ss"秒"', 36: '[$-404]e/m/d',
  50: '[$-404]e/m/d', 51: '[$-404]e"年"m"月"d"日"', 52: 'yyyy"年"m"月"', 53: 'm"月"d"日"', 54: '[$-404]e"年"m"月"d"日"', 55: '上午/下午hh"時"mm"分"', 56: '上午/下午hh"時"mm"分"ss"秒"', 57: '[$-404]e/m/d', 58: '[$-404]e"年"m"月"d"日"'
};
const THEME = ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47', '0563C1', '954F72'];

/** 佈景主題的顏色；檔案裡的順序是深1淺1深2淺2，編號卻是淺1深1淺2深2。 */
export function readTheme(root) {
  const scheme = dig(root, 'themeElements', 'clrScheme');
  if (!scheme) return THEME;
  const list = scheme.children.map((c) => { const x = c.children[0]; return x?.attrs.lastClr || x?.attrs.val || '000000'; });
  [list[0], list[1], list[2], list[3]] = [list[1], list[0], list[3], list[2]];
  return list.map((c, i) => (/^[0-9a-f]{6}$/i.test(c) ? c : THEME[i] || '000000'));
}
/** tint 是往白（正）或往黑（負）調整亮度的比例。 */
function tinted(rgb, tint) {
  if (!tint) return rgb;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(rgb.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0, l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h % 2) + 2) % 2 - 1)), m = l - c / 2, k = Math.floor((h + 6) % 6);
  return [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
export function readColor(node, theme) {
  const a = node?.attrs;
  if (!a || a.auto) return null;
  const base = a.rgb ? a.rgb.slice(-6) : a.theme !== undefined ? theme[+a.theme] : a.indexed !== undefined ? PALETTE[+a.indexed] : null;
  return base && /^[0-9a-f]{6}$/i.test(base) ? hex('#' + tinted(base, +(a.tint || 0))) : null;
}

const on = (node) => !!node && !no(node.attrs.val);
function readFont(node, theme) {
  const u = child(node, 'u');
  return { b: on(child(node, 'b')), i: on(child(node, 'i')), u: !!u && u.attrs.val !== 'none', s: on(child(node, 'strike')), size: +(child(node, 'sz')?.attrs.val || 0) || null, font: child(node, 'name')?.attrs.val || null, color: readColor(child(node, 'color'), theme) };
}
/** 條件格式的填色寫在 bgColor，一般儲存格寫在 fgColor。 */
function readFill(node, theme, conditional) {
  const p = child(node, 'patternFill');
  if (!p) return readColor(dig(node, 'gradientFill', 'stop', 'color'), theme);
  const type = p.attrs.patternType;
  if (conditional) return type === 'none' ? null : readColor(child(p, 'bgColor'), theme) || readColor(child(p, 'fgColor'), theme);
  return !type || type === 'none' || type === 'gray125' ? null : readColor(child(p, 'fgColor'), theme);
}
const LINES = dict({ thin: 'thin', medium: 'medium', thick: 'thick', dashed: 'dashed', dotted: 'dotted', double: 'double', hair: 'hair', mediumDashed: 'dashed', dashDot: 'dashed', mediumDashDot: 'dashed', dashDotDot: 'dotted', mediumDashDotDot: 'dotted', slantDashDot: 'dashed' });
function readBorder(node, theme) {
  const out = {};
  for (const [side, name, other] of [['t', 'top'], ['r', 'right', 'end'], ['b', 'bottom'], ['l', 'left', 'start']]) {
    const n = child(node, name) || (other && child(node, other)), line = LINES[n?.attrs.style];
    if (line) { const color = readColor(child(n, 'color'), theme); out[side] = color && color !== '#000000' ? `${line} ${color}` : line; }
  }
  return Object.keys(out).length ? out : null;
}
const ALIGN = dict({ left: 'left', center: 'center', right: 'right', centerContinuous: 'center' }), VALIGN = dict({ top: 'top', center: 'middle', bottom: 'bottom' });

/** 別的軟體會把 yyyy-mm-dd 存成 yyyy\-mm\-dd，意思一樣；還原之後才對得上選單裡的格式。 */
const plainCode = (code = '') => code.split(/("[^"]*")/).map((part, i) => (i % 2 ? part : part.replace(/\\([- ])/g, '$1'))).join('');
/** styles.xml → { styles: 每個 xf 的樣式, dxfs: 條件格式的樣式 }。跟預設字體一樣的字體字級不記，存檔才不會每格都有。 */
export function readStyles(root, theme) {
  const codes = new Map(childrenOf(child(root, 'numFmts'), 'numFmt').map((n) => [+n.attrs.numFmtId, plainCode(n.attrs.formatCode)]));
  const fonts = childrenOf(child(root, 'fonts'), 'font').map((n) => readFont(n, theme)), fills = childrenOf(child(root, 'fills'), 'fill').map((n) => readFill(n, theme)), borders = childrenOf(child(root, 'borders'), 'border').map((n) => readBorder(n, theme));
  const xfs = childrenOf(child(root, 'cellXfs'), 'xf'), normal = fonts[+(xfs[0]?.attrs.fontId || 0)] || {};
  const styles = xfs.map((xf) => {
    const a = xf.attrs, f = fonts[+a.fontId] || {}, al = child(xf, 'alignment')?.attrs || {}, id = +(a.numFmtId || 0), code = codes.get(id) ?? BUILT_IN[id] ?? '';
    return mergeStyle({}, {
      num: /^general$/i.test(code) ? '' : code, b: f.b, i: f.i, u: f.u, s: f.s, size: f.size === normal.size ? null : f.size, font: f.font === normal.font ? null : f.font,
      color: f.color === '#000000' || f.color === normal.color ? null : f.color, bg: fills[+a.fillId], border: borders[+a.borderId],
      align: ALIGN[al.horizontal], valign: al.vertical && al.vertical !== 'bottom' ? VALIGN[al.vertical] : null, wrap: yes(al.wrapText), indent: +(al.indent || 0) || null
    });
  });
  const dxfs = childrenOf(child(root, 'dxfs'), 'dxf').map((d) => {
    const f = child(d, 'font') ? readFont(child(d, 'font'), theme) : {}, n = child(d, 'numFmt');
    return mergeStyle({}, { num: n?.attrs.formatCode, b: f.b, i: f.i, u: f.u, s: f.s, color: f.color, bg: child(d, 'fill') && readFill(child(d, 'fill'), theme, true), border: child(d, 'border') && readBorder(child(d, 'border'), theme) });
  });
  return { styles, dxfs };
}

// ── 寫 ──────────────────────────────────────────────────────
const argb = (c) => 'FF' + (/^#[0-9a-f]{6}$/i.test(hex(c)) ? hex(c).slice(1) : '000000');
const fontXml = (f) => tag('font', {}, (f.b ? '<b/>' : '') + (f.i ? '<i/>' : '') + (f.s ? '<strike/>' : '') + (f.u ? '<u/>' : '') + tag('sz', { val: f.size || 11 }) + tag('color', f.color ? { rgb: argb(f.color) } : { theme: 1 }) + tag('name', { val: f.font || '微軟正黑體' }) + tag('family', { val: 2 }));
const fillXml = (bg) => tag('fill', {}, tag('patternFill', { patternType: 'solid' }, tag('fgColor', { rgb: argb(bg) }) + tag('bgColor', { indexed: 64 })));
const borderXml = (b) => tag('border', {}, [['left', 'l'], ['right', 'r'], ['top', 't'], ['bottom', 'b']].map(([name, k]) => { const [line, color] = (b?.[k] || '').split(' '); return line ? tag(name, { style: line }, tag('color', color ? { rgb: argb(color) } : { auto: 1 })) : tag(name); }).join('') + '<diagonal/>');

/** 邊寫儲存格邊收集用到的樣式，最後一次產生 styles.xml。 */
export class StyleWriter {
  constructor() {
    this.fonts = new Pool([fontXml({})]); this.fills = new Pool(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']); this.borders = new Pool([borderXml(null)]);
    this.codes = new Pool([]); this.xfs = new Pool([tag('xf', { numFmtId: 0, fontId: 0, fillId: 0, borderId: 0, xfId: 0 })]); this.dxfs = new Pool([]); this.seen = new Map();
  }
  numId(code) { if (!code) return 0; const known = Object.keys(BUILT_IN).find((k) => k < 27 && BUILT_IN[k] === code); return known ? +known : 164 + this.codes.id(code); }
  /** 樣式 → xf 編號。num 可以另外指定（日期沒設格式時要補一個）。 */
  id(style, num = style.num || '') {
    const key = `${num}|${JSON.stringify(style)}`, old = this.seen.get(key);
    if (old !== undefined) return old;
    const fontId = style.b || style.i || style.u || style.s || style.size || style.font || style.color ? this.fonts.id(fontXml(style)) : 0, fillId = style.bg ? this.fills.id(fillXml(style.bg)) : 0, borderId = style.border ? this.borders.id(borderXml(style.border)) : 0, numFmtId = this.numId(num);
    const al = style.align || style.valign || style.wrap || style.indent ? tag('alignment', { horizontal: style.align || (style.indent ? 'left' : undefined), vertical: style.valign === 'middle' ? 'center' : style.valign, wrapText: !!style.wrap, indent: style.indent }) : '';
    const id = this.xfs.id(tag('xf', { numFmtId, fontId, fillId, borderId, xfId: 0, applyNumberFormat: numFmtId > 0, applyFont: fontId > 0, applyFill: fillId > 0, applyBorder: borderId > 0, applyAlignment: !!al }, al));
    this.seen.set(key, id);
    return id;
  }
  dxfId(style) {
    const font = style.b || style.i || style.u || style.s || style.color ? tag('font', {}, (style.b ? '<b/>' : '') + (style.i ? '<i/>' : '') + (style.s ? '<strike/>' : '') + (style.u ? '<u/>' : '') + (style.color ? tag('color', { rgb: argb(style.color) }) : '')) : '';
    return this.dxfs.id(tag('dxf', {}, font + (style.num ? tag('numFmt', { numFmtId: this.numId(style.num), formatCode: style.num }) : '') + (style.bg ? tag('fill', {}, tag('patternFill', {}, tag('bgColor', { rgb: argb(style.bg) }))) : '') + (style.border ? borderXml(style.border).replace('<diagonal/>', '') : '')) || '<dxf/>');
  }
  xml() {
    const block = (name, pool) => (pool.list.length ? tag(name, { count: pool.list.length }, pool.list.join('')) : '');
    const codes = this.codes.list.length ? tag('numFmts', { count: this.codes.list.length }, this.codes.list.map((code, i) => tag('numFmt', { numFmtId: 164 + i, formatCode: code })).join('')) : '';
    return HEAD + tag('styleSheet', { xmlns: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main' }, codes + block('fonts', this.fonts) + block('fills', this.fills) + block('borders', this.borders)
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' + block('cellXfs', this.xfs) + '<cellStyles count="1"><cellStyle name="一般" xfId="0" builtinId="0"/></cellStyles>' + (block('dxfs', this.dxfs) || '<dxfs count="0"/>'));
  }
}
class Pool {
  constructor(list) { this.list = list; this.ids = new Map(list.map((x, i) => [x, i])); }
  id(x) { let i = this.ids.get(x); if (i === undefined) { i = this.list.push(x) - 1; this.ids.set(x, i); } return i; }
}
