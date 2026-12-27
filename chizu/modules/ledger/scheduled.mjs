// 生活費和收入沿用既有固定收支。一期可對應已記過的交易，不從排程推斷已付款。
import {today,addDays} from '../../core/time.mjs';
import {store} from '../../core/store.mjs';
import {moneyValue} from './calc.mjs';
import {validAmount,validDate} from './checks.mjs';
import {currencyIndex} from './currencies.mjs';
import {checkedLabel,scrubBankText} from './bank-model.mjs';
import {shut} from './lock.mjs';
import {post} from './review-data.mjs';
import * as L from './data.mjs';

export const templates={
  out:[['房租','home'],['水費','home'],['電費','home'],['燃氣費','home'],['網路費','phone'],['電話費','phone'],
    ['學費','study'],['保險','other'],['物業費','home'],['雲端服務','digital'],['會員續費','digital'],['自訂費用','other']],
  in:[['薪資','pay'],['津貼','pay'],['獎金','bonus'],['兼職','side'],['創作者收入','side'],['專案收入','side'],
    ['平台收入','side'],['零用錢','pocket'],['自訂收入','gain']]
};
export const frequencies=[
  {v:'once',label:'一次'},{v:'day',label:'每天'},{v:'week',label:'每週'},{v:'month',label:'每月'},{v:'two',label:'每兩個月'},
  {v:'quarter',label:'每季'},{v:'half',label:'每半年'},{v:'year',label:'每年'}
];
const cadence=k=>({unit:k==='day'||k==='week'||k==='year'?k:'month',n:({two:2,quarter:3,half:6})[k]||1});
export const frequencyOf=s=>s?.start&&s.start===s.end?'once':frequencies.find(x=>{
  const c=cadence(x.v);
  return x.v!=='once'&&c.unit===s?.every?.unit&&c.n===(s?.every?.n||1);
})?.v;
export const cycleText=L.cycleText;
export const expected=(s,d)=>L.expectedAmount(s,d);
export const accountList=()=>shut()?[]:L.accounts().filter(a=>!['due','physical'].includes(a.type)&&!L.isPoint(a.currency));
const check=(ok,msg)=>{
  if(shut())throw Error('請先解鎖錢包。');
  if(!ok)throw Error(msg);
};
function requireAccount(id,currency){
  if(!id)return null;
  const a=accountList().find(x=>x.id===id);
  check(a,'帳戶已停用，請重新選擇。');
  check(a.currency===currency||L.rateFor(a.currency)&&L.rateFor(currency),'跨幣別收支須先設定換算匯率。');
  return a.id;
}
export function savePlan(v,old){
  const {type,start,currency,frequency}=v;
  check(templates[type]?.some(([name])=>name===v.service),'請選擇費用或收入來源。');
  check(!old||(old.kind==='sub'&&old.type===type&&L.asOf(old)==='fixed'&&L.editable(old)&&store.peek(old.id)===old),'這項安排已變更，請重新開啟。');
  check(validDate(start)&&frequencies.some(c=>c.v===frequency),'請選擇有效的日期與週期。');
  check(currencyIndex.has(currency),'請選擇帳本支援的幣別。');
  check(!old?.last||start>old.last,'下次日期必須晚於已處理的那一期。');
  const title=checkedLabel(v.title).slice(0,60);
  check(title,'請填寫名稱。');
  const amount=validAmount(moneyValue(v.amount,currency),currency,L.round),remind=Number(v.remind);
  check(Number.isInteger(remind)&&remind>=-1&&remind<=31,'可在到期前 0 至 31 天提醒。');
  const account=requireAccount(v.account,currency),every=cadence(frequency);
  const end=frequency==='once'?start:v.end||null;
  check(!end||validDate(end)&&end>=start,'結束日不能早於第一次日期。');
  const category=L.cats(type).find(c=>c.id===v.category)?.id||L.guessCat(title,type)||L.cats(type).at(-1)?.id;
  const note=scrubBankText(v.note||'').slice(0,400);
  const unchanged=old&&old.next===start&&frequency===frequencyOf(old)&&frequency!=='once';
  return store.tx(old?'更新收支安排':'加入收支安排',()=>{
    const o=L.saveSub(old?.id,{title,note,type,as:'fixed',service:v.service,category,amount,currency,account,remind,auto:false,
      start:unchanged?old.start:start,end,every,paused:!!old?.paused,remindAt:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.remindAt)?v.remindAt:null});
    // 刻意指定過去的日期，保留那一期，讓使用者補登或跳過。
    if(o.next!==start)store.update(o.id,{next:start});
    return store.peek(o.id);
  });
}

