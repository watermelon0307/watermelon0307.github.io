// 公式斷詞。輸入法打出來的全形符號（，（）＝「」“”×÷≥）一律看得懂；位置永遠對得回使用者打的原文。
import { colIndex, MAX_COLS, MAX_ROWS } from './refs.mjs';
import { ERROR_CODES, halfWidth } from './values.mjs';

/** 語法錯誤。message 是可以直接給使用者看的一整句話；pos／end 是原文裡的位置（從 0 起算）。 */
export class FormulaError extends Error {
  constructor(what, { pos = 0, end = pos + 1, fix = '', src = '' } = {}) {
    super(`${src ? `第 ${pos + 1} 個字：` : ''}${what}${fix}`);
    this.name = 'FormulaError';
    Object.assign(this, { code: '#ERROR!', what, fix, pos, end, src });
  }
}

const SYMBOLS = { '、': ',', '×': '*', '✕': '*', '÷': '/', '−': '-', '–': '-', '。': '.' };
const RE_WIDE = /[^\x00-\x7f]/;
/** 一個字換一個字，長度不變。引號與 ≤ ≥ ≠ 另外處理。 */
const normalize = (src) => (RE_WIDE.test(src) ? halfWidth(src).replace(/[、×✕÷−–。]/g, (c) => SYMBOLS[c]) : src);

