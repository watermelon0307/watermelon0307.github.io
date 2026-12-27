// 比較當時的帳面數字。不可拿今天的匯率去補舊快照的外幣餘額。
import {rounded,currencyIndex} from './currencies.mjs';
import {isDate} from '../../cal/day.mjs';

const finite=Number.isFinite;
const shared=r=>String(r.id).startsWith('shared_');
const optionalCount=n=>n==null||Number.isInteger(n)&&n>=0;
export function validRecord(x){
  if(!x||!isDate(x.date)||!currencyIndex.has(x.currency)||!optionalCount(x.miss)||
    ![x.assets,x.liabilities,x.net].every(finite)||!Array.isArray(x.rows))return false;
  const seen=new Set();
  for(const r of x.rows){
    if(!r||typeof r.id!=='string'||!r.id||seen.has(r.id)||typeof r.name!=='string'||
      r.group!=null&&typeof r.group!=='string'||r.currency!=null&&!currencyIndex.has(r.currency)||
      !finite(r.amount)||r.value!=null&&!finite(r.value)||!optionalCount(r.miss)||
      r.hidden!=null&&typeof r.hidden!=='boolean')return false;
    seen.add(r.id);
  }
  return true;
}
export const validShot=x=>validRecord(x)&&!x.deletedAt&&!x.archived;
const key=r=>shared(r)?'shared:'+r.group:JSON.stringify([r.id,r.currency]);
const diff=(a,b,cur)=>finite(a)&&finite(b)?rounded(b-a,cur):null;
export const masked=(x,hidden)=>!Array.isArray(x.rows)||x.rows.some(r=>!r?.id||r.hidden||hidden(r.id));
const missing=x=>!!x.miss||x.rows.some(r=>!!r.miss||!finite(r.amount)||r.value===null);

// 同日只比較一次。同步得到多個版本時，選最近更新的快照，讓人可以在原清單分別查看。
export function seriesFor(shots,currency,live=null){
  const map=new Map();
  for(const s of shots){
    if(!validShot(s)||s.currency!==currency)continue;
    const prev=map.get(s.date);
    if(!prev||String(prev.updatedAt||prev.createdAt||'')<String(s.updatedAt||s.createdAt||''))map.set(s.date,s);
  }
  const ordered=Array.from(map.values()).sort((a,b)=>a.date.localeCompare(b.date));
  if(validShot(live)&&live.currency===currency){
    return [...ordered.filter(x=>x.date<=live.date),live];
  }
  return ordered;
}

function collect(x){
  const groups=new Map();
  for(const source of x.rows){
    const r={...source,currency:source.currency||x.currency,group:source.group||'其他資產'};
    const id=key(r);
    const row=groups.get(id)||{key:id,name:shared(r)?r.group:r.name,group:r.group,currency:r.currency,amount:0,value:0};
    // 舊版本的 shared_0 等編號會依分帳列順序改變，不能用來配對人或帳本。
    const base=r.currency===x.currency?r.amount:r.value;
    row.amount=finite(r.amount)&&row.amount!=null?row.amount+r.amount:null;
    row.value=finite(base)&&row.value!=null?row.value+base:null;
    if(r.miss){row.amount=null;row.value=null;}
    groups.set(id,row);
  }
  return groups;
}

// 所選期間內的任何隱藏列都不能藉由總額差、折線斜率、增減排序等還原。
export function compareShots(list,hidden=()=>false){
  if(!Array.isArray(list)||list.length<2||!list.every(x=>validShot(x)&&x.currency===list[0].currency))return {error:'pair'};
  if(list.some(x=>masked(x,hidden)))return {error:'hidden'};
  const a=list[0],b=list.at(-1),currency=a.currency,first=collect(a),last=collect(b),lines=[];
  const partial=missing(a)||missing(b);
  const keys=new Set([...first.keys(),...last.keys()]);
  let sum=0,unknown=0;
  for(const key of keys){
    const left=first.get(key),right=last.get(key),r=right||left;
    const before=left?left.amount:0,after=right?right.amount:0;
    const native=diff(before,after,r.currency),value=diff(left?left.value:0,right?right.value:0,currency);
    if(value==null)unknown++;else sum+=value;
    const was=left&&right&&left.name!==right.name?left.name:'';
    const state=!left?'in':!right?'out':native===0&&value===0&&!was?'same':'change';
    lines.push({name:r.name,was,key,group:r.group,currency:r.currency,state,before,after,native,value});
  }
  const net=partial?null:diff(a.net,b.net,currency);
  const assets=partial?null:diff(a.assets,b.assets,currency);
  const debt=partial?null:diff(a.liabilities,b.liabilities,currency);
  const residual=net==null||unknown?null:diff(sum,net,currency);
  // 橫軸沿用日期比例，同一天已存一份快照時以這次比較的終點作圖。
  const plot=list.some(missing)?[]:list.filter((x,i)=>x.date!==list[i+1]?.date).map(x=>({date:x.date,net:x.net}));
  lines.sort((x,y)=>Number(x.state==='same')-Number(y.state==='same')||Math.abs(y.value||0)-Math.abs(x.value||0));
  return {net,assets,debt,partial,residual,unknown,currency,lines,plot};
}
