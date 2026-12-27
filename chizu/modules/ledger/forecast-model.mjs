// 將已安排的還款先抵掉同卡的應繳額，避免同一筆現金流出兩次。
import {addDays} from '../../core/time.mjs';
import {cycleDate} from './bank-model.mjs';
import {rounded} from './currencies.mjs';
export function chargeDue(a,date){
  const closing=cycleDate(date,a.close);
  if(!closing||!a.due)return null;
  const last=closing>=date?closing:cycleDate(date,a.close,1);
  const due=cycleDate(last,a.due);
  return due&&due<=last?cycleDate(last,a.due,1):due;
}

export function cardPayments(rows,arrangements,currency){
  const groups=new Map();
  for(const item of rows){
    const k=item.cardId+'|'+item.date,prev=groups.get(k);
    if(!prev)groups.set(k,{...item});
    else {
      prev.v+=item.v;
      if(item.trial)prev.trial=true;
    }
  }
  const sorted=[...groups.values()].sort((a,b)=>a.date.localeCompare(b.date));
  const applied=new Map();
  for(const e of arrangements){
    if(e.repay&&e.v<0)applied.set(e.repay,(applied.get(e.repay)||0)+(e.applied??-e.v));
  }
  for(const row of sorted){
    const n=applied.get(row.cardId)||0;
    // 正值是排定的信用卡退款，最多抵銷下一期，不能推算為銀行存款。
    const used=Math.min(n,-row.v);
    row.v=rounded(row.v+used,currency);
    applied.set(row.cardId,n-used);
  }
  return sorted.filter(r=>r.v<0);
}

export function timeline({events,at,days,start,per=0,currency}){
  const by=new Map(),line=[],to=addDays(at,days);
  let plus=0,minus=0;
  const ev=events.filter(e=>e.date&&e.date<=to&&Number.isFinite(e.v)&&e.v!==0)
    .sort((a,b)=>a.date.localeCompare(b.date));
  for(const e of ev){
    const date=e.date<at?at:e.date;
    by.set(date,(by.get(date)||0)+e.v);
    if(e.v>0)plus+=e.v;else minus-=e.v;
  }
  let low={date:at,v:start},v=start;
  for(let i=0;i<=days;i++){
    const date=addDays(at,i);
    v+=(by.get(date)||0)-(i?per:0);
    const value=rounded(v,currency);
    line.push({date,value});
    if(value<low.v)low={date,v:value};
  }
  return {start:rounded(start,currency),end:rounded(v,currency),in:rounded(plus,currency),out:rounded(minus,currency),per,low,line,ev,to};
}
