// 首頁只需要查詢待付款與在用物品。與訂單和物品頁共用相同的權限、退款及封存判斷。
// 物流、比價、物品追蹤與編輯功能在開啟對應頁面時才載入。
import {store} from '../../core/store.mjs';
import {shut} from './lock.mjs';
import * as L from './data.mjs';

export const orders=()=>shut()?[]:store.all('moneyorder',{archived:false}).filter(L.readable)
  .sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
export const outstanding=o=>!o.expenseId&&!o.cancelled&&L.readable(o);
export const upcomingDebt=()=>orders().filter(o=>outstanding(o)&&o.payable);

export const original = x=>{
  const e=store.get(x?.expenseId);
  return e?.kind==='expense' && !e.secret && !e.locked && L.readable(e) && e.type==='out' ? e : null;
};
export const statusOf = x=>{
  const e=original(x);
  if (e && L.refunded(e.id)>=e.amount) return 'refunded';
  return x.state;
};
export function visibleSource(x){
  const e=x.expenseId&&store.get(x.expenseId);
  return !e||e.deletedAt||!e.secret&&!e.locked&&L.readable(e);
}
export const items = () => store.all('possession',{archived:false})
  .filter(x=>!x.secret&&!x.locked&&L.readable(x)&&visibleSource(x))
  .sort((a,b)=>(b.date||'').localeCompare(a.date||'') || b.updatedAt.localeCompare(a.updatedAt));
