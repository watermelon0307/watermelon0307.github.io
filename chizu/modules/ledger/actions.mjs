// 預覽不寫入，確認後重新驗證帳戶、交易和授權。試算永遠不碰交易。
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { today } from '../../core/time.mjs';
import { allowed,allowedExpense } from './report-kit.mjs';
import { day,validAmount } from './checks.mjs';
import { estimate,usageData } from './profit.mjs';
import { moveLimit,envelopes } from './allocation.mjs';
import { distribute } from './savings.mjs';
import { books } from './split.mjs';
import * as L from './data.mjs';
import * as D from './due-data.mjs';
import * as S from './subdata.mjs';

const txt=(v,len=64)=>String(v||'').trim().slice(0,len);
function check(pass,msg){if(!pass)throw Error(msg);}
function resolve(list,q,kind){
  const key=txt(q,128), matches=list.filter(x=>x.id===key||x.title===key);
  check(key&&matches.length===1,'請用完整名稱或 ID 指定一個可使用的'+kind);
  return matches[0];
}
function currencyOf(c){
  const key=txt(c||L.base(),6).toUpperCase();
  check(L.CURRENCIES.some(x=>x.id===key),'找不到這個幣別');
  return key;
}
const amt=(v,c)=>validAmount(v,c,L.round);
function nonnegative(x,c){
  check(Number.isFinite(x)&&x>=0&&x<=1e12,'金額請填零或正數');
  return L.round(x,c);
}
const threshold=x=>{
  check(Number.isInteger(x)&&x>0&&x<=100,'提醒門檻請填 1 到 100');
  return x;
};
const model=(title,sub,open,apply)=>({title,sub,open:'#/ledger/'+open,apply});
function prepare(name,a,ctx){
  check(!L.veiled(),'請先開啟錢包並顯示金額。');
  const ai=!!ctx?.source&&ctx.source!=='user', can=o=>allowed(o,ai);
  const title=txt(a.title), requireName=list=>{
    check(title,'請輸入名稱');
    check(!list.some(x=>x.title===title),'請使用未重複的名稱');
  };
  if(name==='new_wallet'){
    requireName(L.accounts(true).filter(can));
    const currency=currencyOf(a.currency),balance=a.balance??0;
    check(Number.isFinite(balance)&&Math.abs(balance)<=1e12,'請核對起始餘額');
    check(L.ACC.some(x=>x.id===a.type)&&!['due','point'].includes(a.type),'請核對帳戶類型');
    const data={title,type:a.type,currency,now:L.round(balance,currency),expires:a.expires?day(a.expires):null};
    return model(title,'本機帳戶 · '+currency+' '+L.fmt(balance,currency),'accounts',()=>L.saveAcc(null,data));
  }
  if(name==='new_book'){
    requireName(books().filter(can));
    const currency=currencyOf(a.currency),budget=a.budget!=null?amt(a.budget,currency):null;
    const me=shortId(6), count=a.count!==false;
    const data={title,currency,budget,count,me,solo:true,cycle:a.cycle||'month',members:[{id:me,name:'我'}]};
    return model(title,currency+' · '+(count?'計入':'不計入')+'個人收支'+(budget?' · 預算 '+L.fmt(budget,currency):''),'books',
      ()=>store.create('lbook',data,{label:'開個人帳本'}));
  }
  if(name==='new_goal'){
    requireName(L.funds().filter(can));
    const due=a.due?day(a.due):null,goal=amt(a.goal),initial=nonnegative(a.initial??0);
    const logs=initial?[{at:today(),n:initial,note:'開始時就有的'}]:[];
    return model(title,[L.fmt(initial)+' / '+L.fmt(goal),due].filter(Boolean).join(' · '),'funds',
      ()=>store.create('fund',{title,due,goal,look:'jar',logs},{label:'新增存錢目標'}));
  }
  if(name==='goal_target'||name==='divide_savings'){
    const goalFor=k=>resolve(L.funds().filter(x=>can(x)&&!x.done),k,'存錢目標');
    if(name==='goal_target'){
      const f=goalFor(a.id);
      check(a.due||a.goal!=null,'請指定目標金額或日期');
      const goal=a.goal!=null?amt(a.goal):f.goal, due=a.due?day(a.due):f.due;
      return model(f.title,[L.fmt(goal),due].filter(Boolean).join(' · '),f.id,()=>store.update(f.id,{...(goal!==f.goal&&{goal,goalUnit:L.base()}),due},{label:'調整存錢目標'}));
    }
    const total=amt(a.amount),entries=a.parts?.map(x=>[goalFor(x.goal),amt(x.amount)])||[];
    check(entries.length>1&&new Set(entries.map(([x])=>x.id)).size===entries.length,'請指定至少兩個不重複的目標');
    check(total===L.round(entries.reduce((n,[,v])=>n+v,0)),'請核對分配的總金額');
    if(a.withdraw)check(entries.every(([x,n])=>L.savedOf(x)>=n),'有目標的餘額不足');
    return model((a.withdraw?'取出 ':'分配 ')+L.fmt(total),entries.map(([x,n])=>x.title+' '+L.fmt(n)).join('、'),'funds',()=>{
      distribute(total,Object.fromEntries(entries.map(([x,n])=>[x.id,n])),a.withdraw?-1:1);
      return entries.map(([x])=>x);
    });
  }
  if(name==='new_envelope'){
    requireName(envelopes().filter(can));
    const label={day:'每日',week:'每週',month:'每月',year:'年度',all:'跨期'}[a.period];
    check(label,'請指定有效週期');
    const data={title,period:a.period,amount:amt(a.amount),tag:txt(a.tag).replace(/^#/,''),alert:threshold(a.alert??80)};
    return model(title,[label,L.fmt(data.amount),data.tag&&'#'+data.tag,'提醒 '+data.alert+'%'].filter(Boolean).join(' · '),'budget',
      ()=>store.create('envelope',data,{label:'新增信封預算'}));
  }
  if(name==='shift_envelope'){
    const get=q=>resolve(envelopes().filter(can),q,'信封');
    const x=get(a.from), y=get(a.to), n=amt(a.amount);
    check(x.id!==y.id&&x.period===y.period&&n<x.amount,'請選兩個相同週期的信封，移出後須有剩餘預算。');
    return model(x.title+' → '+y.title,L.fmt(n),'budget',()=>{moveLimit(x.id,y.id,n);return [x,y];});
  }
  if(name==='budget_reserve'){
    const b=L.budgets().get('all');
    check(can(b),'請先設定月度總預算');
    const data={reserve:nonnegative(a.reserve),reserveUnit:L.base(),carry:a.carry??!!b.carry,keepFixed:a.keepFixed??!!b.keepFixed,alert:threshold(a.alert??b.alert??80)};
    return model('每月保留 '+L.fmt(data.reserve),[data.keepFixed?'預留固定支出':'僅保留必要支出',data.carry?'結轉':'不結轉','提醒 '+data.alert+'%'].join(' · '),
      'budget',()=>store.update(b.id,data,{label:'調整本月保留額'}));
  }
  if(name==='record_loan'||name==='repay_loan'||name==='accept_claim'){
    const account=resolve(D.sources().filter(can),a.account,'帳戶');
    const data={amount:amt(a.amount,account.currency),date:day(a.date),account:account.id,note:txt(a.note,400)};
    check(data.date<=today(),'請填已發生的交易日期');
    const sub=[account.title,L.fmt(data.amount,account.currency),data.date].join(' · ');
    if(name==='record_loan'){
      const person=txt(a.person,48),due=a.due?day(a.due):null;
      check(person&&['lend','borrow'].includes(a.direction)&&(!due||due>=data.date),'請核對對方、方向與還款日');
      return model((a.direction==='lend'?'借出給':'借入自')+person,sub+(due?' · 到期 '+due:''),'dues',
        ()=>D.recordLoan({...data,person,direction:a.direction,due}));
    }
    if(name==='repay_loan'){
      const loan=resolve(D.loans().filter(can),a.id,'借還紀錄'),n=L.balance(loan);
      check(loan.currency===account.currency&&Math.abs(n)>=data.amount,'請核對幣別及未還金額');
      return model((n>0?'收回 ':'還款 ')+loan.title,sub,'dues',()=>D.repay(loan.id,data));
    }
    const x=resolve(D.claims().filter(e=>allowedExpense(e,ai)),a.id,'報銷紀錄');
    check(account.currency===x.currency&&D.claimOf(x).left>=data.amount,'請核對幣別及未收金額');
    return model('報銷入帳 · '+L.nameOf(x),sub,'dues?t=claims',()=>D.reimburse(x.id,data));
  }
  if(name.startsWith('subscription_')||name==='use_subscription'){
    const x=resolve(S.all().filter(can),a.id,'訂閱');
    if(name==='subscription_resume'){
      check(x.ended,'請指定已取消的本機訂閱');
      return model(x.title,'恢復手動確認扣款。請自行向服務商確認狀態。',x.id,()=>{
        store.tx('恢復本機追蹤',()=>{S.back(x.id);store.update(x.id,{auto:false});});
        return x;
      });
    }
    check(!x.ended,'這筆本機訂閱已結束。');
    if(name==='subscription_end'){
      check(a.confirmed===true,'請先自行取消訂閱，這裡只登記已取消的服務。');
      const until=a.until?day(a.until):null;
      return model(x.title,'僅登記已取消，外部服務不會變更。'+(until?'使用至 '+until:''),x.id,
        ()=>S.cancel(x.id,{until,why:txt(a.note)}));
    }
    if(name==='use_subscription')return model(x.title,'標記今天已使用',x.id,()=>S.used(x.id));
    if(name==='subscription_notice'){
      check(Number.isInteger(a.days)&&a.days>=-1&&a.days<=7,'提醒請選關閉、當日或提前 1 到 7 天。');
      return model(x.title,a.days===-1?'關閉本機提醒':a.days===0?'當日提醒':'提前 '+a.days+' 天提醒',x.id,
        ()=>store.update(x.id,{remind:a.days},{label:'調整續費提醒'}));
    }
    const amount=amt(a.amount,x.currency);
    check(x.amount!==amount,'這已是目前的價格');
    const prices=[...x.prices||[],{at:today(),amount:x.amount,currency:x.currency}].slice(-24);
    return model(x.title,L.fmt(x.amount,x.currency)+' → '+L.fmt(amount,x.currency),x.id,
      ()=>store.update(x.id,{amount,prices},{label:'調整續費金額'}));
  }
  const e=store.get(a.id);
  check(allowedExpense(e,ai)&&L.editable(e)&&!e.bookId&&e.type==='out','請指定一本個人收支中的支出 ID');
  if(name==='new_claim'||name==='claim_sent'){
    const c=D.claimOf(e);
    check(c&&c.available>0,'請核對原交易是否能申請報銷');
    if(name==='claim_sent'){
      check(e.claim&&!e.claim.sent&&c.left>0,'找不到待提交的報銷');
      return model(L.nameOf(e),'登記為已提交，不會寄出申請。','dues?t=claims',()=>D.saveClaim(e.id,{...e.claim,sent:true}));
    }
    const amount=amt(a.amount,e.currency),due=a.due?day(a.due):null,recipient=txt(a.recipient);
    check(!e.claim&&amount<=c.available,'請確認尚未登記，且申請金額不超過原交易餘額。');
    return model(L.nameOf(e),[L.fmt(amount,e.currency),recipient,due].filter(Boolean).join(' · '),'dues?t=claims',
      ()=>D.saveClaim(e.id,{amount,due,recipient,note:txt(a.note,400)}));
  }
  if(name==='expense_tag'){
    const tag=txt(a.tag).replace(/^#/,'').trim();
    check(tag,'請輸入標籤');
    return model(L.nameOf(e),'#'+tag,e.id,()=>store.update(e.id,{tags:[...new Set([...(e.tags||[]),tag])]},{label:'加上交易標籤'}));
  }
  if(name==='project_usage'){
    const modelName=txt(a.model,80);
    check(modelName,'請填寫模型名稱');
    const cost=usageData({costKind:'api',...e.cost,model:modelName,...Object.fromEntries(['input','output','cache','coins'].filter(k=>a[k]!=null).map(k=>[k,a[k]]))});
    return model(L.nameOf(e),modelName+' · 輸入 '+cost.input+' · 輸出 '+cost.output+' · 快取 '+cost.cache+' · 虹幣 '+cost.coins,e.id,
      ()=>store.update(e.id,{cost},{label:'記錄模型用量'}));
  }
  if(name==='journal_entry'){
    const page=store.where('moneyday',x=>x.date===e.date&&!x.bookId)[0];
    const story={id:e.id,text:txt(a.text,500),mood:txt(a.mood,20),place:txt(a.place,80),photos:[]};
    check(story.text&&(!page||can(page)&&!page.stories?.some(x=>x.id===e.id)),'請填寫心得，已有內容請到手帳編輯。');
    return model(L.nameOf(e),[story.text,story.mood,story.place].filter(Boolean).join(' · '),'journal?day='+e.date,()=>{
      const stories=[...page?.stories||[],story];
      return page?store.update(page.id,{stories},{label:'加上心得'}):
        store.create('moneyday',{date:e.date,title:e.date+' 消費手帳',stories},{label:'新增消費心得'});
    });
  }
  throw Error('沒有這個工具');
}
export function preview(name,a,ctx){
  const data=prepare(name,a,ctx);
  return {text:'確認更新本機帳本',items:[{title:data.title,sub:data.sub,icon:'wallet'}]};
}
export function execute(name,a={},ctx){
  if(name==='profit_estimate'){
    check(!L.veiled(),'請先在錢包顯示金額');
    const x=estimate(a);
    check(x,'請核對金額、人數和平台抽成百分比。');
    const lines=['試算未稅餘額 '+L.fmt(x.net),'總成本 '+L.fmt(x.total),'抽成 '+L.fmt(x.commission),
      x.margin!=null?'餘額占營收 '+x.margin.toFixed(1)+'%':'',x.perUser!=null?'每位會員成本 '+L.fmt(x.perUser):''];
    return {message:lines.filter(Boolean).join(' · '),open:'#/ledger/costs',data:x};
  }
  const data=prepare(name,a,ctx),done=data.apply();
  const ids=[...new Set((Array.isArray(done)?done:[done]).map(o=>o?.id).filter(Boolean))];
  return {message:'已記錄 · '+data.title,ids,open:data.open};
}
