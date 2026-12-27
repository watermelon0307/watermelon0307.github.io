// 訂單、物流、售後和現金流水分開。付款與退款皆要指定或建立實際交易。
import {store} from '../../core/store.mjs';
import {today,addDays} from '../../core/time.mjs';
import {shut} from './lock.mjs';
import {checkedLabel,scrubBankText} from './bank-model.mjs';
import {currencyIndex} from './currencies.mjs';
import {moneyValue,parseRate} from './calc.mjs';
import {validAmount,validDate} from './checks.mjs';
import {shipping,delivery} from '../things/model.mjs';
import * as L from './data.mjs';
import * as P from './possessions.mjs';

const check=(value,why)=>{
  if(shut())throw Error('請先解鎖錢包。');
  if(!value)throw Error(why);
};
const current=(o,kind='moneyorder')=>check(o?.kind===kind&&L.editable(o)&&!o.archived&&store.peek(o.id)===o,'項目已變更，請重新開啟。');
const amount=(n,c)=>validAmount(moneyValue(n,c),c,L.round);
const label=(s,n=60)=>checkedLabel(s).slice(0,n);
const text=(s,n=500)=>scrubBankText(s||'').trim().slice(0,n);
const date=d=>{
  if(!d)return null;
  check(validDate(d),'請核對日期。');return d;
};
const history=(o,msg)=>[...(o?.history||[]),{date:today(),msg}];
export const services=['無','退貨申請','換貨中','送修中','退款申請','退款處理中','處理完成'];
export const orders=()=>shut()?[]:store.all('moneyorder',{archived:false}).filter(L.readable)
  .sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
export const coupons=()=>shut()?[]:store.all('moneycoupon',{archived:false}).filter(L.readable)
  .sort((a,b)=>(a.expires||'9999').localeCompare(b.expires||'9999'));
export const paid=o=>{
  const e=store.get(o.expenseId);
  return e?.kind==='expense'&&L.readable(e)&&e.orderId===o.id?e:null;
};
export const outstanding=o=>!o.expenseId&&!o.cancelled&&L.readable(o);
export const activeService=o=>services.slice(1,-1).includes(o.service);
export const isOpen=o=>!!paid(o)&&!['已收件','退回','取消'].includes(o.shipment?.state);
export function stage(o){
  if(o.cancelled)return '已取消';
  if(!o.expenseId)return '待付款';
  const e=paid(o);
  if(!e)return '付款待核對';
  const back=L.refunded(e.id);
  if(back>=e.amount)return '已退款';
  if(activeService(o))return o.service;
  if(back>0)return '部分退款';
  return o.shipment?.state||'待出貨';
}

