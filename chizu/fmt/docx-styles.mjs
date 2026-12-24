// 讀 .docx 的樣式表與編號表：段落是標題、引用還是程式碼，清單是圓點、數字還是「一、」。
import { faceOfWord } from './letters.mjs';
import { child, children } from './xml.mjs';
import { colorName } from './palette.mjs';

export const val = (n, tag) => child(n, tag)?.attrs['w:val'];
// 開關屬性：有寫就是開，除非 w:val 是 0／false；沒寫回 undefined（往上一層樣式找）
export const flag = (n, ...tags) => { for (const t of tags) { const el = child(n, t); if (el) return !/^(?:0|false|off|none)$/i.test(el.attrs['w:val'] ?? '1'); } };
const HEADING = /^(?:heading|標題|标题|見出し|제목|überschrift|titre|encabezado|título|titolo|заголовок|nagłówek|kop|rubrik|overskrift|otsikko)\s*([1-9])(?!\d)/i;
const ROLES = [
  [/^(?:title|標題|标题|表題|書名|文件標題)$/i, 'title'], [/^(?:toc|目錄|目录)\s*(?:\d|heading|標題|标题)/i, 'toc'], [/^(?:contents? heading|table of (?:contents|figures).*|圖表目錄)$/i, 'toc'],
  [/^(?:quote|block ?(?:text|quote|quotation)s?|quotations?|引文|引用)$|intense quote|鮮明引文|明显引用|epigraph/i, 'quote'], [/^(?:caption|標號|題注|题注|图注|figure|image caption|table caption)$/i, 'caption'],
  [/(?:^|\s|_)(?:source ?)?code(?:\s?block)?$|^(?:html preformatted|preformatted(?: text)?|verbatim|macro text|plain text code|程式碼|代码|listing)/i, 'code']
];
export const MONO_FONT = /^(?:consolas|courier(?: new)?|menlo|monaco|lucida console|(?:dejavu|liberation|ubuntu|noto|roboto|sf|fira|jetbrains|ibm plex|cascadia)[\w ]* (?:mono|code)|source code pro|cascadia code|fira code|細明體-extb mono|等距更紗黑體.*)$/i;

export class Styles {
  constructor(root) {
    this.map = new Map(); this.done = new Map(); this.normal = '';
    for (const s of children(child(root, 'w:styles'), 'w:style')) {
      const id = s.attrs['w:styleId'], x = { id, type: s.attrs['w:type'] || 'paragraph', name: val(s, 'w:name') || id || '', based: val(s, 'w:basedOn'), pPr: child(s, 'w:pPr'), rPr: child(s, 'w:rPr'), tblPr: child(s, 'w:tblPr') };
      this.map.set(id, x);
      if (x.type === 'paragraph' && /^(?:1|true|on)$/.test(s.attrs['w:default'] || '')) this.normal = id;
    }
  }
  // 樣式表裡沒有這個樣式（檔案缺一塊、或別的軟體沒寫）：從代號猜，Heading1、ListBullet 都看得出來
  chain(id) {
    if (id && !this.map.has(id)) return [{ id, name: id.replace(/([a-z])([A-Z\d])/g, '$1 $2') }];
    const out = []; for (let x = this.map.get(id); x && !out.includes(x) && out.length < 20; x = this.map.get(x.based)) out.push(x);
    return out;
  }
  // 段落樣式 → { role, level, num, left, code, marks }　marks：自訂樣式整段的粗斜體（標題、引用本來就有自己的樣子，不算）
  para(id) {
    const key = id ?? this.normal;
    let s = this.done.get(key);
    if (s) return s;
    s = { id: key, name: this.map.get(key)?.name || key || '', role: '', level: 0, num: null, left: null, marks: {} };
    for (const [i, x] of this.chain(key).entries()) {
      const m = HEADING.exec(x.name) || HEADING.exec(x.id || ''), line = val(x.pPr, 'w:outlineLvl'), n = child(x.pPr, 'w:numPr'), ind = child(x.pPr, 'w:ind');
      if (!s.role) {
        if (/^chizu/i.test(x.id || '')) s.role = x.id.toLowerCase(); else if (m) { s.role = 'heading'; s.level = +m[1]; }
        else { const hit = ROLES.find(([re]) => re.test(x.name.trim())); if (hit && (!i || /^(?:quote|code)$/.test(hit[1]))) s.role = hit[1]; else if (line !== undefined && +line < 9 && x.id !== this.normal) { s.role = 'heading'; s.level = +line + 1; } }
      }
      if (!s.num && n) s.num = { id: val(n, 'w:numId'), lvl: val(n, 'w:ilvl'), style: x.id };
      if (s.left === null && ind) s.left = indentOf(ind);
      s.mono ??= MONO_FONT.test(child(x.rPr, 'w:rFonts')?.attrs['w:ascii'] || '') || undefined;
      s.jc ??= val(x.pPr, 'w:jc');
      if (x.rPr && x.id !== this.normal) { const own = runFlags(x.rPr); for (const k of ['bold', 'italic', 'strike']) s.marks[k] ??= own[k]; }
      s.list ??= /^(?:list|清單)\s*(bullet|number|項目符號|編號|数字|编号)\s*(\d)?/i.exec(x.name) || undefined;
    }
    if (s.role) s.marks = {};
    this.done.set(key, s);
    return s;
  }
  // 字元樣式 → 要套的格式
  char(id) {
    const key = 'char:' + id;
    let s = this.done.get(key);
    if (s) return s;
    s = {};
    for (const x of this.chain(id)) {
      const n = x.name.trim();
      if (/^(?:followed)?hyperlink$|^超連結$|^已查閱/i.test(n)) s.link = true;
      if (/^chizukey$/i.test(x.id || '') || /^html keyboard$/i.test(n)) s.kbd = true;
      else if (/code|verbatim|typewriter|html (?:sample|variable)|程式碼|代码/i.test(n)) s.code = true;
      if (/reference$/i.test(n) && /foot|end/i.test(n)) s.note = true;
      const own = runFlags(x.rPr);
      for (const k of Object.keys(own)) s[k] ??= own[k];
    }
    this.done.set(key, s);
    return s;
  }
}
export const indentOf = (ind) => { const a = ind?.attrs || {}, v = a['w:left'] ?? a['w:start']; return v === undefined ? null : parseInt(v, 10) || 0; };

