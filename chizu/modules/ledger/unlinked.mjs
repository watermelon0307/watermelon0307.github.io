// 先記收支、後建立錢包。只補帳戶，不重做交易，不改動原幣、匯率和憑證。
import {store} from '../../core/store.mjs';
import {shut} from './lock.mjs';
import * as L from './data.mjs';

export const canAssign=a=>a?.kind==='account'&&!a.closed&&!a.deletedAt&&!a.archived&&a.type!=='due'&&!L.isPoint(a.currency);
export function unlinked(){
  if(shut())return [];
  const rows=store.all('expense',{archived:false}),fees=new Set();
  for(const e of rows){
    const id=L.feeParent(e);
    if(id)fees.add(id);
  }
  // 有專屬收付規則的共同帳、專案和手續費，留在原編輯器處理。
  // 已封存的帳戶保留歸屬，移至回收站的帳戶則允許逐筆改選。
  const accounts=new Set(store.all('account').map(a=>a.id));
  return rows.filter(e=>(!e.account||!accounts.has(e.account))&&!e.to&&!e.split&&!e.settle&&!e.bookId&&!e.adjust&&!e.loanId&&
    (e.type==='out'||e.type==='in')&&!e.projectId&&!L.isPoint(e.currency)&&
    !fees.has(e.id)&&!L.feeParent(e)&&L.editable(e));
}
export const sameCurrency=(e,cur)=>(e.currency||L.base())===cur;

const stale='帳戶或交易已變動，請重新選取。';
export function assignment(account,entries){
  if(L.veiled()||account?.hide)throw Error('請先顯示金額，再核對餘額。');
  if(!canAssign(account)||store.get(account.id)!==account||L.missingEntries(account.id))throw Error(stale);
  if(L.balanceInfo(account).miss)throw Error(L.incompleteBalance);
  if(!entries.length)throw Error('請選取收支。');
  const currency=account.currency||L.base();
  const pending=new Set(unlinked());
  let plus=0,minus=0;
  for(const e of entries){
    if(!pending.delete(e)||!sameCurrency(e,currency)||!Number.isFinite(e.amount)||e.amount<=0)throw Error(stale);
    if(e.type==='in')plus+=e.amount;
    else minus+=e.amount;
  }
  const amount=n=>L.round(n,currency);
  const change=amount(plus-minus),now=L.balance(account);
  const start=amount(account.start||0),opening=amount(start-change),after=amount(now+change);
  if([plus,minus,now,opening,after].some(n=>!Number.isFinite(n)||Math.abs(n)>1e12))throw Error('請核對餘額。');
  return {account,entries:[...entries],currency,plus:amount(plus),minus:amount(minus),start,now,opening,after};
}

export function commitAssignment(plan,keep){
  if(typeof keep!=='boolean')throw Error('請選擇如何更新餘額。');
  const {account,entries,now,currency,after,opening}=assignment(plan.account,plan.entries);
  if(now!==plan.now||currency!==plan.currency||after!==plan.after||opening!==plan.opening)throw Error(stale);
  store.tx('補上帳戶',()=>{
    for(const e of entries)store.update(e.id,{account:account.id,...(e.checked&&{checked:null})});
    // 保留使用者剛輸入的實際餘額。舊交易已在帳上，無須再建一筆校正收支。
    if(keep&&opening!==plan.start)store.update(account.id,{start:opening});
    if(L.balance(store.peek(account.id))!==(keep?now:after))throw Error(stale);
  });
  return entries.length;
}
