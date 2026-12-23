// 一份資料在記憶體裡的樣子：{ n, cols:[{ name, type, fmt?, v:[…] }] }，一欄一個陣列，沒有值就是 null。
// 欄的內容不直接改，要改就換一個新的陣列：前一步的結果才留得住，開關步驟時不用從頭算。
// 種類：number 數字、date 日期（'2026-12-24' 或 '2026-12-24T09:30'）、bool 是否、text 文字。
import { readNumber, halfWidth } from '../../../calc/values.mjs';
import { parseDate, partsOf } from '../../../calc/dates.mjs';
import { columnNames, isCode } from '../../../calc/records.mjs';
import { looksLikeHeader } from '../../../calc/table.mjs';

export const TYPES = { number: '數字', date: '日期', text: '文字', bool: '是否' };
export const BLANKS = ['n/a', 'na', '#n/a', 'null', 'nil', 'none', 'nan', '-', '--', '—', '無', '无', '未填', '沒有', '空白'];
export const isBlankWord = (s) => BLANKS.includes(s.trim().toLowerCase());
export const colOf = (f, name) => f.cols.find((c) => c.name === name);
export const take = (f, idx) => ({ n: idx.length, cols: f.cols.map((c) => ({ ...c, v: idx.map((i) => c.v[i]) })) });
export const withCols = (f, cols) => ({ n: f.n, cols });
/** 換掉（或加上）一欄；after 是要放在哪一欄後面 */
export function putCol(f, col, after) {
  const i = f.cols.findIndex((c) => c.name === col.name); if (i >= 0) return withCols(f, f.cols.map((c, k) => (k === i ? col : c)));
  const at = after ? f.cols.findIndex((c) => c.name === after) + 1 : f.cols.length; return withCols(f, [...f.cols.slice(0, at || f.cols.length), col, ...f.cols.slice(at || f.cols.length)]);
}
export const freeName = (f, want) => { let name = want, i = 2; while (colOf(f, name)) name = `${want} ${i++}`; return name; };

// ---------- 讀懂一格 ----------
const PLAIN = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/, UNIT = /^([-+]?[\d,]*\.?\d+)\s*(千|萬|億|k|m)$/i, TIMES = { 千: 1e3, 萬: 1e4, 億: 1e8, k: 1e3, m: 1e6 };
export function toNum(s) {
  if (s === null || typeof s === 'number') return s; if (typeof s === 'boolean') return s ? 1 : 0;
  if (PLAIN.test(s)) return +s; const r = readNumber(s); if (r) return r.n;
  const u = UNIT.exec(halfWidth(s).trim()); return u ? Number((+u[1].replace(/,/g, '') * TIMES[u[2].toLowerCase()]).toPrecision(15)) : null;
}
const two = (n) => String(n).padStart(2, '0'), YMD = /^(\d{3,4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/, AB = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::\d{2})?)?$/, MD = /^(\d{1,2})(?:[-/.]|月)(\d{1,2})日?$/;
const real = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (y, m, d, h, i) => (real(y, m, d) && !(h > 23) ? `${String(y).padStart(4, '0')}-${two(m)}-${two(d)}${h === undefined ? '' : `T${two(h)}:${i}`}` : null);
/** 看得懂的日期 → ISO 字；看不懂回 null，不亂猜。order：'dmy'／'mdy' 給 03/04/2026 這種寫法；year：只有月和日時補的年份 */
export function toDay(s, { order, year } = {}) {
  if (s === null || typeof s !== 'string') return null; const t = s.trim(); let m = YMD.exec(t);
  if (m) return iso(m[1].length === 3 ? +m[1] + 1911 : +m[1], +m[2], +m[3], m[4], m[5]);                 // 三位數的年是民國
  if ((m = AB.exec(t))) { const o = order || (+m[1] > 12 ? 'dmy' : +m[2] > 12 ? 'mdy' : null); return o ? iso(+m[3], +m[o === 'dmy' ? 2 : 1], +m[o === 'dmy' ? 1 : 2], m[4], m[5]) : null; }
  if ((m = MD.exec(t))) return year ? iso(+year, +m[1], +m[2]) : null;
  if (!/[年月日/\-. ]/.test(t)) return null; const d = parseDate(t); if (!d || !['date', 'datetime'].includes(d.kind)) return null;
  const p = partsOf(Math.floor(d.serial)), mins = Math.round((d.serial % 1) * 1440); return iso(p.y ?? p[0], p.m ?? p[1], p.d ?? p[2], ...(d.kind === 'datetime' ? [Math.floor(mins / 60), two(mins % 60)] : []));
}
const YES = ['true', '是', 'yes', 'y', '1', '有', '✓', 'v'], NO = ['false', '否', 'no', 'n', '0', '無', '✗', 'x'];
export const toBool = (s) => { if (s === null || typeof s === 'boolean') return s; const t = String(s).trim().toLowerCase(); return YES.includes(t) ? true : NO.includes(t) ? false : null; };

