import {report,groupLabels} from './reports.mjs';
import { toDelimited } from '../../calc/delimited.mjs';
import { kindOff } from '../../core/privacy.mjs';
import { templateOf } from './report-catalog.mjs';
import { columnName,rangeFor,reportSummary } from './report-kit.mjs';
import { spending } from './spending-reports.mjs';
import { services,plans,assets,goods } from './account-reports.mjs';
import { shut } from './lock.mjs';
import { base,round,veiled } from './data.mjs';

export function analyze(id,query={},ai=false,{requireComplete=false}={}){
  const t=id==='custom-spend'&&!ai&&query.filter?{id,title:'自訂收支報表'}:templateOf(id);
  if(!t)throw Error('找不到這份報表');
  if(shut())throw Error('起司錢包已上鎖');
  if(veiled())throw Error('金額已隱藏，請先在錢包顯示金額');
  if(ai&&t.kinds.some(kindOff))throw Error('這類財務資料未開放給 AI');
  if(id==='custom-spend'){
    const r=report('',{dimension:query.dimension,filter:query.filter});
    if(r.invalid)throw Error(r.heading);
    const warning=r.unknown||r.t.miss?`${r.unknown+r.t.miss} 筆缺匯率，未計入金額。`:'';
    return {...t,range:r.range,from:r.from,to:r.to,name:groupLabels[r.dimension],
      hint:[...r.labels,'依主幣別計算個人份額，退款沖抵支出，轉帳不計入。'].join(' · '),warning,
      cols:['筆數#','支出$','收入$','結餘$','缺匯率#'],bar:r.filter.type==='in'?2:1,
      lines:r.groups.map(g=>({label:g.title,values:[g.n,g.out,g.in,g.net,g.miss],currency:base()}))};
  }
  const q=rangeFor(t,query);
  const data=t.family==='plan'?plans(id,ai,q,requireComplete):t.family==='services'?services(id,ai):
    t.family==='goods'?goods(id,ai,q):['balances','points','cards','debts','snapshots'].includes(id)?assets(id,ai,q):
    spending(t,q,ai);
  if(!data)throw Error('這份報表無法建立');
  return {...t,...q,...data};
}
// 預覽與各種檔案共用同一份資料。不把內部物件編號、操作連結或明細帶出。
export function reportTable(r){
  const columns=[r.name,...r.cols.map(c=>columnName(c)+(c.endsWith('%')?' (%)':'')),'幣別'];
  const rows=r.lines.map(l=>[String(l.label),...l.values.map((x,i)=>{
    if(x==null||x===''||typeof x==='number'&&!Number.isFinite(x))return null;
    if(typeof x!=='number')return String(x);
    return r.cols[i].endsWith('$')?round(x,l.currency):Number(x.toFixed(6));
  }),l.currency]);
  return {title:r.title,range:r.range,description:r.hint,warning:r.warning||'',columns,rows};
}
export function reportCSV(id,q){
  const {range,warning,columns,rows}=reportTable(analyze(id,q));
  return '\uFEFF'+toDelimited([[...columns,'期間','備註'],...rows.map(l=>[...l,range,warning])],',',{guard:true});
}
export function forAssistant(id,args){
  const r=analyze(id,args,true);
  const q=new URLSearchParams({template:id});
  if(r.period==='custom'){q.set('from',r.from);q.set('to',r.to);}
  else if(r.period!=='now')q.set('period',r.period);
  const caveat='僅列已授權的個人資料，完整報表請在本機查看。';
  return {message:caveat+'\n'+reportSummary(r).slice(0,3700),open:'#/ledger/library?'+q};
}
