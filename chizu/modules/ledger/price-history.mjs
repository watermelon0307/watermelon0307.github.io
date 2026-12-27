// 報價是附在物品上的觀察紀錄，永遠不產生交易或改寫買入價。
// 只在同幣別、等量時比較。沒有包裝規格就不猜一組有幾件。
import {validDate} from './checks.mjs';
import {checkedLabel} from './bank-model.mjs';
import {currencyIndex,digits,resolveCurrency} from './currencies.mjs';
import {moneyValue} from './calc.mjs';

const text=v=>String(v??'').normalize('NFKC').trim();
const norm=v=>text(v).replace(/\s+/g,'').toLowerCase();
const unitGroups=[
  ['容量',1,['ml','毫升','毫公升','cc']],['容量',1000,['l','公升','升']],
  ['重量',1,['mg','毫克']],['重量',1000,['g','克','公克']],['重量',1000000,['kg','公斤','千克']],
  ['長度',1,['mm','毫米','公釐']],['長度',10,['cm','厘米','公分']],['長度',1000,['m','公尺','米']],
  ['件數',1,['','件','pc','pcs','個','个']]
];
const units=new Map(unitGroups.flatMap(([kind,factor,names])=>names.map(s=>[s,[kind,factor]])));
const measure=unit=>units.get(norm(unit))||['自訂/'+norm(unit),1];

export function quantity(v){
  const s=text(v);
  if(!/^(?:\d{1,9}(?:\.\d{1,6})?|\.\d{1,6})$/.test(s)||!(+s>0))return NaN;
  return +s;
}
const parts=n=>BigInt(Math.round(n*1e6));
export function comparablePrice(item,q){
  if(!item||!q||item.currency!==q.currency||!currencyIndex.has(q.currency)||!Number.isFinite(q.price)||q.price<0||q.price>1e12)return null;
  const [a,m]=measure(item.unit),[b,k]=measure(q.unit);
  const n=quantity(item.qty),d=quantity(q.qty);
  if(!n||!d||a!==b)return null;
  // 用固定精度的數量比與整數最小幣值相乘，到原規格的總價才四捨五入。
  const scale=10**digits(q.currency);
  const p=BigInt(Math.round(q.price*scale))*parts(n)*BigInt(m);
  const size=parts(d)*BigInt(k);
  const value=Number((p+size/2n)/size);
  return Number.isSafeInteger(value)?value/scale:null;
}
// 沿用收納盒的 merchant 欄。匯入表格可提供 shop，寫入時只保留一個名稱。
export const vendor=q=>q.merchant??q.shop??'';
const signature=q=>{
  const [kind,k]=measure(q.unit);
  return [q.date,q.currency,q.price,quantity(q.qty)?String(parts(q.qty)*BigInt(k)):null,kind,norm(vendor(q))];
};
export const quoteKey=q=>JSON.stringify(signature(q));
export function checkedQuote(item,raw,now){
  const date=text(raw.date).replaceAll('/','-').replace(/-(\d)(?=-|$)/g,'-0$1');
  const currency=resolveCurrency(raw.currency||item.currency);
  const price=moneyValue(raw.price,currency),qty=quantity(raw.qty);
  const merchant=checkedLabel(vendor(raw)),unit=checkedLabel(raw.unit);
  if(!validDate(date)||date>now)throw Error('請填今天或更早的報價日期');
  if(!currency||currency!==item.currency)throw Error('報價幣別與物品不同');
  if(!Number.isFinite(price)||!(price>0))throw Error('請核對報價金額');
  if(!qty||unit.length>12||/[\u0000-\u001f]/.test(unit))throw Error('請核對報價的數量與單位');
  if(merchant.length>60||/[\u0000-\u001f]/.test(merchant))throw Error('請核對商家名稱');
  const q={date,price,currency,qty,unit,merchant};
  if(comparablePrice(item,q)==null)throw Error('報價單位無法換算為物品規格');
  return q;
}

