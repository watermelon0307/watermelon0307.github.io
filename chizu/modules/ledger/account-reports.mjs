import { store } from '../../core/store.mjs';
import { today,addDays,diffDays } from '../../core/time.mjs';
import * as L from './data.mjs';
import {validShot} from './snapshot-model.mjs';
import * as S from './subdata.mjs';
import * as P from './possessions.mjs';
import { repeatedServices } from './renewal.mjs';
import { envelopes,envelopeOf,outlook } from './allocation.mjs';
import { group,line,sheet,inRange,allowed,allowedExpense,byDate,pct,numberSort } from './report-kit.mjs';

const launch=(o,values,url='#/ledger/'+o.id,cur=o.currency)=>line(o.title,values,[],url,cur);
const family=L.myPart;
const money=(n,cur)=>L.fmt(n,cur)+' '+cur;
export function services(id,ai){
  const T=today(), allow=s=>allowed(s,ai);
  if(id==='due')return sheet('固定收支',['類型','到期日','每期$'],L.dueSubs().filter(allow).map(s=>
    launch(s,[s.type==='out'?'支出':s.type==='in'?'收入':'轉帳',s.next,s.next===s.start&&s.firstAmt||s.amount])));
  if(id==='installments'){
    const list=L.subs().filter(s=>L.asOf(s)==='plan'&&allow(s)&&s.times&&(!ai||L.chargesOf(s.id).every(e=>allowedExpense(e,ai))));
    return sheet('分期',['進度','已繳$','未繳$'],list.map(s=>{
      const x=L.planOf(s);
      return launch(s,[x.at+' / '+x.all,x.paid,x.left]);
    }));
  }
  const list=S.all().filter(s=>allow(s)&&s.type==='out'), live=list.filter(L.live).sort(byDate('next'));
  if(id==='renewals'){
    const ids=new Set(live.map(s=>s.id));
    return sheet('訂閱',['預計續費','週期','個人費用$'],L.ahead(T,addDays(T,29)).filter(x=>ids.has(x.sub.id))
      .map(({sub:s,date})=>launch(s,[date,L.cycleText(s),family(s,date===s.start&&s.firstAmt||s.amount)])));
  }
  if(id==='sub_year'){
    let miss=0;
    const rows=live.filter(s=>!L.oneTime(s)).map(s=>{
      const y=L.annualCost(s);
      if(y==null)miss++;
      return launch(s,[L.cycleText(s),y==null?null:y/12,y],undefined,L.base());
    }).sort(numberSort(1));
    if(rows.length){
      const sum=rows.reduce((n,l)=>n+(l.values[2]||0),0);
      if(rows.length>miss)rows.unshift(line('合計',['已換算',sum/12,sum]));
    }
    const warning=[live.some(S.onTrial)&&'試用中的服務按續費後的費率估算。',miss&&miss+' 個訂閱缺少匯率，未納入合計。'].filter(Boolean).join(' ');
    return sheet('訂閱',['週期','月均$','年費$'],rows,{warning});
  }
  if(id==='trials')return sheet('服務',['試用到期','續費$'],live.filter(S.onTrial).map(s=>launch(s,[s.start,family(s,s.firstAmt||s.amount)])));
  if(id==='inactive')return sheet('服務',['上次使用','天數','每次扣款$'],live.filter(S.idle).map(s=>launch(s,[S.lastUse(s),S.idle(s),family(s)])).sort(numberSort(1)));
  if(id==='sub_prices')return sheet('服務',['調整日','原價','現價$'],list.filter(s=>s.prices?.length).map(s=>{
    const p=s.prices.at(-1);
    return launch(s,[p.at,money(p.amount,p.currency),s.amount]);
  }));
  if(id==='overlap')return sheet('服務',['同名數','下次扣款','金額$'],repeatedServices(live).flatMap(g=>g.map(s=>launch(s,[g.length,s.next,family(s)]))));
  if(id==='cancelled')return sheet('曾經訂閱',['取消日','使用至','末次費率$'],list.filter(s=>s.ended).sort((a,b)=>b.ended.at.localeCompare(a.ended.at)).map(s=>launch(s,[s.ended.at,s.ended.until,s.amount])));
  if(id==='family')return sheet('訂閱',['總額$','人數','分攤$'],live.filter(s=>s.share?.length).map(s=>launch(s,[s.amount,s.share.length+1,family(s)])));
}
export function plans(id,ai,q,requireComplete=false){
  const allow=o=>allowed(o,ai);
  if(['goals','target_dates','saving_log'].includes(id)){
    const list=L.funds().filter(allow);
    if(id==='goals')return sheet('目標',['已存$','目標$','進度%'],list.map(f=>{
      const x=L.fundOf(f);
      return launch(f,[x.have,f.goal,x.p*100]);
    }),{bar:2});
    if(id==='target_dates')return sheet('目標',['截止日期','差額$','每月差額$'],list
      .filter(f=>f.due&&!f.done&&L.fundOf(f).left>0).sort(byDate('due')).map(f=>{
        const x=L.fundOf(f);
        return launch(f,[f.due,x.left,x.each||null]);
      }));
    return sheet('目標',['存入$','取出$','淨變動$'],list.flatMap(f=>{
      const logs=(f.logs||[]).filter(x=>inRange(x.at,q));
      const sum=items=>L.savedOf({...L.rawPlan(f),logs:items});
      return logs.length?[launch(f,[sum(logs.filter(x=>x.n>0)),Math.abs(sum(logs.filter(x=>x.n<0))),sum(logs)])]:[];
    }));
  }
  // 預算總額取自同一套試算。不能只藏起明細，讓彙總間接帶出受限紀錄。
  const complete=id=>!ai||L.pick({book:id}).every(e=>allowedExpense(e,true));
  // 報表可呈現警告；只傳數量給工作流時必須中止，避免把無權讀取誤判成零筆。
  const blocked=warning=>{
    if(requireComplete)throw Error(warning);
    return sheet('預算',[],[],{warning});
  };
  const restricted='預算包含未開放的紀錄，請在錢包查看完整數字。';
  if(requireComplete&&L.missingEntries())return blocked(restricted);
  if((id!=='envelopes'||requireComplete)&&!complete())return blocked(restricted);
  if(id==='envelopes'){
    const period={day:'每日',week:'每週',month:'每月',year:'年度',range:'指定期間',all:'全部'};
    const all=envelopes(),list=all.filter(x=>allow(x)&&complete(x.bookId)).map(x=>envelopeOf(x));
    if(requireComplete&&list.length!==all.length)return blocked(restricted);
    return sheet('信封',['週期','額度$','剩餘$','使用率%'],list.map(x=>
      launch(x,[period[x.period],x.amount,x.left,x.pct],'#/ledger/budget')),{bar:3,warning:list.some(x=>x.miss)?'有支出尚未換算，餘額可能偏高。':''});
  }
  if(requireComplete&&[...L.budgets().values()].some(b=>!allow(b)))return blocked(restricted);
  if(id==='forecast'||id==='reserve'){
    if(ai&&L.subs().some(s=>!allow(s)))return blocked('試算包含未開放的固定收支，請在錢包查看完整數字。');
    const x=outlook(), ready=x&&allow(x.main), miss=x?.all.miss||x?.miss;
    const warning=miss?'有金額缺少匯率，試算不完整。':!ready?'請先設定月度總預算。':
      id==='forecast'&&x.history==null?'需有至少一個過去月份的可換算浮動支出，才能估算。':'';
    if(id==='reserve')return sheet('本月',['額度餘額$','保留$','預留扣款$','可用$'],
      ready?[line('可用預算',[x.all.left,x.reserve,x.main.keepFixed?x.fixed:0,x.free],[],'#/ledger/budget')]:[],{warning});
    return sheet('本月',['已支出$','待扣款$','月底估算$','預計剩餘$'],
      ready?[line('預算試算',[x.all.used,x.fixed,x.history,x.history==null?null:x.all.amount-x.history],[],'#/ledger/budget')]:[],{warning});
  }
  const list=[...L.budgets().values()].filter(allow).map(b=>({...L.budgetOf(b.cat),b,
    name:b.cat==='all'?'全月預算':L.catOf(b.cat).name}));
  const warning=list.some(x=>x.miss)?'有支出缺少匯率，暫不計入使用額。':'';
  const budget=(x,values)=>line(x.name,values,[],'#/ledger/budget');
  if(id==='risk')return sheet('預算',['提醒門檻%','使用率%','餘額$'],list.filter(x=>pct(x.used,x.amount)>=(x.b.alert||80))
    .map(x=>budget(x,[x.b.alert||80,pct(x.used,x.amount),x.left])).sort(numberSort(1)),{bar:1,warning});
  if(id==='carry')return sheet('預算',['原定$','結轉$','合計$'],list.filter(x=>x.b.carry)
    .map(x=>budget(x,[x.b.amount,x.carry,x.amount])),{warning});
  return sheet('預算',['可用額度$','支出$','剩餘$','使用率%'],list.map(x=>budget(x,[x.amount,x.used,x.left,pct(x.used,x.amount)])),{bar:3,warning});
}

