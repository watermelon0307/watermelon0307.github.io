// 唯一的原交易編號、同帳本同幣別及可退餘額都符合才建立關聯。單靠相同店名不能認定。
import { rounded } from './currencies.mjs';
export function matchRefunds(rows,existing=[]){
  const originals=new Map(), chosen=new Map(), paid=new Map(), linked=new Map(), over=new Set();
  const group=(e,ref)=>JSON.stringify([e.bookId||'',e.currency,ref]);
  for(const e of existing){
    if(e.refundOf&&e.refundOf!=='external')paid.set(e.refundOf,rounded((paid.get(e.refundOf)||0)+e.amount,e.currency));
    if(e.id&&e.type==='out'&&!e.split&&!e.adjust&&!e.secret&&!e.locked)chosen.set(e.id,e);
  }
  for(const e of [...existing,...rows]){
    if(e.type!=='out'||!e.reference||e.split||e.adjust||e.secret||e.locked)continue;
    const k=group(e,e.reference);
    originals.set(k,originals.has(k)?null:e);
  }
  for(const e of rows){
    if(!e.refundOf||e.refundOf==='external'&&!e.originalRef)continue;
    // 手動選定的原支出也占用可退餘額，和自動配對一起逐筆扣除。
    const old=e.refundOf==='external'?originals.get(group(e,e.originalRef)):chosen.get(e.refundOf);
    if(!old||old.date>e.date||old.currency!==e.currency||(old.bookId||null)!==(e.bookId||null))continue;
    const id=old.id||old,total=rounded((paid.get(id)||0)+e.amount,e.currency);
    if(total>old.amount){over.add(e);continue;}
    linked.set(e,old);
    paid.set(id,total);
  }
  return {linked,over};
}
// 不同批次的收支、手續費與退款可能前後建立。從有外部關聯的項目向上保留原交易。
// 同批轉帳和手續費要一起撤回或一起保留。逐層走訪，避免先後順序影響結果。
export function batchProtection(rows,{items=[],days=[],orders=[],drafts=[],canEdit=()=>true}={}){
  const reasons=new Map(),links=new Map(),queue=[];
  const keep=(id,reason)=>{
    if(id&&!reasons.has(id)){reasons.set(id,reason);queue.push(id);}
  };
  const connect=(from,to,reason)=>{
    if(!links.has(from))links.set(from,[]);
    links.get(from).push({id:to,reason});
  };
  const all=[...rows,...drafts],index=new Map(all.map(e=>[e.id,e]));
  for(const item of items)keep(item.expenseId,'已連結物品');
  for(const order of orders)keep(order.expenseId,'已連結訂單');
  for(const day of days)for(const story of day.stories||[])keep(story.id,'已寫入消費手帳');
  for(const e of all){
    if(!e.batchId&&!e.refundOf&&!e.feeFor&&!e.incomeFeeFor&&!e.bankFeeFor)continue;
    if(e.batchId){
      if(!canEdit(e))keep(e.id,'帳本無法修改');
      else if(e.claim)keep(e.id,'已連結報銷');
      else if(e.version!==1)keep(e.id,'匯入後已修改');
    }
    for(const [key,label] of [['refundOf','已連結退款'],['feeFor','已連結手續費'],
      ['incomeFeeFor','已連結手續費'],['bankFeeFor','已連結手續費']]){
      const owner=e[key]&&index.get(e[key]);
      if(!owner?.batchId)continue;
      if(e.batchId!==owner.batchId)keep(owner.id,label);
      else{
        connect(e.id,owner.id,label);
        if(key!=='refundOf')connect(owner.id,e.id,'保留原交易的手續費');
      }
    }
  }
  for(let i=0;i<queue.length;i++){
    for(const x of links.get(queue[i])||[])keep(x.id,x.reason);
  }
  return o=>reasons.get(o.id)||(o.version!==1?'匯入後已修改':'');
}
export function undoable(rows,items=[],days=[]){
  const reason=batchProtection(rows,{items,days});
  return o=>!reason(o);
}
