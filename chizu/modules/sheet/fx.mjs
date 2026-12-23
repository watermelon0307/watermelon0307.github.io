// 打算式時的幫手：哪一段是參照、要上什麼顏色、該提示哪個函式、點格子時字要插在哪裡、壞掉的格子是被誰拖累的。純函式。
import { tokenize } from '../../calc/lexer.mjs';
import { compile, FUNCTIONS, ERROR_HELP } from '../../calc/formula.mjs';
import { MAX_ROWS, MAX_COLS, quoteSheet, colName, cellName, readName } from '../../calc/refs.mjs';

export const TONES = ['sea', 'taro', 'matcha', 'strawberry', 'caramel', 'cocoa'];
export const isFormula = (text) => /^\s*[=＝]/.test(text || '');
const cellBox = (t) => ({ r1: t.row, c1: t.col, r2: t.row, c2: t.col });
const lineBox = (t) => (t.t === 'cols' ? { r1: 0, c1: Math.min(t.c1, t.c2), r2: MAX_ROWS - 1, c2: Math.max(t.c1, t.c2) } : { r1: Math.min(t.r1, t.r2), c1: 0, r2: Math.max(t.r1, t.r2), c2: MAX_COLS - 1 });
/** 算式裡的每個參照：[{ from, to, sheet, box, tone }]。同一個範圍寫兩次，顏色一樣。 */
export function refSpans(text) {
  if (!isFormula(text)) return []; const T = tokenize(text), out = [], tones = new Map();
  for (let i = 0; i < T.length; i++) {
    const t = T[i]; let hit = null;
    if (t.t === 'cell') { const colon = T[i + 1], end = T[i + 2]; if (colon?.v === ':' && end?.t === 'cell') { hit = { from: t.from, to: end.to, sheet: t.sheet, box: { r1: Math.min(t.row, end.row), c1: Math.min(t.col, end.col), r2: Math.max(t.row, end.row), c2: Math.max(t.col, end.col) } }; i += 2; } else hit = { from: t.from, to: t.to, sheet: t.sheet, box: cellBox(t) }; } else if (t.t === 'cols' || t.t === 'rows') hit = { from: t.from, to: t.to, sheet: t.sheet, box: lineBox(t) };
    if (!hit) continue; const key = `${hit.sheet}|${Object.values(hit.box)}`; if (!tones.has(key)) tones.set(key, TONES[tones.size % TONES.length]); out.push({ ...hit, tone: tones.get(key) });
  }
  return out;
}
/** 上色用：[{ text, kind:'ref'|'fn'|'str'|'num'|'bad'|'', tone }] */
export function pieces(text) {
  if (!isFormula(text)) return [{ text, kind: '' }]; const refs = refSpans(text), out = []; let at = 0;
  const push = (from, to, kind, tone) => { if (from > at) out.push({ text: text.slice(at, from), kind: '' }); if (to > from) out.push({ text: text.slice(from, to), kind, tone }); at = Math.max(at, to); };
  for (const t of tokenize(text)) { if (t.from < at || t.t === 'end') continue; const r = refs.find((x) => t.from >= x.from && t.to <= x.to); if (r) { push(r.from, r.to, 'ref', r.tone); continue; } const kind = t.t === 'id' ? 'fn' : t.t === 'str' ? 'str' : t.t === 'num' ? 'num' : t.t === 'bad' || t.t === 'err' ? 'bad' : null; if (kind) push(t.from, t.to, kind); }
  if (at < text.length) out.push({ text: text.slice(at), kind: '' }); return out;
}
/** 游標在這裡時，點格子會不會變成插入參照。 */
export function canPick(text, caret) { if (!isFormula(text)) return false; const T = tokenize(text).filter((t) => t.t !== 'end' && t.from < caret), last = T.at(-1); if (!last || last.to > caret) return false; return last.t === 'op' && !['}', ')', '%'].includes(last.v); }
export function boxText(box, { sheet = null, abs = false } = {}) {
  const d = abs ? '$' : '', pre = sheet === null ? '' : `${quoteSheet(sheet)}!`;
  if (box.r1 === 0 && box.r2 >= MAX_ROWS - 1) return `${pre}${d}${colName(box.c1)}:${d}${colName(box.c2)}`;
  if (box.c1 === 0 && box.c2 >= MAX_COLS - 1) return `${pre}${d}${box.r1 + 1}:${d}${box.r2 + 1}`;
  const one = (r, c) => `${d}${colName(c)}${d}${r + 1}`; return pre + one(box.r1, box.c1) + (box.r1 === box.r2 && box.c1 === box.c2 ? '' : ':' + one(box.r2, box.c2));
}
/** 把參照放進算式；pick 是剛剛放的那一段，再點別格時換掉它。 */
export function putRef(text, caret, pick, ref) { const from = pick ? pick.from : caret, to = pick ? pick.to : caret; return { text: text.slice(0, from) + ref + text.slice(to), caret: from + ref.length, pick: { from, to: from + ref.length } }; }
/** F4：A1 → $A$1 → A$1 → $A1 → A1，範圍兩頭一起換。 */
export function cycleAbs(text, caret) {
  const r = refSpans(text).filter((x) => x.from <= caret && x.to >= caret).at(-1); if (!r) return null;
  const src = text.slice(r.from, r.to), cut = src.lastIndexOf('!') + 1, m = /(\$?)([A-Za-z]{1,3})(\$?)(\d+)/.exec(src.slice(cut)); if (!m) return null;
  const [a, b] = { '|': ['$', '$'], '$|$': ['', '$'], '|$': ['$', ''], '$|': ['', ''] }[`${m[1]}|${m[3]}`], next = src.slice(0, cut) + src.slice(cut).replace(/\$?([A-Za-z]{1,3})\$?(\d+)/g, (_, c, n) => `${a}${c}${b}${n}`);
  return { text: text.slice(0, r.from) + next + text.slice(r.to), caret: r.from + next.length };
}
/** 打到一半時的提示：{ kind:'names', from, to, list:[{ name, desc, fn? }] }、{ kind:'args', fn, index } 或 null。 */
export function helpAt(text, caret, names = []) {
  if (!isFormula(text)) return null; const T = tokenize(text).filter((t) => t.t !== 'end'), at = T.findIndex((t) => t.t === 'id' && t.from < caret && t.to >= caret), t = T[at];
  if (t && T[at + 1]?.v !== '(') {
    const w = text.slice(t.from, caret).toUpperCase(), hit = FUNCTIONS.filter((f) => f.name.startsWith(w) || (w.length > 1 && f.alias?.some?.((a) => String(a).toUpperCase().startsWith(w)))), also = w.length > 1 ? FUNCTIONS.filter((f) => !hit.includes(f) && (f.name.includes(w) || f.desc.includes(w))) : [];
    const list = [...names.filter((n) => n.name.toUpperCase().startsWith(w)).map((n) => ({ name: n.name, desc: n.raw })), ...[...hit.sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length), ...also].slice(0, 30).map((f) => ({ name: f.name, desc: f.desc, fn: f }))]; if (list.length) return { kind: 'names', from: t.from, to: t.to, word: w, list };
  }
  const stack = []; for (let i = 0; i < T.length && T[i].to <= caret; i++) { const x = T[i]; if (x.v === '(' && x.t === 'op') stack.push({ name: T[i - 1]?.t === 'id' ? T[i - 1].v : null, index: 0 }); else if (x.v === ')' && x.t === 'op') stack.pop(); else if ((x.v === ',' || x.v === ';') && x.t === 'op' && stack.length) stack.at(-1).index++; }
  const top = [...stack].reverse().find((x) => x.name), fn = top && FUNCTIONS.find((f) => f.name === String(top.name).toUpperCase()); return fn ? { kind: 'args', fn, index: top.index } : null;
}
const COMMON = ['SUM', 'IF', 'AVERAGE', 'COUNT', 'COUNTA', 'COUNTIF', 'SUMIF', 'MAX', 'MIN', 'ROUND', 'XLOOKUP', 'VLOOKUP', 'TODAY', 'IFERROR', 'UNIQUE', 'FILTER', 'TEXT'];
const rank = (f) => { const i = COMMON.indexOf(f.name); return i < 0 ? 99 : i; };
export const common = () => COMMON.map((n) => FUNCTIONS.find((f) => f.name === n)).filter(Boolean);
export const argList = (fn) => String(fn.args || '').split(/[,，]\s*/).filter(Boolean);
/** 少打幾個右括號就幫忙補上；補了還是不通就照原本的。 */
export function mend(text) { if (!isFormula(text)) return text; try { compile(text); return text; } catch { /* 往下補 */ } let n = 0; for (const t of tokenize(text)) if (t.t === 'op') n += t.v === '(' ? 1 : t.v === ')' ? -1 : 0; if (n <= 0) return text; const next = text.trimEnd() + ')'.repeat(n); try { compile(next); return next; } catch { return text; } }