/** 同樣的字只讀一次：分類、日期重複很多，差好幾倍的時間 */
export function memo(fn) { const seen = new Map(); return (s) => { if (s === null) return null; let r = seen.get(s); if (r === undefined) { r = fn(s); if (seen.size < 20000) seen.set(s, r); } return r; }; }
/** 整欄都讀得懂才算那一種；有一格不是就留著原本的字，不會偷偷丟掉東西 */
export function detect(v) {
  let some = false; const all = (fn) => { some = false; for (const s of v) { if (s === null || (typeof s === 'string' && isBlankWord(s))) continue; if (!fn(s)) return false; some = true; } return some; };       // 夾著 N/A、「-」的數字欄還是數字
  if (all((s) => typeof s === 'number' || (toNum(s) !== null && !isCode(s)))) return 'number';
  const day = memo(toDay); if (all((s) => day(s) !== null)) return 'date';
  return all((s) => /^(true|false|yes|no|是|否)$/i.test(String(s).trim())) ? 'bool' : 'text';
}
/** 數字原本怎麼寫：有百分比就照百分比顯示，有貨幣符號就留著 */
export function numFormat(v) { let pct = 0, cur = '', n = 0; for (let i = 0; i < v.length && n < 60; i++) { if (typeof v[i] !== 'string') continue; const r = readNumber(v[i]); if (!r) continue; n++; if (r.percent) pct++; else if (r.currency) cur = r.currency; } return n && pct > n / 2 ? 'percent' : cur ? 'money:' + cur : undefined; }
export function castAll(v, type, opt) { const fn = type === 'number' ? toNum : type === 'date' ? memo((s) => toDay(s, opt)) : type === 'bool' ? toBool : null; return fn ? v.map(fn) : v.map(textOf); }

/** 給人看的字 */
export const textOf = (v) => (v === null ? null : typeof v === 'string' ? v : v === true ? '是' : v === false ? '否' : String(v));
const plain = (n, max = 2) => n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 1 || n === 0 ? max : 4 });
export function show(v, col = {}) {
  if (v === null || v === undefined) return ''; if (typeof v === 'boolean') return v ? '是' : '否';
  if (typeof v === 'number') return col.fmt === 'percent' ? `${plain(v * 100, 1)}%` : col.fmt?.startsWith('money:') ? (col.fmt === 'money:元' ? `${plain(v)} 元` : `${col.fmt.slice(6)} ${plain(v)}`) : /年|year/i.test(col.name || '') && Number.isInteger(v) && v > 1800 && v < 2200 ? String(v) : plain(v);
  return col.type === 'date' ? v.replace('T', ' ') : v;
}

// 檔案的第一列通常就是欄名：每格都有字、不重複、沒有數字，就算
const named = (rows) => { const h = (rows[0] || []).map((x) => String(x ?? '').trim()); return rows.length > 1 && h.every((x) => x && x.length < 40 && !/^[-\d.,%$/:]+$/.test(x)) && new Set(h).size === h.length; };
const hasHead = (rows) => { const top = rows.slice(0, 30).map((r) => Array.from(r, (x) => String(x ?? '').trim())); return named(top) || looksLikeHeader(top); };

/** 一列一列的字 → 一欄一欄，順便認出種類。header 不給就自己看第一列像不像欄名 */
export function fromRows(rows, { header } = {}) {
  let width = 0; for (const r of rows) if (r.length > width) width = r.length;
  const blank = (x) => x === null || x === undefined || (typeof x === 'string' && x.trim() === ''), body = rows.filter((r) => !r.every(blank)), head = header ?? hasHead(body), names = head && body.length ? columnNames(body[0].map((x) => String(x ?? '').trim()), width) : Array.from({ length: width }, (_, i) => `欄 ${i + 1}`), start = head ? 1 : 0, n = Math.max(0, body.length - start);
  const cols = names.map((name, c) => { const raw = new Array(n); for (let i = 0; i < n; i++) { const x = body[i + start][c]; raw[i] = blank(x) ? null : x; } const type = detect(raw), fmt = type === 'number' ? numFormat(raw) : undefined; return { name, type, v: type === 'text' ? raw.map(textOf) : castAll(raw, type), ...(fmt ? { fmt } : {}) }; });
  return { frame: { n, cols }, header: head };
}
export const toRows = (f, from = 0, to = f.n) => { const out = []; for (let i = from; i < Math.min(to, f.n); i++) out.push(f.cols.map((c) => c.v[i])); return out; };

/** 一張工作表常在旁邊放一小塊統計。整欄都空的地方就是分界，留字最多的那一塊；上面空的幾列也拿掉 */
export function mainBlock(rows) {
  const width = Math.max(0, ...rows.map((r) => r.length)), full = (x) => x !== null && x !== undefined && String(x).trim() !== '', used = Array.from({ length: width }, (_, c) => rows.reduce((n, r) => n + full(r[c]), 0)), blocks = []; let at = -1;
  for (let c = 0; c <= width; c++) if (used[c] && at < 0) at = c; else if (!used[c] && at >= 0) { blocks.push({ from: at, to: c, n: used.slice(at, c).reduce((a, b) => a + b, 0) }); at = -1; }
  const best = blocks.sort((a, b) => b.n - a.n)[0]; if (!best) return { rows: [], more: false }; const out = rows.map((r) => Array.from({ length: best.to - best.from }, (_, i) => r[best.from + i] ?? '')), first = out.findIndex((r) => r.some(full)); let last = out.length; while (last && !out[last - 1].some(full)) last--; return { rows: out.slice(Math.max(0, first), last), more: blocks.length > 1 };
}
