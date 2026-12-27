// 每筆代墊、每個品項、分帳和退款都取相同的幣別最小單位，避免尾數不一致。
import { digits, rounded } from './currencies.mjs';

// 已指定的金額也會作為退款的權重。先把十進位數寫成同一尺度，再整除；
// 直接乘浮點權重，即使精確指定每一份，也可能把一分錢移到另一個人身上。
function weightsOf(rows) {
  if(rows.every(([,v])=>Number.isSafeInteger(+v)))return rows.map(([,v])=>BigInt(+v));
  const values=rows.map(([,v])=>{
    const [body,power]=String(+v).split('e'),[whole,fraction='']=body.split('.');
    return {n:BigInt(whole+fraction),exponent:Number(power||0)-fraction.length};
  });
  const lowest=values.reduce((a,b)=>Math.min(a,b.exponent),0);
  return values.map(({n,exponent})=>n*10n**BigInt(exponent-lowest));
}
export function divide(amount, currency, parts) {
  const rows=Object.entries(parts||{}).filter(([,v])=>Number.isFinite(+v)&&+v>0);
  const scale=10**digits(currency), total=Math.round(amount*scale);
  if(!rows.length||!(amount>0)||!Number.isSafeInteger(total))return new Map();
  if(rows.length===1)return new Map([[rows[0][0],total/scale]]);
  const weights=weightsOf(rows),sum=weights.reduce((s,v)=>s+v,0n);
  const minor=weights.map(v=>Number(BigInt(total)*v/sum));
  const rest=total-minor.reduce((a,b)=>a+b,0);
  return new Map(rows.map(([k],i)=>[k,(minor[i]+(i<rest?1:0))/scale]));
}
export function byItem(lines,currency) {
  const parts=new Map();
  for(const line of lines||[]) {
    const weights=Object.fromEntries((line.members||[]).map(k=>[k,1]));
    for(const [k,n] of divide(line.amount,currency,weights))parts.set(k,rounded((parts.get(k)||0)+n,currency));
  }
  return Object.fromEntries(parts);
}
export function exact(parts,amount,currency){
  const a=Object.values(parts||{}).map(Number), scale=10**digits(currency);
  return amount>0 && Number.isSafeInteger(Math.round(amount*scale)) && amount===rounded(amount,currency) &&
    a.length>0 && a.every(n=>Number.isFinite(n)&&n>=0&&n===rounded(n,currency)) &&
    a.reduce((x,y)=>x+Math.round(y*scale),0)===Math.round(amount*scale);
}
export function validSplit(v,amount) {
  const s=v.split;
  if(!s)return true;
  const c=v.currency, a=Object.values(s.parts||{});
  if(!a.some(n=>n>0)||a.some(n=>!Number.isFinite(+n)||n<0))return false;
  if(s.payments&&!exact(s.payments,amount,c))return false;
  if(s.mode==='amount')return exact(s.parts,amount,c);
  if(s.mode!=='items')return ['even','ratio'].includes(s.mode);
  if(!s.lines?.length||s.lines.some(l=>!l.name?.trim()||!l.members?.length||!(l.amount>0)))return false;
  if(!exact(s.lines.map(l=>l.amount),amount,c))return false;
  const expected=byItem(s.lines,c);
  return exact(s.parts,amount,c)&&Object.entries(expected).every(([k,n])=>Number(s.parts[k])===n);
}

// 匯率可能產生更小的尾數。先讓所有成員的淨額加起來為零，再規劃轉帳。
function members(net,scale) {
  const all=[...net].map(([id,v])=>({id,n:Math.floor(v*scale),rest:v*scale-Math.floor(v*scale)}));
  const gap=-all.reduce((s,x)=>s+x.n,0);
  if(gap>=0&&gap<=all.length){
    for(const x of [...all].sort((a,b)=>b.rest-a.rest).slice(0,gap))x.n++;
  }else for(const x of all)x.n=Math.round(net.get(x.id)*scale);
  return all.filter(x=>x.n);
}
// 把可以各自結清的人分組。每組 k 人只需要 k−1 筆，最多組就能保證最少筆數。
// 若同時有 16 人以上未結清，避免佔用大量記憶體，改用依金額配對的方式。
function groups(a){
  if(a.length>15||a.length<4)return [a];
  const end=(1<<a.length)-1;
  const totals=new Float64Array(end+1), count=new Uint8Array(end+1), prev=new Uint8Array(end+1);
  for(let mask=1;mask<=end;mask++){
    const one=mask&-mask;
    totals[mask]=totals[mask^one]+a[31-Math.clz32(one)].n;
    let best=-1;
    for(let m=mask;m;m&=m-1){
      const bit=m&-m, n=count[mask^bit];
      if(n>best){best=n;prev[mask]=31-Math.clz32(bit);}
    }
    count[mask]=best+(totals[mask]===0?1:0);
  }
  if(count[end]<2||totals[end])return [a];
  const out=[];let current=[];
  for(let k=end;k;){
    const i=prev[k];current.push(a[i]);k^=1<<i;
    if(!totals[k]){out.push(current);current=[];}
  }
  return out;
}
export function transfers(net,precision=true) {
  const scale=10**(typeof precision==='string'?digits(precision):precision?0:2);
  const out=[];
  for(const group of groups(members(net,scale))) {
    const up=group.filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
    const down=group.filter(x=>x.n<0).sort((a,b)=>a.n-b.n);
    while(up.length&&down.length){
      const n=Math.min(up[0].n,-down[0].n);
      out.push({from:down[0].id,to:up[0].id,amount:n/scale});
      up[0].n-=n;down[0].n+=n;
      if(!up[0].n)up.shift();
      if(!down[0].n)down.shift();
    }
  }
  return out;
}