const TITLES = { '#DIV/0!': '除以 0 了', '#REF!': '用到的格子不見了', '#NAME?': '有看不懂的名稱', '#VALUE!': '資料類型不對', '#N/A': '找不到資料', '#NUM!': '數字超出範圍', '#CIRC!': '繞回自己了', '#SPILL!': '旁邊放不下', '#CALC!': '算不出結果', '#NULL!': '範圍沒有重疊', '#ERROR!': '算式寫法有誤' };
/** 這一格為什麼壞了：{ code, title, text, from:真正出問題的那一格 } 或 null。錯誤會一路傳下去，要找到源頭才知道該改哪裡。 */
export function whyBad(sheet, row, col) {
  const e = sheet.error({ row, col }); if (!e) return null; let at = { sheet, row, col }; const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const key = at.sheet.name + '|' + cellName(at.row, at.col); if (seen.has(key)) break; seen.add(key);
    const code = at.sheet.peek(at.row, at.col)?.code, next = code && !/REF!/.test(code.src) && firstBad(at.sheet, code); if (!next) break; at = next;
  }
  const root = at.sheet.error({ row: at.row, col: at.col }) || e, moved = at.sheet !== sheet || at.row !== row || at.col !== col, src = at.sheet.peek(at.row, at.col)?.raw;
  let text = root.message && root.message !== root.code ? root.message : ERROR_HELP[root.code] || '這一格算不出來。'; if (root.code === '#REF!' && typeof src === 'string') text = /#REF!/.test(src) ? '算式裡的 #REF! 原本是一格，它的列、欄或工作表被刪掉了。重新選一格，或按復原。' : ERROR_HELP['#REF!'];
  return { code: root.code, title: TITLES[root.code] || '算不出來', text, from: moved ? { name: `${at.sheet !== sheet ? at.sheet.name + '!' : ''}${cellName(at.row, at.col)}`, sheet: at.sheet, row: at.row, col: at.col } : null };
}
function firstBad(home, code) {
  for (const r of code.refs) { const s = r.at || home; if (!s) continue; const b = s.clip({ r1: r.r1, c1: r.c1, r2: r.r2, c2: r.c2 }); if ((b.r2 - b.r1 + 1) * (b.c2 - b.c1 + 1) > 20000) continue; for (let y = b.r1; y <= b.r2; y++) for (let x = b.c1; x <= b.c2; x++) if (s.peek(y, x)?.value?.code && s.error({ row: y, col: x })) return { sheet: s, row: y, col: x }; }
  return null;
}
/** 名稱框打的字 → 要去哪裡：{ sheet, box }，看不懂回 null。 */
export function readPlace(book, home, text) {
  const t = String(text).trim(), named = book.names.get(t.toLowerCase()), src = named ? named.raw : '=' + t, [r] = refSpans(src); if (!r || (!named && (r.from !== 1 || r.to !== src.trimEnd().length))) return null;
  const sheet = r.sheet === null ? home : book.find(r.sheet); return sheet ? { sheet, box: r.box } : null;
}
export { readName };
