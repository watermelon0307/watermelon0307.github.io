// 說的是哪一欄、那張表從哪裡到哪裡：「成績」「B 欄」「第三欄」「這一欄」都聽得懂。排序、篩選、限制和認句子共用；只讀格子，不碰畫面。
import { colName, rangeName } from '../../calc/sheet.mjs';
import { CONDITIONS, DATE_PERIODS } from '../../calc/conditions.mjs';
import { foldText } from '../../core/find.mjs';
import { chineseNumber } from '../../nl/number.mjs';

const TOTAL = /^(?:合計|總計|總和|小計|平均|加總|total|average|sum)$/i, textOf = (x, r, c) => String(x.textAt(r, c) ?? '').trim(), full = (x, r, c) => r >= 0 && c >= 0 && textOf(x, r, c) !== '';
/** 一格周圍的那張表 → { box, header, total }。最後面的合計、平均不算在裡面，排序時才不會被一起搬走 */
export function tableAt(x, { row, col }, head = null) {
  const f = x.filtering?.box; if (f && col >= f.c1 && col <= f.c2 && (row >= f.r1 && row <= f.r2)) return { box: x.clip(rangeName(f)), header: true, total: false };
  const box = { ...x.clip(x.region({ row, col })) }, last = box.r2; if (head !== null) box.r1 = head; const header = head !== null || x.guessHeader(rangeName(box));
  const summed = (r) => { for (let c = box.c1; c <= box.c2; c++) if (TOTAL.test(textOf(x, r, c))) return true; return false; }; while (box.r2 - box.r1 > (header ? 1 : 0) && summed(box.r2)) box.r2--;
  return { box, header, total: box.r2 < last };
}
/** 工作表上第一張表：左上角第一個有字的格子 */
export function firstTable(x) { const u = x.bounds(); if (!u) return null; for (let r = u.r1; r <= u.r2; r++) for (let c = u.c1; c <= u.c2; c++) if (full(x, r, c)) return tableAt(x, { row: r, col: c }); return null; }
/** 每一欄叫什麼 → [{ col, name }]；沒有標題就叫「B 欄」 */
export const headsOf = (x, t) => Array.from({ length: t.box.c2 - t.box.c1 + 1 }, (_, i) => ({ col: t.box.c1 + i, name: (t.header && textOf(x, t.box.r1, t.box.c1 + i)) || `${colName(t.box.c1 + i)} 欄` }));
const indexOf = (letters) => [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
/** 「B」「B 欄」「第三欄」→ 第幾欄；不是這種說法回 null */
function byPlace(said) { const a = /^\$?([A-Za-z]{1,2})\s*欄?$/.exec(said); if (a) return indexOf(a[1]); const n = /^第\s*(\d+|[一二三四五六七八九十]+)\s*欄$/.exec(said); return n ? (/\d/.test(n[1]) ? +n[1] : chineseNumber(n[1])) - 1 : null; }
export const HERE = /^(?:這|目前|現在|選到的?|選取的?)(?:的)?(?:一)?欄$/;
/** → { sheet, col, name, box, header, total }；找不到回 null。here 是眼前選到的那一格（沒有打開就是 null） */
export function columnIn(x, said, here = null) {
  const s = String(said ?? '').trim().replace(/^[「『"]|[」』"]$/g, '').trim(), make = (col, t) => ({ sheet: x, col, name: headsOf(x, t).find((h) => h.col === col)?.name || `${colName(col)} 欄`, ...t }); if (!s) return null;
  const u = x.bounds(); if (HERE.test(s)) return here ? make(here.col, tableAt(x, u && !full(x, here.row, here.col) ? { row: topOf(x, here.col, u) ?? here.row, col: here.col } : here)) : null; if (!u) return null;
  // 欄名先對：真的有一欄叫「A」就是那一欄
  const key = foldText(s), bare = foldText(s.replace(/(?:這|那)?(?:一)?欄$/, '')), hits = []; for (let r = u.r1; r <= Math.min(u.r2, u.r1 + 300); r++) for (let c = u.c1; c <= u.c2; c++) { if (full(x, r - 1, c)) continue; const t = foldText(textOf(x, r, c)); if (t && typeof x.peek(r, c)?.value === 'string') hits.push({ r, c, t }); }
  const hit = hits.find((h) => h.t === key || h.t === bare) || (bare.length > 1 || /[^\x00-\x7f]/.test(bare) ? hits.find((h) => full(x, h.r + 1, h.c) && (h.t.includes(bare) || (h.t.length > 1 && bare.includes(h.t)))) : null); if (hit) return make(hit.c, tableAt(x, { row: hit.r, col: hit.c }, hit.r));
  const col = byPlace(s); if (col === null || col < 0 || col > Math.max(u.c2, here?.col ?? 0)) return null; const top = topOf(x, col, u); return make(col, tableAt(x, here?.col === col ? here : { row: top ?? u.r1, col }));
}
const topOf = (x, col, u) => { for (let r = u.r1; r <= u.r2; r++) if (full(x, r, col)) return r; return null; };
/** 哪一欄裡有這幾個字 → { …同上, values }；只說了一部分也算（「台北」對得上「台北市」） */
export function columnWith(x, said, here = null) {
  const u = x.bounds(), key = foldText(String(said).trim()); if (!u || !key) return null; const start = here && full(x, here.row, here.col) ? tableAt(x, here) : null, found = (test) => { let best = null; for (let c = u.c1; c <= u.c2; c++) for (let r = u.r1; r <= u.r2; r++) { if (!test(foldText(textOf(x, r, c)))) continue; const mine = !start || (r >= start.box.r1 && r <= start.box.r2 && c >= start.box.c1 && c <= start.box.c2); if (!best || (mine && !best.mine)) best = { r, c, mine }; } return best; };
  const at = found((t) => t === key) || (key.length > 1 ? found((t) => t.includes(key)) : null); if (!at) return null; const t = tableAt(x, { row: at.r, col: at.c }); if (t.header && at.r === t.box.r1) return null;                             // 對到的是欄名，不是內容
  return { sheet: x, col: at.c, name: headsOf(x, t).find((h) => h.col === at.c)?.name, ...t, values: valuesLike(x, at.c, t, said) };
}
const eachText = (x, c, t) => { const l = []; for (let r = t.box.r1 + (t.header ? 1 : 0); r <= t.box.r2; r++) l.push(textOf(x, r, c)); return l; };
/** 這一欄裡有哪些內容（不重複，照出現的順序） */
export const valuesOf = (x, col, t) => [...new Set(eachText(x, col, t).filter(Boolean))];
/** 對得上的內容：一字不差的優先，沒有才找包含的 */
export function valuesLike(x, col, t, said) { const all = valuesOf(x, col, t), key = foldText(String(said).trim()), same = all.filter((v) => foldText(v) === key); return same.length ? same : key ? all.filter((v) => foldText(v).includes(key)) : []; }

// ---------- 說給人聽 ----------
const TYPE = { list: '清單', checkbox: '打勾', number: '數字', integer: '整數', date: '日期', time: '時間', length: '字數', formula: '算式', any: '什麼都可以' }, show = (v) => (typeof v === 'string' && v[0] === '=' ? (/^=TODAY\(\)$/i.test(v) ? '今天' : v.slice(1)) : String(v ?? ''));
/** { op:'>', value:100 } → 大於 100 */
export function condWords(c) {
  if (c.show) return c.show.map((v) => (v === '' ? '空白' : v)).join('、'); if (c.top || c.bottom) return `最${c.top ? '大' : '小'}的 ${c.top || c.bottom} 個`; if (c.op === 'date') return `在${DATE_PERIODS.find((p) => p.id === c.value)?.name || c.value}`;
  const name = CONDITIONS.find((k) => k.op === c.op)?.name || c.op; return /etween/.test(c.op) ? `${name} ${show(c.value)} 到 ${show(c.value2)}` : CONDITIONS.find((k) => k.op === c.op)?.args ? `${name} ${show(c.value)}` : name;
}
/** 限制 → 「日期，大於或等於 今天」「從 A、B、C 裡選」 */
export const ruleWords = (r) => (!r ? '沒有限制' : r.type === 'list' ? `從${r.source ? ` ${r.source.replace(/^=|\$/g, '')} ` : ` ${(r.values || []).slice(0, 6).join('、')} `}裡選` : r.type === 'checkbox' ? '打勾或不打勾' : r.type === 'formula' ? `符合 ${r.formula}` : `${TYPE[r.type] || r.type}${r.op ? `，${condWords(r)}` : ''}`);
export const PERIODS = DATE_PERIODS;
