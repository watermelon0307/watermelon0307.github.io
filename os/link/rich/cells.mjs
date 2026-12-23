// 表格的字：試算表貼過來的 ⇄ 二維陣列 ⇄ 聊天裡的「|」表格。只處理字，不碰畫面。
export const MAX_COLS = 12, MAX_ROWS = 60, LIMIT = 2000;
/** 貼上的字 → 二維陣列。定位點分欄（試算表複製出來的）；引號裡可以有換行。只有一格就回 null */
export function cells(text) {
  const s = String(text ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\n+$/, ''), out = [[]]; if (!s.includes('\t') && !s.includes('\n')) return null;
  let cell = '', q = false; const put = () => { out[out.length - 1].push(cell.trim()); cell = ''; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else if (c === '"' && !cell && s.indexOf('"', i + 1) > 0) q = true;
    else if (c === '\t') put(); else if (c === '\n') { put(); out.push([]); } else cell += c;
  }
  put(); const n = Math.max(...out.map((r) => r.length)); return out.map((r) => [...r, ...Array(n - r.length).fill('')]);
}
/** 二維陣列 → 「|」表格。第一列是標題；沒有標題就給一列空的 */
export function pipe(grid, align = []) {
  const cell = (t) => String(t ?? '').trim().replace(/\\?\|/g, '\\|').replace(/\n+/g, '<br>'), line = (r) => '|' + r.map(cell).join('|') + '|';
  return [line(grid[0]), '|' + grid[0].map((_, n) => ({ l: ':---', c: ':---:', r: '---:' }[align[n]] || '---')).join('|') + '|', ...grid.slice(1).map(line)].join('\n');
}
/** 給試算表用的字。「=」開頭的在試算表裡會被當成公式執行，前面補一撇 */
export const tsv = (grid) => grid.map((r) => r.map((t) => { const s = String(t ?? '').replace(/\t/g, ' '); return /^[=@]|^[+-](?![\d.])/.test(s) ? "'" + s : /[\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join('\t')).join('\n');
/** 去掉整列、整欄都是空的（標題那一列不管） */
export function trim(grid, align = []) {
  const rows = grid.filter((r, i) => !i || r.some((c) => c.trim())), keep = grid[0].map((_, n) => rows.some((r) => r[n]?.trim()));
  return { grid: rows.map((r) => r.filter((_, n) => keep[n])), align: align.filter((_, n) => keep[n]) };
}

/** 「$1,200」「85%」「-3.5」→ 數字；不是數字給 null */
export const value = (t) => { const m = /^([-+−]?)\s*(?:NT\$|US\$|HK\$|[$¥€£])?\s*([-+−]?)(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(?:%|％|元|塊|円|分|點|人|個|次|天|°C?|kg|g|cm|km|m|h|hr|min|s)?$/i.exec(String(t).trim()); return m && (m[3] || m[4]) ? (/[-−]/.test(m[1] + m[2]) ? -1 : 1) * parseFloat((m[3] || '0').replace(/,/g, '') + (m[4] || '')) : null; };
/** 哪幾欄全是數字：沒有指定對齊的時候靠右，位數才對得起來 */
export const numeric = (grid) => grid[0].map((_, n) => { let some = false; for (const r of grid.slice(1)) { const t = (r[n] || '').trim(); if (!t || /^[-—–]$/.test(t)) continue; if (value(t) == null) return false; some = true; } return some; });
const words = new Intl.Collator('zh-Hant', { numeric: true });
/** 照第 n 欄排好的順序（回傳原本是第幾列）。空的永遠在最後 */
export function order(rows, n, dir = 1) {
  const key = rows.map((r) => (r[n] || '').trim()), num = key.map(value), some = key.filter(Boolean).length, all = num.filter((x) => x != null).length, by = all && all >= some * .6 ? (a, b) => (num[a] ?? Infinity) - (num[b] ?? Infinity) : (a, b) => words.compare(key[a], key[b]);
  return rows.map((_, i) => i).sort((a, b) => (!key[a] || !key[b] ? (key[a] ? -1 : key[b] ? 1 : a - b) : dir * by(a, b) || a - b));
}
