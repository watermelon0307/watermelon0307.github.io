import {today,addDays} from '../../core/time.mjs';
import * as L from './data.mjs';
import * as D from './due-data.mjs';
import {orderFlows} from './order-data.mjs';
import {shut} from './lock.mjs';
import {chargeDue,cardPayments,timeline} from './forecast-model.mjs';

export const liquid=()=>shut()?[]:L.accounts().filter(a=>['cash','bank','epay','fx'].includes(a.type)&&!L.isPoint(a.currency));
export function predict(days,{per=0,date=today(),extra=[],trial=[],include=()=>true}={}){
  const to=addDays(date,days),acc=liquid().filter(include),ids=new Set(acc.map(a=>a.id)),events=[],charges=[];
  const active=shut()?[]:L.accounts().filter(include),cc=new Map(active.filter(a=>a.type==='card').map(a=>[a.id,a]));
  let miss=0,start=0,undated=0,truncated=0;
  const convert=(o,n)=>{
    const v=L.toBase(o,n);
    if(v==null){miss++;return null;}
    return v;
  };
  const knownBalance=a=>{
    const info=L.balanceInfo(a,date);
    miss+=info.miss;
    return info.amount;
  };
  for(const a of acc)start+=convert(a,knownBalance(a))||0;
  function addCard(a,d,v,label){
    if(!d){undated++;return;}
    if(d<=to&&v)charges.push({cardId:a.id,date:d,v,name:a.title+' · '+label,icon:'credit-card',route:'credit?id='+a.id,hidden:a.hide});
  }
  for(const a of cc.values()){
    const bill=L.billOf(a,0,date);
    if(!bill||!bill.due){if(knownBalance(a)<0)undated++;continue;}
    miss+=bill.miss;
    if(bill.left>0)addCard(a,bill.due,convert(a,-bill.left),'已出帳');
    if(bill.fresh>0)addCard(a,chargeDue(a,bill.next),convert(a,-bill.fresh),'未出帳估計');
  }
  const pay=(s,d)=>{
    const value=convert(s,L.expectedAmount(s,d));
    if(value==null)return;
    const item={name:L.nameOf(s),date:d,sub:s,icon:'repeat',hidden:L.accOf(s.account)?.hide,
      route:s.service?s.type==='in'?'income':'bills':L.asOf(s)==='sub'?'fixed?t=sub':'fixed'};
    if(s.type==='move'){
      const a=ids.has(s.account),b=ids.has(s.to);
      if(a!==b)events.push({...item,v:b?value:-value,repay:a&&cc.has(s.to)?s.to:null});
    }else if(cc.has(s.account)){
      const card=cc.get(s.account);
      addCard(card,chargeDue(card,d<date?date:d),s.type==='in'?value:-value,'未出帳估計');
    }else if(!s.account||ids.has(s.account))events.push({...item,v:s.type==='in'?value:-value});
  };
  for(const s of L.subs().filter(s=>L.live(s)&&include(s))){
    let d=s.next;
    for(let i=0;d&&d<=to&&i<400;i++){pay(s,d);d=L.after(s,d);}
    if(d&&d<=to)truncated++;
  }
  for(const a of D.loans().filter(include)){
    if(!a.loan?.due||a.loan.due>to)continue;
    const v=convert(a,knownBalance(a));
    if(v)events.push({v,date:a.loan.due,name:a.title+' · '+(v>0?'預計收回':'預計歸還'),hidden:a.hide,route:'dues',icon:'hand-coins'});
  }
  for(const e of D.claims().filter(include)){
    if(!e.claim.due||e.claim.due>to)continue;
    const v=convert(e,D.claimOf(e).left);
    if(v)events.push({v,date:e.claim.due,name:L.nameOf(e)+' · 報銷',route:'dues?t=claims',icon:'file-check'});
  }
  // 個別勾選的試算值已換成主幣。卡費先與原來同一張卡的繳款合併。
  for(const e of trial){
    if(e.trial&&e.date>date&&e.date<=to&&Number.isFinite(e.v))
      (e.cardId?charges:events).push(e);
  }
  for(const e of [...orderFlows(include),...extra]){
    if(!e.date||e.date>to)continue;
    const v=convert(e,e.v);
    if(v)events.push({...e,v});
  }
  events.push(...cardPayments(charges,events,L.base()));
  return {...timeline({events,at:date,days,start,per,currency:L.base()}),acc,miss,undated,truncated,none:!acc.length};
}