const HIGHLIGHT = { yellow: 'mark', darkYellow: 'cheese', green: 'matcha', darkGreen: 'matcha', cyan: 'sea', blue: 'sea', darkBlue: 'sea', darkCyan: 'sea', magenta: 'strawberry', red: 'strawberry', darkRed: 'strawberry', darkMagenta: 'taro' };
// w:rPr → 只列有寫的格式
export function runFlags(pr) {
  if (!pr) return {};
  const o = {}, put = (k, v) => { if (v !== undefined) o[k] = v; };
  put('bold', flag(pr, 'w:b')); put('italic', flag(pr, 'w:i')); put('strike', flag(pr, 'w:strike', 'w:dstrike')); put('hidden', flag(pr, 'w:vanish'));
  if (child(pr, 'w:em')) { const v = val(pr, 'w:em'); if (v && v !== 'none') o.bold = true; }        // 著重號：中文文件用它代替粗體
  put('underline', flag(pr, 'w:u'));
  const va = val(pr, 'w:vertAlign'), hl = val(pr, 'w:highlight'), color = val(pr, 'w:color'), shd = child(pr, 'w:shd')?.attrs['w:fill'], font = child(pr, 'w:rFonts')?.attrs;
  if (va !== undefined) { o.sup = va === 'superscript'; o.sub = va === 'subscript'; }
  const lift = +val(pr, 'w:position') || 0;
  if (lift >= 4) o.sup = true; else if (lift <= -3) o.sub = true;       // LibreOffice 用「往上移」表示上標
  if (hl !== undefined) { const c = HIGHLIGHT[hl]; o.mark = c === 'mark'; if (c && c !== 'mark') o.bg = c; }
  if (color !== undefined) o.color = color === 'auto' ? null : colorName('#' + color);
  if (shd && !/^auto$/i.test(shd)) o.bg ??= colorName('#' + shd);
  const face = faceOfWord(font);
  if (face) o.font = face; else if (font?.['w:ascii'] || font?.['w:hAnsi']) o.code = MONO_FONT.test(font['w:ascii'] || font['w:hAnsi']);
  return o;
}