const unlinked=e=>!e.fixId&&!e.bookId&&!e.refundOf&&!e.split&&!e.adjust&&!e.feeFor&&!e.incomeFeeFor&&!e.bankFeeFor&&!e.claim&&!e.orderId;
export function candidates(s){
  if(!L.live(s)||s.share?.length||s.type==='move')return [];
  return L.pick({from:addDays(s.next,-31),to:addDays(s.next,31),type:s.type}).filter(e=>L.editable(e)&&
    e.date<=today()&&e.currency===s.currency&&unlinked(e)&&(!s.account||s.account===e.account)&&
    (e.amount===expected(s)||e.title===s.title));
}
// 只有單一相符的草稿可以在來源版本、使用權與重複檢查都通過後綁定。兩次寫入共用復原。
export function pairScheduledDraft(s,d,account){
  check(!L.veiled()&&s?.kind==='sub'&&s===store.peek(s.id)&&L.live(s)&&s.next<=today()&&L.editable(s)&&!s.archived,
    '這期已處理或變更，請重新確認。');
  check(d?.kind==='moneydraft'&&d===store.peek(d.id)&&L.editable(d)&&(!s.account||account===store.peek(s.account)),'內容已變更，請重新檢查。');
  const matches=L.possibleCharges(),found=matches(s);
  check(!L.waitingPlans().some(x=>x.id!==s.id&&matches(x).includes(d)),'可能有其他相同交易，請重新核對。');
  check(found.length===1&&found[0]===d,'可能有其他相同交易，請重新核對。');
  requireAccount(d.account,d.currency);
  return store.tx('核對到期收支與草稿',()=>{
    const [e]=post([d.id],{expected:new Set([d]),plan:s});
    return settlePlan(s,{record:e});
  });
}
export function settlePlan(s,{date,amount,account,note,skip,record,fee,keepAccount=false}={}){
  check(s?.kind==='sub'&&s===store.peek(s.id)&&L.live(s)&&L.editable(s)&&!s.archived,'這期已處理或變更，請重新確認。');
  if(skip)return L.settle(s.id,{skip:true,expected:s});
  if(record){
    check(candidates(s).includes(record),'這筆交易已變動，請重新選擇。');
    return store.tx('核對既有收支',()=>{
      L.settle(s.id,{skip:true,expected:s});
      return store.update(record.id,{fixId:s.id,plannedAmount:expected(s),plannedDate:s.next,service:s.service||null});
    });
  }
  check(validDate(date)&&date<=today(),'實際日期不可晚於今天。');
  const n=validAmount(moneyValue(amount,s.currency),s.currency,L.round),cost=moneyValue(fee,s.currency)??0;
  check(Number.isFinite(cost)&&cost>=0&&cost<=n&&(!cost||s.type==='in'),'手續費必須在 0 與實際收入之間。');
  const actual=requireAccount(account,s.currency);
  return store.tx('登記實際'+(s.type==='out'?'繳費':'收入'),()=>{
    const e=L.settle(s.id,{date,amount:n,account:actual,note:scrubBankText(note||'').slice(0,400),expected:s});
    check(e,'這期已經記過，請先檢查交易紀錄。');
    if(keepAccount&&actual!==s.account&&store.peek(s.id)?.next)store.update(s.id,{account:actual});
    if(cost>0)L.save({type:'out',amount:cost,currency:e.currency,account:actual,category:'fee',date,title:e.title+' · 手續費',incomeFeeFor:e.id});
    return e;
  });
}
export function togglePlan(s){
  check(s?.kind==='sub'&&store.peek(s.id)===s&&L.editable(s),'收支已變更。');
  store.update(s.id,{paused:!s.paused},{label:s.paused?'恢復收支安排':'暫停收支安排'});
}
