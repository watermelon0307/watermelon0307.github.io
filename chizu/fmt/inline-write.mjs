// token → 行內 Markdown（inlineTokens 的反向）。
//
// 做法：先攤平成「一段字＋帶哪些樣式」，再用最少的符號寫出來，寫完立刻用解析器讀回來比對；
// 對不起來才逐級加保險（只跳脫需要的字 → 有問題的粗斜體改用 <b><i> → 全部跳脫），所以平常不會多出反斜線，
// 而任何組合都能一字不差讀回來。
import { inlineTokens, mathAt, flank, tagCanStart, isTagName, parseSize, TAG_CHAR } from './inline.mjs';
import { isAsciiPunct, isAsciiWord, isDigit, isWord, charBefore, charAfter } from './chars.mjs';
import { PALETTE } from './palette.mjs';

const DELIM = { bold: '**', italic: '*', strike: '~~', mark: '==' };
const TAGS = { bold: 'b', italic: 'i', strike: 's', mark: 'mark', underline: 'u', sub: 'sub', sup: 'sup', kbd: 'kbd' };
const SPAN_ORDER = ['underline', 'color', 'bg'];                 // 寫在 [文字]{…} 裡的樣式
const RANK = ['link', 'bg', 'color', 'underline', 'html', 'mark', 'strike', 'bold', 'italic', 'sub', 'sup', 'kbd'];
const NEEDS_CHECK = /[\\`*~=$[\]<#(!%^@&_:\n]|www\./i;

// ── 攤平 ──

// token → 一段一段的字：葉子 token 的欄位＋marks（Map：樣式名 → 值）。匯出 Word、比對內容都用這個形狀
export function inlineRuns(tokens, marks = new Map(), out = []) {
  for (const k of tokens || []) {
    if (k == null) continue;
    if (typeof k === 'string') { pushText(out, k, marks); continue; }
    if (k.t === 'footnote' && k.inline) { out.push({ t: 'footnote', inline: true, children: k.children || [{ t: 'text', text: k.text || '' }], marks }); continue; }
    if (k.t === 'text') { pushText(out, k.text, marks); continue; }
    if (!k.children && !TAGS[k.t] && !['color', 'bg', 'link', 'html'].includes(k.t)) { out.push({ ...k, marks }); continue; }
    const next = new Map(marks);
    if (k.t === 'link') next.set('link', { href: k.href, ...(k.title ? { title: k.title } : {}), ...(k.auto ? { auto: true } : {}) });
    else if (k.t === 'color' || k.t === 'bg') next.set(k.t, k.color);
    else if (k.t === 'html') next.set('html', [...(marks.get('html') || []), { open: k.open, close: k.close, tag: k.tag }]);
    else next.set(k.t, true);
    inlineRuns(k.children || [{ t: 'text', text: k.text || '' }], next, out);
  }
  return out;
}
function pushText(out, text, marks) {
  String(text ?? '').split('\n').forEach((part, i) => {
    if (i) out.push({ t: 'br', text: '\n', marks });
    if (part) out.push({ t: 'text', text: part, marks });
  });
}

// ── 比對 ──

const markKey = (type, v) => type + (v === true ? '' : JSON.stringify(v));
const marksKey = (m) => [...m].map(([k, v]) => markKey(k, v)).sort().join('|');
// 每種葉子真正存進 content 的欄位；text 常常是算出來的（[[筆記]] 顯示什麼），不拿來比
const FIELDS = {
  text: ['text'], code: ['text'], math: ['text', 'display'], tag: ['target'], blockref: ['target'], wiki: ['target', 'heading', 'block', 'alias'],
  embed: ['target', 'heading', 'block', 'alias', 'w', 'h'], image: ['text', 'src', 'title', 'w', 'h'], footnote: ['target', 'inline'], comment: ['raw']
};
function runKey(r) {
  if (r.t === 'br') return 'br';
  const own = [r.t];
  for (const f of FIELDS[r.t] || ['text', 'raw']) own.push(r[f] || 0);
  if (r.children) own.push(runsKey(normalize(inlineRuns(r.children))));
  return JSON.stringify(own) + marksKey(looseLink(r.marks));
}
// 直接貼的網址和 [網址](網址) 是同一回事
const looseLink = (marks) => (marks.get('link')?.auto ? new Map(marks).set('link', { href: marks.get('link').href }) : marks);
const runsKey = (runs) => runs.map(runKey).join('\n');

// 兩串 token 看起來是不是同一份內容
export const sameInline = (a, b) => runsKey(normalize(inlineRuns(a))) === runsKey(normalize(inlineRuns(b)));

// ── 整理成 Markdown 表達得出來的樣子 ──
//   粗斜體、刪除、螢光不包住頭尾的空白與換行（** 重點** 不成立，空白移到外面）；
//   標籤、數學旁邊緊貼會連成別的意思的字時補一個空白
export function normalize(runs) {
  let list = merge(runs.map(cleanLeaf).filter(Boolean));
  for (const type of Object.keys(DELIM)) list = trimMark(list, type);
  const out = [];
  for (const r of merge(list)) {
    const prev = out[out.length - 1];
    if (prev && needsGap(prev, r)) out.push({ t: 'text', text: ' ', marks: common(prev.marks, r.marks) });
    out.push(r);
  }
  return merge(out).map(plainAuto);
}
function needsGap(prev, r) {
  const first = r.t === 'text' ? charAfter(r.text, 0) : '', last = prev.t === 'text' ? charBefore(prev.text, prev.text.length) : '';
  if (prev.t === 'tag' && first && TAG_CHAR.test(first)) return true;
  if (r.t === 'tag') return prev.t === 'tag' || prev.t === 'math' || (last !== '' && !tagCanStart(last, last.length));
  if (prev.t === 'math' && (r.t === 'math' || (!prev.display && /[\dA-Za-z_{(]/.test(first)))) return true;
  return r.t === 'math' && !r.display && isDigit(r.text[0]) && (prev.t === 'tag' || isAsciiWord(last));
}

// 寫不進 Markdown 的字先換掉（筆記名稱裡的方括號、空的程式碼）
function cleanLeaf(r) {
  switch (r.t) {
    case 'text': return r.text ? r : null;
    case 'code': return r.text ? { ...r, text: r.text.replace(/\n/g, ' ') } : null;
    case 'math': return cleanMath(r);
    case 'wiki': case 'embed': return cleanWiki(r);
    case 'image': {
      let text = String(r.text ?? '').replace(/\s*\n+\s*/g, ' ');
      // 說明本身長得像尺寸（圖|300）會被讀成寬度
      if (!r.w && (parseSize(text) || /\|\s*\d+(x\d+)?\s*$/.test(text))) text = text.replace(/\|/g, '／').replace(/^\s*(\d)/, '圖 $1');
      return r.src ? { ...r, text } : text ? { t: 'text', text, marks: r.marks } : null;
    }
    default: return r;
  }
}
const inlineMathOk = (text) => mathAt('$' + text + '$', 0)?.end === text.length + 2;
function cleanMath(r) {
  let text = String(r.text ?? '').trim();
  if (!text) return null;
  if (!r.display && !inlineMathOk(text)) text = '{' + text + '}';      // $5塊$ 會被當成價錢，加一層大括號意思不變
  if (!r.display && inlineMathOk(text)) return { ...r, text };
  return { ...r, display: true, text: text.replace(/\$(?=\$)/g, '$ ') };
}
const wikiPart = (s, bad) => String(s ?? '').replace(bad, ' ').trim().replace(/[\\\s]+$/, '');
function cleanWiki(r) {
  const NAME = /[[\]\n|]/g, k = { ...r, target: wikiPart(r.target, NAME).replace(/^[\^\s]+/, ''), heading: wikiPart(r.heading, NAME), block: wikiPart(r.block, NAME), alias: wikiPart(r.alias, /[[\]\n]/g) };
  if (k.block) k.heading = '';
  const size = r.t === 'embed' && !k.w ? parseSize(k.alias) : null;     // ![[圖|300]] 的 300 就是寬
  if (size) Object.assign(k, size);
  if (k.w) k.alias = '';
  if (k.target || k.heading || k.block) return k;
  return k.alias ? { t: 'text', text: k.alias, marks: r.marks } : null;
}
// 文字被改過的「自動連結」就是一般連結
const autoText = (href, t) => href === t || href === 'mailto:' + t || href === 'https://' + t;
function plainAuto(r) {
  const link = r.marks.get('link');
  if (!link?.auto || (r.t === 'text' && autoText(link.href, r.text) && !link.title)) return r;
  return { ...r, marks: new Map(r.marks).set('link', { href: link.href, ...(link.title ? { title: link.title } : {}) }) };
}
const common = (a, b) => new Map([...a].filter(([k, v]) => b.has(k) && markKey(k, v) === markKey(k, b.get(k))));
function merge(runs) {
  const out = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    // 緊鄰的兩段程式碼反引號會黏在一起，也合成一段
    if ((r.t === 'text' || r.t === 'code') && last?.t === r.t && marksKey(last.marks) === marksKey(r.marks)) out[out.length - 1] = { ...last, text: last.text + r.text };
    else out.push(r);
  }
  return out;
}
const isBlank = (r) => r.t === 'br' || (r.t === 'text' && !/\S/.test(r.text));
function trimMark(runs, type) {
  const drop = (r) => { const marks = new Map(r.marks); marks.delete(type); return { ...r, marks }; };
  const out = [];
  for (let i = 0; i < runs.length;) {
    if (!runs[i].marks.has(type)) { out.push(runs[i++]); continue; }
    let j = i; while (j < runs.length && runs[j].marks.has(type)) j++;
    const span = runs.slice(i, j), head = [], tail = [];
    while (span.length && isBlank(span[0])) head.push(drop(span.shift()));
    while (span.length && isBlank(span[span.length - 1])) tail.unshift(drop(span.pop()));
    if (span.length) {
      const a = span[0], lead = a.t === 'text' ? /^\s*/.exec(a.text)[0] : '';
      if (lead) { head.push(drop({ ...a, text: lead })); span[0] = { ...a, text: a.text.slice(lead.length) }; }
      const z = span[span.length - 1], trail = z.t === 'text' ? /\s*$/.exec(z.text)[0] : '';
      if (trail) { tail.unshift(drop({ ...z, text: trail })); span[span.length - 1] = { ...z, text: z.text.slice(0, -trail.length) }; }
    }
    out.push(...head, ...span, ...tail);
    i = j;
  }
  return out;
}

// ── 跳脫：只跳脫「不跳脫就會變成語法」的字 ──

const SMART = /[\\`*~=$[\]<#(!%^@&_:]|www\./gi;
const HTML_LIKE = /<(?:[A-Za-z][A-Za-z0-9-]*(?:[\s/][^<>]*)?>|\/[A-Za-z][A-Za-z0-9-]*\s*>|!--|[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*>|[^\s<>@]+@[^\s<>]+>)/y;
const ANY_TAG = /<[A-Za-z/!?]/y;
const BRACKET = /\[(?:\[[^[\]\n]+\]\]|\^[^\s[\]^]+\]|(?:\\.|[^\\\]])*\](?=[({[:]))/y;
const sticky = (re, s, i) => { re.lastIndex = i; return re.test(s); };

// ctx：{ before, after（這段文字左右緊接的字）, inBracket, ticks（全文有幾個反引號） }
function escapeText(text, cfg, ctx) {
  const md = cfg.dialect === 'md';
  if (cfg.escape === 'heavy') return text.replace(SMART, (c) => (c.length > 1 ? c.slice(0, -1) + '\\.' : (c === '_' || c === '&') && !md ? c : '\\' + c));
  return text.replace(SMART, (c, i) => (mustEscape(text, i, c, cfg, ctx) ? (c.length > 1 ? c.slice(0, -1) + '\\.' : '\\' + c) : c));
}
function mustEscape(text, i, c, cfg, { before, after, inBracket, ticks }) {
  const md = cfg.dialect === 'md', next = text[i + 1] ?? after, rest = (n) => text.slice(i, i + n);
  switch (c) {
    case '\\': return isAsciiPunct(next) || next === '\n';
    case '`': return ticks > 1 || cfg.nested;
    case '*': case '~': case '=': case '_': return delimActive(text, i, c, cfg, before, after);
    case '$': return cfg.nested || !!mathAt(text, i, cfg.strict) || (after === '$' && i + 1 === text.length);
    case '[': return inBracket || sticky(BRACKET, text, i);
    case ']': return inBracket;
    case '<': return sticky(md ? ANY_TAG : HTML_LIKE, text, i);
    case '#': return hashActive(text, i, cfg, before);
    case '(': return rest(4) === '((b_';
    case '!': case '^': return next === '[';
    case '%': return text[i + 1] === '%' && text[i - 1] !== '%' && text.indexOf('%%', i + 2) > 0;
    case '&': return md && /^&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i.test(rest(40));
    case '@': return /[A-Za-z0-9._%+-]$/.test(text.slice(Math.max(0, i - 1), i)) && /^@[A-Za-z0-9-]+\.[A-Za-z0-9]/.test(rest(80));
    case ':': return text.startsWith('//', i + 1) && /https?$/i.test(text.slice(Math.max(0, i - 5), i));
    default: return /^www\.[^\s.]+\./i.test(rest(80)) && !isAsciiWord(text[i - 1] || '');
  }
}
function delimActive(text, i, c, cfg, before, after) {
  if (c === '_' && cfg.dialect !== 'md') return false;
  let a = i, b = i + 1;
  while (text[a - 1] === c) a--;
  while (text[b] === c) b++;
  if (c === '~' || c === '=') {
    if (i > a) return false;                                       // 兩個連著的跳脫第一個就夠
    if (b - a !== 2 && !(a === 0 && before === c) && !(b === text.length && after === c)) return false;
  }
  const prev = charBefore(text, a) || before, next = charAfter(text, b) || after;
  if (c === '_' && isWord(prev) && isWord(next)) return false;
  if (!cfg.strict && isDigit(prev) && isDigit(next)) return false;
  if (!cfg.strict && c === '*' && b - a === 1 && isAsciiWord(prev) && isAsciiWord(next)) return false;
  const f = flank(prev, next, c !== '_');
  return f.open || f.close;
}
function hashActive(text, i, cfg, before) {
  if (i === 0 ? before && !tagCanStart(before, before.length) : !tagCanStart(text, i)) return false;
  let j = i + 1;
  while (j < text.length && TAG_CHAR.test(charAfter(text, j))) j += charAfter(text, j).length;
  const name = text.slice(i + 1, j).replace(/[/-]+$/, '');
  return cfg.strict ? /[^\d/_-]/.test(name) : name !== '' && isTagName(name);
}

// ── 葉子 ──

function codeSpan(text) {
  const used = new Set((text.match(/`+/g) || []).map((x) => x.length));
  let n = 1; while (used.has(n)) n++;
  const edge = text[0] + text[text.length - 1], pad = edge.includes('`') || (edge === '  ' && /[^ ]/.test(text)) ? ' ' : '';
  return '`'.repeat(n) + pad + text + pad + '`'.repeat(n);
}
// 連結的 (網址 "說明")；網址有空白或括號不成對時用 <> 包起來
export function linkTarget(href, title) {
  let url = String(href ?? '').replace(/\n/g, '%0A'), depth = 0, plain = url !== '' && url[0] !== '<' && !/[\s\u0000-\u001F]/.test(url);
  for (const c of url) { if (c === '(') depth++; else if (c === ')' && --depth < 0) plain = false; }
  url = plain && !depth ? url.replace(/\\(?=[!-/:-@[-`{-~])/g, '\\\\') : '<' + url.replace(/[\\<>]/g, '\\$&') + '>';
  return '(' + url + (title ? ' "' + String(title).replace(/\n+/g, ' ').replace(/["\\]/g, '\\$&') + '"' : '') + ')';
}
const wikiInner = (k) => k.target + (k.block ? '#^' + k.block : k.heading ? '#' + k.heading : '');
const sizeText = (k) => (k.w ? '|' + Math.round(k.w) + (k.h ? 'x' + Math.round(k.h) : '') : '');

function leaf(r, cfg) {
  const nested = { ...cfg, inBracket: true, nested: true };        // 註腳、圖片說明裡看不到外面的字，反引號與 $ 一律跳脫
  switch (r.t) {
    case 'br': return '\n';
    case 'code': return codeSpan(r.text);
    case 'math': { const pad = r.display && /^\$|\$$/.test(r.text) ? ' ' : '', d = r.display ? '$$' : '$'; return d + pad + r.text + pad + d; }
    case 'wiki': return '[[' + wikiInner(r) + (r.alias ? '|' + r.alias : '') + ']]';
    case 'embed': return '![[' + wikiInner(r) + (r.w ? sizeText(r) : r.alias ? '|' + r.alias : '') + ']]';
    case 'blockref': return '((' + r.target + '))';
    case 'tag': return '#' + r.target;
    case 'footnote': return r.inline ? '^[' + tokensToInline(r.children, nested) + ']' : '[^' + r.target + ']';
    case 'image': return '![' + tokensToInline([{ t: 'text', text: r.text }], nested) + sizeText(r) + ']' + linkTarget(r.src, r.title);
    default: return r.raw || r.text || '';
  }
}

// ── 樣式的開頭與結尾 ──

function openText(m, cfg) {
  if (m.type === 'link') return m.auto === 'bare' ? '' : m.auto === 'angle' ? '<' : '[';
  if (m.type === 'span') return cfg.spans === 'html' ? spanHtml(m).open : '[';
  if (m.type === 'html') return m.value.map((h) => h.open ?? '<' + h.tag + '>').join('');
  return DELIM[m.type] && !m.tagged ? DELIM[m.type] : '<' + TAGS[m.type] + '>';
}
function closeText(m, cfg) {
  if (m.type === 'link') return m.auto === 'bare' ? '' : m.auto === 'angle' ? '>' : ']' + linkTarget(m.value.href, m.value.title);
  if (m.type === 'span') return cfg.spans === 'html' ? spanHtml(m).close : ']{' + m.parts.map((p) => ({ underline: 'u', color: 'c=' + p.value, bg: 'bg=' + p.value }[p.type])).join(' ') + '}';
  if (m.type === 'html') return [...m.value].reverse().map((h) => h.close ?? '</' + h.tag + '>').join('');
  return DELIM[m.type] && !m.tagged ? DELIM[m.type] : '</' + TAGS[m.type] + '>';
}
// 顏色寫成 HTML：別的軟體不認得 {c=taro}，但都會畫 span
function spanHtml(m) {
  const css = [], part = (t) => m.parts.find((p) => p.type === t), u = part('underline');
  if (part('color')) css.push('color:' + PALETTE[part('color').value].text);
  if (part('bg')) css.push('background-color:' + PALETTE[part('bg').value].bg);
  const span = css.length ? '<span style="' + css.join(';') + '">' : '';
  return { open: (u ? '<u>' : '') + span, close: (span ? '</span>' : '') + (u ? '</u>' : '') };
}

// ── 寫出 ──

// 每段的每個樣式連續到第幾段為止
function markEnds(runs) {
  const ends = [];
  for (let i = runs.length - 1; i >= 0; i--) {
    ends[i] = new Map();
    for (const [k, v] of runs[i].marks) {
      const next = runs[i + 1]?.marks;
      ends[i].set(k, next?.has(k) && !v.auto && markKey(k, next.get(k)) === markKey(k, v) ? ends[i + 1].get(k) : i + 1);   // 直接貼的網址各自獨立
    }
  }
  return ends;
}

// tagged：要改用 <b><i> 寫的樣式（badSpots 找出來的）
function build(runs, cfg, tagged) {
  const ends = markEnds(runs), stack = [], spots = [];
  const ticks = runs.reduce((n, r) => n + (r.t === 'code' ? 2 : r.t === 'text' ? r.text.split('`').length - 1 : 0), 0);
  let out = '';
  const close = (to) => { while (stack.length > to) { const m = stack.pop(); if (m.spot) m.spot.closeAt = out.length; out += closeText(m, cfg); } };
  runs.forEach((r, i) => {
    const isOpen = (k) => stack.some((m) => m.keys.includes(k)), end = (k) => ends[i].get(k);
    // 已經結束的、或比新開的還早結束的先關掉，否則會交錯
    const reach = Math.max(0, ...[...r.marks.keys()].filter((k) => !isOpen(k)).map(end));
    let keep = 0;
    while (keep < stack.length && stack[keep].end > i && stack[keep].end >= reach) keep++;
    close(keep);
    // 先開涵蓋比較長的，拆開的次數最少；直接貼的網址一定在最裡層
    const auto = r.marks.has('link') ? autoForm(r, end('link') === i + 1, cfg, runs[i + 1]) : null;
    const need = [...r.marks.keys()].filter((k) => !isOpen(k))
      .sort((a, b) => (auto ? (a === 'link') - (b === 'link') : 0) || end(b) - end(a) || RANK.indexOf(a) - RANK.indexOf(b));
    for (let n = 0; n < need.length; n++) {
      const k = need[n], m = { type: k, value: r.marks.get(k), keys: [k], end: end(k), auto: k === 'link' ? auto : null };
      if (SPAN_ORDER.includes(k)) {
        while (SPAN_ORDER.includes(need[n + 1]) && end(need[n + 1]) === m.end) m.keys.push(need[++n]);
        m.type = 'span';
        m.parts = SPAN_ORDER.filter((x) => m.keys.includes(x)).map((x) => ({ type: x, value: r.marks.get(x) }));
      }
      m.tagged = cfg.tags || tagged?.has(k + i) || (cfg.tagItalic && k === 'italic');
      if (DELIM[k] && !m.tagged) spots.push(m.spot = { id: k + i, type: k, openAt: out.length, closeAt: -1 });
      out += openText(m, cfg);
      stack.push(m);
    }
    if (r.t !== 'text') out += leaf(r, cfg);
    else if (cfg.escape === 'raw' || auto) out += r.text;
    else out += escapeText(r.text, cfg, { before: charBefore(out, out.length), after: nextChar(runs, i, ends), ticks, inBracket: cfg.inBracket || stack.some((m) => m.type === 'link' || (m.type === 'span' && cfg.spans !== 'html')) });
  });
  close(0);
  return { out, spots };
}
// 這段文字後面緊接著什麼字（跳脫要看左右）；接的是樣式邊界時用星號代表
const LEAF_START = { code: '`', math: '$', tag: '#', wiki: '[', footnote: '[', blockref: '(', image: '!', embed: '!', br: '\n' };
function nextChar(runs, i, ends) {
  const r = runs[i], n = runs[i + 1];
  if (!n) return r.marks.size ? '*' : '';
  if (n.marks.has('link') && !r.marks.has('link')) return '[';
  if ([...ends[i].values()].includes(i + 1) || [...n.marks.keys()].some((k) => !r.marks.has(k))) return '*';
  return n.t === 'text' ? charAfter(n.text, 0) : LEAF_START[n.t] || '<';
}
function autoForm(r, single, cfg, next) {
  const v = r.marks.get('link');
  if (!v.auto || !single || r.t !== 'text') return null;
  // 網址後面緊接中文時，別的軟體會把中文也算進網址，要用 <> 包起來
  const glued = cfg.strict && next?.t === 'text' && /^[^\s<]*[^\x00-\x7F]/.test(next.text);
  if (cfg.auto === 'bare' && !glued) return 'bare';
  return v.href === 'https://' + r.text ? null : 'angle';
}

// 哪些粗斜體的符號在這個位置不成立（兩邊的字不對，或跟別的星號黏在一起）
function badSpots(out, spots, cfg) {
  const bad = new Set();
  const edge = (i, d) => {
    let a = i, b = i + d.length;
    while (out[a - 1] === d[0]) a--;
    while (out[b] === d[0]) b++;
    const prev = charBefore(out, a), next = charAfter(out, b);
    return { n: b - a, ...flank(prev, next, !cfg.strictMarks), digits: isDigit(prev) && isDigit(next), wordy: isAsciiWord(prev) && isAsciiWord(next) };
  };
  for (const p of spots) {
    const d = DELIM[p.type], o = edge(p.openAt, d), c = edge(p.closeAt, d);
    const crowded = p.type !== 'bold' && (o.n !== d.length || c.n !== d.length), inWord = p.type === 'italic' ? o.wordy || c.wordy : p.type !== 'bold' && o.wordy && c.wordy;
    if (!o.open || !c.close || o.digits || c.digits || crowded || inWord) bad.add(p.id);
  }
  return bad;
}

// 網頁中常見的純文字與一般連結。保留原有的讀回檢查，但不必先把每個字串
// 拆成樣式、排序兩次再序列化。遇到樣式、相鄰連結或可能有歧義的語法走完整流程。
export function paragraphContent(tokens) {
  let out = '', previous = '';
  for (const k of tokens) {
    if (k.t === previous) return tokensToInline(tokens);
    previous = k.t;
    if (k.t === 'text' && !NEEDS_CHECK.test(k.text)) {
      out += k.text;
      continue;
    }
    const label = k.t === 'link' && !k.auto && !k.title && k.children?.length === 1 && k.children[0];
    if (label?.t !== 'text' || !label.text || NEEDS_CHECK.test(label.text)) return tokensToInline(tokens);
    out += '[' + label.text + ']' + linkTarget(k.href);
  }
  if (tokens.length === 1 && previous === 'text') return out;
  const check = inlineTokens(out);
  const same = check.length === tokens.length && check.every((v, i) => {
    const k = tokens[i];
    if (v.t !== k.t) return false;
    if (v.t === 'text') return v.text === k.text;
    return v.href === k.href && !v.title && !v.auto && v.children?.length === 1 &&
      v.children[0].t === 'text' && v.children[0].text === k.children[0].text;
  });
  return same ? out : tokensToInline(tokens);
}

// token → content 字串。token 可以是 inlineTokens 的結果，也可以自己組（容器給 children 或只給 text 都行）。
// opts 是給 Markdown 檔用的（blocksToMd 會帶），平常不用給：
//   dialect 'md' 連底線、&、< 一起顧　strict 別的 Markdown 軟體也要讀得對
//   strictMarks 粗斜體不靠中文規則也要成立（否則寫成 <b>）　spans 'html' 底線與顏色寫成 <u>、<span style>
export function tokensToInline(tokens, opts = {}) {
  const base = { dialect: 'content', auto: 'bare', ...opts }, runs = normalize(inlineRuns(tokens));
  if (!runs.length) return '';
  if (runs.length === 1 && runs[0].t === 'text' && !runs[0].marks.size && !NEEDS_CHECK.test(runs[0].text)) return runs[0].text;
  const want = runsKey(runs);
  const readsAs = (s, extra) => runsKey(normalize(inlineRuns(inlineTokens(s, { dialect: base.dialect, ...extra })))) === want;
  const good = (s) => readsAs(s) && (!base.strictMarks || readsAs(s, { cjk: false, strict: true }));

  if (!base.inBracket) {
    const { out } = build(runs, { ...base, escape: 'raw' });
    if (good(out) && (!base.strict || readsAs(out, { strict: true }))) return out;
  }
  const smart = { ...base, escape: 'smart' }, first = build(runs, smart);
  if (good(first.out)) return first.out;
  const bad = badSpots(first.out, first.spots, base), angle = { ...smart, auto: 'angle' }, heavy = { ...angle, escape: 'heavy' };
  const tries = [[smart, bad], [angle, bad], [angle], [{ ...angle, tagItalic: true }], [{ ...angle, tags: true }], [heavy], [heavy, bad], [{ ...heavy, tags: true }]];
  let out = '';
  for (const [cfg, set] of tries) { out = build(runs, cfg, set).out; if (good(out)) return out; }
  return out;
}