// ── 編號 ──
const LETTERS = 'abcdefghijklmnopqrstuvwxyz', roman = (n) => { let s = ''; for (const [v, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { s += r; n -= v; } return s; };
const zh = (n, d) => { if (n <= 0 || n > 99) return String(n); const t = Math.floor(n / 10), o = n % 10; return (t ? (t > 1 ? d[t] : '') + d[10] : '') + (o ? d[o] : ''); };
const LOWER = '〇一二三四五六七八九十', UPPER = '零壹貳參肆伍陸柒捌玖拾', STEM = '甲乙丙丁戊己庚辛壬癸', BRANCH = '子丑寅卯辰巳午未申酉戌亥';
const FORMAT = {
  decimalZero: (n) => String(n).padStart(2, '0'), lowerLetter: (n) => LETTERS[(n - 1) % 26].repeat(Math.ceil(n / 26)), upperLetter: (n) => LETTERS[(n - 1) % 26].repeat(Math.ceil(n / 26)).toUpperCase(), lowerRoman: roman, upperRoman: (n) => roman(n).toUpperCase(),
  taiwaneseCounting: (n) => zh(n, LOWER), taiwaneseCountingThousand: (n) => zh(n, LOWER), chineseCounting: (n) => zh(n, LOWER), chineseCountingThousand: (n) => zh(n, LOWER), japaneseCounting: (n) => zh(n, LOWER), ideographDigital: (n) => [...String(n)].map((c) => LOWER[+c]).join(''), taiwaneseDigital: (n) => [...String(n)].map((c) => LOWER[+c]).join(''),
  ideographLegalTraditional: (n) => zh(n, UPPER), chineseLegalSimplified: (n) => zh(n, UPPER), ideographTraditional: (n) => STEM[(n - 1) % 10], ideographZodiac: (n) => BRANCH[(n - 1) % 12],
  decimalEnclosedCircle: (n) => (n <= 20 ? String.fromCodePoint(0x245F + n) : `(${n})`), decimalEnclosedCircleChinese: (n) => (n <= 20 ? String.fromCodePoint(0x245F + n) : `(${n})`), decimalFullWidth: (n) => String(n), none: () => ''
};
const PLAIN = /^(?:decimal|decimalZero|decimalFullWidth\d?|lowerLetter|upperLetter|lowerRoman|upperRoman|decimalEnclosedCircle\w*)$/;
const TICKED = new Set(['☑', '☒', '\uF0FE', '\uF0FD']);
const BOXES = new Set([...TICKED, '☐', '□', '❑', '❒', '◻', '\uF0A8', '\uF06F', '\uF071', '\uF072', '\uF0A3', 'o\u0000', 'q\u0000', '¨\u0000']);

export class Numbering {
  constructor(root, styles) {
    this.abs = new Map(); this.nums = new Map(); this.count = new Map(); this.used = new Set();
    const top = child(root, 'w:numbering');
    for (const a of children(top, 'w:abstractNum')) this.abs.set(a.attrs['w:abstractNumId'], { link: val(a, 'w:numStyleLink'), style: val(a, 'w:styleLink'), lvls: new Map(children(a, 'w:lvl').map((l) => [+l.attrs['w:ilvl'], level(l)])) });
    for (const n of children(top, 'w:num')) this.nums.set(n.attrs['w:numId'], { abs: val(n, 'w:abstractNumId'), over: new Map(children(n, 'w:lvlOverride').map((o) => [+o.attrs['w:ilvl'], { start: val(o, 'w:startOverride'), lvl: child(o, 'w:lvl') && level(child(o, 'w:lvl')) }])) });
    // 「清單樣式」：編號定義放在另一個表，用樣式名連過去
    for (const a of this.abs.values()) if (a.link) { const hit = [...this.abs.values()].find((x) => x.style === a.link) || this.abs.get(this.nums.get(styles.para(a.link).num?.id)?.abs); if (hit) a.lvls = hit.lvls; }
  }
  find(id, ilvl, style) {
    const n = this.nums.get(id), a = n && this.abs.get(n.abs);
    if (!a || id === '0') return null;
    let k = ilvl === undefined ? -1 : +ilvl;
    if (k < 0) k = [...a.lvls].find(([, l]) => style && l.style === style)?.[0] ?? 0;
    const l = n.over.get(k)?.lvl || a.lvls.get(k);
    return l ? { num: n, abs: a, k, l, key: n.abs, id } : null;
  }
  // 走到下一項：回 { kind:'bullet'|'numbered'|'checkbox'|'text', label, n, k, left }
  next(id, ilvl, style) {
    const at = this.find(id, ilvl, style);
    if (!at) return null;
    const { num, abs, k, l, key } = at, c = this.count.get(key) || [], mark = id + '/' + k, over = num.over.get(k)?.start;
    if (over !== undefined && !this.used.has(mark)) c[k] = +over; else c[k] = c[k] === undefined ? l.start : c[k] + 1;
    this.used.add(mark); c.length = k + 1; this.count.set(key, c);
    if (l.fmt === 'bullet' && !l.text.trim()) return { kind: 'blank', k, left: l.left };          // 有些軟體用「空白的項目符號」表示同一項的下一段
    if (l.fmt === 'bullet') return { on: TICKED.has(l.text), kind: BOXES.has(l.text) || (/wingdings/i.test(l.font) && BOXES.has(l.text + '\u0000')) ? 'checkbox' : 'bullet', k, left: l.left };
    const label = l.text.replace(/%([1-9])/g, (_, d) => { const i = d - 1, x = num.over.get(i)?.lvl || abs.lvls.get(i), v = c[i] ?? x?.start ?? 1; return l.legal && i < k ? String(v) : (FORMAT[x?.fmt] || String)(v); });
    if (!label.trim()) return null;
    const simple = PLAIN.test(l.fmt) && new RegExp(`^[(（\\[]?%${k + 1}[)）.．、\\]:：]?$`).test(l.text.trim());
    return { kind: simple ? 'numbered' : 'text', label: label.trim(), n: c[k], k, left: l.left };
  }
}
const level = (l) => ({ fmt: val(l, 'w:numFmt') || 'decimal', text: child(l, 'w:lvlText')?.attrs['w:val'] ?? '', start: +(val(l, 'w:start') ?? 1), style: val(l, 'w:pStyle'), legal: !!flag(l, 'w:isLgl'), left: indentOf(child(child(l, 'w:pPr'), 'w:ind')) ?? 0, font: child(child(l, 'w:rPr'), 'w:rFonts')?.attrs['w:ascii'] || '' });
