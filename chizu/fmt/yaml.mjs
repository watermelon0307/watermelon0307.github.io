// 筆記開頭 --- 之間的 YAML（frontmatter）：讀、寫、只改動到的欄位。
// 支援：巢狀對應與清單、[行內, 清單]、{行內: 對應}、引號、| 與 > 多行文字、註解。
// 日期保留成字串（'2026-12-24'），不變成 Date。錨點、標籤這類少見語法丟 YamlError，呼叫的人改存原文。

export class YamlError extends Error {
  constructor(message, line) { super(`第 ${line + 1} 行：${message}`); this.name = 'YamlError'; this.line = line; }
}

// ── 讀 ──

export function parseYaml(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n').map((raw, n) => {
    const m = /^([ \t]*)(.*)$/.exec(raw);
    return { raw, n, ind: m[1].replace(/\t/g, '  ').length, s: m[2].replace(/[ \t]+$/, '') };
  });
  const r = new Reader(lines);
  r.skip();
  if (r.done()) return {};
  const v = r.node(r.line().ind);
  r.skip();
  if (!r.done()) throw new YamlError('縮排對不起來', r.line().n);
  return v;
}

// 「名稱: 內容」；冒號後面一定要有空白或換行，全形冒號不算
function matchKey(s) {
  if (s[0] === '"' || s[0] === "'") {
    const m = /^(?:"((?:\\.|[^"\\])*)"|'((?:''|[^'])*)')\s*:(?=\s|$)/.exec(s);
    return m ? { key: m[1] !== undefined ? unescapeDouble(m[1]) : m[2].replace(/''/g, "'"), rest: s.slice(m[0].length) } : null;
  }
  if (/^[#&*!|>%@`[\]{},]/.test(s) || /^[-?](?:\s|$)/.test(s)) return null;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === ':' && (i + 1 === s.length || /\s/.test(s[i + 1]))) return i ? { key: s.slice(0, i).trim(), rest: s.slice(i + 1) } : null;
    if (s[i] === '#' && /\s/.test(s[i - 1] || '')) return null;
  }
  return null;
}

class Reader {
  constructor(lines) { this.lines = lines; this.i = 0; }
  done() { return this.i >= this.lines.length; }
  line() { return this.lines[this.i]; }
  skip() { while (!this.done() && (!this.line().s || this.line().s[0] === '#')) this.i++; }
  fail(msg, l = this.line() || this.lines[this.lines.length - 1]) { throw new YamlError(msg, l.n); }

