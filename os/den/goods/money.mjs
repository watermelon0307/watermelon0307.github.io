// 錢：一律用最小單位的整數（分、日圓）。幣別各算各的，不偷偷換算；自己填了匯率才多給一個「約」。
/** 代碼 → [名字, 前面的符號, 小數幾位] */
export const CURS = { TWD: ['新臺幣', 'NT$', 2], JPY: ['日圓', '¥', 0], CNY: ['人民幣', 'CN¥', 2], HKD: ['港幣', 'HK$', 2], USD: ['美元', 'US$', 2], KRW: ['韓元', '₩', 0], EUR: ['歐元', '€', 2], GBP: ['英鎊', '£', 2], THB: ['泰銖', '฿', 2], SGD: ['新加坡元', 'S$', 2], MYR: ['馬來西亞令吉', 'RM', 2], AUD: ['澳幣', 'A$', 2] };
export const digits = (cur) => CURS[cur]?.[2] ?? 2;
export const curName = (cur) => CURS[cur]?.[0] || cur;
const group = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** 128050, 'TWD' → NT$1,280.50；整數就不寫小數 */
export function money(sum, cur = 'TWD', { sign = true } = {}) { if (sum == null) return ''; const d = digits(cur), a = Math.abs(sum), k = 10 ** d, whole = Math.floor(a / k), rest = a % k; return (sum < 0 ? '−' : '') + (sign ? CURS[cur]?.[1] ?? cur + ' ' : '') + group(whole) + (rest ? '.' + String(rest).padStart(d, '0') : ''); }
/** 「1,280.5」→ 128050；看不懂回 NaN，空的回 null。全形數字也收 */
export function parse(text, cur = 'TWD') { const t = String(text ?? '').normalize('NFKC').replace(/[,\s]|NT\$|HK\$|US\$|[¥$₩€£฿元円圓]/g, ''); if (!t) return null; const d = digits(cur), m = /^(\d{1,11})(?:\.(\d*))?$/.exec(t); if (!m || (m[2] || '').length > d) return NaN; return +m[1] * 10 ** d + (d ? +(m[2] || '').padEnd(d, '0') : 0); }
/** 給輸入框用的字：不帶符號和逗號 */
export const plain = (sum, cur) => (sum == null ? '' : money(sum, cur, { sign: false }).replace(/,/g, ''));
export const total = (it) => (it.price == null ? null : it.price * (it.qty || 1));
/** 還沒付的尾款；沒有就是 0 */
export const owed = (it) => (it.deposit != null && !it.paid && it.price != null && it.state !== 'want' ? Math.max(0, total(it) - it.deposit) : 0);
/** 這件花的錢落在哪幾天。跟伺服器算年度回顧的規則一樣：有訂金就分成訂金和尾款，求購不算 */
export function ledger(list) {
  const out = []; for (const it of list) { if (it.state === 'want' || it.price == null) continue; const all = total(it); if (it.bought) out.push({ key: it.id + 'a', it, day: it.bought, cur: it.cur, sum: it.deposit ?? all, part: it.deposit != null ? '訂金' : '' }); if (it.deposit != null && it.paid) out.push({ key: it.id + 'b', it, day: it.paid, cur: it.cur, sum: all - it.deposit, part: '尾款' }); }
  return out.filter((x) => x.sum > 0).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}
/** 各幣別加起來：[[cur, sum]…]，金額大的在前（用匯率或零頭位數大概比） */
export function sums(entries, get = (x) => [x.cur, x.sum]) { const m = new Map(); for (const e of entries) { const [c, s] = get(e); if (s) m.set(c, (m.get(c) || 0) + s); } return [...m].sort((a, b) => b[1] / 10 ** digits(b[0]) - a[1] / 10 ** digits(a[0])); }
/** 換成基準幣（1 外幣 = rates[cur] 基準幣）；有一種沒填匯率就回 null */
export function about(list, base, rates = {}) { let n = 0; for (const [c, s] of list) { const r = c === base ? 1 : +rates[c]; if (!r) return null; n += s / 10 ** digits(c) * r; } return Math.round(n) * 10 ** digits(base); }

const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };   // 開頭是 = 的字，試算表會當公式執行
/** 給試算表的檔：加 BOM，Excel 打開中文才不會亂掉 */
export const csv = (rows) => '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
