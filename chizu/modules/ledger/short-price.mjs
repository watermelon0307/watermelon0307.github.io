import * as L from './data.mjs';
import {fmtRelDay,today} from '../../core/time.mjs';

// 主幣別在大數字旁寫一次。外幣仍保留識別，例如人民幣和日圓同為 ¥。
export const shortSign=c=>({CNY:'¥',TWD:'$',USD:'$',HKD:'$',SGD:'$',CAD:'$',AUD:'$'})[c]??(L.curOf(c).sign===c+' '?'':L.curOf(c).sign);
export function homePrice(n,c=L.base(),hide=false,tagged=false){
  c=c||L.base();
  const sign=L.curOf(c).sign, base=L.base();
  const short=tagged||c===base?shortSign(c):sign===shortSign(base)?c+' ':sign;
  return L.displayMoney(n,c,short,hide);
}

// 交換預覽以檔案的帳本為準，不用收件人的主幣別。幣別代碼已標在標題。
export const bookPrice=(n,c,main)=>L.displayMoney(n,c,c===main?shortSign(c):c+' ');

// 芝芝快速建立只顯示這次輸入的預覽。不同幣別或不同方向都不合計。
export function captureSummary(plans) {
  const items=plans.flatMap(p=>p.args.items||[p.args]);
  if(!items.length||items.some(a=>a.type==='move'||!Number.isFinite(a.amount)))return null;
  if(L.veiled())return {title:'收支紀錄',detail:'••••'};
  const unit=a=>a.currency||L.base(), kind=a=>a.type==='in'?'收入':'支出';
  const first=items[0],c=unit(first),same=items.every(a=>unit(a)===c&&kind(a)===kind(first));
  const price=a=>homePrice(a.amount,unit(a));
  if(items.length===1){
    const when=first.date&&first.date!==today()?fmtRelDay(first.date):'';
    return {title:first.title||kind(first),detail:[when,first.title&&kind(first),price(first)].filter(Boolean).join(' · ')};
  }
  let title=`${items.length} 筆收支`;
  if(same){
    const total=items.reduce((n,a)=>n+L.round(a.amount,c),0);
    const count=first.type==='in'?`${items.length} 筆收入`:`${items.length} 筆支出`;
    title=`${count} · ${homePrice(total,c)}`;
  }
  const detail=items.slice(0,4).map(a=>[a.title||kind(a),!same&&a.title&&kind(a),price(a)].filter(Boolean).join(' ')).join('、');
  return {title,detail:detail+(items.length>4?'…':'')};
}

// 快速建立只列明細，差額與實際勾選的筆數交給核對畫面。
export async function statedSummary({text,date}){
  const hidden=()=>({title:'收支紀錄',detail:'••••'});
  if(L.veiled())return hidden;
  const {readEntries}=await import('./read.mjs');
  if(L.veiled())return hidden;
  const {rows}=readEntries(text,L.base(),date);
  return ()=>{
    if(L.veiled())return hidden();
    const safe=rows.length&&!rows.some(r=>r.refundOf||r.transferHint||r.type==='move');
    const info=safe&&captureSummary([{args:{items:rows}}]);
    return {title:info?.title||'核對收支',detail:'合計只用來核對，不會另記一筆'};
  };
}
