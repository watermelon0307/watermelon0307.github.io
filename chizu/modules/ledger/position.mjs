// 淨值、資產及負債分開加總。不同人之間的待還款不能先互抵。
// 個別帳本內沿用共同結算的個人淨額，未換算或上鎖的資料另作提示。
import {upcomingDebt} from './order-data.mjs';
import {items,statusOf} from './possessions.mjs';
import {store} from '../../core/store.mjs';
import {bookShut,shut} from './lock.mjs';
import * as P from './split.mjs';
import * as L from './data.mjs';

function groupBalances(){
  const list=[];
  if(!shut())for(const b of P.books()){
    if(b.count===false||bookShut(b)||b.solo)continue;
    const {net,miss}=P.balances(store.where('expense',e=>e.bookId===b.id,{archived:false}),L.toBase);
    list.push({book:b.id,net:L.round(net.get(b.me)||0),miss});
  }
  return list;
}
export const bookDue=()=>L.round(groupBalances().reduce((n,b)=>n+b.net,0));

export function netPosition(){
  const owe=shut()?{list:[],miss:0}:P.loose(L.toBase);
  const groups=groupBalances();
  const orders=upcomingDebt(),physical=items().filter(x=>x.assessed>0&&statusOf(x)==='owned'&&!x.bookId);
  const sources={owe,groups,orders,physical},rows=positionRows(sources);
  // 首頁、資產分類及待付款共用同一批餘額。每邊合計後才取到主幣別最小單位。
  const splitMiss=owe.miss+groups.reduce((n,b)=>n+b.miss,0);
  const worth={plus:0,minus:0,miss:splitMiss};
  for(const r of rows){
    worth.miss+=r.miss||0;
    if(r.value==null)worth.miss++;
    else if(r.value<0)worth.minus-=r.value;
    else worth.plus+=r.value;
  }
  worth.plus=L.round(worth.plus);
  worth.minus=L.round(worth.minus);
  worth.n=L.round(worth.plus-worth.minus);
  return {...sources,rows,splitMiss,worth};
}

const classes={
  bank:'銀行存款',save:'銀行存款',fx:'外幣帳戶',epay:'電子錢包',cash:'現金',giftcard:'禮品卡',transit:'交通卡',due:'應收款項',card:'信用帳戶溢繳'
};

export function positionRows(position){
  const rows=[];
  if(shut())return rows;
  for(const a of L.accounts()){
    if(L.isPoint(a.currency))continue;
    const {amount:n,miss}=L.balanceInfo(a);
    const group=n<0?(a.type==='card'?'信用帳單':'應付款項'):classes[a.type]||'其他資產';
    rows.push({group,id:a.id,name:a.title,amount:n,...(miss&&{miss}),currency:a.currency||L.base(),accountType:a.type,hidden:!!a.hide,route:'acc/'+a.id});
  }
  for(const x of position.physical){
    rows.push({group:'實物資產',id:x.id,name:x.title,amount:x.assessed,currency:x.currency,rate:x.rate,rateTo:x.rateTo,route:'items?id='+x.id});
  }
  for(const o of position.orders)rows.push({group:'未付款訂單',name:o.title,amount:-o.amount,currency:o.currency,rate:o.rate,rateTo:o.rateTo,due:o.due,order:true,id:o.id,route:'orders?id='+o.id});
  let i=0;
  for(const {net,book,who} of [...position.owe.list,...position.groups]){
    if(!net)continue;
    rows.push({group:net>0?'分帳應收':'分帳應付',id:'shared_'+i++,name:book?'共同帳本':'個人分帳',
      amount:net,currency:L.base(),book,who,route:book?'book/'+book:'books'});
  }
  for(const r of rows)r.value=L.toBase(r,r.amount);
  return rows;
}
