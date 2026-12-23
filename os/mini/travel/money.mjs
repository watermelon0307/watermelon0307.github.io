// 花費的算法。金額一律是「最小單位」的整數（台幣元、日圓元、美分），匯率是十進位字串，中間用 BigInt 算，
// 所以不會有 0.1+0.2 那種誤差：每一筆分完加起來剛好等於總額，所有人的餘額加起來剛好是 0。
export const CURS = {   // 名字、符號、小數位
  TWD: ['台幣', 'NT$', 0], JPY: ['日圓', '¥', 0], KRW: ['韓元', '₩', 0], CNY: ['人民幣', 'CN¥', 2], HKD: ['港幣', 'HK$', 2], MOP: ['澳門幣', 'MOP$', 2],
  THB: ['泰銖', '฿', 2], VND: ['越南盾', '₫', 0], SGD: ['新加坡幣', 'S$', 2], MYR: ['馬來西亞令吉', 'RM', 2], IDR: ['印尼盾', 'Rp', 0], PHP: ['菲律賓披索', '₱', 2],
  USD: ['美元', 'US$', 2], CAD: ['加幣', 'C$', 2], EUR: ['歐元', '€', 2], GBP: ['英鎊', '£', 2], CHF: ['瑞士法郎', 'CHF', 2], AUD: ['澳幣', 'A$', 2], NZD: ['紐幣', 'NZ$', 2], ISK: ['冰島克朗', 'kr', 0], INR: ['印度盧比', '₹', 2], TRY: ['土耳其里拉', '₺', 2]
};
export const digits = (cur) => CURS[cur]?.[2] ?? 2;
export const sign = (cur) => CURS[cur]?.[1] || cur;
export const curName = (cur) => CURS[cur]?.[0] || cur;
const MOST = 1e13;   // 夠大，又離 2^53 夠遠

/** 使用者打的字 → 最小單位的整數。看不懂、太大、負的回 null；全形數字和千分位都收 */
export function toMinor(text, cur) {
  const s = String(text ?? '').replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[\s,，_]/g, ''), m = /^(\d{0,13})(?:\.(\d*))?$/.exec(s), n = digits(cur);
  if (!m || (!m[1] && !m[2])) return null;
  const f = (m[2] || '').padEnd(n + 1, '0'), v = Number(m[1] || 0) * 10 ** n + Number(f.slice(0, n) || 0) + (f.charCodeAt(n) >= 53 ? 1 : 0);   // 多打的小數四捨五入
  return v <= MOST ? v : null;
}
/** 整數 → 給輸入框的字（沒有千分位） */
export const toText = (v, cur) => { const n = digits(cur); if (v == null) return ''; const s = String(Math.abs(v)).padStart(n + 1, '0'); const f = n ? s.slice(-n) : ''; return (v < 0 ? '-' : '') + (n ? s.slice(0, -n) : s) + (f && +f ? '.' + f : ''); };
/** 1240 → 1,240；帶小數的幣別一定寫滿兩位，直排才對得齊 */
export const plain = (v, cur) => { const n = digits(cur), s = String(Math.abs(v)).padStart(n + 1, '0'), i = (n ? s.slice(0, -n) : s).replace(/\B(?=(\d{3})+$)/g, ','); return (v < 0 ? '−' : '') + i + (n ? '.' + s.slice(-n) : ''); };
export const money = (v, cur) => (v < 0 ? '−' : '') + sign(cur) + ' ' + plain(Math.abs(v), cur);

/** '0.2135' → [2135n, 10000n]；不是正數回 null */
export function rateOf(text) {
  const m = /^(\d{1,9})(?:\.(\d{1,9}))?$/.exec(String(text ?? '').trim()); if (!m) return null;
  const num = BigInt(m[1] + (m[2] || '')), den = 10n ** BigInt((m[2] || '').length); return num > 0n ? [num, den] : null;
}
/** 換成結算用的幣別，四捨五入到最小單位。rate＝1 單位外幣等於多少；沒有匯率回 null */
export function convert(v, from, to, rate) {
  if (from === to) return v; const r = rateOf(rate); if (!r) return null;
  const up = BigInt(v) * r[0] * 10n ** BigInt(digits(to)), down = r[1] * 10n ** BigInt(digits(from)), out = Number((up * 2n + down) / (down * 2n));
  return out <= MOST ? out : null;
}

