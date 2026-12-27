// 電子發票平台的 M 主檔與 D 品項。只保留發票與消費資訊，不收載具條碼。
import {validDate} from './checks.mjs';
import {scrubBankText} from './bank-model.mjs';

export const invoiceMaxBytes=12*1024*1024;

function calendarDay(raw){
  const value=raw.normalize('NFKC').trim();
  const match=/^(\d{3,4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/.exec(value)
    ||/^(\d{3,4})(\d{2})(\d{2})$/.exec(value);
  if(!match)return null;
  const year=match[1].length===3?Number(match[1])+1911:match[1];
  const d=year+'-'+match[2].padStart(2,'0')+'-'+match[3].padStart(2,'0');
  return validDate(d)?d:null;
}
const number=s=>{
  const text=String(s??'').normalize('NFKC').trim().replace(/^(?:NT)?\$\s*/i,'').replace(/\s*元$/,'');
  if(!/^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,4})?$/.test(text))return null;
  const n=Number(text.replace(/,/g,''));
  return Math.abs(n)<=1e12?n:null;
};
const identifier=s=>{
  const code=String(s||'').normalize('NFKC').toUpperCase().replace(/^([A-Z]{2})-/,'$1');
  return /^[A-Z]{2}\d{8}$/.test(code)?code:'';
};
export function readInvoiceReport(text){
  const invoices=new Map(),details=new Map(),cancelled=new Set(),conflicts=new Set(),duplicated=new Set();
  let invalid=0,omitted=0,repeated=0;
  const lines=String(text).replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  if(lines.length>150000)throw Error('明細超過 15 萬列，請依月份分檔。');
  for(const line of lines){
    const c=line.split('|').map(x=>x.trim());
    if(c[0]==='D'){
      const id=identifier(c[1]),amount=number(c[2]);
      if(!id||amount==null||!c[3]){omitted++;continue;}
      if(!details.has(id))details.set(id,[]);
      details.get(id).push({name:scrubBankText(c[3]).slice(0,80),n:1,amount});
    }else if(c[0]==='M'){
      const id=identifier(c[6]);
      if(!id){invalid++;continue;}
      if(/作廢|註銷|取消|已折讓全額/.test(c[8]||'')){cancelled.add(id);continue;}
      const date=calendarDay(c[3]),amount=number(c[7]);
      if(!date||!(amount>0)||!Number.isInteger(amount)){invalid++;continue;}
      const shop=scrubBankText(c[5]).slice(0,60),vat=/^\d{8}$/.test(c[4])?c[4]:'';
      const prev=invoices.get(id);
      if(prev){
        if(prev.date!==date||prev.amount!==amount||prev.vat!==vat)conflicts.add(id);
        else{repeated++;duplicated.add(id);}
        continue;
      }
      invoices.set(id,{invoice:id,date,amount,vat,shop,items:[]});
    }
  }
  for(const id of cancelled){invoices.delete(id);conflicts.delete(id);}
  for(const id of conflicts)invoices.delete(id);
  for(const [id,list] of details){
    const header=invoices.get(id);
    if(!header){if(!cancelled.has(id)&&!conflicts.has(id))omitted+=list.length;continue;}
    // 檔案可能含同一發票的兩次匯出，明細不合計時保留總額，避免誤拆。
    const same=header.amount===list.reduce((n,i)=>n+i.amount,0);
    if(duplicated.has(id)&&!same&&list.length%2===0&&
      list.slice(list.length/2).every((x,i)=>x.name===list[i].name&&x.amount===list[i].amount)&&
      header.amount===list.slice(0,list.length/2).reduce((n,i)=>n+i.amount,0))
      header.items=list.slice(0,list.length/2);
    else header.items=list;
  }
  return {rows:[...invoices.values()],invalid,omitted,repeated,cancelled:cancelled.size,conflicts:conflicts.size};
}
export const readInvoiceFile=text=>readInvoiceReport(text).rows;
