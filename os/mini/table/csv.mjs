// 逗號、定位點分隔的表格：讀進來、寫出去、猜每一欄是什麼。只處理字，不碰畫面。
/** 讀成二維陣列。引號裡可以有逗號、換行和兩個連在一起的引號；分隔符號自己認（試算表複製出來的是定位點） */
export function parse(text) {
  const src = String(text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), first = src.slice(0, src.indexOf('\n') < 0 ? undefined : src.indexOf('\n')), sep = first.includes('\t') ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const out = [], push = () => { row.push(cell.trim().replace(/^'(?=[=+@-])/, '')); cell = ''; was = false; }; let row = [], cell = '', q = false, was = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else if (c === '"' && !cell && !was) { q = was = true; } else if (c === sep) push(); else if (c === '\n') { push(); out.push(row); row = []; } else cell += c;
  }
  if (cell || row.length) { push(); out.push(row); }
  while (out.length && out.at(-1).every((x) => !x)) out.pop();
  const wide = Math.max(0, ...out.map((r) => r.length)); return out.map((r) => (r.length < wide ? [...r, ...Array(wide - r.length).fill('')] : r));
}
const quote = (x, sep) => { const s = String(x ?? ''), t = /^[=+@]|^-(?!\d)/.test(s) ? "'" + s : s; return sep === '\t' ? t.replace(/[\t\n]+/g, ' ') : /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };   // 「=」開頭的字在試算表裡會被當成公式執行，前面補一撇
export const make = (rows, sep = ',') => rows.map((r) => r.map((x) => quote(x, sep)).join(sep)).join(sep === ',' ? '\r\n' : '\n');

export const toNumber = (t) => { const s = String(t).normalize('NFKC').replace(/[,\s]/g, '').replace(/^(NT\$|US\$|\$|¥|€|£)|(元|円|日圓|美元|%)$/g, ''); return /^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(s) ? +s : null; };
export function toDate(t) {
  const s = String(t).normalize('NFKC').trim(), pad = (n) => String(n).padStart(2, '0'), ok = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getFullYear() === +y && x.getMonth() === m - 1 && x.getDate() === +d ? y + '-' + pad(m) + '-' + pad(d) : null; };
  const clock = /(\d{1,2}):(\d{2})/.exec(s), at = clock && +clock[1] < 24 && +clock[2] < 60 ? 'T' + pad(clock[1]) + ':' + clock[2] : '';
  let m = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?/.exec(s), d = m && ok(m[1], +m[2], +m[3]);
  if (!m) { m = /^(\d{1,2})[/月.](\d{1,2})日?(?!\S*[/.]\d)/.exec(s); d = m && ok(new Date().getFullYear(), +m[1], +m[2]); }
  if (!m) { m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/.exec(s); d = m && (+m[1] > 12 ? ok(m[3], +m[2], +m[1]) : ok(m[3], +m[1], +m[2])); }
  return d ? d + at : null;
}
export const toLink = (t) => { const s = String(t).trim(); return /^https?:\/\/[^\s]+$/i.test(s) ? s : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) && !/^\d+(\.\d+)*$/.test(s) ? 'https://' + s : null; };
const YES = /^(true|yes|y|v|x|1|是|有|對|✓|✔|☑|已完成|完成)$/i, NO = /^(false|no|n|0|否|無|沒有|☐|未完成|)$/i;
export const toCheck = (t) => (YES.test(String(t).trim()) ? true : NO.test(String(t).trim()) ? false : null);
/** 這一欄看起來是什麼：每一格都符合才算 */
export function guess(cells) {
  const has = cells.filter((x) => x !== ''); if (!has.length) return 'text';
  const all = (f) => has.every((x) => f(x) != null), kinds = new Set(has);
  if (has.every((x) => /^(true|false|✓|✔|☑|☐)$/i.test(x))) return 'check';
  if (has.every((x) => /^[★☆]{1,5}$/.test(x))) return 'star';
  if (all(toNumber) && !has.some((x) => /^0\d/.test(x))) return 'num';   // 0912… 是電話、編號，不是數字
  if (all(toDate) && has.some((x) => /[/\-.年月]/.test(x))) return 'date';
  if (has.every((x) => /^https?:\/\//i.test(x))) return 'link';
  if (has.length >= 4 && kinds.size <= Math.min(12, has.length / 2) && [...kinds].every((x) => x.length <= 16)) return 'one';
  return 'text';
}
