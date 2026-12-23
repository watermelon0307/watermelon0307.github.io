// 旅費怎麼分：只有計算，不碰畫面。測試在 tools/social-test/mini-trips.test.mjs。
// 一定要成立的事：
//   全部用整數（各幣別的最小單位），每一筆分出去的加起來剛好等於那一筆；除不盡的零頭照固定的順序分，兩支手機算出來一定一樣。
//   有填匯率的換成主要幣別一起算；還沒填的自己算一組，不會默默漏掉。
//   十四個人以內是最少筆數，超過就用大的先還。
//
// 一筆 cost.data：{ amt 最小單位的整數, cur, by 誰付的, for:[誰的], split:{ 人: 最小單位 }（各自的金額，沒有＝平分）, cat, day, pay:true（已經還的錢） }

/** 代碼 → [符號, 名字, 小數幾位] */
export const MONEY = {
  TWD: ['NT$', '新台幣', 0], JPY: ['¥', '日圓', 0], KRW: ['₩', '韓元', 0], CNY: ['¥', '人民幣', 2], HKD: ['HK$', '港幣', 2], MOP: ['MOP$', '澳門幣', 2], USD: ['US$', '美元', 2], EUR: ['€', '歐元', 2], GBP: ['£', '英鎊', 2],
  THB: ['฿', '泰銖', 2], SGD: ['S$', '新加坡幣', 2], MYR: ['RM', '馬來西亞幣', 2], VND: ['₫', '越南盾', 0], IDR: ['Rp', '印尼盾', 0], PHP: ['₱', '菲律賓披索', 2], AUD: ['A$', '澳幣', 2], NZD: ['NZ$', '紐幣', 2], CAD: ['C$', '加幣', 2],
  CHF: ['CHF', '瑞士法郎', 2], SEK: ['kr', '瑞典克朗', 2], ISK: ['kr', '冰島克朗', 0], CZK: ['Kč', '捷克克朗', 2], TRY: ['₺', '土耳其里拉', 2], INR: ['₹', '印度盧比', 2], AED: ['AED', '阿聯迪拉姆', 2]
};
export const digits = (cur) => MONEY[cur]?.[2] ?? 2;
const unit = (cur) => 10 ** digits(cur);
/** 123456, 'USD' → 'US$1,234.56'；整數就不寫小數 */
export function money(minor, cur, { bare = false } = {}) {
  const n = Math.abs(minor) / unit(cur), whole = Number.isInteger(n);
  return (minor < 0 ? '−' : '') + (bare ? '' : MONEY[cur]?.[0] ?? cur + ' ') + n.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : digits(cur), maximumFractionDigits: digits(cur) });
}
/** 使用者打的字 → 最小單位的整數；看不懂回 null。收全形數字、逗號 */
export function toMinor(text, cur) {
  const t = String(text ?? '').normalize('NFKC').replace(/[,\s]/g, ''); if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Math.round(Number(t) * unit(cur)); return Number.isSafeInteger(n) ? n : null;
}

const turn = (seed) => { let n = 7; for (const c of String(seed || '')) n = (n * 31 + c.codePointAt(0)) >>> 0; return n; };
/** 把 total（整數）照比例分給 parts：[[誰, 比重], …]。零頭給餘數大的；一樣大就從 seed 決定的那個人開始輪 */
export function divide(total, parts, seed = '') {
  const list = parts.filter(([, w]) => w > 0); if (!list.length) return new Map();
  const T = BigInt(total), W = list.reduce((n, [, w]) => n + BigInt(w), 0n), n = list.length, first = turn(seed) % n; let left = T;
  const rows = list.map(([who, w], i) => { const x = T * BigInt(w), got = x / W; left -= got; return { who, got, rest: x % W, order: (i - first + n) % n }; });
  for (const r of [...rows].sort((a, b) => (a.rest === b.rest ? a.order - b.order : a.rest > b.rest ? -1 : 1))) { if (left <= 0n) break; r.got += 1n; left -= 1n; }
  return new Map(rows.map((r) => [r.who, Number(r.got)]));
}
/** 一筆花費每個人要負擔多少（那一筆的幣別） */
export function shares(cost) {
  const d = cost.data, who = [...new Set(d.for || [])].sort();   // 排過序：勾選的先後不影響誰分到零頭
  const parts = d.split ? who.map((p) => [p, Math.max(0, Math.round(d.split[p] || 0))]) : who.map((p) => [p, 1]);
  return divide(d.amt, parts.some(([, w]) => w > 0) ? parts : who.map((p) => [p, 1]), cost.id);
}
const convert = (amt, from, to, rate) => Math.round((amt / unit(from)) * rate * unit(to));