const hash = (s) => { let n = 2166136261; for (const c of String(s)) n = Math.imul(n ^ c.codePointAt(0), 16777619) >>> 0; return n; };
/** 照份數把 total 分開，加起來一定等於 total。除不盡的零頭給餘數最大的人；一樣大就照 seed 輪流，不會每次都是同一個人多付 */
export function split(total, weights, seed = '') {
  const w = weights.map((x) => BigInt(Math.max(0, Math.round(x || 0)))), sum = w.reduce((a, b) => a + b, 0n); if (!sum) return weights.map(() => 0);
  const T = BigInt(total), base = w.map((x) => T * x / sum), rest = w.map((x) => T * x % sum), n = w.length, turn = hash(seed) % n;
  let left = Number(T - base.reduce((a, b) => a + b, 0n));
  const order = w.map((_, i) => i).filter((i) => w[i] > 0n).sort((a, b) => (rest[a] === rest[b] ? (a - turn + n) % n - (b - turn + n) % n : rest[a] > rest[b] ? -1 : 1));
  const out = base.map(Number); for (const i of order) { if (left <= 0) break; out[i]++; left--; }
  return out;
}

/** 一筆花費裡每個人各自的份 → [[人, 結算幣別的整數], …]；還沒設匯率回 null */
export function shares(c, home, rates) {
  const d = c.data, total = convert(d.amt || 0, d.cur || home, home, d.rate || rates?.[d.cur]); if (total == null) return null;
  const who = d.who || [], w = d.how === 'share' ? who.map((p) => d.sh?.[p] ?? 1) : d.how === 'exact' ? who.map((p) => d.ex?.[p] || 0) : who.map(() => 1);
  return { total, list: split(total, w, c.id).map((v, i) => [who[i], v]) };
}
/** 全部算一次：{ total, by:{人:付了}, own:{人:該付}, net:{人:正的＝該收回來}, cats:{分類:多少}, skip:[缺匯率的幣別] } */
export function sums(costs, home, rates) {
  const by = {}, own = {}, net = {}, cats = {}, skip = new Set(); let total = 0; const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  for (const c of costs) {
    if (c.data.pay) { const v = convert(c.data.amt || 0, c.data.cur || home, home, c.data.rate || rates?.[c.data.cur]); if (v == null) { skip.add(c.data.cur); continue; } add(net, c.data.pay.from, v); add(net, c.data.pay.to, -v); continue; }
    const r = shares(c, home, rates); if (!r) { skip.add(c.data.cur); continue; }
    const sum = r.list.reduce((a, [, v]) => a + v, 0); if (!sum && r.total) { add(own, c.data.by, r.total); add(net, c.data.by, -r.total); }   // 沒有人要分：算付的人自己的
    total += r.total; add(by, c.data.by, r.total); add(net, c.data.by, r.total); add(cats, c.data.cat || 'other', r.total); for (const [p, v] of r.list) { add(own, p, v); add(net, p, -v); }
  }
  return { total, by, own, net, cats, skip: [...skip] };
}

/** 誰該給誰：轉帳次數最少的分法。先把人分成最多組「組內剛好抵銷」的，每一組 n 個人只要 n−1 次。
    人多於 14 個時改用貪婪法（一樣剛好，只是不保證最少次） */
export function settle(net) {
  const list = Object.entries(net).filter(([, v]) => v).sort((a, b) => (a[0] < b[0] ? -1 : 1)), n = list.length, groups = [];
  if (n && n <= 14) {
    const N = 1 << n, sum = new Float64Array(N), best = new Int8Array(N), from = new Int32Array(N);
    for (let m = 1; m < N; m++) { const low = m & -m, i = 31 - Math.clz32(low); sum[m] = sum[m ^ low] + list[i][1]; best[m] = -1; for (let r = m; r; r &= r - 1) { const b = r & -r, k = best[m ^ b]; if (k > best[m]) { best[m] = k; from[m] = b; } } if (!sum[m]) best[m]++; }
    // 沿著拿掉的順序往回走，每次剩下的和是 0 就切一組
    let m = N - 1, cur = []; while (m) { cur.push(31 - Math.clz32(from[m])); m ^= from[m]; if (!sum[m]) { groups.push(cur); cur = []; } }
  } else if (n) groups.push(list.map((_, i) => i));
  const out = [];
  for (const g of groups) {
    const give = g.map((i) => ({ p: list[i][0], v: -list[i][1] })).filter((x) => x.v > 0), get = g.map((i) => ({ p: list[i][0], v: list[i][1] })).filter((x) => x.v > 0), big = (a, b) => b.v - a.v || (a.p < b.p ? -1 : 1);
    while (give.length && get.length) { give.sort(big); get.sort(big); const a = give[0], b = get[0], v = Math.min(a.v, b.v); out.push({ from: a.p, to: b.p, v }); a.v -= v; b.v -= v; if (!a.v) give.shift(); if (!b.v) get.shift(); }
  }
  return out.sort((a, b) => b.v - a.v);
}
