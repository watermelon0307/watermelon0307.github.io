// 比對只給建議。每筆對照到原交易，不讓日期或金額相同的兩份消費互相覆蓋。
import {paperPayments,samePaper} from './paper-bill.mjs';
import {rounded} from './currencies.mjs';
import {postingIndex} from './posting.mjs';
import {matchRefunds} from './link-refunds.mjs';
import {addDays} from '../../core/time.mjs';
const key=(...k)=>JSON.stringify(k);
const text=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s,，、:：.-]/g,'').slice(0,80);
const payee=e=>text(e.shop||e.title);
const currencyKey=e=>key(e.bookId||'',e.currency);
const reference=e=>e.reference&&key(currencyKey(e),e.reference,e.type,!!e.refundOf);
const invoice=e=>e.invoice&&key(currencyKey(e),e.invoice,e.type,!!e.refundOf);
const cashKey=(e,d=e.date)=>key(currencyKey(e),d,e.amount);
const vendorKey=e=>payee(e)&&key(currencyKey(e),e.date,payee(e),e.account||'');
const moveKey=(e,d=e.date)=>key(currencyKey(e),d,e.amount,e.account);
const transfer=e=>e.transferHint||/轉入|轉出|转入|转出|轉帳|转账|轉賬|繳卡費|還款|还款|transfer|payment received|ATM/i.test(e.title+' '+(e.note||''));
const limit=80;
const crowded=group=>group?.length>limit;
const add=(map,k,r)=>{
  if(!k)return;
  if(!map.has(k))map.set(k,[]);
  // 多留一筆當作超量標記。不可拿截斷的候選做唯一配對或認定沒有重複。
  const group=map.get(k);
  if(!crowded(group))group.push(r);
};
const sameParty=(x,y)=>payee(x)&&payee(x)===payee(y)||!payee(x)&&!payee(y);
const compatible=(x,y)=>(!x.reference||!y.reference||x.reference===y.reference)&&(!x.invoice||!y.invoice||x.invoice===y.invoice);
// 同一筆轉帳，收款行與付款行的銀行流水編號、入帳日可以不同。
export function moveSide(e,incoming){
  if(!incoming)return {...e,direction:'out'};
  return {...e,direction:'in',account:e.to,date:e.targetDate||e.date,
    amount:e.targetAmount||e.amount,currency:e.targetCur||e.currency,
    reference:e.targetReference||null,invoice:e.targetInvoice||null};
}
// 只用相同的轉出金額不足以判定是同一筆換匯。兩邊都有的單號必須各自相符。
export function sameTransfer(a,b){
  return a.account===b.account&&a.to===b.to&&a.currency===b.currency&&a.amount===b.amount&&compatible(a,b)&&
    (a.targetCur||a.currency)===(b.targetCur||b.currency)&&(a.targetAmount||a.amount)===(b.targetAmount||b.amount)&&
    (!a.targetDate||!b.targetDate||a.targetDate===b.targetDate)&&
    (!a.targetReference||!b.targetReference||a.targetReference===b.targetReference)&&
    (!a.targetInvoice||!b.targetInvoice||a.targetInvoice===b.targetInvoice);
}
function transferNos(e){
  const keys=[];
  for(const side of [moveSide(e,false),moveSide(e,true)]){
    for(const k of ['reference','invoice'])if(side[k])keys.push(key(currencyKey(side),side.account,side.direction,k,side[k]));
  }
  return keys;
}
const compatibleType=(e,t)=>e.type===t.type&&!!e.refundOf===!!t.refundOf;
const within=(map,f,e)=>{
  const groups=[e.date,addDays(e.date,-1),addDays(e.date,1)].map(d=>map.get(f(e,d))||[]);
  return groups.some(crowded)?null:groups.flat();
};
const needsReview=()=>({state:'check',reason:'相同條件的交易太多，請核對帳戶與交易編號'});
export function compareDrafts(rows,existing){
  const refs=new Map(),invoices=new Map(),cash=new Map(),vendors=new Map(),moved=new Map(),incoming=new Map();
  const known=new Map(),checks=new Map(),fees=new Map(),combined=new Map(),moveNos=new Map(),postings=postingIndex(existing,limit);
  for(const fee of existing){
    const id=fee.bankFeeFor||fee.incomeFeeFor||fee.feeFor;
    if(id&&fee.type==='out')fees.set(id,fee);
  }
  const payments=paperPayments(existing),byTotal=new Map();
  for(const [e,{amount}] of payments)add(byTotal,cashKey({...e,amount}),e);
  const {over,linked}=matchRefunds(rows,existing);
  for(const e of existing){
    // 銀行常只列一行。記過本金、獨立手續費後再匯入同一帳單，要對上兩者合計。
    const fee=fees.get(e.id);
    if(fee&&fee.currency===e.currency&&fee.account===e.account&&fee.date===e.date&&
        (fee.bookId||null)===(e.bookId||null)){
      const n=rounded(e.amount+(e.type==='in'?-1:1)*fee.amount,e.currency);
      add(combined,cashKey({...e,amount:n}),e);
    }
    if(e.type==='move'){
      if(e.adjust||e.settle)continue;
      for(const side of [moveSide(e,false),moveSide(e,true)])add(moved,moveKey(side),side);
      for(const k of transferNos(e))add(moveNos,k,e);
      continue;
    }
    add(refs,reference(e),e);add(invoices,invoice(e),e);
    add(cash,cashKey(e),e);add(vendors,vendorKey(e),e);
  }
  // 只查另一方向，且至少有一端有轉帳線索。一般同價消費不會占滿轉帳候選。
  const hinted=new Map(),pairs=new Map(),ambiguous=new Set();
  for(const r of rows){
    if(!r.account||r.refundOf||r.type==='move')continue;
    const k=key(cashKey(r),r.type);
    add(incoming,k,r);
    if(transfer(r))add(hinted,k,r);
  }
  for(const r of rows){
    if(!r.account||r.refundOf||r.type==='move')continue;
    const opposite=(x,d)=>key(cashKey(x,d),x.type==='in'?'out':'in');
    const pool=within(transfer(r)?incoming:hinted,opposite,r);
    if(!pool){ambiguous.add(r);continue;}
    const options=pool.filter(x=>x.account!==r.account);
    if(options.length===1)pairs.set(r,options[0]);
  }
  for(const r of rows){
    const full=reference(r)||invoice(r)||key(cashKey(r),r.type,r.account,payee(r),!!r.refundOf,r.to);
    const first=known.get(full),prior=samePaper(r,first)?null:first;
    if(!first)known.set(full,r);
    // 同一編號也可能出現多筆，先排除衝突，再讓本人核對。不能默認取第一筆。
    if(over.has(r)){checks.set(r.id,{state:'excess',reason:'退款合計超過原支出'});continue;}
    const ref=refs.get(reference(r)),bill=invoices.get(invoice(r)),withFee=r.refundOf?null:combined.get(cashKey(r));
    const totals=r.type==='out'&&r.account&&!r.refundOf&&!r.transferHint?byTotal.get(cashKey(r)):null;
    if([ref,bill,withFee,totals].some(crowded)){checks.set(r.id,needsReview());continue;}
    const numbered=[...new Set([...(ref||[]),...(bill||[])])].filter(e=>!samePaper(r,e));
    const papers=(totals||[]).filter(e=>!samePaper(e,r)&&e.account===r.account&&compatible(r,e)&&
      (numbered.length?numbered.includes(e):e.shop&&sameParty(e,r)));
    const combinedRows=(withFee||[]).filter(e=>
      !samePaper(e,r)&&e.account===r.account&&(!numbered.length||numbered.includes(e))&&compatible(e,r)&&
      (e.type==='move'?r.type==='out'&&transfer(r):e.type===r.type&&(sameParty(e,r)||numbered.includes(e))));
    const exactRows=numbered.filter(e=>compatible(e,r)&&e.amount===r.amount&&(!r.account||r.account===e.account));
    const exact=exactRows[0],composite=combinedRows[0];
    const money=within(cash,cashKey,r),neighbours=!r.account||r.refundOf?[]:within(moved,moveKey,r);
    const shop=vendors.get(vendorKey(r));
    if(!numbered.length&&(!money||!neighbours||crowded(shop)||ambiguous.has(r))){
      checks.set(r.id,needsReview());continue;
    }
    const candidates=(money||[]).filter(e=>!samePaper(e,r)&&compatibleType(e,r)&&compatible(e,r)&&
      (!r.account||!e.account||r.account===e.account));
    const same=candidates.filter(e=>e.date===r.date&&sameParty(e,r)&&e.account===r.account);
    const converted=postings(r);
    if(!converted){checks.set(r.id,needsReview());continue;}
    const maybe=candidates.find(e=>sameParty(e,r)||e.date===r.date&&e.account===r.account);
    const near=(neighbours||[]).filter(e=>
      r.type==='move'?e.direction==='out'&&r.to===e.to:e.direction===r.type);
    const moves=near.filter(e=>r.type==='move'?sameTransfer(e,r):compatible(e,r));
    const booked=moves[0];
    const conflict=r.type==='move'&&!booked&&(transferNos(r).flatMap(k=>moveNos.get(k)||[])[0]||near[0]);
    const price=(shop||[]).filter(e=>!samePaper(e,r)&&compatibleType(e,r)&&compatible(e,r)&&e.amount!==r.amount);
    const gap=price.length===1?rounded(r.amount-price[0].amount,r.currency):null;
    const pair=pairs.get(r);
    let result;
    if(conflict)result={state:'mismatch',match:{...conflict,direction:null},reason:'轉帳兩端的金額、帳戶、日期或單號不同，請核對'};
    else if(papers.length)result={state:'repeat',match:papers[0],reason:'與拆開記帳的收據總額相同'};
    else if(composite)result={state:'repeat',match:composite,reason:'與既有交易含手續費的實際金額相同'};
    else if(numbered.length&&!exact)
      result={state:'mismatch',match:numbered[0],reason:'相同編號，金額、帳戶或其他識別資訊不同'};
    else if(exact||same.length||prior)result={state:'repeat',match:exact||same[0]||prior,reason:exact?'相同的交易或發票編號':prior?'與其他待確認項目重複':'已有相同交易'};
    else if(converted.length)result={state:'repeat',match:converted[0],reason:'已有相符的外幣入帳紀錄'};
    else if(booked)result={state:'matched',match:booked,reason:'已有相同金額的轉帳，請核對'};
    else if(pair&&pairs.get(pair)===r)result={state:'pair',pair,reason:'另一個帳戶有對應的進出'};
    else if(r.transferHint&&r.type!=='move')result={state:'transfer',reason:'可能是轉帳，請補選帳戶'};
    else if(maybe)result={state:'check',match:maybe,reason:'附近日期有同額交易'};
    else if(gap&&fees.has(price[0].id))result={state:'check',match:price[0],reason:'原交易已有手續費，實際金額仍有差異'};
    else if(gap&&r.type==='out'&&!price[0].feeFor&&!price[0].incomeFeeFor&&!price[0].bankFeeFor&&gap>0&&gap<=Math.max(1,r.amount*.12))
      result={state:'gap',match:price[0],gap,reason:'同日同商家有金額差異，可能含手續費'};
    else if(linked.has(r))result={state:'refund',match:linked.get(r),reason:'已配對原支出'};
    else if(r.refundOf)result={state:'unlinked',reason:'退款尚未配對，請核對原消費'};
    else if(r.type!=='move'&&!r.category)result={state:'uncategorized',reason:'尚未分類'};
    // 依自行輸入單價計算的模型用量要逐筆核對，不能跟著整批直接入帳。
    else if(r.projectId&&r.cost?.model&&r.tags?.includes('費率試算'))result={state:'check',reason:'試算費用，請核對實際帳單'};
    else result={state:'ready',reason:'可確認入帳'};
    if(result.state==='repeat'||result.state==='matched'){
      const options=numbered.length?[...papers,...exactRows,...combinedRows]:[...papers,...combinedRows,...same,...converted,...moves];
      if(papers.length)result.papers=new Map(papers.map(e=>[e,payments.get(e)]));
      if(options.length>1){
        result.options=options;
        result.reason='找到 '+options.length+' 筆可能相符的交易，請逐筆核對';
        delete result.match;
      }
    }
    checks.set(r.id,result);
  }
  // 若其中一邊已對到舊帳，另一邊不能再提供「合併轉帳」。
  for(const [id,check] of checks){
    if(check.state==='pair'&&checks.get(check.pair.id)?.pair?.id!==id)
      checks.set(id,{state:'check',reason:'另一端尚有核對結果，請先確認對應帳單'});
  }
  return checks;
}
