// 共同願望是大家各自預留的金額，不建立帳戶、轉帳或消費。以逐筆 ID 合併，避免兩人離線存錢互相覆蓋。
import {moneyValue} from './calc.mjs';
import {validAmount,validDate} from './checks.mjs';
import {rounded} from './currencies.mjs';
import {checkedLabel} from './bank-model.mjs';
import {ulid} from '../../core/id.mjs';
import {today} from '../../core/time.mjs';

export const isOwner=b=>!!b&&b.role!=='view'&&b.role!=='edit'&&(b.owner?b.owner===b.me:b.role!=='edit'&&!b.from);
export const localRole=b=>isOwner(b)?'擁有者':b?.role==='view'?'唯讀成員':'編輯者';
const id=x=>typeof x==='string'&&/^[0-9A-Z]{26}$/.test(x);
const check=(ok,msg='請核對共同願望與成員資料。')=>{if(!ok)throw Error(msg);};
export function progressOf(wish,currency){
  const members=new Map();
  for(const {who,n} of wish.logs)members.set(who,rounded((members.get(who)||0)+n,currency));
  const have=rounded([...members.values()].reduce((a,b)=>a+b,0),currency);
  return {members,have,pct:Math.floor(have/wish.target*100),left:Math.max(0,rounded(wish.target-have,currency))};
}
export function goalsData(input,ids,cur){
  if(input==null)return [];
  check(Array.isArray(input)&&input.length<=200);
  const keys=new Set();
  let count=0;
  return input.map(x=>{
    check(id(x?.id)&&!keys.has(x.id)&&Array.isArray(x.logs)&&(!x.due||validDate(x.due)));
    const title=checkedLabel(x.title).slice(0,36),target=validAmount(x.target,cur,rounded);
    check(title&&target===x.target&&(count+=x.logs.length)<=20000);
    keys.add(x.id);
    const logs=x.logs.map(l=>{
      check(id(l?.id)&&!keys.has(l.id)&&ids.has(l.who)&&validDate(l.date)&&Number.isFinite(l.n));
      check(validAmount(Math.abs(l.n),cur,rounded)===Math.abs(l.n));
      keys.add(l.id);
      return {id:l.id,who:l.who,n:l.n,date:l.date};
    });
    const wish={id:x.id,title,target,due:x.due||null,closed:!!x.closed,logs};
    check([...progressOf(wish,cur).members.values()].every(n=>n>=0),'願望有人取出的金額超過存入，請先核對紀錄。');
    return wish;
  });
}
export function mergeGoals(old,fresh,{members,currency,owner}){
  let added=0;
  const byId=new Map(old.map(g=>[g.id,g]));
  for(const w of fresh){
    const local=byId.get(w.id);
    if(!local){
      if(owner){byId.set(w.id,w);added+=1+w.logs.length;}
      continue;
    }
    const known=new Map(local.logs.map(r=>[r.id,r])),logs=local.logs.slice();
    for(const row of w.logs){
      const prior=known.get(row.id);
      if(prior)check(prior.who===row.who&&prior.n===row.n&&prior.date===row.date,'共同願望有重複編號且金額或日期不同，請核對原紀錄。');
      else{logs.push(row);added++;}
    }
    if(owner&&w.closed&&!local.closed)added++;
    byId.set(w.id,{...local,closed:local.closed||owner&&w.closed,logs});
  }
  const result=goalsData([...byId.values()],new Set(members.map(m=>m.id)),currency);
  return {result,added};
}
export function changeGoals(b,wishId,{title,due,amount,mode}){
  const wishes=b.wishes||[],w=wishes.find(x=>x.id===wishId),cur=b.currency;
  check(!b.solo&&b.role!=='view'&&b.members.some(m=>m.id===b.me),'這本帳目前只能查看。');
  const act=mode==='create'||mode==='close';
  check(!act||isOwner(b),'只有擁有者能建立或封存共同願望。');
  let list;
  if(mode==='create'){
    check(checkedLabel(title)&&(!due||validDate(due)),'請填寫願望名稱和正確的目標日期。');
    list=[...wishes,{id:ulid(),title,due,target:validAmount(moneyValue(amount,cur),cur,rounded),logs:[]}];
  }else{
    check(w&&!w.closed,'願望已封存或有變動，請重新查看。');
    let update;
    if(mode==='close')update={...w,closed:true};
    else{
      check(['deposit','withdraw'].includes(mode));
      const n=validAmount(moneyValue(amount,cur),cur,rounded)*(mode==='withdraw'?-1:1);
      update={...w,logs:[...w.logs,{id:ulid(),who:b.me,n,date:today()}]};
    }
    list=wishes.map(x=>x===w?update:x);
  }
  return goalsData(list,new Set(b.members.map(m=>m.id)),cur);
}