export const usedBy=(coupon,list=orders())=>list.find(o=>o.couponId===coupon.id&&!o.cancelled);
export function couponStatus(c,list=orders()){
  const order=usedBy(c,list);
  if(order)return order.expenseId?'已使用':'已保留';
  return c.used?'已使用':c.expires&&c.expires<today()?'已過期':'可使用';
}
export function saveCoupon(input,old){
  if(old){
    current(old,'moneycoupon');check(!usedBy(old),'優惠券已有對應訂單。');
  }
  const currency=input.currency||L.base(),title=label(input.title),shop=label(input.shop);
  check(title&&currencyIndex.has(currency),'請填寫優惠券名稱和幣別。');
  const percent=!!input.percent,discount=percent?parseRate(input.discount):amount(input.discount,currency);
  check(!percent||Number.isFinite(discount)&&discount>0&&discount<=100,'折扣百分比應大於 0 且不超過 100。');
  const min=moneyValue(input.threshold,currency)??0;
  check(Number.isFinite(min)&&min>=0&&min<=1e12,'請核對最低消費。');
  const v={title,shop,currency,percent,discount,threshold:L.round(min,currency),expires:date(input.expires),note:text(input.note),used:!!input.used};
  if(old){store.update(old.id,v,{label:'修改優惠券'});return store.peek(old.id);}
  return store.create('moneycoupon',v,{label:'新增優惠券'});
}
export function discount(c,gross){
  if(!c||gross<c.threshold)return 0;
  return L.round(Math.min(gross,c.percent?gross*c.discount/100:c.discount),c.currency);
}
const eligible=(c,v)=>c.currency===v.currency&&(!c.expires||!v.date||c.expires>=v.date)&&!c.used&&(!c.shop||P.normalize(c.shop)===P.normalize(v.shop));
export function offers(v,old){
  const list=orders().filter(x=>x.id!==old?.id);
  return coupons().filter(c=>eligible(c,v)&&!usedBy(c,list));
}
export function saveOrder(input,old){
  if(old)current(old);
  const currency=input.currency||L.base(),title=label(input.title,80),shop=label(input.shop);
  check(title&&currencyIndex.has(currency),'請填寫商品名稱和幣別。');
  const created=date(input.date)||today(),due=date(input.due),warranty=date(input.warranty),returnBy=date(input.returnBy);
  check(created<=today()&&[due,warranty,returnBy].every(d=>!d||d>=created),'下單日不可晚於今天，期限不可早於下單。');
  const qty=parseRate(input.qty??1),gross=amount(input.gross,currency);
  check(Number.isFinite(qty)&&qty>0&&qty<=1e8,'請填入有效數量或容量。');
  const coupon=input.couponId&&offers({...input,currency,shop,date:created},old).find(c=>c.id===input.couponId);
  check(!input.couponId||coupon&&gross>=coupon.threshold,'請核對優惠券門檻、商家、幣別與效期。');
  const less=discount(coupon,gross),net=L.round(gross-less,currency);
  check(net>0,'折抵後金額必須大於零。');
  if(old?.expenseId)check(net===old.amount&&created===old.date&&currency===old.currency&&gross===old.gross&&
    (coupon?.id||null)===(old.couponId||null),'已付款，請先解除付款配對。');
  const photos=Array.isArray(input.photos)?input.photos.filter(x=>typeof x==='string'&&/^blob_[0-9A-Z]{26}$/.test(x)).slice(0,8):[];
  const v={title,currency,shop,number:label(input.number,48),gross,amount:net,discount:less,couponId:coupon?.id||null,
    date:created,due,warranty,returnBy,photos,category:input.category||L.guessCat(title,'out')||'shop',
    payable:!!input.payable,qty,unit:label(input.unit,12)||'件',note:text(input.note,1000),history:history(old,old?'更新訂單':'建立訂單')};
  if(old){
    store.update(old.id,v,{label:'修改訂單'});
    return store.peek(old.id);
  }
  return store.create('moneyorder',{...v,service:'無',shipment:shipping({state:'待出貨'},null,created)},{label:'新增訂單'});
}