export function assets(id,ai,q){
  if(id==='snapshots'){
    const all=store.all('assetshot',{archived:false}).filter(x=>validShot(x)&&allowed(x,ai)&&inRange(x.date,q)&&
      !x.rows?.some(r=>r.hidden||L.accOf(r.id)?.hide)).sort(byDate('date'));
    const previous=new Map();
    return sheet('日期',['資產$','負債$','淨值$','變動$'],all.map(x=>{
      const v=previous.get(x.currency);
      previous.set(x.currency,x.miss?null:x.net);
      return line(x.date,[x.assets,x.liabilities,x.net,v==null||x.miss?null:L.round(x.net-v,x.currency)],[],'#/ledger/accounts',x.currency);
    }).reverse(),{warning:all.some(x=>x.miss)?'部分資產快照有未換算的餘額。':''});
  }
  // 帳面餘額必須完整。若有上鎖或未授權的交易，略過受影響帳戶。
  const omitted=new Set(),missed=new Set();
  for(const e of store.all('expense')){
    if(!allowedExpense(e,ai)){
      if(e.account)omitted.add(e.account);
      if(e.to)omitted.add(e.to);
    }else{
      for(const id of [e.account,e.to]){
        if(!id)continue;
        const a=L.accOf(id);
        if(a&&L.accountDelta(e,a)==null)missed.add(id);
      }
    }
  }
  const list=L.accounts().filter(a=>allowed(a,ai)&&!omitted.has(a.id));
  const warning=[omitted.size?'已略過含受限交易的帳戶。':'',missed.size?'部分帳戶有交易缺少匯率，餘額僅含已換算金額。':''].join('');
  const as=(a,values)=>launch(a,values,'#/ledger/acc/'+a.id);
  if(id==='points')return sheet('點數',['效期','剩餘點數#'],list.filter(a=>L.isPoint(a.currency)).sort(byDate('expires'))
    .map(a=>as(a,[a.expires,L.balance(a)])),{warning});
  if(id==='cards')return sheet('信用卡',['繳款日','上期待繳$','本期新增$'],list.filter(a=>L.billOf(a)).map(a=>{
    const x=L.billOf(a);
    return as(a,[x.due,x.left,x.fresh]);
  }),{warning});
  if(id==='debts')return sheet('對象',['方向','預計還款日','未結清$'],list.filter(a=>a.type==='due'&&L.balance(a)!==0).map(a=>{
    const n=L.balance(a);
    return as(a,[n>0?'應收':'應付',a.loan?.due,Math.abs(n)]);
  }),{warning});
  return sheet('帳戶',['類型','餘額$'],list.filter(a=>!L.isPoint(a.currency)).map(a=>
    as(a,[L.ACC.find(o=>o.id===a.type)?.name||'其他',L.balance(a)])),{warning});
}
export function goods(id,ai,q){
  const list=P.items().filter(x=>allowed(x,ai)), T=today(), owned=list.filter(x=>P.statusOf(x)==='owned');
  const item=(x,values)=>launch(x,values,'#/ledger/items?id='+x.id);
  if(id==='usage')return sheet('物品',['使用次數','原價$','單次$'],list.filter(x=>x.uses?.length&&x.price!=null)
    .map(x=>item(x,[x.uses.length,x.price,P.usageOf(x)])));
  if(id==='warranty'||id==='returns'){
    const date=id==='warranty'?'warranty':'returnBy';
    return sheet('物品',['到期日','剩餘天數','購買價$'],owned.filter(x=>x[date]>=T).sort(byDate(date))
      .map(x=>item(x,[x[date],diffDays(T,x[date]),x.price])));
  }
  if(id==='pending')return sheet('物品',['進度','核對日','原價$'],P.pending().filter(x=>allowed(x,ai))
    .map(x=>item(x,[P.stateLabel(P.statusOf(x)),x.review,x.price])));
  if(id==='wishes')return sheet('願望',['再考慮日','預計金額$'],list.filter(x=>P.statusOf(x)==='wish').sort(byDate('revisit'))
    .map(x=>item(x,[x.revisit,x.price])));
  if(id==='resale')return sheet('物品',['出售日','購買$','售出$','差額$'],list.filter(x=>x.state==='sold'&&inRange(x.soldAt,q))
    .map(x=>item(x,[x.soldAt,x.price,x.sale,x.price!=null?x.sale-x.price:null])));
  return sheet('物品',['數量','購買價$','每單位$'],group(list.filter(x=>P.statusOf(x)!=='wish'&&P.unitOf(x)!=null),
    x=>JSON.stringify([P.normalize(x.title),x.currency,x.unit])).flatMap(([,l])=>l.sort((a,b)=>P.unitOf(a)-P.unitOf(b))
      .map(x=>item(x,[x.qty+(x.unit||' 件'),x.price,P.unitOf(x)]))));
}
