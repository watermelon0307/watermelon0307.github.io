// 銀行流水以帳戶幣別為準。對帳時只修改個人入帳金額，保留原幣、付款分攤和原交易。
import {store} from '../../core/store.mjs';
import * as L from './data.mjs';
import {crossAccount,captured,validPosting} from './posting.mjs';

const stale='帳戶、交易或匯率已變動，請重新核對。';
export const available=a=>a?.kind==='account'&&a===store.get(a.id)&&!a.hide&&!a.closed&&!a.archived&&
  !a.deletedAt&&!L.veiled()&&!L.isPoint(a.currency)&&L.readable(a);
export function quote(e,a){
  if(!available(a)||e?.kind!=='expense'||e.archived||e.deletedAt||!L.editable(e)||e.settle||e.adjust)return null;
  const paid=L.paidAmount(e);
  if(!crossAccount(e,a,paid))return null;
  const frozen=captured(e,a,paid);
  const estimate=frozen??L.inCur(e,paid,a.currency);
  const amount=estimate==null?null:L.round(estimate,a.currency);
  const checked=!!(e.checked?.[a.id]||frozen!=null&&e.posting.exact);
  return {e,a,amount,paid,frozen,checked,base:L.base(),market:L.rateFor(a.currency)};
}

export function postingRows(a){
  if(!available(a))return [];
  return L.pick({account:a.id}).filter(e=>e.account===a.id&&e.currency!==a.currency&&e.type!=='move')
    .map(e=>quote(e,a)).filter(Boolean);
}
export function preparePosting(item,n){
  const {e,a,paid,base}=item,posting={from:e.currency,currency:a.currency,paid,amount:n,exact:true};
  if(!(n>0)||!validPosting(e,posting))throw Error('請核對金額和幣別的小數位數');
  const fx=n/paid;
  // 分帳的主幣匯率也會出現在對方的共同帳本，核對個人扣款不可改動它。
  const rate=e.split||e.currency===base?null:a.currency===base?fx:!e.rate&&item.market?fx*item.market:null;
  const delta=L.round((n-(item.amount||0))*(e.type==='out'?-1:1),a.currency);
  return {posting,delta,rate};
}
export function applyPostings(picks){
  if(!picks.length)throw Error('請先選擇交易。');
  const ids=new Set(),account=picks[0].item.a;
  const changes=picks.map(({item,n})=>{
    const {e,a}=item;
    const current=a===account&&store.peek(e.id)===e&&quote(e,a);
    if(!current||ids.has(e.id)||['amount','base','paid','market','checked'].some(k=>item[k]!==current[k]))throw Error(stale);
    ids.add(e.id);
    const {posting,delta,rate}=preparePosting(current,n);
    const patch={posting};
    if(delta||current.amount==null)patch.checked=null;
    if(rate&&Number.isFinite(rate))Object.assign(patch,{rate,rateTo:current.base});
    return {e,patch};
  });
  return store.tx('核對 '+changes.length+' 筆外幣入帳',()=>{
    for(const {e,patch} of changes)store.update(e.id,patch);
    return changes.length;
  });
}
