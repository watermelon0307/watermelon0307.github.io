// 物品記的是購買時的價格。來源交易之後修改或刪除，仍能核對兩者。
import {itemKey,usageDates} from './item-life.mjs';
import {checkedLabel} from './bank-model.mjs';
import {moneyValue} from './calc.mjs';
import {checkedQuote,quoteKey,quantity} from './price-history.mjs';
import {validDate} from './checks.mjs';
import { store } from '../../core/store.mjs';
import { today, addDays } from '../../core/time.mjs';
import { rackInfo,track } from '../things/model.mjs';
import * as L from './data.mjs';

export const states = [
  ['owned','使用中'], ['wish','願望清單'], ['requested','已申請退款'], ['processing','退款處理中'],
  ['refunded','已退款'], ['empty','已用完'], ['sold','已出售'], ['retired','已停用']
].map(([v,label])=>({v,label}));
export const stateLabel = state=>states.find(s=>s.v===state)?.label || '使用中';
export const normalize=itemKey;
export const original = x=>{
  const e=store.get(x?.expenseId);
  return e?.kind==='expense' && !e.secret && !e.locked && L.readable(e) && e.type==='out' ? e : null;
};
export const statusOf = x=>{
  const e=original(x);
  if (e && L.refunded(e.id)>=e.amount) return 'refunded';
  return x.state;
};
function visibleSource(x){
  const e=x.expenseId&&store.get(x.expenseId);
  return !e||e.deletedAt||!e.secret&&!e.locked&&L.readable(e);
}
export const items = () => store.all('possession',{archived:false})
  .filter(x=>!x.secret&&!x.locked&&L.readable(x)&&visibleSource(x))
  .sort((a,b)=>(b.date||'').localeCompare(a.date||'') || b.updatedAt.localeCompare(a.updatedAt));