const QUOTES = { '“': '”“„‟', '”': '”“„‟', '„': '”“‟', '‟': '”“', '「': '」', '『': '』', '‘': '’‘', '’': '’‘' };
const RE = {
  space: /[\s\u200b\ufeff]+/y,
  number: /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y,
  digits: /\d+/y,
  cell: /(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d{0,6})(?![\p{L}\p{N}_(!])/uy,
  cols: /(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![\p{L}\p{N}_.(!$])/uy,
  rows: /(\$?)([1-9]\d{0,6}):(\$?)([1-9]\d{0,6})(?![\p{L}\p{N}_.($])/uy,
  open: /(\$?)([A-Za-z]{1,3})(?![\p{L}\p{N}_.(!$])/uy,
  sheetName: /[\p{L}\p{N}_.]+(?=!(?!=))/uy,
  nameDotted: /[\p{L}_\\][\p{L}\p{N}_.\\]*/uy,
  name: /[\p{L}_][\p{L}\p{N}_]*/uy,
  op: /<=|>=|<>|!=|==|&&|\|\||\*\*|[-+*/^%&=<>@!:,;(){}[\].?#|≤≥≠≦≧]/y
};
const SAME_OP = { '!=': '<>', '==': '=', '&&': 'and', '||': 'or', '≤': '<=', '≦': '<=', '≥': '>=', '≧': '>=', '≠': '<>' };
const SORTED_ERRORS = [...ERROR_CODES].sort((a, b) => b.length - a.length);

/**
 * 原文 → 記號陣列。不會丟錯：看不懂的地方變成 { t:'bad', what, fix }，編輯器可以邊打邊上色。
 * t：num str cell cols rows id field err op bad end；cell／cols／rows 帶 sheet。
 */
export function tokenize(src, { mode = 'sheet' } = {}) {
  const text = normalize(src), out = [], sheet = mode === 'sheet';
  let i = 0;
  const match = (re) => { re.lastIndex = i; return re.exec(text); };
  const push = (t, to, extra) => { out.push({ t, from: i, to, ...extra }); i = to; };

  while (i < text.length) {
    const ch = text[i], prev = out[out.length - 1];
    if (match(RE.space)) { i = RE.space.lastIndex; continue; }
    if (ch === '"' || QUOTES[ch] || (!sheet && ch === "'")) { readString(src, text, i, push); continue; }
    if (ch === '#') { if (readErrorCode()) continue; push('op', i + 1, { v: '#' }); continue; }
    if (ch === '{' && !sheet) { readField(src, text, i, push); continue; }
    if (sheet && ch === "'") { readQuotedSheet(); continue; }
    // 路徑裡的 items.0.title：點後面的數字是索引，不是小數
    if (!sheet && ch === '.' && prev && prev.to === i && (prev.t === 'id' || prev.v === ']')) { push('op', i + 1, { v: '.' }); const d = match(RE.digits); if (d) push('num', i + d[0].length, { v: Number(d[0]) }); continue; }
    if (sheet && match(RE.sheetName)) { const name = src.slice(i, RE.sheetName.lastIndex); readSheetRef(name, RE.sheetName.lastIndex + 1); continue; }
    if (sheet && readRef(null, i)) continue;
    const num = match(RE.number);
    if (num) { push('num', i + num[0].length, { v: Number(num[0]) }); continue; }
    const id = match(sheet ? RE.nameDotted : RE.name);
    if (id) { push('id', i + id[0].length, { v: text.slice(i, i + id[0].length) }); continue; }
    const op = match(RE.op);
    if (op) { push('op', i + op[0].length, { v: SAME_OP[op[0]] || op[0] }); continue; }
    push('bad', i + (src.codePointAt(i) > 0xffff ? 2 : 1), { what: `看不懂「${String.fromCodePoint(src.codePointAt(i))}」這個符號。`, fix: '把它刪掉；如果是文字，前後要加雙引號。' });
  }
  out.push({ t: 'end', from: src.length, to: src.length, v: '' });
  return out;

  function readErrorCode() {
    const upper = text.slice(i, i + 8).toUpperCase(), code = SORTED_ERRORS.find((c) => upper.startsWith(c));
    if (code) push('err', i + code.length, { v: code });
    return !!code;
  }
  function readQuotedSheet() {
    let j = i + 1;
    while (j < text.length && (text[j] !== "'" || text[j + 1] === "'")) j += text[j] === "'" ? 2 : 1;
    if (j >= text.length) push('bad', text.length, { what: '單引號沒有收尾。', fix: '工作表名稱要寫成 \'工作表 2\'!A1；如果是文字，請改用雙引號。' });
    else if (text[j + 1] !== '!') push('bad', j + 1, { what: '試算表裡的文字要用雙引號。', fix: `改成 "${src.slice(i + 1, j)}"。` });
    else readSheetRef(src.slice(i + 1, j).replace(/''/g, "'"), j + 2);
  }
  function readSheetRef(name, start) {
    if (readRef(name, start)) return;
    const m = text.slice(start).match(/^#REF!/i);
    if (m) push('err', start + 5, { v: '#REF!' });
    else push('bad', start, { what: `「${name}!」後面要接儲存格。`, fix: '例如 工作表2!A1。' });
  }
  /** start 是參照本身開始的位置，前面可能有工作表名稱。 */
  function readRef(name, start) {
    const at = (re) => { re.lastIndex = start; return re.exec(text); };
    const cols = at(RE.cols);
    if (cols && colIndex(cols[2]) < MAX_COLS && colIndex(cols[4]) < MAX_COLS && cols[2] + cols[4] !== '') {
      push('cols', start + cols[0].length, { sheet: name, c1: colIndex(cols[2]), c2: colIndex(cols[4]), abs: [false, !!cols[1], false, !!cols[3]] });
      return true;
    }
    const cell = at(RE.cell);
    if (cell && colIndex(cell[2]) < MAX_COLS && +cell[4] <= MAX_ROWS) {
      push('cell', start + cell[0].length, { sheet: name, row: +cell[4] - 1, col: colIndex(cell[2]), absRow: !!cell[3], absCol: !!cell[1] });
      return true;
    }
    const rows = at(RE.rows);
    if (rows && +rows[2] <= MAX_ROWS && +rows[4] <= MAX_ROWS) {
      push('rows', start + rows[0].length, { sheet: name, r1: +rows[2] - 1, r2: +rows[4] - 1, abs: [!!rows[1], false, !!rows[3], false] });
      return true;
    }
    return false;
  }
}

/** 把輸入法打出來的全形符號、彎引號換成標準寫法再存檔，別的試算表軟體才看得懂；文字的內容不動。 */
export function canonical(src) {
  if (!RE_WIDE.test(src)) return src;
  const tokens = tokenize(src);
  if (tokens.some((t) => t.t === 'bad')) return src;
  let out = '', last = 0;
  for (const t of tokens) {
    out += halfWidth(src.slice(last, t.from));
    last = t.to;
    if (t.t === 'str') out += `"${t.v.replace(/"/g, '""')}"`;
    else if (t.t === 'op' && /[^\x00-\x7f]/.test(src.slice(t.from, t.to))) out += t.v;
    else out += t.sheet ? src.slice(t.from, t.to) : halfWidth(src.slice(t.from, t.to));
  }
  return out;
}

function readString(src, text, i, push) {
  const open = text[i], close = QUOTES[open] || open;
  let j = i + 1, depth = 0;
  for (; j < src.length; j++) {
    const c = close === open ? text[j] : src[j];
    if (open === '「' && c === '「') { depth++; continue; }
    if (!close.includes(c)) continue;
    if (depth) { depth--; continue; }
    if (close === open && text[j + 1] === open) { j++; continue; } // "" 代表一個引號
    push('str', j + 1, { v: close === open ? src.slice(i + 1, j).split(open + open).join(open) : src.slice(i + 1, j) });
    return;
  }
  // 輸入法常把後面那個引號變成彎的，找得到就當作收尾
  const curly = src.slice(i + 1).search(open === "'" ? /[’‘]/ : /[”“]/);
  if (curly >= 0 && close === open) push('str', i + curly + 2, { v: src.slice(i + 1, i + 1 + curly) });
  else push('bad', src.length, { what: '這段文字少了結尾的引號。', fix: `在文字最後補上 ${close[0]}。`, open: true });
}

function readField(src, text, i, push) {
  const end = text.indexOf('}', i), inner = end < 0 ? '' : src.slice(i + 1, end);
  if (end < 0) push('bad', src.length, { what: '欄位名稱少了右大括號。', fix: '寫成 {欄位名稱}。', open: true });
  else if (/[{｛]/.test(inner)) push('bad', end + 1, { what: `「${src.slice(i, end + 1)}」裡面多了一個左大括號。`, fix: '每個欄位各用一組大括號，例如 {單價}*{數量}。' });
  else if (!inner.trim()) push('bad', end + 1, { what: '大括號裡面是空的。', fix: '填上欄位名稱，例如 {單價}。' });
  else push('field', end + 1, { v: inner.trim() });
}
