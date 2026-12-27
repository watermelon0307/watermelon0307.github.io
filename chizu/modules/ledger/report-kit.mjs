// 每個金額欄位都保留數字，畫面與匯出才套用格式。百分比以 100 為滿額。
import { store } from '../../core/store.mjs';
import { kindOff } from '../../core/privacy.mjs';
import { today } from '../../core/time.mjs';
import * as L from './data.mjs';
import {toolAllows,acceptsBook} from './ai-access.mjs';
import { bookShut } from './lock.mjs';
import { periods } from './report-catalog.mjs';
import { day } from './checks.mjs';
import { periodOf } from './reports.mjs';

export function rangeFor(t,q={}){
  if(t.period==='now')return {period:'now',range:'截至 '+today(),from:null,to:null};
  let [from,to]=[null,null], period=q.period||t.period;
  if(q.from||q.to||q.period==='custom'){
    if(!q.from||!q.to)throw Error('請選擇起訖日期');
    from=day(q.from);to=day(q.to);
    if(from>to)throw Error('結束日須在開始日之後或同一天');
    period='custom';
  }else{
    if(!periods.some(p=>p.v===period))throw Error('請重新選擇期間');
    [from,to]=periodOf({period});
  }
  return {from,to,period,range:!from?'全部紀錄':from===to?from:from+' – '+to};
}
export const inRange=(d,q)=>!!d&&(!q.from||d>=q.from)&&(!q.to||d<=q.to);
export const safeBook=(b,ai=false)=>b?.kind==='lbook'&&!b.deletedAt&&!bookShut(b)&&!b.locked&&!b.secret&&
  (!ai||acceptsBook(b));
export function allowed(o,ai=false){
  if(!o||o.deletedAt||o.locked||o.secret||(ai&&(kindOff(o.kind)||!toolAllows(o))))return false;
  if(o.kind==='assetshot'&&L.missingEntries())return false;
  if(o.kind==='lbook')return safeBook(o,ai);
  if(o.bookId&&!safeBook(store.get(o.bookId),ai))return false;
  if(o.kind==='account'&&o.hide)return false;
  if(o.kind==='possession'&&o.expenseId){
    const e=store.get(o.expenseId);
    if(e&&!allowedExpense(e,ai))return false;
  }
  return true;
}
export function allowedExpense(e,ai){
  if(e?.kind!=='expense'||!allowed(e,ai))return false;
  if(ai && [e.account,e.to].some(id=>id&&store.get(id)?.hide))return false;
  return true;
}
export const line=(label,values,entries=[],link='',currency)=>({
  label:label||'未命名',values,ids:entries.map(e=>e.id),link,currency:currency||L.base()
});
export const sheet=(name,cols,lines,extra={})=>({name,cols,lines,...extra});
export const columnName=key=>key.replace(/[$%#]$/,'');
export function cell(key,x,currency=L.base()){
  if(x==null||x===''||typeof x==='number'&&!Number.isFinite(x))return '—';
  if(key.endsWith('$'))return L.fmt(x,currency);
  if(key.endsWith('%'))return x.toLocaleString('zh-TW',{maximumFractionDigits:1})+'%';
  if(key.endsWith('#'))return x.toLocaleString('zh-TW',{maximumFractionDigits:4});
  return String(x);
}
export const pct=(x,n)=>n?100*x/n:null;
export const cat=e=>L.catOf(e.category,e.refundOf?'out':e.type);
export function group(rows,key){
  const m=new Map();
  for(const row of rows){
    const v=key(row);
    for(const k of Array.isArray(v)?new Set(v):[v]){
      if(k==null||k==='')continue;
      if(!m.has(k))m.set(k,[]);
      m.get(k).push(row);
    }
  }
  return [...m];
}
export const numberSort=index=>(a,b)=>(b.values[index]??-Infinity)-(a.values[index]??-Infinity);
export const byDate=key=>(a,b)=>String(a[key]||'9999').localeCompare(b[key]||'9999');
export function rowValues(r,l){
  return [l.label,...r.cols.map((c,i)=>cell(c,l.values[i],l.currency))];
}
export const reportSummary=(r,n=24)=>[
  r.title+' · '+r.range,r.hint,r.warning,
  r.lines.length?[r.name,...r.cols.map(columnName)].join(' ／ '):'沒有符合的紀錄',
  ...r.lines.slice(0,n).map(l=>rowValues(r,l).join(' ／ ')),
  r.lines.length>n?'另有 '+(r.lines.length-n)+' 項可到報表查看':''
].filter(Boolean).join('\n');
