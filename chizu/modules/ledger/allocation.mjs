import { checkedLabel } from './bank-model.mjs';
import { moneyValue } from './calc.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, startOfWeek, addDays, diffDays } from '../../core/time.mjs';
import * as L from './data.mjs';
import {validDate} from './checks.mjs';
import { shut } from './lock.mjs';

export const envelopes=()=>shut()?[]:store.all('envelope',{archived:false}).filter(o=>L.readable(o)).map(L.planView).filter(Boolean);
export function envelopeRows(o){
  // 指定帳本時用全體實付，未指定時依個人實際分攤統計。
  if(!o.bookId)return L.total(o.rows);
  const sum={out:0,miss:0};
  for(const e of o.rows){
    if(e.type!=='out'&&!e.refundOf)continue;
    const v=L.toBase(e,e.amount);
    if(v==null)sum.miss++;else sum.out+=e.refundOf?-v:v;
  }
  return sum;
}
export function setExtra(id,m,value,note){
  const o=store.peek(id),amount=moneyValue(value,L.base());
  if(o?.kind!=='budget'||!L.editable(o)||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(m))throw Error('請確認預算和月份。');
  if(!Number.isFinite(amount)||amount<0||amount>1e12)throw Error('追加額度不可小於零。');
  const extra={...o.extra};
  if(amount)checkedLabel(note);
  if(amount)extra[m]={amount,currency:L.base(),note:String(note||'').trim().slice(0,80),at:today()};
  else delete extra[m];
  store.update(id,{extra},{label:amount?'設定臨時追加預算':'移除臨時追加預算'});
}
export const samePeriod=(a,b)=>a.period===b.period&&(a.period!=='range'||a.from===b.from&&a.to===b.to);

export function envelopeOf(o,m=L.monthKey()){
  const T=today(), [first,last]=L.monthSpan(m), now=m===L.monthKey()?T:last;
  const week=startOfWeek(now,settings.get('week.first',1));
  const isRange=o.period==='range'&&validDate(o.from)&&validDate(o.to)&&o.to>=o.from;
  const [from,to]=isRange?[o.from,o.to]:o.period==='year'?[m.slice(0,4)+'-01-01',m.slice(0,4)+'-12-31']:o.period==='day'?[now,now]:o.period==='week'?[week,addDays(week,6)]:o.period==='all'?[null,null]:[first,last];
  const rows=L.readable(o)?L.pick({from,to,cat:o.cat,project:o.projectId,tag:o.tag,book:o.bookId}).filter(e=>e.type==='out'||e.refundOf):[];
  const t=envelopeRows({bookId:o.bookId,rows}), used=L.round(Math.max(0,t.out)), left=L.round(o.amount-used), pct=o.amount?100*used/o.amount:0;
  const pace=from?Math.min(1,Math.max(0,(diffDays(from,T)+1)/(diffDays(from,to)+1))):0;
  return {...o,used,left,pct,pace,from,to,over:left<0,alert:pct>=(o.alert||80),miss:t.miss,rows};
}
export function moveLimit(from,to,value) {
  if(shut())throw Error('起司錢包已上鎖');
  const a=L.planView(store.peek(from)), b=L.planView(store.peek(to)), n=moneyValue(value,L.base());
  if (!a || !b || a.deletedAt||b.deletedAt||from===to||!['envelope','budget'].includes(a.kind)||a.kind!==b.kind||!samePeriod(a,b)||!L.editable(a)||!L.editable(b)||a.cat==='all'||b.cat==='all') throw Error('請選兩個相同週期的額度');
  if(!(n>0 && n<a.amount))throw Error('移出後的預算需要大於零');
  const limit=a.kind==='budget'?L.budgetOf(a.cat):envelopeOf(a);
  if(!limit||limit.miss||L.round(a.amount-limit.used)<n)throw Error('只能移出尚未使用的基本額度。請先核對支出與匯率。');
  store.tx('調整預算分配',()=>{
    store.update(a.id,{amount:L.round(a.amount-n),amountUnit:L.base()});
    store.update(b.id,{amount:L.round(b.amount+n),amountUnit:L.base()});
  });
}
export function outlook(m=L.monthKey()){
  const all=L.budgetOf('all',m), main=L.budgets().get('all');
  if(!all||shut())return null;
  const T=today(),[from,to]=L.monthSpan(m), remain=Math.max(0,diffDays(T,to));
  let fixed=0,miss=0;
  const next=L.ahead(T,to).filter(x=>x.sub.type==='out');
  for(const {sub:s,date} of next){
    const v=L.toBase(s,L.myPart({...s,amount:L.expectedAmount(s,date)}));
    if(v==null)miss++; else fixed+=v;
  }
  // 只用有支出紀錄的完整月份估算每日浮動成本。固定扣款獨立列入。
  let days=0, sum=0;
  for(let i=1;i<=3;i++){
    const [a,b]=L.monthSpan(L.stepMonth(m,-i));
    const list=L.pick({from:a,to:b}).filter(e=>!e.fixId && !(e.refundOf&&store.get(e.refundOf)?.fixId));
    const t=L.total(list);
    if(!list.some(e=>e.type==='out')||t.miss)continue;
    sum+=Math.max(0,t.out);days+=1+diffDays(a,b);
  }
  const history=days>0&&m===L.monthKey()&&!miss&&!all.miss?L.round(all.used+fixed+sum/days*remain):null;
  const reserve=main.reserve||0, free=all.left-reserve-(main.keepFixed?fixed:0);
  return {main,all,history,miss,fixed:L.round(fixed),free:L.round(free),reserve,next,days,from,to,alert:all.used*100>=all.amount*(main.alert||80)};
}
