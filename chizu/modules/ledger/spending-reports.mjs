import { today, startOfWeek, toDate, WEEK } from '../../core/time.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import {assignedBook,projectEntries} from './project-book.mjs';
import { cat,group,line,sheet,pct,numberSort,allowed,allowedExpense,inRange } from './report-kit.mjs';
import * as L from './data.mjs';
import { compareKey,duplicates,unusual } from './questions.mjs';
import { claimOf } from './due-data.mjs';
import { costs,costKind } from './profit.mjs';
import { books } from './split.mjs';

const income=e=>e.type==='in'&&!e.refundOf;
const source=(e,ai)=>{
  const x=e.refundOf&&store.get(e.refundOf);
  return x&&allowedExpense(x,ai)?x:e;
};
const acc=(id,ai)=>{
  const a=id&&store.get(id);
  return a?.kind==='account'&&allowed(a,ai)?a:null;
};
const acct=(id,ai)=>acc(id,ai)?.title||'未指定或已隱藏';
const original=e=>e.refundOf?-L.mine(e):L.mine(e);
const activeDays=entries=>new Set(entries.map(e=>e.date)).size;
const byAmount=(e,b)=>(L.inBase(b)??-Infinity)-(L.inBase(e)??-Infinity);
const amount=list=>list.every(e=>L.inBase(e)==null)?null:L.total(list).out;
const item=(e,values)=>line(L.nameOf(e),values,[e],'',e.currency);
const withReceipt=e=>e.invoice||e.receipt;
const storyFor=(rows,ai,q)=>{
  const idx=new Map(rows.map(e=>[e.id,e])), stories=new Map();
  for(const day of store.all('moneyday',{archived:false})){
    if(!allowed(day,ai)||!inRange(day.date,q))continue;
    for(const st of day.stories||[]){
      const e=idx.get(st.id);
      if(e&&day.date===e.date&&(e.bookId||null)===(day.bookId||null))stories.set(e.id,st);
    }
  }
  return stories;
};

function timeline(id,rows){
  const first=settings.get('week.first',1), key={
    daily:e=>e.date, weekly:e=>startOfWeek(e.date,first),monthly:e=>L.monthKey(e.date),
    quarter:e=>e.date.slice(0,4)+' Q'+Math.ceil(+e.date.slice(5,7)/3),annual:e=>e.date.slice(0,4),
    surplus:e=>L.monthKey(e.date),max_days:e=>e.date
  }[id];
  if(key){
    const ratio=['annual','surplus'].includes(id);
    const lines=group(rows,key).map(([name,l])=>{
      const t=L.total(l);
      return line(name,[t.in,t.out,t.net,...(ratio?[pct(t.net,t.in)]:[])],l);
    }).sort(id==='max_days'?numberSort(1):(a,b)=>b.label.localeCompare(a.label));
    return sheet(id==='weekly'?'每週首日':'期間',['收入$','支出$','結餘$',...(ratio?['儲蓄率%']:[])],
      id==='max_days'?lines.filter(x=>x.values[1]>0):lines,{bar:1});
  }
  if(id==='sources')return sheet('分類',['筆數','收入$'],group(rows.filter(income),e=>cat(e).name).map(
    ([name,l])=>line(name,[l.length,L.total(l).in],l)).sort(numberSort(1)),{bar:1});
  if(id==='hours'||id==='weekday'){
    const keys=id==='hours'?['00–05 時','06–11 時','12–17 時','18–23 時','未填時間']:['一','二','三','四','五','六','日'].map(x=>'星期'+x);
    const groups=group(rows.filter(e=>e.type==='out'),e=>id==='weekday'?'星期'+WEEK[toDate(e.date)?.getDay()]:keys[e.time?Math.floor(+e.time.slice(0,2)/6):4]);
    return sheet('時段',['消費日數','筆數','每筆平均$','原始支出$'],groups.map(([name,l])=>{
      const t=L.total(l),n=t.n-t.miss;
      return line(name,[activeDays(l),l.length,n?t.out/n:null,n?t.out:null],l);
    }).sort((a,b)=>keys.indexOf(a.label)-keys.indexOf(b.label)),{bar:3});
  }
}