export function candidates(o){
  return L.pick({type:'out',from:o.date,to:today()}).filter(e=>!e.orderId&&L.editable(e)&&!e.bookId&&!e.split&&!e.adjust&&!e.fixId&&
    !e.feeFor&&!e.bankFeeFor&&!e.incomeFeeFor&&!e.claim&&e.currency===o.currency&&e.amount===o.amount);
}
export function pay(o,{date:at=today(),account,record,receipt}={}){
  current(o);
  check(outstanding(o),'訂單已付款或取消。');
  if(record)check(candidates(o).includes(record),'已無法配對這筆支出，請重新核對。');
  else{
    check(date(at)&&at>=o.date&&at<=today(),'實付日期應在下單日與今天之間。');
    const a=account&&L.accounts().find(x=>x.id===account&&x.type!=='due'&&!L.isPoint(x.currency));
    check(!account||a?.currency===o.currency,'請選擇同幣別的有效帳戶。');
    check(!receipt||o.photos.includes(receipt),'請重新選取訂單的收據。');
  }
  return store.tx('登記訂單付款',()=>{
    const e=record||L.save({type:'out',title:o.title,amount:o.amount,currency:o.currency,account:account||null,shop:o.shop,category:o.category,
      date:at,receipt:receipt||null,orderId:o.id,origin:'order'});
    if(record)store.update(record.id,{orderId:o.id});
    store.update(o.id,{expenseId:e.id,history:history(o,record?'配對既有交易':'登記付款')});
    return store.peek(e.id);
  });
}
export function unlink(o){
  current(o);
  const e=paid(o);
  check(e&&L.editable(e)&&!o.itemId&&!L.refunded(e.id)&&!e.claim,'請先核對退款、物品及報銷紀錄。');
  store.tx('解除訂單付款配對',()=>{
    store.update(e.id,{orderId:null});
    store.update(o.id,{expenseId:null,payable:false,history:history(o,'已解除配對，原支出保留')});
  });
}
export function cancel(o){
  current(o);check(!o.expenseId,'已付款，請改用退貨或退款紀錄。');
  if(o.cancelled&&o.couponId)check(offers(o,o).some(c=>o.couponId===c.id),'優惠券已不可用，請先修改訂單。');
  store.update(o.id,{cancelled:!o.cancelled,history:history(o,o.cancelled?'恢復訂單':'取消訂單')},{label:'更新訂單狀態'});
}
export function updateDelivery(o,v){
  current(o);
  check(!!paid(o)&&delivery.includes(v.state)&&services.includes(v.service),'請核對物流及售後狀態。');
  const shipment=shipping({...v,carrier:label(v.carrier,40),number:v.number===o.shipment?.number?v.number:label(v.number,80).slice(-10),pickup:text(v.pickup,80)},o.shipment,today());
  const review=date(v.review);
  store.update(o.id,{shipment,review,service:v.service,serviceNote:text(v.serviceNote),
    history:history(o,[shipment.state,v.service!=='無'&&v.service].filter(Boolean).join(' · '))},{label:'更新物流與售後'});
}
export function register(o){
  current(o);const e=paid(o);
  check(e&&o.shipment?.state==='已收件'&&L.refunded(e.id)<e.amount,'請先核對付款和收貨狀態。');
  const existing=P.items().find(x=>x.expenseId===e.id||x.orderId===o.id);
  if(existing)return existing;
  check(!o.itemId,'物品已移除，請先在回收站復原。');
  return store.tx('將訂單加入物品庫',()=>{
    const x=P.putItem({title:o.title,qty:o.qty,unit:o.unit,price:o.amount,currency:o.currency,expenseId:e.id,
      date:e.date,shop:o.shop,warranty:o.warranty,returnBy:o.returnBy,photos:o.photos||[],note:o.note});
    store.update(x.id,{orderId:o.id});
    store.update(o.id,{itemId:x.id,history:history(o,'加入物品庫')});
    return store.peek(x.id);
  });
}

export function upcoming(now=today(),days=30){
  const to=addDays(now,days),list=orders(),out=[];
  const add=(o,date,label)=>{if(date&&date>=now&&date<=to)out.push({o,date,label});};
  for(const o of list){
    if(outstanding(o))add(o,o.due,'訂單付款');
    if(isOpen(o))add(o,o.shipment.eta,o.shipment.state==='待取件'?'取件截止':'預計到貨');
    if(activeService(o))add(o,o.review,'售後追蹤');
    if(o.expenseId&&!o.itemId&&stage(o)!=='已退款'){
      add(o,o.returnBy,'退貨期限');add(o,o.warranty,'保固到期');
    }
  }
  for(const c of coupons())if(couponStatus(c,list)==='可使用')add(c,c.expires,'優惠券到期');
  return out.sort((a,b)=>a.date.localeCompare(b.date));
}
export const upcomingDebt=()=>orders().filter(o=>outstanding(o)&&o.payable);
export const orderFlows=(include=()=>true)=>upcomingDebt().filter(o=>o.due&&include(o)).map(o=>({v:-o.amount,date:o.due,name:o.title+' · 訂單',currency:o.currency,
  icon:'shopping-bag',route:'orders?id='+o.id}));