  node(ind) {
    const l = this.line();
    if (/^-(\s|$)/.test(l.s)) return this.seq(l.ind);
    if (matchKey(l.s)) return this.map(l.ind);
    return this.scalar(l.s, ind - 1);
  }
  map(ind) {
    const out = {};
    for (this.skip(); !this.done() && this.line().ind === ind; this.skip()) {
      const l = this.line(), k = matchKey(l.s);
      if (!k) this.fail('這一行不是「名稱: 內容」');
      Object.defineProperty(out, k.key, { value: this.value(k.rest.trim(), ind), enumerable: true, writable: true, configurable: true });
    }
    if (!this.done() && this.line().ind > ind) this.fail('縮排對不起來');
    return out;
  }
  seq(ind) {
    const out = [];
    for (this.skip(); !this.done() && this.line().ind === ind && /^-(\s|$)/.test(this.line().s); this.skip()) {
      const l = this.line(), rest = l.s.slice(1).replace(/^\s+/, ''), inner = ind + (l.s.length - rest.length);
      if (rest && (matchKey(rest) || /^-(\s|$)/.test(rest))) { l.s = rest; l.ind = inner; out.push(this.node(inner)); }   // - 名稱: 內容
      else out.push(this.value(rest, ind));
    }
    if (!this.done() && this.line().ind > ind) this.fail('縮排對不起來');
    return out;
  }
  // 冒號（或減號）後面的東西；空的就看下一行縮進去的內容
  value(s, ind) {
    if (s && s[0] !== '#') return this.scalar(s, ind);
    this.i++; this.skip();
    if (this.done()) return null;
    const l = this.line();
    if (l.ind > ind || (l.ind === ind && /^-(\s|$)/.test(l.s) && !/^-(\s|$)/.test(this.lines[this.i - 1]?.s || ''))) return this.node(l.ind);
    return null;
  }
  scalar(s, ind) {
    const c = s[0], here = this.line();
    if (c === '|' || c === '>') return this.block(s, ind);
    if (c === '&' || c === '*' || c === '!' || c === '%' || c === '@' || c === '`') this.fail('這種寫法不支援');
    if (c === '"' || c === "'" || c === '[' || c === '{') {
      const f = new Flow(this.gather(s, ind, c), (m) => this.fail(m, here));
      const v = f.value(true);
      f.ws();
      if (f.i < f.s.length && f.s[f.i] !== '#') this.fail('引號或括號後面多了東西', here);
      return v;
    }
    // 一般文字：後面縮排更深的行接成同一段；出現註解就到此為止
    let text = stripComment(s), open = text === s;
    for (this.i++; open && !this.done() && this.line().s && this.line().ind > ind && this.line().s[0] !== '#' && !matchKey(this.line().s); this.i++) {
      const next = this.line().s, t = stripComment(next);
      text += ' ' + t; open = t === next;
    }
    return plain(text);
  }
  // 引號、括號可能跨行，把同一個值的行接起來
  gather(s, ind, c) {
    const start = this.line();                          // 沒關好的話要說是從哪一行開始的
    this.i++;
    while (!complete(s, c)) {
      if (this.done()) this.fail(c === '"' || c === "'" ? '引號沒有關起來' : '括號沒有關起來', start);
      s += (this.line().s ? ' ' : '\n') + this.line().s;
      this.i++;
    }
    return s;
  }
  block(head, ind) {
    const m = /^([|>])([+-]?)(\d?)([+-]?)\s*(?:#.*)?$/.exec(head);
    if (!m) this.fail('多行文字的記號看不懂');
    const chomp = m[2] || m[4], rows = [];
    this.i++;
    let base = m[3] ? ind + +m[3] : -1;
    for (; !this.done(); this.i++) {
      const l = this.line();
      if (!l.s) { rows.push(''); continue; }
      if (l.ind <= ind) break;
      if (base < 0) base = l.ind;
      rows.push(l.raw.replace(/^[ \t]+/, (w) => w.replace(/\t/g, '  ')).slice(Math.min(base, l.ind)));
    }
    let tail = 0;
    while (rows.length && rows[rows.length - 1] === '') { rows.pop(); tail++; }
    const text = m[1] === '|' ? rows.join('\n') : rows.reduce((o, r, i) => (i === 0 ? r : r === '' ? o + '\n' : rows[i - 1] === '' || /^\s/.test(r) || /^\s/.test(rows[i - 1]) ? o + (rows[i - 1] === '' ? '' : '\n') + r : o + ' ' + r), '');
    return text && chomp !== '-' ? text + '\n' + (chomp === '+' ? '\n'.repeat(tail) : '') : text;
  }
}

const stripComment = (s) => { const m = /\s#/.exec(s); return m ? s.slice(0, m.index).replace(/\s+$/, '') : s; };
// 引號、括號關好了沒：回結尾的下一格，還沒關好是 0
function complete(s, c) {
  if (c === '"' || c === "'") return Math.max(0, closeQuote(s, 0));
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '"' || (s[i] === "'" && /[\s,[{:]/.test(s[i - 1] || ' '))) { const e = closeQuote(s, i); if (e < 0) return 0; i = e - 1; } else if (s[i] === '[' || s[i] === '{') depth++; else if ((s[i] === ']' || s[i] === '}') && --depth === 0) return i + 1;
  }
  return 0;
}
// 引號字串的結尾（結尾引號的下一格），沒關起來回 -1
function closeQuote(s, i) {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    if (q === '"' && s[j] === '\\') { j++; continue; }
    if (s[j] !== q) continue;
    if (q === "'" && s[j + 1] === "'") { j++; continue; }
    return j + 1;
  }
  return -1;
}

const ESC = { 0: '\0', a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r', e: '\x1b', ' ': ' ', '"': '"', '/': '/', '\\': '\\', N: '\x85', _: '\xa0', L: '\u2028', P: '\u2029' };
const unescapeDouble = (s) => s.replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8})|([\s\S]))/g, (m, x, u, U, c) => (c !== undefined ? ESC[c] ?? c : String.fromCodePoint(Math.min(0x10FFFF, parseInt(x || u || U, 16)))));

