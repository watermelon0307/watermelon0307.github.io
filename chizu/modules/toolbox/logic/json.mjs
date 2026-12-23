// JSON 的整理、修復、查詢與轉型別。純函式；讀檔與錯誤位置用 calc/data.mjs 的 readJson。
export const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);

// ── 寬鬆地讀：單引號、沒加引號的名稱、多的逗號、註解、True/None、少了結尾括號 ──
const CLOSE = { '"': '"', "'": "'", '`': '`', '“': '”', '‘': '’' }, WORDS = { true: true, false: false, null: null, True: true, False: false, None: null, undefined: null, NaN: null };
/** 讀得懂就回值，讀不懂丟錯。用在「幫我修好」。 */
export function readLoose(text) {
  const s = String(text).replace(/^\ufeff/, ''); let i = 0;
  const skip = () => { for (;;) { const m = /^(?:\s+|\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)/.exec(s.slice(i, i + 5000)); if (!m) return; i += m[0].length; } };
  const string = () => {
    const end = CLOSE[s[i++]]; let out = '';
    while (i < s.length && s[i] !== end) {
      if (s[i] !== '\\') { out += s[i++]; continue; }
      const c = s[i + 1]; i += 2;
      if (c === 'u') { out += String.fromCharCode(parseInt(s.slice(i, i + 4), 16) || 63); i += 4; } else out += { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' }[c] ?? c ?? '';
    }
    i++; return out;
  };
  const list = (end, item) => { i++; for (;;) { skip(); while (s[i] === ',') { i++; skip(); } if (i >= s.length) return; if (s[i] === end) { i++; return; } if ('}])'.includes(s[i])) { i++; return; } item(); } };
  const key = () => { if (CLOSE[s[i]]) return string(); const m = /^[^\s:,{}[\]]+/.exec(s.slice(i, i + 300)); if (!m) throw new Error('這裡看不懂'); i += m[0].length; return m[0]; };
  const value = () => {
    skip(); const c = s[i];
    if (c === '{') { const o = {}; list('}', () => { const k = key(); skip(); if (s[i] === ':' || s[i] === '=') i++; o[k] = value(); }); return o; }
    if (c === '[' || c === '(') { const a = []; list(c === '[' ? ']' : ')', () => a.push(value())); return a; }
    if (CLOSE[c]) return string();
    const m = /^[^\s,{}[\]()]+/.exec(s.slice(i, i + 400)); if (!m) throw new Error('這裡看不懂'); i += m[0].length;
    if (m[0] in WORDS) return WORDS[m[0]];
    const n = Number(m[0].replace(/_/g, '')); return Number.isFinite(n) ? n : m[0];
  };
  const out = value(); skip(); if (s[i] === ';') i++; skip();
  if (i < s.length) throw new Error('後面還有看不懂的東西');
  if (out === null || typeof out !== 'object') throw new Error('看不出是一份 JSON');
  return out;
}

// ── 路徑查詢：$.a.b[0]、items[*].name、..id、[?(@.price > 10)] ──
const STEP = /^(?:\.\.([\p{L}_$][\p{L}\p{N}_$-]*|\*)|\.?([\p{L}_$][\p{L}\p{N}_$-]*|\*)|\[\s*(-?\d+)\s*\]|\[\s*\*\s*\]|\[\s*(?:"([^"]*)"|'([^']*)')\s*\]|\[\s*\?\s*\(?\s*@\.?([\p{L}\p{N}_$.-]*)\s*(?:(==|!=|>=|<=|>|<|=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\])]+)))?\s*\)?\s*\])/u;
const children = (v) => (Array.isArray(v) ? v.map((x, i) => [i, x]) : v && typeof v === 'object' ? Object.entries(v) : []);
const join = (path, k) => (typeof k === 'number' ? `${path}[${k}]` : /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`);
const meets = (a, op, b) => { if (!op) return a !== undefined && a !== null && a !== false; const n = Number(b), x = typeof a === 'number' && Number.isFinite(n) ? [a, n] : [String(a), String(b)]; return { '==': x[0] === x[1], '=': x[0] === x[1], '!=': x[0] !== x[1], '>': x[0] > x[1], '<': x[0] < x[1], '>=': x[0] >= x[1], '<=': x[0] <= x[1] }[op]; };
/** → [{ path, value }]；路徑看不懂時丟錯，訊息說明哪一段 */
export function queryJson(root, path) {
  let rest = String(path).trim().replace(/^\$/, ''), hits = [{ path: '$', value: root }];
  if (rest && !/^[.[]/.test(rest)) rest = '.' + rest;
  while (rest) {
    const m = STEP.exec(rest); if (!m) throw new Error(`「${rest.slice(0, 20)}」看不懂。寫法像 items[0].name、items[*].name、..id`);
    const [all, deep, name, index, q1, q2, field, op, v1, v2, v3] = m, next = [], key = name ?? q1 ?? q2;
    for (const h of hits) {
      if (deep !== undefined) { const walk = (p, v, top) => { for (const [k, x] of children(v)) { if (deep === '*' || k === deep) next.push({ path: join(p, k), value: x }); walk(join(p, k), x); } }; walk(h.path, h.value); }
      else if (field !== undefined) for (const [k, x] of children(h.value)) { const got = field ? field.split('.').reduce((o, f) => o?.[f], x) : x; if (meets(got, op, v1 ?? v2 ?? v3)) next.push({ path: join(h.path, k), value: x }); }
      else if (index !== undefined) { const i = Number(index), at = i < 0 ? h.value?.length + i : i; if (Array.isArray(h.value) && at in h.value) next.push({ path: join(h.path, at), value: h.value[at] }); }
      else if (key === '*' || /^\[\s*\*/.test(all)) for (const [k, x] of children(h.value)) next.push({ path: join(h.path, k), value: x });
      else if (h.value && typeof h.value === 'object' && Object.hasOwn(h.value, key)) next.push({ path: join(h.path, key), value: h.value[key] });
    }
    hits = next.slice(0, 20000); rest = rest.slice(all.length);
  }
  return hits;
}

// ── TypeScript 型別 ──
const pascal = (s) => String(s).replace(/[^\p{L}\p{N}]+(.)?/gu, (_, c) => (c || '').toUpperCase()).replace(/^\p{Ll}/u, (c) => c.toUpperCase()).replace(/^(\d)/, 'N$1') || 'Item';
const single = (s) => (/ies$/i.test(s) ? s.replace(/ies$/i, 'y') : /(?:ss|us|is)$/i.test(s) ? s : /ses$|xes$|ches$/i.test(s) ? s.replace(/es$/i, '') : s.replace(/s$/i, '')) || s;
export function toTypes(value, name = 'Data') {
  const out = [], names = new Set();
  const unique = (key) => { const base = pascal(key); let n = base, i = 2; while (names.has(n)) n = base + i++; names.add(n); return n; };
  function typeOf(samples, key) {
    const kinds = new Set(), objects = [], items = []; let list = false;
    for (const v of samples) { if (v === null) kinds.add('null'); else if (Array.isArray(v)) { list = true; items.push(...v); } else if (typeof v === 'object') objects.push(v); else kinds.add(typeof v); }
    const parts = [];
    if (objects.length) parts.push(Object.keys(objects[0]).length || objects.length > 1 ? shape(objects, key) : 'Record<string, unknown>');
    if (list) { const t = items.length ? typeOf(items, single(key)) : 'unknown'; parts.push(t.includes(' ') ? `(${t})[]` : t + '[]'); }
    for (const k of ['string', 'number', 'boolean', 'null']) if (kinds.has(k)) parts.push(k);
    return parts.join(' | ') || 'unknown';
  }
  function shape(objects, key) {
    const id = unique(key), at = out.push('') - 1, keys = [...new Set(objects.flatMap(Object.keys))];
    out[at] = `export interface ${id} {\n${keys.map((k) => { const has = objects.filter((o) => Object.hasOwn(o, k)); return `  ${/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(k) ? k : JSON.stringify(k)}${has.length < objects.length ? '?' : ''}: ${typeOf(has.map((o) => o[k]), k)};`; }).join('\n')}\n}`;
    return id;
  }
  const top = typeOf([value], Array.isArray(value) ? name + 'Item' : name);
  return [...(top === pascal(name) ? [] : [`export type ${pascal(name)} = ${top};`]), ...out].join('\n\n');
}
/** 這份資料大概長怎樣：「3 筆，每筆 5 個欄位」 */
export function sizeOf(value) { const keys = (o) => Object.keys(o).length; return Array.isArray(value) ? `${value.length.toLocaleString()} 筆${value.length && value[0] && typeof value[0] === 'object' && !Array.isArray(value[0]) ? `，每筆 ${keys(value[0])} 個欄位` : ''}` : value && typeof value === 'object' ? `${keys(value)} 個欄位` : '一個值'; }
