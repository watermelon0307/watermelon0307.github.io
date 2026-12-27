import {draftPlans} from './recurring.mjs';
import { moneyValue } from './calc.mjs';
import {store} from '../../core/store.mjs';
import {paperFields} from './paper-bill.mjs';
import {newId} from '../../core/id.mjs';
import {today} from '../../core/time.mjs';
import {shut} from './lock.mjs';
import {captured} from './posting.mjs';
import {validDate,validAmount} from './checks.mjs';
import {currencyIndex} from './currencies.mjs';
import {usageData} from './profit.mjs';
import {scrubBankText} from './bank-model.mjs';
import {compareDrafts,moveSide,sameTransfer} from './review-model.mjs';
import {matchRefunds} from './link-refunds.mjs';
import * as L from './data.mjs';

export const origins={manual:'手動記帳',bank:'銀行帳單',file:'匯入帳單',photo:'照片辨識',shot:'付款截圖',chat:'指定對話',mail:'電子收據',
  notice:'付款通知',invoice:'電子發票',voice:'語音輸入',text:'文字記帳',shortcut:'手機捷徑',fixed:'固定收支',order:'購物訂單'};
const check=(ok,msg)=>{if(!ok||shut())throw Error(shut()?'請先解鎖錢包。':msg);};
const safe=(s,size=80)=>scrubBankText(String(s||'').trim()).slice(0,size);
const reference=s=>{
  const value=safe(s,100);
  // 單純長數字可能是卡號。不要以統一的遮罩字串去配對退款。
  return value.includes('••••')?null:value;
};
const bankAccount=id=>id&&L.accounts().find(a=>a.id===id&&!L.isPoint(a.currency));
const draft=id=>{
  const d=store.peek(id);
  check(d?.kind==='moneydraft'&&!d.archived&&L.editable(d),'待確認項目已處理，或已無編輯權限。');
  return d;
};
export function entryData(r){
  const currency=r.currency||L.base(),type=r.type||'out';
  check(['out','in','move'].includes(type)&&currencyIndex.has(currency),'請核對交易類型與幣別。');
  const date=r.date||today();
  check(validDate(date),'請檢查交易日期。');
  check(!r.bookId||L.editable(r)&&store.get(r.bookId)?.solo,'請確認帳本可編輯。');
  const amount=validAmount(Number(r.amount),currency,L.round);
  const data={title:safe(r.title),note:safe(r.note,500),shop:safe(r.shop,60),date,amount,currency,type,category:type==='move'?null:safe(r.category)||null,
    account:r.account||null,to:type==='move'?r.to||null:null,bookId:r.bookId||null,
    tags:Array.isArray(r.tags)?r.tags.map(s=>safe(s,50)).filter(Boolean).slice(0,100):[]};
  if(type==='move'&&r.to){
    const destination=bankAccount(r.to),code=destination?.currency;
    check(destination&&r.account&&r.to!==r.account&&bankAccount(r.account)?.currency===currency,
      '請核對轉出、轉入帳戶與幣別。');
    if(code!==currency){
      const n=Number(r.targetAmount);
      check((!r.targetCur||r.targetCur===code)&&validAmount(n,code,L.round)===n,'請核對實際到帳的外幣金額。');
      Object.assign(data,{targetCur:code,targetAmount:n});
    }else check(!r.targetAmount||Number(r.targetAmount)===amount,'同幣別轉帳的兩端金額應相同。');
    if(r.moveFee!=null&&r.moveFee!==''){
      const fee=Number(r.moveFee);
      check(Number.isFinite(fee)&&fee>=0&&fee<=1e12&&L.round(fee,currency)===fee,'請核對手續費。');
      if(fee)data.moveFee=fee;
    }
    if(r.targetDate){
      check(validDate(r.targetDate),'請核對轉入日期。');
      data.targetDate=r.targetDate;
    }
    for(const k of ['targetReference','targetInvoice'])if(reference(r[k]))data[k]=reference(r[k]);
  }
  if(r.bookId&&store.get(r.bookId)?.financeProject){
    check(!data.account&&!data.to&&data.type!=='move','專案帳本無法使用個人帳戶。');
    data.projectId=store.get(r.bookId).financeProject;
  }
  if(r.type!=='move'&&Array.isArray(r.categoryPath))data.categoryPath=r.categoryPath.slice(0,2).map(v=>safe(v)).filter(Boolean);
  if(r.type==='out'&&typeof r.need==='boolean')data.need=r.need;
  if(r.reviewFlag)data.reviewFlag=true;
  if(r.supplement&&r.type==='out'&&L.accOf(r.account)?.type==='card')data.supplement=safe(r.supplement,24);
  if(r.vat)data.vat=safe(r.vat,30);
  if(r.time&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time))data.time=r.time;
  if(r.rate>0&&Number.isFinite(+r.rate))Object.assign(data,{rate:+r.rate,rateTo:r.rateTo||L.base()});
  for(const k of ['reference','originalRef','invoice'])if(reference(r[k]))data[k]=reference(r[k]);
  if(r.receipt&&/^blob_[0-9A-Z]{26}$/.test(r.receipt))data.receipt=r.receipt;
  Object.assign(data,paperFields(r));
  if(Array.isArray(r.items))data.items=r.items.slice(0,200).map(i=>({name:safe(i?.name),n:Number(i?.n??i?.qty)||1,amount:Number(i?.amount)||0}));
  if(type==='in'&&r.refundOf)data.refundOf=r.refundOf==='external'||!r.refundOf.startsWith?.('expense_')?'external':r.refundOf;
  if(r.transferHint&&type!=='move')data.transferHint=true;
  if(r.projectId&&!data.projectId&&store.get(r.projectId)?.kind==='project')data.projectId=r.projectId;
  if(data.projectId&&type!=='move'&&!data.refundOf&&r.cost){
    const fields=usageData(r.cost,type==='in');
    data.cost=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,typeof v==='string'?safe(v):v]));
  }
  return data;
}
export function pending(){
  if(shut())return [];
  return store.all('moneydraft',{archived:false}).filter(o=>L.readable(o)&&!o.processed).sort(L.byNew);
}
export function enqueue(rows,origin='text',sourceBatch=null){
  check(Object.hasOwn(origins,origin)&&Array.isArray(rows)&&rows.length>0&&rows.length<=2000,'每批請選取 1 至 2,000 筆待確認交易。');
  const data=rows.map(entryData),inboxId=newId('inbox');
  return store.tx('保留 '+rows.length+' 筆待確認帳單',()=>data.map(d=>store.create('moneydraft',{...d,inboxId,origin,...(sourceBatch&&{batchId:sourceBatch})})));
}
export function saveDraft(id,value){
  const d=draft(id),next={...d,...value,bookId:d.bookId};
  if(next.category!==d.category||next.type!==d.type)next.categoryPath=null;
  if(next.type!==d.type)Object.assign(next,{cost:null,need:null,supplement:null,moveFee:null});
  const data=entryData(next);
  return store.update(id,{refundOf:null,transferHint:false,rate:null,rateTo:null,targetCur:null,targetAmount:null,
    categoryPath:null,cost:null,moveFee:null,supplement:null,need:null,paperKey:null,paperCount:null,
    targetReference:null,targetInvoice:null,targetDate:null,...data},{label:'編輯待確認帳單'});
}
export function ignore(ids){
  const rows=ids.map(draft);store.remove(rows.map(d=>d.id),{label:'忽略 '+ids.length+' 筆待確認帳單'});
}
export const review=rows=>compareDrafts(rows,store.all('expense',{archived:false}).filter(L.readable));
export function validate(r){
  check(r.date<=today(),'未來的交易請先保留，入帳日到達後再確認。');
  check(!r.targetDate||r.targetDate<=today(),'請等轉入帳戶收到款項再確認。');
  checkAccounts(r);
}
export function checkAccounts(r){
  for(const k of ['account','to'])if(r[k])check(bankAccount(r[k]),'帳戶已停用，請換一個可用帳戶。');
  check(!r.transferHint||r.type==='move','請指定轉入和轉出帳戶，或改回一般收支。');
  if(r.type==='move'){
    check(r.account&&r.to&&r.account!==r.to,'轉帳需選擇兩個不同的帳戶。');
    const cur=bankAccount(r.to).currency;
    check(bankAccount(r.account).currency===r.currency&&(cur===r.currency||r.targetCur===cur&&r.targetAmount>0),
      '請核對實際到帳的金額、幣別和日期。');
  }
}
function finish(rows){
  for(const d of rows)store.update(d.id,{processed:true});
  store.remove(rows.map(d=>d.id));
}
export function post(ids,{allowReview=false,expected,plan}={}){
  check(ids.length&&new Set(ids).size===ids.length,'請選擇要確認的帳單。');
  const rows=ids.map(draft),data=rows.map(entryData),existing=store.all('expense',{archived:false}).filter(L.readable);
  const all=pending(),checks=compareDrafts(all,existing);
  // 確認視窗開著時仍可能新增安排。單筆及批次都以送出時的草稿與到期日再檢查。
  const pairs=!allowReview&&draftPlans(all,L.waitingPlans(),L.base(),L.expectedAmount);
  rows.forEach((r,i)=>{
    validate(data[i]);
    if(expected)check(expected.has(r),'內容已變更，請重新檢查。');
    if(!allowReview){
      check(plan?rows.length===1&&pairs.get(r.id)===plan:!pairs.has(r.id),'可能是同一筆到期收支');
      check(['ready','refund'].includes(checks.get(r.id)?.state),'部分項目待核對，請逐筆確認。');
    }
  });
  const {linked,over}=matchRefunds(data,existing);
  check(!over.size,'退款合計超過原消費，請先核對。');
  for(const [i,d] of data.entries()){
    const item=checks.get(rows[i].id);
    if(d.refundOf==='external'&&item?.state==='refund'&&!linked.has(d))throw Error('請連同原支出一起確認，或先將原支出入帳。');
  }
  const batchId=newId('batch'),saved=new Map();
  return store.tx('確認 '+data.length+' 筆帳單',()=>{
    const put=(e,i)=>{
      const {moveFee,...entry}=e;
      const data={...entry,batchId,origin:rows[i].origin,draftId:rows[i].id,...(rows[i].ruleKey&&{ruleKey:rows[i].ruleKey})};
      return e.type==='move'?L.moveWithFee(data,{fee:moveFee,received:e.targetAmount}):L.save(data);
    };
    data.forEach((e,i)=>{if(!linked.has(e))saved.set(e,put(e,i));});
    for(const [d,x] of linked){
      const item=saved.get(x)||x;
      saved.set(d,put({...d,refundOf:item.id,category:item.category,categoryPath:item.categoryPath,projectId:item.projectId,
        account:d.account||item.account,shop:d.shop||item.shop,
        ...(!d.rate&&item.rate&&{rate:item.rate,rateTo:item.rateTo})},data.indexOf(d)));
    }
    finish(rows);return [...saved.values()];
  });
}
// 進出兩筆都由本人指定，不能單靠匯率、相似名稱或金額相近自動合併。
// 帳戶、兩份草稿和比對結果在動筆前重新讀取，避免另一分頁已把同筆交易記好。
const matchable=new Set(['ready','transfer','pair','uncategorized']);
export function canPair(d,check,T=today()){
  if(!d||!matchable.has(check?.state)||!['bank','file'].includes(d.origin)||!['in','out'].includes(d.type)||
     d.refundOf||d.receipt||d.items?.length||d.processed||!d.account||d.date>T||!L.editable(d))return false;
  const a=L.accOf(d.account);
  return a?.kind==='account'&&L.readable(a)&&!a.closed&&!a.hide&&!a.archived&&!L.isPoint(a.currency)&&a.currency===d.currency;
}
export function legsAgree(a,b){
  if(a.id===b.id||a.type===b.type||a.account===b.account||
     (a.bookId||'')!==(b.bookId||'')||(a.projectId||'')!==(b.projectId||''))return false;
  const [out,into]=a.type==='out'?[a,b]:[b,a];
  return Math.abs(Date.parse(out.date)-Date.parse(into.date))<=3*86400000&&
    (out.currency!==into.currency||out.amount>=into.amount);
}
export function transferPreview(a,b,charge=''){
  check(legsAgree(a,b),'請核對帳戶、帳本、日期與收付方向。');
  const [out,into]=a.type==='out'?[a,b]:[b,a];
  const fx=out.currency!==into.currency;
  const fee=moneyValue(charge,out.currency)??0,principal=L.round(out.amount-fee,out.currency);
  check(Number.isFinite(fee)&&fee>=0&&
    fee===L.round(fee,out.currency)&&principal>0,'手續費必須小於轉出總額，請核對小數位數。');
  check(fx||principal===into.amount,'到帳金額與手續費相加必須等於轉出總額。');
  return {out,into,fx,fee,principal,received:into.amount};
}
export function combinePair(id,other,{expected,manual=false,fee=0}={}){
  const a=draft(id),b=draft(other);
  const checks=review(pending()),match=checks.get(id),reciprocal=checks.get(other);
  check(!L.veiled(),'請先顯示金額並核對。');
  check(!expected||[a,b,L.accOf(a.account),L.accOf(b.account)].every(row=>expected.has(row)),
    '交易或帳單已改變，請重新核對。');
  if(manual){
    check(expected&&canPair(a,match)&&canPair(b,reciprocal),'帳單有其他核對結果，請重新確認。');
  }else{
    check(match?.state==='pair'&&match.pair===b&&reciprocal?.pair===a&&!fee,'對應帳單已變動，請重新核對。');
  }
  check(!a.receipt&&!b.receipt&&!a.items?.length&&!b.items?.length,'含收據或品項的帳單請分別核對。');
  const {out,into,principal,received,fee:actualFee}=transferPreview(a,b,fee);
  const source=bankAccount(out.account),target=bankAccount(into.account);
  check(source?.currency===out.currency&&target?.currency===into.currency&&!source.hide&&!target.hide&&
    out.date<=today()&&into.date<=today(),'請確認兩筆交易的幣別、帳戶和日期。');
  const row=entryData({...out,type:'move',amount:principal,title:'帳戶轉帳',to:into.account,
    ...(out.currency!==into.currency&&{targetCur:into.currency,targetAmount:received}),
    tags:[...new Set([...(out.tags||[]),...(into.tags||[])])]});
  return store.tx('合併兩筆銀行流水為一筆轉帳',()=>{
    const e=L.moveWithFee({...row,origin:'bank',draftId:out.id,pairedDraftId:into.id,targetDate:into.date,
      targetReference:reference(into.reference)||null,targetInvoice:reference(into.invoice)||null},{fee:actualFee,received});
    finish([a,b]);return e;
  });
}
export function postFee(id,original,gap){
  const d=draft(id),suggestion=review(pending()).get(id);
  check(suggestion?.state==='gap'&&suggestion.match===original&&suggestion.gap===gap&&L.editable(original),'原交易已變更，請重新核對。');
  validate(d);
  const ref=original.id;
  check(!store.where('expense',e=>e.bankFeeFor===ref).length,'這筆消費已有核對過的手續費。');
  return store.tx('只補記帳單手續費',()=>{
    const e=L.save({type:'out',title:'帳戶手續費',category:'fee',amount:gap,currency:d.currency,date:d.date,
      account:d.account,shop:d.shop,bankFeeFor:ref,bookId:d.bookId,origin:d.origin,draftId:id});
    finish([d]);return e;
  });
}

