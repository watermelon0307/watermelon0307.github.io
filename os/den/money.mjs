// 周邊的帳：純計算，沒有畫面、沒有資料庫，Node 也能跑（tools/den-test/money.test.mjs）。
//
//   一件周邊 g：{ cost 單價, num 數量, cur 幣別, ship 運費, back 退款或轉讓收入, since 購買日, state, who 推角, series 作品 }
//   · 金額一律換成「分」（最小單位的整數）再加，0.1＋0.2 不會變成 0.30000000000000004
//   · 每種幣別各算各的；只有使用者自己填了匯率，才另外給一個換算後的合計，沒填的列出來，不猜
//   · 花了多少＝單價 × 數量 ＋ 運費 − 退款。願望清單、不收了＝還沒花錢，不算
//   · 沒填價格的不當作 0 元算進平均，另外數出來
export const MONEY = { TWD: ['NT$', '新臺幣', 0], JPY: ['¥', '日圓', 0], CNY: ['CN¥', '人民幣', 2], HKD: ['HK$', '港幣', 2], KRW: ['₩', '韓元', 0], USD: ['US$', '美元', 2], EUR: ['€', '歐元', 2], GBP: ['£', '英鎊', 2], THB: ['฿', '泰銖', 2], SGD: ['S$', '新加坡幣', 2], MYR: ['RM', '馬幣', 2] };
export const isCur = (c) => Object.hasOwn(MONEY, c);
/** 新臺幣、日圓平常不寫小數，但有人會記 12.5 元的運費：一律留到兩位，顯示時沒有就不寫 */
const cents = (x) => { if (x == null || x === '') return null; const n = Number(String(x).replace(/[,\s]/g, '')); return Number.isFinite(n) ? Math.round((n + Math.sign(n) * 1e-9) * 100) : null; };
/** 使用者打的字 → 可以存的數字；空的是 null，不是金額是 NaN。上限九千九百九十九萬 */
export function readMoney(text) {
  const t = String(text ?? '').normalize('NFKC').replace(/[,\s$¥₩€£฿]|NT|HK|US|CN|RM/gi, ''); if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN; const c = cents(t); return c > 9999999900 ? NaN : c / 100;
}
export function show(n, cur = 'TWD', { sign = true } = {}) {
  const c = Math.round((Number(n) || 0) * 100), neg = c < 0, abs = Math.abs(c), whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ','), rest = abs % 100;
  return (neg ? '−' : '') + (sign ? (MONEY[cur] || [cur])[0] + ' ' : '') + whole + (rest ? '.' + String(rest).padStart(2, '0').replace(/0$/, '') : '');
}
export const paid = (g) => !['want', 'drop', 'wait'].includes(g.state);
/** 這一件花了多少（分）。沒填價格、也沒有運費和退款 → null */
export function spent(g) {
  const cost = cents(g.cost), ship = cents(g.ship), back = cents(g.back); if (cost == null && ship == null && back == null) return null;
  const num = Math.max(1, Math.min(9999, Math.round(Number(g.num) || 1))); return { goods: (cost || 0) * num, ship: ship || 0, back: back || 0, all: (cost || 0) * num + (ship || 0) - (back || 0) };
}
const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);
/** 一段時間：'2026'、'2026-12'、''（全部） */
export const within = (g, span) => !span || String(g.since || '').startsWith(span);
/** 加總。回傳每種幣別一份：[{ cur, all, goods, ship, back, n, who:[[名字,金額]…], series:[…], months:Map }]，花最多的在前面 */
export function tally(list, span = '') {
  const by = new Map(); let blank = 0, undated = 0;
  for (const g of list) {
    if (!paid(g)) continue; if (span && !g.since) { undated++; continue; } if (!within(g, span)) continue;
    const s = spent(g); if (!s) { blank++; continue; }
    const cur = isCur(g.cur) ? g.cur : 'TWD'; let b = by.get(cur); if (!b) by.set(cur, b = { cur, all: 0, goods: 0, ship: 0, back: 0, n: 0, who: new Map(), series: new Map(), type: new Map(), months: new Map() });
    b.all += s.all; b.goods += s.goods; b.ship += s.ship; b.back += s.back; b.n++;
    add(b.who, g.who || '', s.all); add(b.series, g.series || '', s.all); add(b.type, g.type || '', s.all); add(b.months, String(g.since || '').slice(0, 7), s.all);
  }
  const top = (m) => [...m].map(([k, n]) => [k, n / 100]).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  const out = [...by.values()].map((b) => ({ ...b, all: b.all / 100, goods: b.goods / 100, ship: b.ship / 100, back: b.back / 100, who: top(b.who), series: top(b.series), type: top(b.type), months: new Map([...b.months].map(([k, n]) => [k, n / 100])) })).sort((a, b) => b.n - a.n || b.all - a.all);
  return Object.assign(out, { blank, undated });
}
/** 換成同一種幣別。rates＝{ JPY: 0.21 }：一日圓等於幾個 main。回傳 { sum, miss:[沒填匯率的幣別] } */
export function into(rows, main, rates = {}) {
  let sum = 0; const miss = [];
  for (const r of rows) { if (r.cur === main) sum += Math.round(r.all * 100); else if (Number(rates[r.cur]) > 0) sum += Math.round(r.all * Number(rates[r.cur]) * 100); else miss.push(r.cur); }
  return { sum: sum / 100, miss };
}
/** 預算用了多少：0–1 是還沒超過；沒有預算回 null */
export const used = (sum, cap) => (Number(cap) > 0 ? sum / Number(cap) : null);
