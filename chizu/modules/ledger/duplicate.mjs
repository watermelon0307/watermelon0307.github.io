// 快速輸入和手動表單共用比對。只回傳目前可讀的同帳本資料，不把整份交易清單交給 AI。
import {samePaper} from './paper-bill.mjs';
import {store} from '../../core/store.mjs';
import {base,round,readable} from './data.mjs';

const normalize=v=>String(v||'').normalize('NFKC').replace(/\s+/gu,'').toLowerCase();
const keys=(e,main)=>{
  const id=[e.bookId||'',e.type||'out',!!e.refundOf],cur=e.currency||main;
  const keys=[JSON.stringify([...id,'amount',e.date,cur,round(+e.amount,cur)])];
  if(e.invoice&&normalize(e.invoice))keys.unshift(JSON.stringify([...id,'invoice',normalize(e.invoice)]));
  return keys;
};
// store.all 的陣列只在該類資料異動時替換，批次逐列核對時不用一再走過整個帳本。
const cache=new WeakMap();
function index(rows,main){
  const hit=cache.get(rows);
  if(hit?.main===main)return hit.map;
  const map=new Map();
  for(const e of rows){
    if(e.processed||e.adjust||e.settle)continue;
    for(const key of keys(e,main)){
      let group=map.get(key);
      if(!group)map.set(key,group=[]);
      group.push(e);
    }
  }
  cache.set(rows,{main,map});
  return map;
}
function matches(a,b){
  if(a.id===b.id||!readable(b)||samePaper(a,b))return false;
  if(a.invoice&&b.invoice)return normalize(a.invoice)===normalize(b.invoice);
  if(a.account&&b.account&&a.account!==b.account)return false;
  if(a.type==='move'&&(a.to!==b.to||a.account!==b.account))return false;
  if(a.shop&&b.shop&&normalize(a.shop)!==normalize(b.shop))return false;
  if(a.time&&b.time&&a.time!==b.time)return false;
  const title=normalize(a.title);
  if(!title&&!b.title&&a.category&&b.category&&a.category!==b.category)return false;
  return title===normalize(b.title);
}
export function duplicate(row){
  if(row.adjust||row.settle||!(row.amount>0)||!readable(row))return null;
  const main=base(),lookups=keys(row,main);
  for(const kind of ['expense','moneydraft']){
    const map=index(store.all(kind,{archived:false}),main);
    for(const k of lookups){
      const same=map.get(k)?.find(e=>matches(row,e));
      if(same)return same;
    }
  }
  return null;
}