class Flow {
  constructor(s, fail) { this.s = s; this.i = 0; this.fail = fail; }
  ws() { while (/\s/.test(this.s[this.i] || '')) this.i++; }
  value(top) {
    this.ws();
    const c = this.s[this.i];
    if (c === '[') return this.list();
    if (c === '{') return this.map();
    if (c === '"' || c === "'") return this.quoted();
    if (top) return this.fail('看不懂這個值');
    let j = this.i;
    while (j < this.s.length && !/[,[\]{}]/.test(this.s[j]) && !(this.s[j] === ':' && /[\s,\]}]/.test(this.s[j + 1] || ' '))) j++;
    const t = this.s.slice(this.i, j).trim();
    this.i = j;
    return plain(t);
  }
  quoted() {
    const q = this.s[this.i], end = closeQuote(this.s, this.i), body = this.s.slice(this.i + 1, end - 1);
    if (end < 0) this.fail('引號沒有關起來');
    this.i = end;
    return q === '"' ? unescapeDouble(body) : body.replace(/''/g, "'");
  }
  list() {
    const out = [];
    for (this.i++; ;) {
      this.ws();
      if (this.i >= this.s.length) this.fail('括號沒有關起來');
      if (this.s[this.i] === ']') { this.i++; return out; }
      const v = this.value(); this.ws();
      if (this.s[this.i] === ':') { this.i++; out.push({ [String(v)]: this.value() }); this.ws(); } else out.push(v);
      if (this.s[this.i] === ',') this.i++; else if (this.s[this.i] !== ']') this.fail('清單項目之間少了逗號');
    }
  }
  map() {
    const out = {};
    for (this.i++; ;) {
      this.ws();
      if (this.i >= this.s.length) this.fail('括號沒有關起來');
      if (this.s[this.i] === '}') { this.i++; return out; }
      const k = this.value(); this.ws();
      let v = null;
      if (this.s[this.i] === ':') { this.i++; v = this.value(); this.ws(); }
      Object.defineProperty(out, String(k), { value: v, enumerable: true, writable: true, configurable: true });
      if (this.s[this.i] === ',') this.i++; else if (this.s[this.i] !== '}') this.fail('項目之間少了逗號');
    }
  }
}

const NUMBER = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;
function plain(s) {
  if (s === '' || s === '~' || /^null$/i.test(s)) return null;
  if (/^true$/i.test(s)) return true;
  if (/^false$/i.test(s)) return false;
  // 0912… 這種開頭有零的是電話、編號，不是數字
  if (NUMBER.test(s) && !/^[-+]?0\d/.test(s) && s.length < 16) return +s;
  return s;
}

// ── 寫 ──

const NEEDS_QUOTE = /^[\s\-?:,[\]{}#&*!|>'"%@`]|[\s:]$|:\s|\s#|[\u0000-\u001F\u007F\uFEFF]/;
// 別的軟體會讀成數字、時間、是非的字串（0912…、12:30、no）也加引號；日期不加，Obsidian 要靠它認出日期欄位
const LOOKS_TYPED = /^(?:[-+]?(?:0[xob][\da-f_]+|[\d_]*\.?[\d_]+(?:e[-+]?\d+)?|[\d_]+\.|\.inf|\.nan)|\d+(?::\d+)+(?:\.\d*)?|y|n|yes|no|on|off|=|<<)$/i;
function scalarText(v, flow) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) return String(v);
  const s = String(v);
  const dash = /^-[^\s]/.test(s) && !/^---/.test(s) && !NEEDS_QUOTE.test(s.slice(1)) && !NUMBER.test(s);
  if (s === '' || (NEEDS_QUOTE.test(s) && !dash) || LOOKS_TYPED.test(s) || typeof plain(s) !== 'string' || (flow && /[,[\]{}]/.test(s))) return '"' + s.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '\\r').replace(/[\u0000-\u001F\u007F\uFEFF]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '"';
  return s;
}
// 欄位名稱：n:、12: 別的軟體讀起來還是同一個名字，不必加引號；~:、0x1F: 會被讀成別的，要加
function keyText(k) {
  const t = /^(?:[ny]|0|[1-9]\d{0,14})$/i.test(k) ? k : scalarText(k);
  return t !== k || matchKey(k + ': x')?.key === k ? t : JSON.stringify(k);
}
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);