export const pending = () => items().filter(x=>['requested','processing'].includes(statusOf(x)));
export const sameName = (title,except) => items().filter(x=>x.id!==except && normalize(x.title)===normalize(title));
export function reminders(x, now=today(), n=14) {
  const state=statusOf(x), out=[];
  const add=(date,label)=>{ if(date && date>=now && date<=addDays(now,n)) out.push({date,label,id:x.id,title:x.title}); };
  if (state==='owned') {
    add(x.returnBy,'退貨截止');add(x.warranty,'保固到期');add(x.rack?.expires,'用品效期');
    if(track(x.shipment?.state))add(x.shipment.eta,x.shipment.state==='待取件'?'取件截止':'包裹預計到貨');
  }
  if (state==='wish') add(x.revisit,'再想想要不要買');
  if (state==='processing'||state==='requested') add(x.review,'追蹤退款');
  return out.sort((a,b)=>a.date.localeCompare(b.date));
}
export const usageOf=x=> x.uses?.length && x.price!=null ? x.price/x.uses.length : null;
export const unitOf=x=> x.price!=null && x.qty>0 ? x.price/x.qty : null;
export function putItem(input, old) {
  if (!L.editable(input) || (old && !L.editable(store.get(old.id)))) throw Error('這本帳無法修改');
  if(old&&!isCurrentItem(old))throw Error('物品已變動，請重新開啟。');
  const currency=input.currency||L.base();
  const title=checkedLabel(input.title).slice(0,80),qty=quantity(input.qty),price=moneyValue(input.price,currency);
  const sale=moneyValue(input.sale,currency);
  if (!title) throw Error('請填寫物品名稱');
  if (!(qty>0 && Number.isFinite(qty))) throw Error('數量要大於零');
  if (price!=null && (!Number.isFinite(price)||price<0)) throw Error('請確認購買金額');
  const state=states.some(o=>o.v===input.state)?input.state:'owned';
  if(state==='sold'&&(!input.soldAt||!Number.isFinite(sale)||sale<0)) throw Error('請填出售日期與金額');
  if(state!=='wish' && [input.returnBy,input.warranty,state==='sold'&&input.soldAt].some(d=>d && d<input.date)) throw Error('日期不能比購買日早');
  if([input.date,input.warranty,input.returnBy,input.soldAt,input.review,input.revisit].some(d=>d&&!validDate(d)))throw Error('請核對物品日期。');
  if(state==='sold'&&input.soldAt>today())throw Error('出售日不能晚於今天。');
  const assessed=input.bookId||state!=='owned'?null:moneyValue(input.assessed,currency);
  if(assessed!=null&&(!Number.isFinite(assessed)||assessed<0||assessed>1e12))throw Error('請填入合理的實物資產估值。');
  if(old?.saleId&&store.has(old.saleId)&&(state!=='sold'||sale!==old.sale||input.soldAt!==old.soldAt||currency!==old.currency))
    throw Error('已記入出售收入，請先核對原交易。');
  const date=input.date||today();
  const times=usageDates({...input,date,state},today(),old?.uses||[]);
  for(const tag of input.tags||[])checkedLabel(tag);
  const data={
    title,state,qty,assessed,...times,
    ...((assessed!==old?.assessed||currency!==old?.currency)&&(old?.assessed||assessed)?{assessments:[...(old?.assessments||[]),{date:today(),amount:assessed,currency}]}:{}),
    price,currency,unit:checkedLabel(input.unit).slice(0,12),
    bookId:input.bookId||null,expenseId:input.expenseId||null,date,
    shop:checkedLabel(input.shop).slice(0,60),note:checkedLabel(input.note).slice(0,2000),
    warranty:input.warranty||null,returnBy:input.returnBy||null,review:input.review||null,
    revisit:input.revisit||null,soldAt:state==='sold'?input.soldAt:null,sale:state==='sold'?sale:null,
    photos:input.photos||[],tags:input.tags||[],...(input.rack&&{rack:rackInfo(input.rack)})
  };
  if(state==='empty'&&data.rack?.stock!=null)data.rack.stock=0;
  if(data.rack&&data.rack.stock!=null&&data.rack.stock!==old?.rack?.stock){
    data.stockLog=[...(old?.stockLog||[]),{from:old?.rack?.stock??null,to:data.rack.stock,date:today(),note:state==='empty'?'已用完':'盤點'}];
  }
  if (old) { store.update(old.id,data,{label:'修改物品'}); return store.peek(old.id); }
  return store.create('possession',data,{label:'新增物品'});
}
export function isCurrentItem(x){
  if(!x||x.kind!=='possession'||x.archived||x.secret||x.locked||!L.editable(x)||store.get(x.id)!==x)return false;
  return visibleSource(x);
}

export function saveQuotes(x,values){
  if(!isCurrentItem(x)||L.veiled())throw Error('物品已變動，請重新開啟。');
  const history=x.quotes||[],keys=new Set(history.map(quoteKey));
  if(!values.length)throw Error('請勾選要保留的報價');
  const added=values.map(v=>{
    const q=checkedQuote(x,v,today()),key=quoteKey(q);
    if(keys.has(key))throw Error('相同報價已存在');
    keys.add(key);
    return q;
  });
  store.update(x.id,{quotes:[...history,...added]},{label:'記錄報價'});
}

export function removeQuote(x,index){
  if(!isCurrentItem(x)||L.veiled()||!x.quotes?.[index])throw Error('物品已變動，請重新開啟。');
  store.update(x.id,{quotes:x.quotes.filter((_,i)=>i!==index)},{label:'移除報價'});
}

export function logUse(id,date,note,opened) {
  const x=store.peek(id);
  if (opened&&x!==opened||!isCurrentItem(x) || statusOf(x)!=='owned') throw Error('這件物品已不在使用中');
  if (!validDate(date) || date<x.date || date>today()) throw Error('使用日應在購買日和今天之間');
  if(x.openedOn&&date<x.openedOn)throw Error('使用日不能比開封日早。');
  checkedLabel(note);
  store.update(id,{uses:[...(x.uses||[]),{date,note:(note||'').trim().slice(0,500)}]},{label:'記錄物品使用'});
}
