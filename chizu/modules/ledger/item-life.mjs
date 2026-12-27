// 日期記在每次購買的那一件。沒有手動開封日就不拿購買日推算使用時間。
import {validDate} from './checks.mjs';
import {comparablePrice} from './price-history.mjs';
import {rounded} from './currencies.mjs';
import {diffDays} from '../../core/time.mjs';

export const itemKey=title=>String(title||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
export function usageDates(x,T,uses=x.uses||[]){
  const openedOn=x.state==='wish'?null:x.openedOn||null;
  const finishedOn=x.state==='empty'?x.finishedOn||null:null;
  if(x.state==='empty'&&!finishedOn)throw Error('請填寫用完日。');
  if([openedOn,finishedOn].some(d=>d&&(!validDate(d)||d<x.date||d>T))||openedOn&&finishedOn&&openedOn>finishedOn)
    throw Error('開封及用完日應依序落在購買日和今天之間。');
  if((openedOn||finishedOn)&&uses.some(u=>openedOn&&u.date<openedOn||finishedOn&&u.date>finishedOn))
    throw Error('使用日誌有超出這段期間的紀錄。');
  return {openedOn,finishedOn};
}
export function validLife(x){
  if(x.openedOn==null&&x.finishedOn==null&&x.state!=='empty')return true;
  try{
    if(!validDate(x.date)||x.uses!=null&&(!Array.isArray(x.uses)||!x.uses.every(u=>validDate(u?.date))))return false;
    const {openedOn,finishedOn}=usageDates(x,'9999-12-31');
    return openedOn===(x.openedOn??null)&&finishedOn===(x.finishedOn??null);
  }catch{return false;}
}
export function spanOf(x,T){
  const end=x.state==='empty'?x.finishedOn:x.state==='owned'?T:null;
  if(!validDate(x.openedOn)||!validDate(end)||end<x.openedOn)return null;
  const days=diffDays(x.openedOn,end)+1;
  const daily=Number.isFinite(x.price)&&x.price>=0?rounded(x.price/days,x.currency):null;
  return {days,daily};
}

// 明細是購入金額，沒有猜測一張收據中各品項分得的退款。按同帳本、幣別和名稱分組。
export const purchased=s=>['owned','empty','sold','retired'].includes(s);
export const sameRun=(x,y)=>itemKey(x.title)===itemKey(y.title)&&(x.bookId||null)===(y.bookId||null)&&x.currency===y.currency;
export function compareDate(a,b){
  return a.date.localeCompare(b.date)||(a.createdAt||'').localeCompare(b.createdAt||'')||String(a.id||'').localeCompare(b.id||'');
}
export function itemHistory(x,list,T){
  const rows=list.filter(y=>sameRun(x,y)&&purchased(y.state)).sort((a,b)=>compareDate(b,a));
  const known=rows.filter(y=>Number.isFinite(y.price));
  const finished=rows.filter(y=>y.state==='empty'), spans=finished.map(y=>spanOf(y,T)).filter(Boolean);
  const avgDays=spans.length?Math.round(spans.reduce((sum,y)=>sum+y.days,0)/spans.length):null;
  const total=known.length?rounded(known.reduce((sum,y)=>sum+y.price,0),x.currency):null;
  const current=rows.findIndex(y=>x===y||x.id&&x.id===y.id);
  const previous=current>=0?rows.slice(current+1).find(y=>comparablePrice(x,y)!=null):null;
  const comparable=previous?comparablePrice(x,previous):null;
  const delta=comparable!=null&&Number.isFinite(x.price)?rounded(x.price-comparable,x.currency):null;
  return {rows,finished,missing:rows.length-known.length,avgDays,total,previous,comparable,delta};
}

// 不沿用前一筆的交易、用途日誌、效期、估值、物流或照片。
export function repeatFields(x){
  const {title,qty,unit,price,shop,bookId,currency,tags,rack}=x;
  return {title,qty,unit,price,shop,bookId,currency,tags:tags||[],
    ...(rack&&{rack:{group:rack.group,spot:rack.spot}})};
}
