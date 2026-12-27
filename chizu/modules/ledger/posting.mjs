// 消費原幣與帳戶入帳幣別分開保存。帳戶換成主幣時才使用今日估值。
// 匯出的共同帳本不帶個人帳戶的入帳金額。轉帳另有兩端的實際金額。
import {currencyIndex,rounded} from './currencies.mjs';

export function crossAccount(e,a,paid=e.amount){
  return !!(a&&a.id===e.account&&a.currency!==e.currency&&currencyIndex.has(e.currency)&&
    currencyIndex.has(a.currency)&&(e.type==='in'||e.type==='out')&&paid>0&&Number.isFinite(paid));
}
export function validPosting(e,p=e.posting){
  return !!(e.account&&p&&p.from===e.currency&&p.from!==p.currency&&currencyIndex.has(p.from)&&
    currencyIndex.has(p.currency)&&Number.isFinite(p.paid)&&p.paid>0&&p.paid<=1e12&&
    (e.split||p.paid===e.amount)&&Number.isFinite(p.amount)&&
    p.amount>=0&&(!p.exact||p.amount>0)&&p.amount<=1e12&&rounded(p.amount,p.currency)===p.amount&&
    (p.exact==null||typeof p.exact==='boolean')&&(e.type==='in'||e.type==='out'));
}
export function captured(e,a,paid=e.amount){
  if(!validPosting(e)||e.account!==a?.id||a.currency!==e.posting.currency||paid!==e.posting.paid)return null;
  return e.posting.amount;
}
export function freezePosting(e,a,paid,prev,convert){
  if(!crossAccount(e,a,paid))return null;
  if(prev?.type===e.type&&prev.currency===e.currency&&captured(prev,a,paid)!=null&&
    (prev.posting.exact&&e.rateTo!==a.currency||prev.rate===e.rate&&prev.rateTo===e.rateTo))return prev.posting;
  const amount=convert(e,paid,a.currency);
  if(amount==null)return null;
  const p={from:e.currency,currency:a.currency,paid,amount:rounded(amount,a.currency)};
  if(!validPosting(e,p))throw Error('請核對帳戶入帳金額。');
  return p;
}


// 銀行可能只提供卡片幣別的實扣。對帳與匯入預覽必須使用相同的候選條件。
const indexKey=(e,currency=e.currency,amount=e.amount)=>JSON.stringify([e.bookId||'',e.type,!!e.refundOf,e.account,e.date,currency,amount]);
const party=e=>String(e.shop||e.title||'').normalize('NFKC').toLowerCase().replace(/[\s,，、:：.-]/g,'').slice(0,80);
export function postingIndex(existing,limit=80){
  const map=new Map();
  for(const e of existing){
    if(e.split||!validPosting(e)||e.posting.paid!==e.amount)continue;
    const key=indexKey(e,e.posting.currency,e.posting.amount);
    if(!map.has(key))map.set(key,[]);
    const group=map.get(key);
    if(group.length<=limit)group.push(e);
  }
  return r=>{
    if(!r.account||r.type==='move')return [];
    const group=map.get(indexKey(r));
    if(!group)return [];
    if(group.length>limit)return null;
    return group.filter(e=>(!e.reference||!r.reference||e.reference===r.reference)&&
      (!e.invoice||!r.invoice||e.invoice===r.invoice)&&(
        party(r)&&party(e)===party(r)||r.reference&&r.reference===e.reference||r.invoice&&r.invoice===e.invoice));
  };
}
