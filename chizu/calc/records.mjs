// 一列一列的表格 ↔ 物件。CSV、JSON、貼上的表格都走這裡，欄名與數字的規則才會一致。

/** 資料轉不過去：message 是白話。 */
export class DataError extends Error { constructor(message) { super(message); this.name = 'DataError'; } }

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObject = (v) => v !== null && typeof v === 'object';
const isPlain = (v) => isObject(v) && !Array.isArray(v);
/** 名字剛好叫 __proto__ 時也只是一般的欄位。 */
export function put(target, key, value) {
  if (key === '__proto__') Object.defineProperty(target, key, { value, enumerable: true, configurable: true, writable: true }); else target[key] = value;
}

/** 第一列 → 欄名：空的補「欄3」，重複的加編號。 */
export function columnNames(cells, width = cells.length) {
  const used = new Set();
  return Array.from({ length: width }, (_, i) => {
    const base = String(cells[i] ?? '').trim().replace(/\s+/g, ' ') || `欄${i + 1}`;
    let name = base;
    for (let k = 2; used.has(name); k++) name = `${base}_${k}`;
    used.add(name);
    return name;
  });
}

// ── 文字 → 值 ──
const RE_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/, RE_GROUPED = /^-?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/, RE_CODE = /^(?:0\d+|\d{16,})$/;
/** 像 001、0912345678、16 位以上的卡號，是編號不是數字。 */
export const isCode = (s) => (s.length > 15 || (s.length > 1 && s.charCodeAt(0) === 48)) && RE_CODE.test(s);
/** 哪幾欄放的是編號。同一欄只要有一個，整欄都留文字，才不會有的是數字、有的是文字。 */
export function codeColumns(rows) {
  const found = new Set();
  for (const row of rows) for (let c = 0; c < row.length; c++) if (isCode(String(row[c] ?? '').trim())) found.add(c);
  return found;
}
/** 是數字就回數字，不然回 null。位數太多、換成數字會走樣的不算。 */
export function plainNumber(text) {
  const s = RE_GROUPED.test(text) ? text.replace(/,/g, '') : text;
  if (!RE_NUMBER.test(s)) return null;
  const n = Number(s), digits = s.replace(/^-?0?\.?0*|[eE].*$|\./g, '').length;
  return Number.isFinite(n) && (digits <= 15 || String(n) === s) ? n : null;
}
function typedValue(text, code) {
  const s = text.trim();
  if (s === '') return null;
  if (/^(?:true|false)$/i.test(s)) return s.length === 4;
  return code && /^\d+$/.test(s) ? text : plainNumber(s) ?? text;
}

