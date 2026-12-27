// 分帳的算法：一筆錢分給幾個人、誰墊的、最後誰要給誰多少。
//   expense.split { mode:'even'|'ratio'|'amount', parts:{ 人: 份數 } }、payer 誰付的
//   沒有帳本的分帳：自己是 'me'，別人直接用名字。共同帳本（kind:'lbook'）：用成員 id，book.me 是這台裝置上的你
//   還錢：type:'move' 加 settle:{ from, to }，不算收入也不算支出
import { divide,transfers } from './apportion.mjs';
import { digits,rounded } from './currencies.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';

export const wholeCur = (cur) => digits(cur)===0;
export const books = () => store.all('lbook', { archived: false }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), bookOf = (id) => (id && store.get(id)) || null;
export const meOf = (e) => (e?.bookId ? bookOf(e.bookId)?.me ?? null : 'me');
export const memberName = (id, book) => (id === (book ? book.me : 'me') ? '我' : book ? book.members.find((m) => m.id === id)?.name || '離開的人' : id);

/** 每個人分到多少。零頭照順序多分一份，加起來一定等於總額 */
const currencyOf=e=>e.currency||settings.get('ledger.currency','TWD');
export const sharesOf=e=>divide(e.amount,currencyOf(e),e.split?.parts);
/** 同一張收據可以由多人分別付款。退款沿用付款占比。 */
export function paymentsOf(e) {
  if(e.split?.payments)return divide(e.amount,currencyOf(e),e.split.payments);
  return new Map([[e.payer||meOf(e),e.amount]]);
}
export const paidAmount=e=>!e.split?e.amount:paymentsOf(e).get(meOf(e))||0;
/** 這筆裡我要負擔的。沒有分帳就是全部；共同帳本裡沒寫怎麼分的，當作平分 */
export const mine = (e) => (e.split ? sharesOf(e).get(meOf(e)) || 0 : e.amount || 0);
export const paidByMe = (e) => !e.split || paidAmount(e)>0;

/** 每個人的淨額：正的是別人該給他，負的是他該給別人。worth(e, n) 換成同一種幣別，換不了的不算並計數 */
export function balances(list, worth = (e, n) => n) {
  const net = new Map(), add = (k, n) => net.set(k, (net.get(k) || 0) + n); let miss = 0;
  for (const e of list) {
    if (e.settle) { const v = worth(e, e.amount); if (v == null) { miss++; continue; } add(e.settle.from, v); add(e.settle.to, -v); continue; }
    if (!e.split) continue;
    if (worth(e,1)==null){miss++;continue;}
    const sign=e.type==='in'?-1:1;
    for(const [k,n] of paymentsOf(e))add(k,sign*worth(e,n));
    for(const [k,n] of sharesOf(e))add(k,-sign*worth(e,n));
  }
  for(const [k,v] of net)if(Math.abs(v)<1e-8)net.delete(k);
  return {net,miss};
}
export const settleUp=transfers;
/** 沒有放在帳本裡的分帳：和我有關的，一個人一列 [{ who, net }]，正的是對方該給我 */
export function loose(worth) {
  const l = store.where('expense', (e) => !e.bookId && (e.split || e.settle), { archived: false }), m = new Map(); let miss = 0;
  for (const e of l) {
    const add = (k, n) => { const v = worth ? worth(e, n) : n; if (v == null) { miss++; return; } const g = m.get(k) || { who: k, net: 0, list: [] }; g.net += v; g.list.push(e); m.set(k, g); };
    if (e.settle) { if (e.settle.from === 'me') add(e.settle.to, e.amount); else add(e.settle.from, -e.amount); continue; }
    const payer = e.payer || 'me', S = sharesOf(e), sign=e.type==='in'?-1:1; if (payer === 'me') { for (const [k, n] of S) if (k !== 'me') add(k, sign*n); } else if (S.get('me')) add(payer, -sign*S.get('me'));
  } return { list: [...m.values()].map((g) => ({ ...g, net: rounded(g.net,settings.get('ledger.currency','TWD')) })).sort((a, b) => Math.abs(b.net) - Math.abs(a.net)), miss };
}
/** 用過的名字，常用的在前 */
export function friends() { const c = new Map(), add = (n) => n && n !== 'me' && c.set(n, (c.get(n) || 0) + 1); for (const e of store.where('expense', (x) => !x.bookId && x.split)) { Object.keys(e.split.parts).forEach(add); add(e.payer); } for (const s of store.all('sub')) (s.share || []).forEach(add); return [...c].sort((a, b) => b[1] - a[1]).map(([n]) => n); }
