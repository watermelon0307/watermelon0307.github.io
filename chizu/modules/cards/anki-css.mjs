// Anki 的樣式（範本的 CSS、欄位裡直接上的顏色）→ 卡片留得住的幾種：藏起來、粗體、斜體、底線、刪除線、文字顏色、底色。
// 字型、字級、置中不搬：卡片在這裡有自己的樣子，換主題、深色模式、手機上才都讀得清楚。
//   const rules = rulesOf(css);  dress('<span class="der">…</span>', rules) → 用 <b> <i> <s> 與 <font look="u c=sea"> 表示的同一段
import { colorName } from '../../fmt/palette.mjs';

const VOID = /^(?:img|br|hr|input|wbr|source|meta|link|col)$/;
// 整張卡片、填空的樣子由芝芝決定；夜間模式的規則只在 Anki 的夜間才算
const SKIP = /\.(?:card|cloze|night_?mode)(?![\w-])/i;

/** 只看單純的選擇器（標籤、class、id 的組合）；有前後關係的看不準，整條跳過 */
export function rulesOf(css) {
  const out = [], s = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@(?:import|charset)[^;]*;/gi, '').replace(/@[\w-]+[^{;]*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
  for (const [, who, what] of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const look = looksOf(what); if (!look) continue;
    for (const one of who.split(',')) {
      const m = /^(?:(?:html|body|\.card|#qa)\s+)*([a-z][\w-]*)?((?:[.#][\w\u0080-\uffff-]+)*)$/i.exec(one.trim()); if (!m || !(m[1] || m[2]) || /^(?:html|body)$/i.test(m[1] || '') || SKIP.test(m[2])) continue;
      const marks = m[2].match(/[.#][^.#]+/g) || []; out.push({ tag: m[1]?.toLowerCase() || '', marks, rank: marks.reduce((n, x) => n + (x[0] === '#' ? 100 : 10), m[1] ? 1 : 0), look });
    }
  }
  return out.sort((a, b) => a.rank - b.rank);
}
function looksOf(text) {
  const o = {};
  for (const one of String(text || '').split(';')) {
    const i = one.indexOf(':'), k = one.slice(0, i).trim().toLowerCase(), v = one.slice(i + 1).replace(/!important/i, '').trim().toLowerCase(); if (i < 0 || !v) continue;
    if (k === 'display') o.hide = v === 'none'; else if (k === 'visibility') o.hide = v === 'hidden';
    else if (k === 'font-weight') o.b = /^bold/.test(v) || +v >= 600; else if (k === 'font-style') o.i = /^(?:italic|oblique)/.test(v);
    else if (/^text-decoration(?:-line)?$/.test(k)) { o.u = v.includes('underline'); o.s = v.includes('line-through'); }
    else if (k === 'color') o.c = colorName(v); else if (/^background(?:-color)?$/.test(k)) o.bg = colorName(v);
  }
  return Object.keys(o).length ? o : null;
}
const attr = (attrs, name) => { const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs); return m ? m[1] ?? m[2] ?? m[3] : ''; };
function lookOf(tag, attrs, rules) {
  const o = {}, has = new Set(attr(attrs, 'class').split(/\s+/).filter(Boolean).map((x) => '.' + x)), id = attr(attrs, 'id'); if (id) has.add('#' + id);
  for (const r of rules) if ((!r.tag || r.tag === tag) && r.marks.every((x) => has.has(x))) Object.assign(o, r.look);
  if (tag === 'u' || tag === 'ins') o.u = true; const color = tag === 'font' && attr(attrs, 'color'); if (color) o.c = colorName(color);
  return Object.assign(o, looksOf(attr(attrs, 'style').replace(/&quot;/g, "'")));
}
// 顏色和底線一段字一段字上：整塊包起來的話，中間有換行或連結就會散掉。含括號、公式的那段不動，免得拆壞
function paint(text, { u, c, bg }) {
  const how = [u && 'u', c && 'c=' + c, bg && 'bg=' + bg].filter(Boolean).join(' '); if (!how || /[[\]{}\\$]/.test(text)) return text;
  const [, a, body, z] = /^((?:\s|&nbsp;)*)([\s\S]*?)((?:\s|&nbsp;)*)$/.exec(text); return body ? `${a}<font look="${how}">${body}</font>${z}` : text;
}
/** hides：藏起來的內容要不要真的拿掉。範本有按鈕或程式會把它打開的，就留著 */
export function dress(html, rules = [], hides = true) {
  let out = '', now = {}; const open = [];
  for (const [all, end, name, attrs, text] of String(html ?? '').replace(/<(style|script|title)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, '').matchAll(/<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+|<)/gi)) {
    const say = (s) => { if (!now.hide) out += s; }; if (text) { say(paint(text, now)); continue; }
    const tag = name.toLowerCase(), own = tag === 'u' || tag === 'ins';
    if (end) { let i = open.length - 1; while (i >= 0 && open[i].tag !== tag) i--; if (i < 0) continue; say(open[i].close); now = open[i].was; open.length = i; if (!own) say(all); continue; }
    const look = lookOf(tag, attrs, rules), was = now; if (!hides) look.hide = false; now = { ...was, ...look, hide: was.hide || look.hide };
    if (!own) say(all); if (VOID.test(tag) || /\/\s*$/.test(attrs)) { now = was; continue; }
    const wraps = [['b', 'b'], ['i', 'i'], ['s', 's']].filter(([k]) => look[k] && !was[k]).map(([, t]) => t); say(wraps.map((t) => `<${t}>`).join('')); open.push({ tag, was, close: wraps.reverse().map((t) => `</${t}>`).join('') });
  }
  return out;
}