function expenses(id,l,ai,q){
  const stories=['location','mood'].includes(id)?storyFor(l,ai,q):null;
  const by={
    categories:e=>cat(e).name,paths:e=>[cat(e).name,...e.categoryPath||[]].join(' › '),
    tags:e=>e.tags?.length?e.tags:['無標籤'],shops:e=>e.shop||'未填商家',
    payment:e=>L.ACC.find(x=>x.id===acc(e.account,ai)?.type)?.name||'未指定或已隱藏',
    wallets:e=>acct(e.account,ai),needs:e=>L.needOf(e)?'必要支出':'彈性支出',
    regular:e=>e.fixId?'週期扣款':'單次支出',
    mood:e=>stories.get(e.id)?.mood,location:e=>stories.get(e.id)?.place
  }[id];
  if(by){
    const groups=group(l,e=>by(id==='wallets'||id==='payment'?e:source(e,ai)));
    const counted=groups.map(([key,entries])=>({key,entries,out:amount(entries),buys:entries.filter(e=>e.type==='out')}));
    const base=counted.reduce((n,g)=>n+Math.max(0,g.out||0),0);
    const lines=counted.map(({key,entries,out,buys})=>line(key,[
      buys.length,out,...(id==='categories'?[out>0?pct(out,base):0]:[activeDays(buys)])
    ],entries)).sort(id==='shops'?numberSort(0):numberSort(1));
    return sheet('項目',['消費次數','淨支出$',id==='categories'?'占比%':'消費日數'],lines,{bar:1});
  }
  if(id==='repeat_buy'){
    const groups=group(l.filter(e=>e.type==='out'&&e.title),e=>JSON.stringify([compareKey(e.title),e.currency]));
    return sheet('品項',['消費次數','首筆$','最近$','差額$'],groups.filter(([,rows])=>rows.length>1).map(([,rows])=>{
      const first=rows.at(-1),last=rows[0];
      return line(last.title,[rows.length,first.amount,last.amount,last.amount-first.amount],rows,'',last.currency);
    }).sort(numberSort(0)));
  }
  if(id==='forex')return sheet('幣別',['原幣支出#','缺匯率筆數','已換算$'],
    group(l.filter(e=>e.currency&&e.currency!==L.base()),e=>e.currency)
      .map(([cur,list])=>line(cur,[L.round(list.reduce((n,e)=>n+original(e),0),cur),L.total(list).miss,amount(list)],list)));
  if(id==='large')return sheet('名稱',['消費日','分類','金額$'],
    l.filter(e=>e.type==='out'&&!e.fixId).sort(byAmount).map(e=>item(e,[e.date,cat(e).name,L.mine(e)])));
}

function review(id,rows,ai,q){
  if(id==='claims')return sheet('支出',['進度','金額$','已入帳$','待收$'],
    rows.filter(e=>e.claim&&claimOf(e)).map(e=>{
      const c=claimOf(e);
      return line(L.nameOf(e),[c.stage,c.amount,c.paid,c.left],[e],'#/ledger/dues?t=claims',e.currency);
    }));
  if(id==='duplicates')return sheet('名稱',['日期','相似筆數','每筆$'],duplicates(rows).map(
    l=>line(L.nameOf(l[0]),[l[0].date,l.length,l.every(e=>e.amount===l[0].amount&&e.currency===l[0].currency)?l[0].amount:null],l,'',l[0].currency)));
  if(id==='refunds')return sheet('原交易',['退回日','款項','退回$'],
    rows.filter(e=>e.refundOf).map(e=>line(L.nameOf(source(e,ai)),[e.date,e.reimbursement?'報銷':'退款',L.mine(e)],[e],'',e.currency)));
  if(id==='receipts')return sheet('交易',['日期','憑證','金額$'],rows.filter(withReceipt).map(
    e=>item(e,[e.date,e.invoice&&e.receipt?'發票與附件':e.invoice?'發票':'收據',L.mine(e)])));
  if(id==='journal'){
    const stories=storyFor(rows,ai,q);
    return sheet('交易',['日期','照片張數','金額$'],rows.filter(e=>stories.has(e.id)).map(e=>
      line(L.nameOf(e),[e.date,stories.get(e.id).photos?.length||0,L.mine(e)],[e],
        '#/ledger/journal?day='+e.date+(e.bookId?'&book='+encodeURIComponent(e.bookId):''),e.currency)));
  }
  const filtered=id==='missing'?rows.filter(e=>e.type==='out'&&!withReceipt(e)):
    id==='rates'?rows.filter(e=>L.inBase(e)==null):id==='unusual'?unusual(rows,L.inBase):
    rows.filter(e=>!cat(e).id||['其他','其他收入','其他支出'].includes(cat(e).name)||e.category==='other');
  return sheet('交易',['日期','分類','金額$'],filtered.map(e=>item(e,[e.date,cat(e).name,L.mine(e)])));
}

