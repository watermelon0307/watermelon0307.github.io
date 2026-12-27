// 分攤要先在原幣分配尾數，再換算到主要幣別。收支確認、預估與報表共用。
import {fold} from '../../text/hans.mjs';
import {divide} from './apportion.mjs';
import {digits} from './currencies.mjs';

export const familySplit=s=>({mode:'even',parts:Object.fromEntries(['me',...s.share].map(k=>[k,1]))});
export function shareCost(s,amount,currency){
  if(!s.share?.length||s.type&&s.type!=='out')return amount;
  return divide(amount,currency,familySplit(s).parts).get('me')||0;
}
export const oneTime=s=>!!s.start&&s.start===s.end;
export const trying=(s,date)=>!!s.trial&&s.start>date&&!s.ended;
export const perYear=({unit,n=1},amount)=>amount*({day:365,week:52,month:12,year:1}[unit]/n);

// 無法換算的項目要另列。全部尚缺匯率時回傳 null，避免顯示為零元。
export function pricedSum(list,valueOf){
  let total=0,missing=0;
  for(const item of list){
    const amount=valueOf(item);
    if(Number.isFinite(amount))total+=amount;
    else missing++;
  }
  return {total:missing&&missing===list.length?null:total,missing};
}
export function recurringCost(rows,annualCost,today){
  const ongoing=rows.filter(s=>!oneTime(s));
  const paid=ongoing.filter(s=>!trying(s,today));
  const {total:year,missing}=pricedSum(paid,annualCost);
  return {year,month:year===null?null:year/12,missing,trials:ongoing.length-paid.length};
}
export function monthlyTarget(left,months,currency){
  const scale=10**digits(currency);
  return Math.ceil(Math.round(left*scale)/Math.max(1,months))/scale;
}

// 管理網址只用於使用者主動開啟服務網頁。匯入或還原的舊資料也要檢查一次。
export function manageURL(value){
  const input=String(value||'').trim();
  if(!input||/[\s\\\u0000-\u001f\u007f]/.test(input))return '';
  try{
    const u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(input)?input:'https://'+input);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password||!u.hostname)return '';
    return u.href;
  }catch{return '';}
}


// 只提示同日、同方向、同帳戶及同幣別金額，且用途或商家也相符的交易。
// 帳本、退款、手續費、代墊與不同日期的消費不併入。沒有足夠證據時交給本人核對。
const normalized=s=>fold(String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/g,''));
export function occurrenceIndex(entries,base){
  const key=(e,date,amount)=>JSON.stringify([date,e.type,e.account||null,e.currency||base,amount]);
  const groups=new Map();
  for(const e of entries){
    if(!e||e.deletedAt||e.archived||e.processed||e.bookId||e.fixId||e.adjust||e.refundOf||
      e.feeFor||e.incomeFeeFor||e.bankFeeFor||e.orderId||e.claim||e.split||e.secret||e.locked||e.type==='move')continue;
    const k=key(e,e.date,e.amount);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(e);
  }
  return (s,amount)=>{
    if(s.bookId||s.type==='move'||s.share?.length||!s.next)return [];
    const name=normalized(s.title);
    if(!name)return [];
    return (groups.get(key(s,s.next,amount))||[]).filter(e=>[e.title,e.shop].some(n=>normalized(n)===name));
  };
}

// 只在兩邊都唯一相符時提供合併。其餘候選保留在 Map 中，不能批次放行。
export function draftPlans(entries,plans,base,amountOf){
  const pairs=new Map();
  if(!plans.length||!entries.length)return pairs;
  const match=occurrenceIndex(entries,base);
  for(const plan of plans){
    const candidates=match(plan,amountOf(plan));
    for(const {id} of candidates)pairs.set(id,candidates.length===1&&!pairs.has(id)?plan:null);
  }
  return pairs;
}
