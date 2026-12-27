import {solve} from './calc.mjs';
import {digits} from './currencies.mjs';
// 先逐一驗證純數字，再用共用十進位運算處理時薪、匯率等高於幣別精度的單價。
const calculate=(expr,cur)=>solve(expr,digits(cur));
import {monthHours} from './work-hours.mjs';
const text=v=>String(v??'').trim()||'0';
const number=(v,empty=null)=>v==null||String(v).trim()===''?empty:/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(v).trim())&&Number(v)<=1e12?Number(v):null;
const valid=n=>Number.isFinite(n)&&n>=0&&n<=1e12;

// 在最後一步才依幣別四捨五入。不同包裝的單價先用原始精度比較。
export function incomeOf({hours,minutes,wage,bonus,fee},currency){
  const h=number(hours,0),m=number(minutes,0),w=number(wage),b=number(bonus,0),f=number(fee,0);
  if(![h,m,w,b,f].every(valid)||h+m/60>monthHours||m>=60||!Number.isInteger(m)||h+m/60<=0||w<=0)return null;
  const rate=text(wage),gross=calculate(`${text(hours)}*${rate}+${m}*${rate}/60+${text(bonus)}`,currency);
  const cost=calculate(text(fee),currency);
  if(!valid(gross)||!valid(cost)||cost>gross)return null;
  return {gross,fee:cost,net:calculate(gross+'-'+cost,currency),hours:h+m/60,wage:w,bonus:b};
}
export function discountOf({price,off,less},currency){
  const p=number(price),n=number(off),l=number(less,0);
  if(![p,n,l].every(valid)||!p||n>100)return null;
  const full=text(price),due=Math.max(0,calculate(`${full}-${full}*${text(off)}/100-${text(less)}`,currency));
  return valid(due)?{due,save:calculate(calculate(full,currency)+'-'+due,currency)}:null;
}
export function compareUnit({a,b,x,y}){
  const [pa,pb,qa,qb]=[a,b,x,y].map(v=>number(v));
  if(![pa,pb,qa,qb].every(v=>v>0))return null;
  const A=pa/qa,B=pb/qb;
  if(!valid(A)||!valid(B))return null;
  return {A,B,cheaper:Math.abs(A-B)<1e-10?'':A<B?'A':'B',diff:100*(1-Math.min(A,B)/Math.max(A,B))};
}
export function fxOf({amount,rate},to){
  const n=number(amount),r=number(rate);
  const result=valid(n)&&r>0&&valid(n*r)?calculate(text(amount)+'*'+text(rate),to):null;
  return valid(result)?result:null;
}