/** 最少筆數。net：Map（人 → 正數是該收、負數是該付），加起來要是 0 → [{ from, to, amt }] */
export function fewest(net) {
  const all = [...net].filter(([, v]) => v !== 0).sort((a, b) => (a[0] < b[0] ? -1 : 1)), n = all.length; if (!n) return [];
  let groups = [all];
  if (n <= 14) {   // 能拆成越多「自己抵銷掉」的小組，筆數越少：每一組要 人數 − 1 筆
    const full = (1 << n) - 1, sum = new Array(full + 1).fill(0), best = new Int8Array(full + 1), last = new Int8Array(full + 1).fill(-1);
    for (let m = 1; m <= full; m++) {
      const low = 31 - Math.clz32(m & -m); sum[m] = sum[m & (m - 1)] + all[low][1]; let top = -1, pick = -1;
      for (let i = 0; i < n; i++) if (m & (1 << i) && best[m ^ (1 << i)] > top) { top = best[m ^ (1 << i)]; pick = i; }
      best[m] = top + (sum[m] === 0 ? 1 : 0); last[m] = pick;
    }
    groups = [[]]; for (let m = full; m; ) { const i = last[m]; groups[groups.length - 1].push(all[i]); m ^= 1 << i; if (m && sum[m] === 0) groups.push([]); }
  }
  const out = [];
  for (const g of groups) {
    const big = (a, b) => b.v - a.v || (a.who < b.who ? -1 : 1), take = g.filter(([, v]) => v > 0).map(([who, v]) => ({ who, v })), pay = g.filter(([, v]) => v < 0).map(([who, v]) => ({ who, v: -v }));
    while (take.length && pay.length) { take.sort(big); pay.sort(big); const a = Math.min(take[0].v, pay[0].v); out.push({ from: pay[0].who, to: take[0].who, amt: a }); if (!(take[0].v -= a)) take.shift(); if (!(pay[0].v -= a)) pay.shift(); }
  }
  return out.sort((a, b) => b.amt - a.amt || (a.from + a.to < b.from + b.to ? -1 : 1));
}

/** 整趟的帳。rates：{ JPY: 0.213 }＝一塊那種錢等於多少主要幣別。
    回傳 [{ cur, total 花了多少, paid, owed, net（都是 Map）, cats:{ 分類: 金額 }, moves:[{ from, to, amt }] }]：第一組是主要幣別，後面是還沒填匯率的 */
export function settle(costs, { main = 'TWD', rates = {} } = {}) {
  const books = new Map(), open = (cur) => { if (!books.has(cur)) books.set(cur, { cur, total: 0, paid: new Map(), owed: new Map(), net: new Map(), cats: {}, n: 0 }); return books.get(cur); }, add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  open(main);
  for (const c of costs) {
    const d = c.data || {}; if (!(d.amt > 0) || !d.by || !d.for?.length) continue;
    const cur = d.cur || main, rate = cur === main ? 1 : Number(rates[cur]) || 0, b = open(rate ? main : cur), amt = rate ? (cur === main ? d.amt : convert(d.amt, cur, main, rate)) : d.amt; if (!amt) continue;
    // 先算這一筆在原本幣別怎麼分，再照同樣的比例分換算後的總額：換匯不會讓加總對不起來
    const part = cur === b.cur ? shares(c) : divide(amt, [...shares(c)], c.id);
    add(b.net, d.by, amt); for (const [p, v] of part) add(b.net, p, -v);
    if (d.pay) continue;   // 還錢只影響誰欠誰，不算花費
    b.n++; b.total += amt; add(b.paid, d.by, amt); for (const [p, v] of part) add(b.owed, p, v); b.cats[d.cat || 'other'] = (b.cats[d.cat || 'other'] || 0) + amt;
  }
  return [...books.values()].filter((b) => b.cur === main || b.net.size).map((b) => ({ ...b, moves: fewest(b.net) }));
}
