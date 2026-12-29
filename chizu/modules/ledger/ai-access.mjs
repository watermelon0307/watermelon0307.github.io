// 只有在全域權限和當次確認都通過之後，工具才會讀取這裡開放的範圍。
import {store} from '../../core/store.mjs';
import {settings} from '../../core/settings.mjs';
import {effect} from '../../core/lib.mjs';
import {kindOff,areaOf,walletClosed} from '../../core/privacy.mjs';
import {bookShut,separate,shut} from './lock.mjs';
const key='ledger.aiBooks',kindSet=new Set(areaOf('money').kinds);
// 包括手動上鎖、自動上鎖和其他分頁通知。只撤回授權，不把帳本資料交給對話模組。
effect(()=>{ walletClosed.value=shut(); });
export const acceptsPersonal=()=>settings.get(key,{})?.personal!==false;
export const selectable=b=>b?.kind==='lbook'&&!b.deletedAt&&!b.archived&&!b.guard&&!b.private&&!b.secret&&!b.locked&&
  !bookShut(b)&&!separate(b.id)&&!!b.solo&&b.members?.length===1;
export const acceptsBook=b=>selectable(b)&&!kindOff('lbook')&&settings.get(key,{})?.[b.id]===true;
export function shareWithTools(b,on){
  if(shut()||b&&on&&!selectable(store.get(b.id)))return;
  settings.set(key,(before={})=>{
    const out={...before};
    if(!b)out.personal=!!on;
    else if(on)out[b.id]=true;
    else delete out[b.id];
    return out;
  });
}
const sensitive=o=>!o||o.deletedAt||o.locked||o.secret||o.private||o.hide||kindOff(o.kind);
const accountHidden=id=>id&&sensitive(store.get(id));
const visibleEntry=e=>{
  if(e?.kind!=='expense'||sensitive(e)||e.split||e.settle||accountHidden(e.account)||accountHidden(e.to))return false;
  return e.bookId?acceptsBook(store.get(e.bookId)):acceptsPersonal();
};
export function toolAllows(o){
  if(!o||shut()||settings.get('ledger.veil',false)||sensitive(o))return false;
  if(!kindSet.has(o.kind))return true;
  if(o.kind==='lbook')return acceptsBook(o);
  if(o.kind==='expense')return visibleEntry(o)&&(o.refundOf&&o.refundOf!=='external'?visibleEntry(store.get(o.refundOf)):true);
  if(['moneyrule','moneytemplate','moneydraft','receipt'].includes(o.kind))return false;
  if(o.bookId?!acceptsBook(store.get(o.bookId)):!acceptsPersonal())return false;
  if(accountHidden(o.account)||accountHidden(o.to))return false;
  if(o.expenseId&&!visibleEntry(store.get(o.expenseId)))return false;
  if(o.kind==='assetshot'){
    // 淨值是整張快照的合計。無來源、共同分帳或有任何一項未開放時，都不能只遮住那一列。
    if(!Array.isArray(o.rows)||!o.rows.length)return false;
    for(const r of o.rows){
      const src=r?.id&&store.get(r.id);
      if(r?.hidden||!['account','moneyorder','possession'].includes(src?.kind)||!toolAllows(src))return false;
    }
    return !store.all('expense').some(e=>(e.account||e.to)&&!visibleEntry(e));
  }
  return true;
}
export const canUseTotals=(rows)=>acceptsPersonal()&&!kindOff('budget')&&!kindOff('expense')&&rows.every(toolAllows);
