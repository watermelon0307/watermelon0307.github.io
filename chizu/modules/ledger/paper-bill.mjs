// 拆開的一張收據仍是一次付款。批次編號可能同時含多張，不能拿來認定同一筆。
import {digits} from './currencies.mjs';

export const isPart=e=>e.type==='out'&&!e.refundOf&&/^paper_[0-9A-Z]{26}$/.test(e.paperKey)&&
  Number.isInteger(e.paperCount)&&e.paperCount>=2&&e.paperCount<=200;
export const samePaper=(a,b)=>!!b&&isPart(a)&&isPart(b)&&a.paperKey===b.paperKey&&
  a.paperCount===b.paperCount&&(a.bookId||null)===(b.bookId||null);
export const paperFields=e=>isPart(e)?{paperKey:e.paperKey,paperCount:e.paperCount}:{};

// 只合計仍完整的購買。同一張收據若改到不同帳本、不同帳戶或日期，只能逐筆核對。
export function paperPayments(existing,{allowUnassigned=false}={}){
  const groups=new Map();
  for(const e of existing){
    if(!isPart(e))continue;
    if(!groups.has(e.paperKey))groups.set(e.paperKey,[]);
    groups.get(e.paperKey).push(e);
  }
  const payments=new Map();
  for(const list of groups.values()){
    const [e]=list;
    if((!allowUnassigned&&!e.account)||list.length!==e.paperCount||list.some(x=>
      !samePaper(e,x)||!x.id||x.split||x.adjust||x.settle||x.archived||x.feeFor||x.bankFeeFor||
      x.account!==e.account||x.currency!==e.currency||x.date!==e.date||x.shop!==e.shop||
      x.invoice!==e.invoice||x.reference!==e.reference||!(x.amount>0)))continue;
    if(new Set(list.map(x=>x.id)).size!==list.length)continue;
    const unit=10**digits(e.currency),sum=list.reduce((a,x)=>a+Math.round(x.amount*unit),0);
    if(Number.isSafeInteger(sum))payments.set(e,{amount:sum/unit,records:list});
  }
  return payments;
}