function entry(k, v, pad) {
  const head = pad + keyText(k) + ':';
  if (Array.isArray(v)) return v.length ? [head, ...v.flatMap((x) => item(x, pad + '  '))] : [head + ' []'];
  if (isMap(v)) return Object.keys(v).length ? [head, ...Object.entries(v).flatMap(([a, b]) => entry(a, b, pad + '  '))] : [head + ' {}'];
  if (typeof v === 'string' && /\n/.test(v) && !/^\s|[^\S\n]\n|[\u0000-\u0008\r]/.test(v)) {
    const body = v.replace(/\n+$/, ''), tail = v.length - body.length;
    return [head + ' |' + (tail === 0 ? '-' : tail > 1 ? '+' : ''), ...body.split('\n').map((l) => (l ? pad + '  ' + l : '')), ...Array(Math.max(0, tail - 1)).fill('')];
  }
  const t = scalarText(v instanceof Date ? v.toISOString() : v);
  return [t ? head + ' ' + t : head];
}
function item(v, pad) {
  if (isMap(v) && Object.keys(v).length) { const rows = Object.entries(v).flatMap(([a, b]) => entry(a, b, pad + '  ')); rows[0] = pad + '- ' + rows[0].slice(pad.length + 2); return rows; }
  if (Array.isArray(v)) return [pad + '- [' + v.map((x) => (typeof x === 'object' && x ? JSON.stringify(x) : scalarText(x, true) || 'null')).join(', ') + ']'];
  if (isMap(v)) return [pad + '- {}'];
  return [(pad + '- ' + (scalarText(v) || (v === '' ? '""' : 'null')))];
}
export function toYaml(obj) {
  return Object.entries(obj || {}).filter(([, v]) => v !== undefined).flatMap(([k, v]) => entry(k, v, '')).join('\n');
}

export const sameValue = (a, b) => a === b || (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)
  && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameValue(a[k], b[k])));

// 用原文當底，只重寫內容有變的欄位；沒動的欄位連引號、註解、順序都不變
export function patchYaml(text, obj) {
  let old;
  try { old = parseYaml(text); } catch { return toYaml(obj); }
  if (sameValue(old, obj)) return text;
  if (!isMap(old)) return toYaml(obj);
  const chunks = [];
  for (const line of text.split('\n')) {
    const k = /^\s/.test(line) || /^-(\s|$)/.test(line) ? null : matchKey(line);
    if (k) chunks.push({ key: k.key, lines: [line] }); else if (chunks.length) chunks[chunks.length - 1].lines.push(line); else chunks.push({ key: null, lines: [line] });
  }
  const out = [], seen = new Set();
  for (const c of chunks) {
    if (c.key === null) { out.push(...c.lines); continue; }
    let end = c.lines.length;                             // 後面的空行與註解是寫給下一個欄位看的，欄位刪了也要留
    while (end > 1 && /^(?:\s*|#.*)$/.test(c.lines[end - 1])) end--;
    const gone = seen.has(c.key) || !Object.prototype.hasOwnProperty.call(obj, c.key) || obj[c.key] === undefined;
    seen.add(c.key);
    if (!gone && sameValue(old[c.key], obj[c.key])) out.push(...c.lines);
    else out.push(...(gone ? [] : entryLike(c.key, obj[c.key], c.lines.slice(0, end))), ...c.lines.slice(end));
  }
  while (out.length > 1 && !out[out.length - 1].trim() && Object.keys(obj).some((k) => !seen.has(k))) out.pop();
  for (const [k, v] of Object.entries(obj)) if (!seen.has(k) && v !== undefined) out.push(...entry(k, v, ''));
  return out.join('\n');
}
// 換了值，寫法照舊：[行內清單] 還是行內、減號原本沒縮排就不縮排、行尾的註解留著
function entryLike(k, v, lines) {
  const rest = matchKey(lines[0]).rest.trim(), end = /^["'[{]/.test(rest) ? complete(rest, rest[0]) : 0, note = /^["'[{]/.test(rest) && !end ? '' : /(?:^|\s+)#.*$/.exec(rest.slice(end))?.[0] || '';
  const simple = Array.isArray(v) && v.length && v.every((x) => x === null || typeof x !== 'object'), flat = simple && lines.some((l) => /^-(\s|$)/.test(l));
  const rows = simple && rest[0] === '[' ? [`${keyText(k)}: [${v.map((x) => scalarText(x, true) || 'null').join(', ')}]`] : flat ? [keyText(k) + ':', ...v.flatMap((x) => item(x, ''))] : entry(k, v, '');
  if (note) rows[0] += (/^\s/.test(note) ? '' : ' ') + note;
  return rows;
}
