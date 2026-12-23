// 分帳：算出每個人該收或該付多少，再找出最少要轉幾次帳。金額一律整數元。
const whole = (n) => Math.round(+n || 0);
/** people：[{ id, weight（帶了朋友就算兩份）, out（沒來，不分）}]；costs：[{ amount, paidBy, among }]；paid：已經付清的。回傳 id → 該收（正）或該付（負） */
export function balances(people, costs = [], paid = []) {
  const net = new Map(people.map((p) => [p.id, 0])), add = (id, n) => net.set(id, (net.get(id) || 0) + n); let turn = 0;
  for (const c of costs) {
    const amount = whole(c.amount), who = people.filter((p) => (c.among?.length ? c.among.includes(p.id) : !p.out)); if (!amount || !c.paidBy || !who.length) continue;
    const total = who.reduce((s, p) => s + (p.weight || 1), 0), share = who.map((p) => Math.floor((amount * (p.weight || 1)) / total)); let rest = amount - share.reduce((a, b) => a + b, 0);
    // 除不盡的零頭輪流多付 1 元，不會每次都是同一個人
    for (; rest > 0; rest--) share[turn++ % who.length]++;
    add(c.paidBy, amount); who.forEach((p, i) => add(p.id, -share[i]));
  }
  for (const x of paid) { add(x.from, whole(x.amount)); add(x.to, -whole(x.amount)); } return net;
}
function greedy(list) {
  const give = list.filter((x) => x.n < 0).map((x) => ({ id: x.id, n: -x.n })).sort((a, b) => b.n - a.n), take = list.filter((x) => x.n > 0).map((x) => ({ ...x })).sort((a, b) => b.n - a.n), out = [];
  for (let i = 0, j = 0; i < give.length && j < take.length;) { const n = Math.min(give[i].n, take[j].n); out.push({ from: give[i].id, to: take[j].id, amount: n }); give[i].n -= n; take[j].n -= n; if (!give[i].n) i++; if (!take[j].n) j++; } return out;
}
/** 最少的轉帳次數：把人分成最多組「組內剛好打平」的，每組只要人數減一次。人太多時改用大的先抵，次數可能多一兩次 */
export function settle(net) {
  const l = [...net].filter(([, n]) => n).map(([id, n]) => ({ id, n })), k = l.length; if (!k) return []; if (k > 14) return greedy(l);
  const size = 1 << k, sum = new Float64Array(size), best = new Int8Array(size), from = new Int8Array(size);
  for (let m = 1; m < size; m++) { const low = 31 - Math.clz32(m & -m); sum[m] = sum[m ^ (1 << low)] + l[low].n; let b = -1; for (let i = 0; i < k; i++) if (m & (1 << i) && best[m ^ (1 << i)] > b) { b = best[m ^ (1 << i)]; from[m] = i; } best[m] = b + (sum[m] === 0 ? 1 : 0); }
  const out = []; let group = []; for (let m = size - 1; m; m ^= 1 << from[m]) { if (sum[m] === 0 && group.length) { out.push(...greedy(group)); group = []; } group.push(l[from[m]]); } return [...out, ...greedy(group)];
}
