// 預算、信封與存錢目標只換算顯示值。舊資料不搬動，新增或改過的金額各自記住原幣。
import {currencyIndex,rounded,digits} from './currencies.mjs';

const original=new WeakMap();
export const rawPlan=p=>original.get(p)||p;
export const planKinds=['budget','envelope','fund'];
const good=n=>Number.isFinite(n)&&n>0;
const unitOf=(o,fx)=>o.currency||fx?.origin||fx?.unit;
export const validFX=o=>currencyIndex.has(o?.origin)&&currencyIndex.has(o.unit)&&!!o.rates&&
  typeof o.rates==='object'&&!Array.isArray(o.rates)&&Object.entries(o.rates).every(([c,r])=>currencyIndex.has(c)&&good(r));

// 一單位新幣等於 rate 單位舊幣。只在確認時凍結規劃匯率，日後登錄的個別交易匯率不改寫它。
export function exchange(was,next,rate,market={},prior,date){
  if(!currencyIndex.has(was)||!currencyIndex.has(next)||next===was)throw Error('請選擇其他幣別。');
  if(!good(rate)||!good(1/rate))throw Error('請填入大於零的匯率。');
  const rates={[was]:{r:1/rate,at:date}};
  for(const [c,x] of Object.entries(market)){
    if(c===was||c===next||!currencyIndex.has(c)||!good(x?.r))continue;
    if(!good(x.r/rate))throw Error('請核對換算匯率。');
    rates[c]={r:x.r/rate,at:x.at};
  }
  const planRates={[was]:1/rate};
  if(prior?.unit===was)for(const [c,r] of Object.entries(prior.rates)){
    if(c!==next&&c!==was)planRates[c]=r/rate;
  }
  const plans={unit:next,origin:prior?.origin||was,rates:planRates};
  if(!validFX(plans))throw Error('請核對換算匯率。');
  return {rates,plans};
}

export function priceContext(unit,plans,rates){
  return {unit,origin:plans?.origin||unit,fixed:plans?.unit===unit?plans.rates:{},rates};
}
function factor(c,ctx){
  if(c===ctx.unit)return 1;
  const n=ctx.fixed[c]??ctx.rates?.[c]?.r;
  return good(n)?n:null;
}
export function validDraw(log){
  const units=log?.drawUnits;
  return units==null||log.n<0&&Array.isArray(units)&&units.length>0&&units.length<=currencyIndex.size&&
    units.every(u=>currencyIndex.has(u?.currency)&&Number.isFinite(u.n)&&u.n!==0)&&
    new Set(units.map(u=>u.currency)).size===units.length;
}
function holdings(f,ctx){
  const raw=rawPlan(f), cur=unitOf(raw,ctx), sums=new Map();
  const add=(c,n)=>sums.set(c,(sums.get(c)||0)+n);
  for(const x of raw.logs||[]){
    if(!Number.isFinite(x.n)||!validDraw(x))return null;
    if(x.drawUnits)for(const u of x.drawUnits)add(u.currency,-u.n);
    else add(x.currency||cur,x.n);
  }
  return [...sums].map(([currency,n])=>({currency,n:rounded(n,currency)})).filter(x=>x.n);
}

// 一次取清時，記下被沖銷的原幣合計。否則零位小數幣別可能在切回時產生負餘額。
export function movement(f,n,ctx){
  if(!Number.isFinite(n)||!n||rounded(n,ctx.unit)!==n)throw Error('請核對金額和幣別的小數位數');
  const entry={currency:ctx.unit,n};
  if(n<0){
    const old=savedValue(f,ctx);
    if(old==null||-n>old)throw Error('沒有存這麼多');
    if(-n===old){
      const units=holdings(f,ctx);
      if(units.some(u=>u.currency!==ctx.unit))entry.drawUnits=units;
    }
  }
  return entry;
}
export function savedValue(f,ctx){
  // 先按原幣加總，避免把好幾筆零頭分別四捨五入而算錯進度。
  const subtotals=holdings(f,ctx);
  if(!subtotals)return null;
  let sum=0;
  for(const {currency:c,n} of subtotals){
    const r=factor(c,ctx);
    if(!r)return null;
    sum+=n*r;
  }
  return Number.isFinite(sum)?rounded(sum,ctx.unit):null;
}

export function pricePlan(p,ctx){
  const o=rawPlan(p);
  if(!o||!planKinds.includes(o.kind))return o;
  const cur=unitOf(o,ctx);
  let changed=false,missing=false;
  const value=(amount,unit=cur)=>{
    const r=factor(unit,ctx);
    if(!r||!Number.isFinite(amount)){missing=true;return 0;}
    if(unit!==ctx.unit)changed=true;
    const n=rounded(amount*r,ctx.unit);
    if(!Number.isSafeInteger(Math.round(n*10**digits(ctx.unit))))missing=true;
    return n;
  };
  const patch={};
  if(o.kind==='fund'){
    patch.goal=value(o.goal,o.goalUnit);
    const saved=savedValue(o,ctx);
    if(!(patch.goal>0)||saved==null||saved<0)return null;
  }else{
    patch.amount=value(o.amount,o.amountUnit);
    if(!(patch.amount>0))return null;
    if(o.reserve)patch.reserve=value(o.reserve,o.reserveUnit);
    if(o.extra)patch.extra=Object.fromEntries(Object.entries(o.extra).map(([m,x])=>[m,{...x,amount:value(x.amount,x.currency)}]));
  }
  if(missing)return null;
  if(!changed)return o;
  const view={...o,...patch};
  original.set(view,o);
  return view;
}
