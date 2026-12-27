import {store} from '../../core/store.mjs';
import {currentDay} from './rollover.mjs';
import {pending} from './review-data.mjs';
import {newId} from '../../core/id.mjs';
import {duplicates,keptSeparate} from './questions.mjs';
import {unlinked} from './unlinked.mjs';
import {periodSnapshot} from './period-check.mjs';
import {bookWindow,inWindow,dueIn,condition,progress} from './closing-model.mjs';
import {bookShut} from './lock.mjs';
import {books} from './split.mjs';
import * as L from './data.mjs';

const hidden=e=>L.accOf(e.account)?.hide||L.accOf(e.to)?.hide;
export const groups=[
  ['drafts','待確認帳單','inbox','草稿和到期安排'],
  ['duplicates','可能重複','copy','核對後再決定是否修改','組'],
  ['flags','已標記交易','flag','查明後可逐筆確認'],
  ['missing','缺少匯率','globe','補上換算資料再看合計'],
  ['unlinked','未指定帳戶','wallet','指定後才會反映在帳戶餘額']
];

export function closeReview(m){
  if(L.veiled())return {block:'veiled'};
  if(L.missingEntries()||books().some(bookShut))return {block:'locked'};
  const range=bookWindow(m,L.monthSpan,currentDay());
  if(!range)return {block:'date'};
  const {from,to}=range,currency=L.base();
  const list=L.pick({from,to}),totals=L.total(list);
  const drafts=[...pending(),...L.waitingPlans()].filter(x=>L.personal(x)&&dueIn(range,x));
  // 總額和逐筆差額都不能拿來推算隱藏帳戶。日常記帳、查看與匯率設定仍在原入口。
  if(list.some(hidden)||drafts.some(hidden))return {block:'hidden'};
  const active=L.accounts().filter(a=>!a.hide&&a.type!=='due'&&!L.isPoint(a.currency)&&L.editable(a));
  const accounts=[];
  for(const a of active){
    const {snap}=periodSnapshot(a,from,to);
    if(snap&&!snap.count&&a.createdAt?.slice(0,10)>to&&!a.periods?.some(p=>p.from===from&&p.to===to))continue;
    accounts.push({id:a.id,name:a.title,currency:a.currency,snap,...condition(snap,a.periods)});
  }
  const missing=list.filter(e=>e.type!=='move'&&L.inBase(e)==null);
  const suspect=[],kept=[];
  for(const group of duplicates(list,{includeKept:true}))(keptSeparate(group)?kept:suspect).push(group);
  const checks={drafts,missing,duplicates:suspect,kept,flags:list.filter(e=>e.reviewFlag),
    unlinked:unlinked().filter(e=>inWindow(range,e.date))};
  const counters=groups.map(([id,label,icon,hint,unit='筆'])=>({id,label,hint,icon,unit,count:checks[id].length}));
  const summary={in:L.round(totals.in),out:L.round(totals.out),net:L.round(totals.net),miss:totals.miss};
  const moves=list.filter(e=>e.type==='move').length;
  const refunds=list.filter(e=>e.refundOf);
  const refund=refunds.length===0?null:refunds.some(e=>L.inBase(e)==null)?null:L.round(refunds.reduce((s,e)=>s+L.inBase(e),0));
  return {range,currency,summary,checks,counters,accounts,progress:progress(accounts),moves,refund,count:list.length-moves};
}
export const canExport=x=>!x.block&&!x.summary.miss&&!x.accounts.some(r=>r.state==='missing')&&
  !!(x.count||x.moves||x.accounts.length||x.counters.some(c=>c.count));

// 標記不含商家、單號或金額。加入任何新項目都要重新檢查完整群組。
export const canKeep=rows=>rows.length>1&&rows.length<=200&&rows.every(e=>
  !e.bookId&&!e.projectId&&!e.split&&L.editable(e)&&!hidden(e));
export function markSeparate(m,rows,keep){
  const id=keep?'duplicates':'kept';
  const latest=closeReview(m);
  if(latest.block||!canKeep(rows)||!latest.checks[id].some(g=>g.length===rows.length&&g.every((e,i)=>e===rows[i])))
    throw Error('交易或權限已變動，請重新核對。');
  const separateReview=keep?newId('separate'):null;
  return store.tx(keep?'分開保留交易':'重新檢查重複交易',()=>{
    for(const e of rows)store.update(e.id,{separateReview,separateCount:keep?rows.length:null});
  });
}
