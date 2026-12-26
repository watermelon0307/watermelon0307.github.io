// 分帳的算法：一筆錢分給幾個人、誰墊的、最後誰要給誰多少。
//   expense.split { mode:'even'|'ratio'|'amount', parts:{ 人: 份數 } }、payer 誰付的
//   沒有帳本的分帳：自己是 'me'，別人直接用名字。共同帳本（kind:'lbook'）：用成員 id，book.me 是這台裝置上的你
//   還錢：type:'move' 加 settle:{ from, to }，不算收入也不算支出
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';

export const wholeCur = (cur) => /^(TWD|JPY|KRW|VND)$/.test(cur) || String(cur).startsWith('pt:');
export const books = () => store.all('lbook', { archived: false }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), bookOf = (id) => (id && store.get(id)) || null;
export const meOf = (e) => (e?.bookId ? bookOf(e.bookId)?.me ?? null : 'me');
export const memberName = (id, book) => (id === (book ? book.me : 'me') ? '我' : book ? book.members.find((m) => m.id === id)?.name || '離開的人' : id);

/** 每個人分到多少。零頭照順序多分一份，加起來一定等於總額 */
export function sharesOf(e) {
  const ids = Object.keys(e.split?.parts || {}).filter((k) => e.split.parts[k] > 0), all = ids.reduce((n, k) => n + e.split.parts[k], 0), out = new Map(); if (!all) return out;
  const unit = wholeCur(e.currency || settings.get('ledger.currency', 'TWD')) ? 1 : 0.01, total = Math.round(e.amount / unit); let left = total;
  for (const k of ids) { const n = Math.floor((total * e.split.parts[k]) / all + 1e-9); out.set(k, n); left -= n; }
  for (const k of ids) { if (left <= 0) break; out.set(k, out.get(k) + 1); left--; }
  for (const k of ids) out.set(k, Math.round(out.get(k) * unit * 100) / 100); return out;
}
/** 這筆裡我要負擔的。沒有分帳就是全部；共同帳本裡沒寫怎麼分的，當作平分 */
export const mine = (e) => (e.split ? sharesOf(e).get(meOf(e)) || 0 : e.amount || 0);
export const paidByMe = (e) => !e.split || (e.payer || meOf(e)) === meOf(e);

/** 每個人的淨額：正的是別人該給他，負的是他該給別人。worth(e, n) 換成同一種幣別，換不了的不算並計數 */
export function balances(list, worth = (e, n) => n) {
  const net = new Map(), add = (k, n) => net.set(k, (net.get(k) || 0) + n); let miss = 0;
  for (const e of list) {
    if (e.settle) { const v = worth(e, e.amount); if (v == null) { miss++; continue; } add(e.settle.from, v); add(e.settle.to, -v); continue; }
    if (!e.split) continue; const payer = e.payer || meOf(e), S = sharesOf(e); if (worth(e, 1) == null) { miss++; continue; }
    for (const [k, n] of S) if (k !== payer) { const v = worth(e, n) * (e.type === 'in' ? -1 : 1); add(payer, v); add(k, -v); }
  } for (const [k, v] of net) if (Math.abs(v) < 0.005) net.delete(k); return { net, miss };
}
/** 最少的幾次轉帳就能結清 */
export function settleUp(net, whole = true) {
  const r = (n) => (whole ? Math.round(n) : Math.round(n * 100) / 100), up = [...net].filter(([, v]) => v > 0).map(([k, v]) => [k, r(v)]).sort((a, b) => b[1] - a[1]), down = [...net].filter(([, v]) => v < 0).map(([k, v]) => [k, r(-v)]).sort((a, b) => b[1] - a[1]), out = [];
  while (up.length && down.length) { const n = Math.min(up[0][1], down[0][1]); if (n > 0) out.push({ from: down[0][0], to: up[0][0], amount: r(n) }); up[0][1] = r(up[0][1] - n); down[0][1] = r(down[0][1] - n); if (up[0][1] <= 0) up.shift(); if (down[0][1] <= 0) down.shift(); } return out;
}
/** 沒有放在帳本裡的分帳：和我有關的，一個人一列 [{ who, net }]，正的是對方該給我 */
export function loose(worth) {
  const l = store.where('expense', (e) => !e.bookId && (e.split || e.settle), { archived: false }), m = new Map(); let miss = 0;
  for (const e of l) {
    const add = (k, n) => { const v = worth ? worth(e, n) : n; if (v == null) { miss++; return; } const g = m.get(k) || { who: k, net: 0, list: [] }; g.net += v; g.list.push(e); m.set(k, g); };
    if (e.settle) { if (e.settle.from === 'me') add(e.settle.to, e.amount); else add(e.settle.from, -e.amount); continue; }
    const payer = e.payer || 'me', S = sharesOf(e); if (payer === 'me') { for (const [k, n] of S) if (k !== 'me') add(k, n); } else if (S.get('me')) add(payer, -S.get('me'));
  } return { list: [...m.values()].map((g) => ({ ...g, net: Math.round(g.net * 100) / 100 })).sort((a, b) => Math.abs(b.net) - Math.abs(a.net)), miss };
}
/** 用過的名字，常用的在前 */
export function friends() { const c = new Map(), add = (n) => n && n !== 'me' && c.set(n, (c.get(n) || 0) + 1); for (const e of store.where('expense', (x) => !x.bookId && x.split)) { Object.keys(e.split.parts).forEach(add); add(e.payer); } for (const s of store.all('sub')) (s.share || []).forEach(add); return [...c].sort((a, b) => b[1] - a[1]).map(([n]) => n); }