function business(id,rows,ai,q){
  if(id==='books'){
    const lines=books().filter(b=>allowed(b,ai)).map(b=>{
      const all=L.pick({book:b.id,from:q.from,to:q.to}).filter(e=>e.type!=='move'&&allowedExpense(e,ai));
      const t={income:0,spent:0,miss:0};
      for(const e of all){
        const v=L.inCur(e,e.amount,b.currency);
        if(v==null)t.miss++;else if(income(e))t.income+=v;else t.spent+=e.refundOf?-v:v;
      }
      return line(b.title,[t.income,t.spent,t.income-t.spent,t.miss],all,'#/ledger/book/'+b.id,b.currency);
    });
    return sheet('帳本',['收入$','支出$','結餘$','缺匯率筆數'],lines);
  }
  if(id==='split')return sheet('代墊項目',['日期','已付$','應分攤$','代墊差額$'],
    rows.filter(e=>e.split&&e.type==='out').map(e=>item(e,[e.date,L.paidAmount(e),L.mine(e),L.paidAmount(e)-L.mine(e)])));
  if(id==='projects')return sheet('專案',['收入$','成本$','未稅結餘$'],
    group(rows.filter(e=>e.projectId),e=>e.projectId).map(([key,l])=>{
      const p=store.get(key),t=L.total(l);
      return line(!ai&&p?.kind==='project'&&allowed(p)?p.title:'專案 '+key.slice(-5),[t.in,t.out,t.net],l,'#/ledger/costs?id='+encodeURIComponent(key));
    }).sort(numberSort(1)),{bar:1});
  const meta=e=>source(e,ai).cost;
  const all=rows.filter(e=>!income(e)&&meta(e));
  if(id==='costs')return sheet('用途',['筆數','成本$'],group(all,e=>costKind(meta(e))).map(
    ([key,l])=>line(costs.find(c=>c.v===key)?.label,[l.length,amount(l)],l)).sort(numberSort(1)),{bar:1});
  const list=group(id==='coins'?all.filter(e=>meta(e).coins>0):all,e=>meta(e).model||'未指定服務');
  const results=list.map(([key,l])=>{
    const usage=k=>l.reduce((sum,e)=>sum+(e.refundOf?0:Number(meta(e)[k])||0),0);
    const coins=usage('coins'),a=amount(l);
    if(id==='coins')return line(key,[coins,a,coins&&a!=null?a/coins:null],l);
    if(id==='tokens')return line(key,['input','output','cache'].map(usage),l);
    return line(key,[l.filter(e=>!e.refundOf).length,a],l);
  });
  if(id==='coins')return sheet('服務',['虹幣用量#','成本$','每枚成本（'+L.base()+'）#'],results.sort(numberSort(0)));
  if(id==='tokens')return sheet('模型',['輸入#','輸出#','快取#'],results.filter(l=>l.values.some(Boolean)).sort(numberSort(0)));
  return sheet('模型',['使用筆數','成本$'],results.sort(numberSort(1)),{bar:1});
}
export function spending(t,q,ai){
  let rows=(t.id==='split'?store.where('expense',e=>inRange(e.date,q)&&e.split&&L.readable(e),{archived:false}).sort(L.byNew):L.pick(q))
    .filter(e=>allowedExpense(e,ai));
  if(['projects','costs','models','tokens','coins'].includes(t.id)){
    const projects=projectEntries(q).filter(e=>allowedExpense(e,ai));
    rows=[...projects,...rows.filter(e=>!e.projectId||!assignedBook(e.projectId))].sort(L.byNew);
  }
  const list=rows.filter(e=>e.type!=='move');
  if(t.id==='transfers')return sheet('轉出',['轉入','日期','金額$'],rows
    .filter(e=>e.type==='move'&&!e.loanId&&!e.adjust&&!e.settle)
    .map(e=>line(acct(e.account,ai),[acct(e.to,ai),e.date,e.amount],[e],'',e.currency)));
  const result=t.family==='cycle'?timeline(t.id,list):
    t.family==='spend'?expenses(t.id,list.filter(e=>!income(e)),ai,q):
    t.family==='review'?review(t.id,list,ai,q):business(t.id,list,ai,q);
  if(result&&t.id!=='books'){
    const used=new Set(result.lines.flatMap(i=>i.ids)), miss=L.total(list.filter(e=>used.has(e.id))).miss;
    if(miss)result.warning=miss+' 筆缺少匯率，換算合計未包含這些金額。';
  }
  return result;
}
