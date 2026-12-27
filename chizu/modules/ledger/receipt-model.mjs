import {validDate} from './checks.mjs';
import {resolveCurrency,rounded} from './currencies.mjs';
import {scrubBankText} from './bank-model.mjs';

const clean=v=>typeof v==='string'?scrubBankText(v.trim()).slice(0,60):'';
const positive=n=>(typeof n==='number'||typeof n==='string'&&/^\d+(?:\.\d+)?$/.test(n.trim()))&&+n>0&&+n<=1e12?+n:0;

// 回應必須明確指出是哪一張圖；頁碼缺漏時留給使用者補登，不借用第一張收據。
export function receiptGroups(response,count,{base,today,guess}){
  const groups=Array.from({length:count},()=>[]);
  let skipped=0;
  const rows=Array.isArray(response?.rows)?response.rows:[];
  for(const r of rows.slice(0,100)){
    const page=positive(r?.page)||(r?.page==null&&count===1?1:0);
    const currency=resolveCurrency(r?.currency)||base,amount=rounded(positive(r?.amount),currency);
    if(!Number.isInteger(page)||page<1||page>count||!amount){skipped++;continue;}
    const type=r.type==='in'?'in':'out',shop=clean(r.shop),title=clean(r.title)||shop;
    const items=(Array.isArray(r.items)?r.items:[]).slice(0,60).map(i=>({
      name:clean(i?.name),n:positive(i?.n)||1,amount:rounded(positive(i?.amount),currency)
    })).filter(i=>i.name&&i.amount);
    groups[page-1].push({type,title,shop,amount,currency,items,
      date:validDate(r.date)?r.date:today,
      time:typeof r.time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time)?r.time:null,
      category:guess([shop,title,...items.map(i=>i.name)].join(' '),type)});
  }
  return {groups,skipped:skipped+Math.max(0,rows.length-100)};
}

export function exactItems(r,base){
  return r.type==='out'&&r.items?.length>1&&!r.more&&r.items.every(x=>positive(x?.amount)||x?.amount===0)&&r.items.filter(x=>x.amount>0).length>1&&
    rounded(r.items.reduce((sum,i)=>sum+ +i.amount,0),r.currency||base)===rounded(+r.amount,r.currency||base);
}