// 銀行匯入有時是一筆含費用的實扣，或一筆轉帳的其中一邊。核對只標記該帳戶，不再動餘額。
export function reconcilable(d,result,selected){
  if(!d?.account||!['bank','file'].includes(d.origin)||!['repeat','matched'].includes(result?.state)||
    d.date>today()||d.receipt||!bankAccount(d.account))return null;
  const id=result.options?result.options.find(o=>o.id===selected)?.id:result.match?.id;
  if(!id||selected&&selected!==id)return null;
  const e=store.get(id);
  if(e?.kind!=='expense'||!L.editable(e)||e.archived||e.adjust||e.settle||
    (e.bookId||null)!==(d.bookId||null)||e.split||e.refundOf&&!d.refundOf)return null;
  const paper=result.papers?.get(e);
  if(paper){
    if(d.type!=='out'||d.refundOf||d.account!==e.account||d.date!==e.date||d.currency!==e.currency||
       d.amount!==paper.amount||paper.records.some(x=>store.get(x.id)!==x||!L.editable(x)))return null;
    return {d,records:paper.records,account:d.account,selected};
  }
  const incoming=e.type==='move'&&e.to===d.account;
  const side=incoming?moveSide(e,true):e;
  if(side.reference&&d.reference&&side.reference!==d.reference||side.invoice&&d.invoice&&side.invoice!==d.invoice)return null;
  const foreign=e.type!=='move'&&e.currency!==d.currency;
  const posted=foreign?captured(e,bankAccount(d.account)):null;
  if(d.account!==(incoming?e.to:e.account)||d.currency!==(incoming?e.targetCur||e.currency:foreign?e.posting?.currency:e.currency))return null;
  if(foreign&&(posted==null||posted!==d.amount))return null;
  if(e.type==='move'){
    if(d.type==='move'?d.to!==e.to||incoming:d.type!==(incoming?'in':'out'))return null;
    if(d.type==='move'&&!sameTransfer(d,e))return null;
  }else if(d.type!==e.type)return null;
  const amount=incoming?e.targetAmount||e.amount:posted??e.amount;
  const records=[e];
  if(d.amount!==amount){
    if(incoming)return null;
    const fees=L.linkedFees(e.id).filter(x=>x.account===d.account&&x.currency===d.currency&&x.date===e.date);
    if(fees.length!==1||!L.editable(fees[0])||fees[0].archived||
        L.round(amount+(e.type==='in'?-1:1)*fees[0].amount,d.currency)!==d.amount)return null;
    records.push(fees[0]);
  }
  return {d,records,account:d.account,selected};
}
export function reconcile(items){
  check(items.length>0&&!L.veiled(),'請先顯示金額並核對。');
  const checks=review(pending()),tags=new Set(),updates=new Map(),drafts=[];
  for(const prev of items){
    const d=draft(prev.d.id);
    const next=reconcilable(d,checks.get(d.id),prev.selected);
    check(next&&prev.d===d&&prev.account===next.account&&prev.records.length===next.records.length&&
      next.records.every((v,i)=>v===prev.records[i]),'交易或帳單已改變，請重新核對。');
    for(const e of next.records){
      const key=e.id+'|'+next.account;
      check(!tags.has(key),'多筆流水對應到同一交易，請分開核對。');
      tags.add(key);
      updates.set(e.id,{...(updates.get(e.id)||e.checked),[next.account]:today()});
    }
    drafts.push(d);
  }
  return store.tx('核對 '+items.length+' 筆銀行流水',()=>{
    for(const [id,checked] of updates)store.update(id,{checked,reviewFlag:false});
    finish(drafts);
    return updates.size;
  });
}
