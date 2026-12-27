// 展示一張收據時可包含未指定帳戶的記帳。實際核對銀行流水時仍必須指定帳戶。
import {paperPayments} from './paper-bill.mjs';
import {rounded} from './currencies.mjs';
import {scrubBankText} from './bank-model.mjs';

const tidy=s=>scrubBankText(String(s||'').trim()).replace(/\s+/g,' ').slice(0,120);
const key=s=>String(s||'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
export const hasVoucher=e=>!!(e?.receipt||e?.invoice||e?.items?.length);
export function receiptsOf(rows){
  const all=rows.filter(hasVoucher);
  const payments=paperPayments(all,{allowUnassigned:true}),shown=new Set(),cards=[];
  for(const first of all){
    if(shown.has(first))continue;
    const {records=[first],amount=first.amount}=payments.get(first)||{};
    for(const e of records)shown.add(e);
    cards.push({first,records,amount});
  }
  return cards;
}
export function findVouchers(all,{mode='all',query=''}={}){
  const word=key(query),serial=word.replace(/[-./]/g,'');
  const number=/^(?:[a-z]{0,2})\d{2,}$/.test(serial);
  return all.filter(c=>{
    if(mode==='photo'&&!c.records.some(e=>e.receipt))return false;
    if(mode==='invoice'&&!c.first.invoice)return false;
    if(mode==='lines'&&!c.records.some(e=>e.items?.length))return false;
    if(number&&[c.first.invoice,c.first.date].some(s=>key(s).replace(/[-./]/g,'').includes(serial)))return true;
    return !word||c.records.some(e=>[e.date,e.title,e.invoice,e.shop,e.note,...(e.items||[]).map(x=>x?.name)]
      .some(s=>key(s).includes(word)));
  });
}
export function ticketLines(card){
  return card.records.flatMap(e=>{
    const details=(e.items||[]).filter(i=>i&&tidy(i.name));
    const full=details.length>0&&details.every(i=>Number.isFinite(i.amount)&&i.amount>0)&&
      rounded(details.reduce((a,i)=>a+i.amount,0),e.currency)===e.amount;
    if(!details.length)return [{e,name:tidy(e.title||e.shop),amount:e.amount,n:1,total:true}];
    return details.map(i=>{
      const n=Number.isFinite(i.n)&&i.n>0?i.n:1;
      const amount=Number.isFinite(i.amount)&&i.amount>0?i.amount:null;
      return {e,name:tidy(i.name),amount,n,full};
    });
  });
}
// 同一帳本、同一幣別和完全相同的品名才列入。未分攤的折扣、退款或不完整明細不拿來估算單價。
export function purchases(all,line,returned=()=>false){
  const e=line.e;
  if(!line.full||e.type!=='out'||returned(e))return [];
  const history=[];
  for(const c of all){
    const x=c.first;
    if((x.bookId||null)!==(e.bookId||null)||x.type!=='out'||x.currency!==e.currency||x.secret||x.locked)continue;
    for(const item of ticketLines(c)){
      if(item.full&&key(item.name)===key(line.name)&&!returned(item.e))
        history.push({...item,unit:rounded(item.amount/item.n,x.currency)});
    }
  }
  return history.sort((a,b)=>b.e.date.localeCompare(a.e.date)||String(b.e.time||'').localeCompare(a.e.time||''));
}

// 同一張收據的總額只出現一次。數量有意義、品項完整且相符時才列計算單價。
export function voucherTable(cards,includeInvoice=false){
  const table=[['序號','日期','時間','店家',...(includeInvoice?['發票號碼']:[]),'收支','幣別','單據總額','品名','數量','明細小計','每件均價','核對結果']];
  cards.forEach((card,i)=>{
    const {first,amount}=card;
    const type=first.refundOf?'退款':first.type==='in'?'收入':first.type==='move'?'轉帳':'支出';
    const main=[i+1,first.date,first.time||'',tidy(first.shop),...(includeInvoice?[tidy(first.invoice)]:[]),type,first.currency];
    ticketLines(card).forEach((line,n)=>{
      const status=line.total?'無品項':line.full?'金額吻合':'待核對';
      const unit=line.full?rounded(line.amount/line.n,first.currency):'';
      table.push([...main,n===0?amount:'',line.name,line.total?'':line.n,line.total?'':line.amount??'',unit,status]);
    });
  });
  return table;
}
