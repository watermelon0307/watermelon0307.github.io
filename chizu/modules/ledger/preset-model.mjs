// 範本僅保存下次會重用的欄位，不沿用對帳、退款、發票、原始附件、分帳比例、舊匯率和時間。
import {checkedLabel} from './bank-model.mjs';
import {currencyIndex,rounded} from './currencies.mjs';
import {validAmount} from './checks.mjs';
const text=(s,n)=>checkedLabel(s||'').slice(0,n);
const strings=(items,n)=>Array.isArray(items)?items.map(s=>text(s,n)).filter(Boolean):[];
const ref=(kind,v)=>typeof v==='string'&&v.startsWith(kind+'_')&&/^[a-zA-Z0-9_-]{4,110}$/.test(v)?v:null;

export function presetFields(src){
  const type=src.type,currency=src.currency;
  if(!['out','in','move'].includes(type)||!currencyIndex.has(currency))throw Error('請核對交易類型與幣別。');
  const title=text(src.title,60),shop=text(src.shop,40),account=ref('account',src.account),move=type==='move';
  const category=move?null:text(src.category,64)||null;
  if(!title)throw Error('請填寫交易名稱。');
  const bookId=ref('lbook',src.bookId);
  if(src.bookId&&!bookId)throw Error('找不到原帳本。');
  return {title,type,currency,shop,category,account,bookId,
    to:move?ref('account',src.to):null,
    amount:src.amount==null||src.amount===''?null:validAmount(Number(src.amount),currency,rounded),
    categoryPath:category&&src.categoryPath?strings(src.categoryPath,48).slice(0,2):null,
    tags:strings(src.tags,64),projectId:ref('project',src.projectId),
    need:typeof src.need==='boolean'?src.need:null};
}