export function validHistory(rows){
  if(!Array.isArray(rows))return false;
  for(const q of rows){
    if(!q||Object.keys(q).some(k=>!['unit','shop','merchant','date','price','qty','currency'].includes(k))||
        !['date','currency'].every(k=>typeof q[k]==='string')||!Number.isFinite(q.price)||!Number.isFinite(q.qty)||
        typeof vendor(q)!=='string'||typeof (q.unit??'')!=='string'||q.shop!=null&&q.merchant!=null)return false;
    const key=quoteKey(q);
    try {
      if(quoteKey(checkedQuote(q,q,'9999-12-31'))!==key)return false;
    }catch{return false;}
  }
  return true;
}

export function pricePerUnit(item,q){
  if(comparablePrice(item,q)==null)return null;
  return q.price*measure(item.unit)[1]/(q.qty*measure(q.unit)[1]);
}

export function priceHistory(item){
  const rows=(Array.isArray(item.quotes)?item.quotes:[]).map((q,index)=>({q,index,amount:comparablePrice(item,q)}))
    .filter(r=>r.q&&validDate(r.q.date)).sort((a,b)=>b.q.date.localeCompare(a.q.date)||b.index-a.index);
  const same=rows.filter(r=>r.amount!=null);
  const last=same[0],previous=same[1];
  const target=item.state==='wish'&&item.price>0?item.price:null;
  const best=same.reduce((v,r)=>!v||pricePerUnit(item,r.q)<pricePerUnit(item,v.q)?r:v,null);
  const low=best?.amount;
  const high=same.reduce((v,r)=>Math.max(v,r.amount),0);
  const cheaper=!!previous&&last.amount<previous.amount;
  const reached=!!last&&target!=null&&last.amount<=target;
  const alert=reached?'已到期望價':cheaper?'較上次低':'';
  return {rows,same,last,previous,best,low:last?low:null,high:last?high:null,target,cheaper,reached,alert};
}

// 貼上只接受一件物品的表格，絕不執行試算表公式或跟隨網址。
const headings={
  date:['日期','報價日期','报价日期','date','日付','날짜'],
  price:['價格','价格','報價','报价','金額','金额','總價','price','amount','価格','가격'],
  qty:['數量','数量','容量','qty','quantity','수량'],
  unit:['單位','单位','unit','単位','단위'],
  currency:['幣別','幣種','币种','貨幣','currency','通貨','통화'],
  shop:['商家','店家','店鋪','店铺','商店','來源','shop','store','merchant','店舗','상점'],
  title:['物品','物品名稱','商品','商品名稱','商品名称','item','product','name','商品名','상품명']
};
const names=new Map(Object.entries(headings).flatMap(([key,keys])=>keys.map(k=>[norm(k),key])));
export function quotePreview(item,table,now){
  const [headers,...rows]=table;
  if(!headers||!rows.length)throw Error('需要標題列和至少一筆報價');
  const ids=headers.map(h=>names.get(norm(h))),known=ids.filter(Boolean);
  if(!ids.includes('date')||!ids.includes('price')||new Set(known).size!==known.length)
    throw Error('請保留日期與價格欄，欄名不能重複');
  if(ids.includes('qty')!==ids.includes('unit'))throw Error('請一起提供數量和單位');
  const seen=new Set((item.quotes||[]).map(quoteKey)),out=[];
  for(const [index,row] of rows.entries()){
    if(row.every(x=>!text(x)))continue;
    const line=index+2;
    try {
      if(row.length!==ids.length)throw Error('欄位數量不符');
      const data=Object.fromEntries(known.map(k=>[k,text(row[ids.indexOf(k)])]));
      if(data.title&&norm(data.title)!==norm(item.title))throw Error('物品名稱不同');
      if(!/^(?:[A-Za-z]{1,3}[$¥]?|[$¥€£₩฿₫])?\s*[0-9,.]+$/.test(data.price))throw Error('請核對報價金額');
      if(!ids.includes('qty')){data.qty=item.qty;data.unit=item.unit;}
      const q=checkedQuote(item,data,now),key=quoteKey(q);
      if(seen.has(key))throw Error('相同報價已存在');
      seen.add(key);
      out.push({line,q,amount:comparablePrice(item,q)});
    }catch(e){out.push({line,error:e.message});}
  }
  if(!out.length)throw Error('需要標題列和至少一筆報價');
  return out;
}
