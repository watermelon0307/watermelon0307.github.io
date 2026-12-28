import {checkedQuote,comparablePrice,priceHistory,pricePerUnit} from '../ledger/price-history.mjs';
import { wash } from './catalog.mjs';
// 收納、庫存與物流是物品的額外資料。開封和消耗不改變購買時的規格與單價。
export const groups=['日用品','電器','文具','書籍','美妝','收藏品','服飾','其他'];
export const garments=['上衣','下身','洋裝','外套','鞋履','包款','配件','其他'];
export { wash };
export const seasons=['四季','春','夏','秋','冬'];
export const delivery=['待出貨','配送中','待取件','已收件','退回','取消'];
export const track=state=>delivery.slice(0,3).includes(state);
export const txt=(v,n=80)=>String(v??'').trim().slice(0,n);
function pick(v,options,fallback=options[0]){
  return options.includes(v)?v:fallback;
}
export function day(value){
  if(!value)return null;
  const date=new Date(value+'T00:00Z');
  if(!/^\d{4}-\d\d-\d\d$/.test(value)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value)throw Error('請確認日期。');
  return value;
}
function units(v,label){
  if(v==null||!String(v).trim())return null;
  if(!/^\d{1,9}(?:\.\d{1,3})?$/.test(String(v)))throw Error(label+'請輸入非負數，最多三位小數。');
  return Number(v);
}
export function rackInfo(raw){
  const group=pick(raw.group,groups,'其他'),stock=units(raw.stock,'庫存'),min=units(raw.min,'補貨門檻');
  if(stock===null&&min!==null)throw Error('設定補貨門檻前，請先填目前庫存。');
  const rack={group,spot:txt(raw.spot),stock,min,expires:day(raw.expires)};
  if(group==='服飾')Object.assign(rack,{garment:pick(raw.garment,garments),season:pick(raw.season,seasons),wash:pick(raw.wash,wash),
    hue:txt(raw.hue,32),size:txt(raw.size,20),care:txt(raw.care,220)});
  return rack;
}
export const low=x=>x.rack?.stock!=null&&x.rack.min!=null&&x.rack.stock<=x.rack.min;
export const openPackage=x=>track(x.shipment?.state);
export function stockChange(old,change){
  const diff=Number(change);
  if(!Number.isFinite(diff)||!diff)throw Error('請輸入調整數量。');
  units(Math.abs(diff),'調整數量');
  if(old==null)throw Error('這項物品尚未設定庫存。');
  const now=Math.round((old+diff)*1000)/1000;
  if(now<0)throw Error('取用數量大於目前庫存。');
  return units(now,'新庫存');
}
export function shipping(info,old,date){
  const state=pick(info.state,delivery);
  const carrier=txt(info.carrier,40),number=txt(info.number,80),eta=day(info.eta),pickup=txt(info.pickup,80);
  const history=[...(old?.history||[])];
  if(state!==old?.state)history.push({date:day(date),state});
  return {state,carrier,number,eta,pickup,history};
}
export function outfitInfo(v,wardrobe){
  const title=txt(v.title),items=[...new Set(v.items||[])];
  if(!title||!items.length)throw Error('請填入穿搭名稱並選一件衣物。');
  if(items.length>30||items.some(id=>!wardrobe.some(x=>x.id===id)))throw Error('請選擇 1 至 30 件仍在衣櫃裡的衣物。');
  return {title,items,note:txt(v.note,500),season:pick(v.season,seasons),date:day(v.date)};
}
export function quoted(v,x,date){
  const merchant=txt(v.merchant,60);
  if(!merchant)throw Error('請填寫店名或來源。');
  return checkedQuote(x,{merchant,date:day(date),price:v.amount,qty:v.qty,unit:x.unit},date);
}
export const comparable=(v,x)=>comparablePrice(x,v)!=null;
export function ranked(x){
  return priceHistory(x).same.map(({q})=>({...q,each:pricePerUnit(x,q)})).sort((a,b)=>a.each-b.each);
}
export function recentDeal(x){
  const h=priceHistory({...x,state:'wish'});
  return h.reached?h.last.q:null;
}