// ── 列 → 物件 ──
/** 「地址.城市」「品項[0].名稱」→ ['地址', '城市']、['品項', 0, '名稱']。編號太大的不當成清單，免得憑空生出一大串空位。 */
const splitName = (name) => name.replace(/\[(\d+)\]/g, '.$1').split('.').map((k, i) => (i && /^\d{1,3}$/.test(k) ? +k : k));
function plant(root, name, path, value) {
  let at = root;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i], next = own(at, key) ? at[key] : undefined;
    if (next !== undefined && next !== null && !isObject(next)) { put(root, name, value); return; } // 同時有「a」和「a.b」：後者照原名放，兩個都留著
    if (!isObject(next)) grow(at, key, typeof path[i + 1] === 'number' ? [] : {});
    at = at[key];
  }
  grow(at, path[path.length - 1], value);
}
function grow(at, key, value) {
  if (Array.isArray(at) && typeof key === 'number') while (at.length < key) at.push(null);
  put(at, key, value);
}
function reopen(s) {
  if (!/^\s*[[{]/.test(s)) return s;
  try { return JSON.parse(s); } catch { return s; }
}

/**
 * 文字的二維陣列 → 物件陣列。整列空白的略過。
 * header:false 沒有標題列，回傳二維陣列；typed:false 全部留文字；nested:true 把「地址.城市」這種欄名還原成一層一層（空白格不放進去）。
 */
export function rowsToJson(rows, { header = true, typed = true, nested = false } = {}) {
  const filled = rows.filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
  if (!filled.length) return [];
  const body = header ? filled.slice(1) : filled, codes = typed ? codeColumns(body) : null, width = filled.reduce((n, r) => Math.max(n, r.length), 0);
  const read = (s, c) => { const text = String(s ?? ''), v = typed ? typedValue(text, codes.has(c)) : text; return nested && typeof v === 'string' ? reopen(v) : v; };
  if (!header) return body.map((r) => Array.from({ length: width }, (_, c) => read(r[c], c)));
  const names = columnNames(filled[0], width), paths = names.map((n) => (nested && /[.[]/.test(n) ? splitName(n) : null));
  return body.map((r) => {
    const out = {};
    names.forEach((name, c) => {
      const v = read(r[c], c);
      if (nested && (v === null || v === '')) return;
      if (paths[c]) plant(out, name, paths[c], v); else put(out, name, v);
    });
    return out;
  });
}

// ── 物件 → 列 ──
const MAX_COLUMNS = 16384, MAX_DEPTH = 100;
/** 一格能放的內容：清單用「; 」接起來；裡面還有物件、或本身就有分號的，寫成 JSON 才不會混在一起。 */
function leaf(v, arrays) {
  if (!isObject(v)) return v === undefined ? null : typeof v === 'bigint' ? String(v) : typeof v === 'number' && !Number.isFinite(v) ? null : v;
  if (Array.isArray(v) && !v.length) return null;
  const simple = Array.isArray(v) && arrays !== 'json' && v.every((x) => !isObject(x) && !(typeof x === 'string' && /[;\n]/.test(x)));
  return simple ? v.map((x) => x ?? '').join('; ') : JSON.stringify(v);
}
function flatten(value, name, out, arrays, depth) {
  const v = typeof value?.toJSON === 'function' ? value.toJSON() : value;
  if (depth > MAX_DEPTH) throw new DataError('資料的層級太深，或是自己包著自己，沒辦法攤平成表格。');
  const open = isPlain(v) || (arrays === 'index' && Array.isArray(v));
  if (!open) { let key = name || '值'; while (out.has(key)) key += '_2'; out.set(key, leaf(v, arrays)); return; }
  for (const k of Object.keys(v)) flatten(v[k], name ? `${name}.${k}` : k, out, arrays, depth + 1);
}
/** 後面的資料才出現的新欄位，插在它後一個欄位的前面（地址.城市 旁邊），而不是全部堆到最右邊。 */
function placeNames(list, known, keys) {
  if (keys.every((k) => known.has(k))) return;
  let after = null;
  for (const key of keys.reverse()) {
    if (!known.has(key)) { list.splice(after === null ? list.length : list.indexOf(after), 0, key); known.add(key); }
    after = key;
  }
}

/**
 * 資料 → { columns, rows }。物件陣列一個一列，巢狀的欄名用點接起來（地址.城市）；單一物件是一列；陣列的陣列沒有欄名（columns 是 null）。
 * arrays：'join' 清單寫成「a; b」（預設）、'json' 寫成 JSON、'index' 一項一欄（標籤.0、標籤.1）。columns 指定要哪些欄與順序，可以是名稱或 { key, title }。
 */
export function jsonToRows(data, { arrays = 'join', columns = null } = {}) {
  const list = Array.isArray(data) ? data : [data];
  if (list.length && list.every(Array.isArray)) return { columns: null, rows: list.map((r) => r.map((v) => leaf(v, arrays))) };
  const names = [], known = new Set();
  const records = list.map((item) => {
    const out = new Map();
    if (item !== null && item !== undefined) flatten(item, '', out, arrays, 0);
    placeNames(names, known, [...out.keys()]);
    if (names.length > MAX_COLUMNS) throw new DataError(`攤平之後超過 ${MAX_COLUMNS} 欄，太多了。資料可能是用編號當名稱，請先挑出要的那一段。`);
    return out;
  });
  const picked = columns ? columns.map((c) => (typeof c === 'string' ? { key: c, title: c } : { key: c.key, title: c.title ?? c.key })) : names.map((key) => ({ key, title: key }));
  return { columns: picked.map((c) => c.title), rows: records.map((r) => picked.map((c) => r.get(c.key) ?? null)) };
}
