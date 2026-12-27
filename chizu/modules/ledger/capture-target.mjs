// 以發起記帳時的帳本為準。等選圖、語音或存附件期間帳本若被鎖定，不能退回個人收支。
import {useLayoutEffect} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {validDate} from './checks.mjs';
import {me} from '../../core/account.mjs';
import {titleOf} from '../../core/registry.mjs';
import * as L from './data.mjs';
import {shut} from './lock.mjs';

// 卡包、對帳和專案頁有自己的選擇器。底部的「＋」跟隨畫面，不讀過期的網址參數。
export function useQuickFocus(focus,id) {
  useLayoutEffect(()=>{
    if(!focus)return;
    focus.value=id||null;
    return ()=>{focus.value=null;};
  },[focus,id]);
}

export function targetOf(bookId,account,date) {
  if(!bookId&&!account&&!validDate(date))return null;
  const b=bookId&&store.get(bookId),a=account&&L.accOf(account);
  return {owner:me.peek().id,...(validDate(date)&&{date}),bookId:bookId||null,account:account||null,projectId:b?.financeProject||null,
    currency:b?.currency||a?.currency||L.base()};
}

export function activeTarget(t,{manual=false}={}) {
  if(shut())return false;
  if(!t)return true;
  if(t.owner!==me.value.id)return false;
  if(t.bookId){
    const b=store.get(t.bookId);
    if(b?.kind!=='lbook'||!manual&&!b.solo||b.archived||!L.editable(t)||(b.financeProject||null)!==t.projectId||
       (b.currency||L.base())!==t.currency)return false;
    if(t.projectId){
      const p=store.get(t.projectId);
      if(t.account||p?.kind!=='project'||p.archived||p.deletedAt)return false;
    }
  }
  if(t.account){
    const a=L.accOf(t.account);
    if(a?.kind!=='account'||a.deletedAt||a.closed||a.archived||a.type==='due'||!manual&&L.isPoint(a.currency)||
        (!t.bookId&&(a.currency||L.base())!==t.currency))return false;
  }
  return true;
}
export const targetLabel=t=>t&&activeTarget(t)?[
  (t.bookId||t.account)&&titleOf(store.get(t.bookId||t.account)),t.date
].filter(Boolean).join(' · '):'';
export function withTarget(r,t){
  if(!t)return r;
  const project=!!t.projectId,move=r.type==='move';
  return {...r,...(!r.date&&t.date&&{date:t.date}),...(t.bookId&&{bookId:t.bookId}),
    ...(project&&{projectId:t.projectId,to:null}),
    account:project?null:r.account||t.account||(move?null:L.useAcc()),
    currency:r.currency||(move&&L.accOf(r.account)?.currency)||t.currency};
}
