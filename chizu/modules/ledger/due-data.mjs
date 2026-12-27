import { moneyValue } from './calc.mjs';
// 借還款是錢包和應收／應付之間的移轉。報銷用原支出的沖銷，兩者都不增加收入。
import { store } from '../../core/store.mjs';
import { validDate } from './checks.mjs';
import { today } from '../../core/time.mjs';
import { shut } from './lock.mjs';
import * as L from './data.mjs';

export const sources=()=>shut()?[]:L.accounts().filter(a=>a.type!=='due'&&!L.isPoint(a.currency));
export const loans=()=>shut()?[]:L.accounts().filter(a=>a.type==='due');
export const mayClaim=e=>!!e && e.kind==='expense' && e.type==='out' && !e.bookId && !e.split && !e.adjust && !L.isPoint(e.currency) && L.editable(e);
export function claimOf(e){
  if(!mayClaim(e))return null;
  const old=L.refundsOf(e.id).filter(L.readable);
  const paid=L.round(old.reduce((n,x)=>n+(x.reimbursement?x.amount:0),0),e.currency);
  const available=L.round(Math.max(0,e.amount-old.reduce((n,x)=>n+x.amount,0)),e.currency);
  const amount=e.claim?.amount??paid+available;
  const left=L.round(Math.max(0,Math.min(amount-paid,available)),e.currency);
  return {amount,paid,available,left,stage:!left?(paid?'已入帳':'已退款'):paid?'部分入帳':e.claim?.sent?'已提交':'待報銷'};
}
export const claims=()=>shut()?[]:L.pick({type:'out'}).filter(e=>e.claim&&mayClaim(e));
function check(yes,message){
  if(shut())throw new Error('請先打開錢包');
  if(!yes)throw new Error(message);
}
function number(value,currency,limit=1e12) {
  const n=moneyValue(value,currency);
  check(Number.isFinite(n)&&n>0&&n<=limit,'請核對金額與未結清的餘額');
  return n;
}
function cash(id,cur){
  const a=sources().find(x=>x.id===id);
  check(a&&(!cur||a.currency===cur),'請選擇同幣別的有效帳戶');
  return a;
}
export function recordLoan({direction,person,amount,account,date=today(),due,note}){
  const a=cash(account), currency=a.currency, n=number(amount,currency), title=String(person||'').trim().slice(0,48);
  check(['lend','borrow'].includes(direction)&&title,'請填寫對方名稱與借還方向');
  check(validDate(date)&&date<=today()&&(!due||validDate(due)&&due>=date),'請核對借款日期與預計還款日');
  const send=direction==='lend';
  let dueAccount;
  store.tx('登記借還款',()=>{
    dueAccount=L.saveAcc(null,{title,type:'due',now:0,currency,loan:{direction,date,due:due||null,note:note||''}});
    L.save({type:'move',title:(send?'借出給':'向')+title+(send?'':'借入'),date,amount:n,currency,note,loanId:dueAccount.id,account:send?a.id:dueAccount.id,to:send?dueAccount.id:a.id});
  });
  return dueAccount;
}
export function repay(id,{amount,date=today(),account,note}){
  const a=loans().find(x=>x.id===id);
  check(a,'找不到這筆借還款');
  const b=cash(account,a.currency), balance=L.balance(a), n=number(amount,a.currency,Math.abs(balance));
  check(validDate(date)&&date<=today()&&(!a.loan?.date||date>=a.loan.date),'請核對還款日期');
  const back=balance>0;
  return L.save({type:'move',title:back?'收到'+a.title+'還款':'還款給'+a.title,date,amount:n,currency:a.currency,note,
    loanId:id,repayment:true,account:back?id:b.id,to:back?b.id:id});
}
export function saveClaim(id,{amount,recipient,due,sent,note}){
  const e=store.peek(id), status=claimOf(e);
  check(status,'這筆支出不能報銷');
  const n=number(amount,e.currency,L.round(status.paid+status.available,e.currency));
  check(n>=status.paid,'申請金額不得少於已入帳金額');
  check(!due||validDate(due),'請核對報銷日期');
  return store.update(id,{claim:{amount:n,recipient:String(recipient||'').trim().slice(0,60),due:due||null,sent:!!sent,note:String(note||'').trim().slice(0,400)}},{label:'更新報銷資料'});
}
export function cancelClaim(id){
  const e=store.peek(id), status=claimOf(e);
  check(status&&e.claim&&!status.paid,'已入帳的報銷請先核對沖銷紀錄');
  return store.update(id,{claim:null},{label:'取消追蹤報銷'});
}
export function reimburse(id,{amount,date=today(),account,note}){
  const e=store.peek(id), status=claimOf(e);
  check(status&&e.claim,'找不到報銷申請');
  const n=number(amount,e.currency,status.left);
  check(validDate(date)&&date<=today()&&date>=e.date,'請核對實際入帳日');
  if(account) cash(account,e.currency);
  return L.refund(e,{amount:n,date,account:account||null,note,reimbursement:true});
}
