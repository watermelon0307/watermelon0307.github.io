import {scrubBankText} from './bank-model.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { dateIn,numIn } from './columns.mjs';
import { resolveCurrency } from './currencies.mjs';
import * as L from './data.mjs';

export const editableColumns=['date','amount','debit','credit','currency','rate'];

// 涵蓋單一正負金額欄、獨立借貸欄及明列收支的帳單，未知幣別不套用本幣。
export function toEntries(rows,map,options,preview) {
  // 一般 CSV 或 JSON 不一定對應某個平台的設定。
  const {currency=L.base(),account=null,order,decimalComma=false,sign='auto',rates={},card=false,refund:refundFile=false,signedType=false,skipTransfer=false,bookId=null,reconcile=false}=options??{};
  const read=(r,k)=>map[k]>=0?String(r[map[k]]??'').trim():'';
  const all=rows.map(r=>numIn(read(r,'amount'),decimalComma));
  // 一列的正負號修正不能反轉其他列。沿用未修正前的整份帳單判斷。
  const signed=preview?.signed??(sign==='signed'||(sign==='auto'&&!(map.type>=0)&&all.some(n=>n<0)&&all.some(n=>n>0)));
  const project=bookId&&store.get(bookId)?.financeProject;
  const enabled=L.accounts().filter(a=>!L.isPoint(a.currency)&&a.type!=='due');
  const accounts=new Map();
  for(const a of enabled){
    const name=titleOf(a);
    accounts.set(name,accounts.has(name)?null:a);
  }
  if(account&&!enabled.some(a=>a.id===account))throw Error('找不到要匯入的帳戶');
  if(bookId){
    const b=store.get(bookId);
    if(b?.kind!=='lbook'||b.archived||b.role==='view'||!b.solo||!L.editable({bookId}))throw Error('請確認帳本是否可以編輯');
  }
  const categories=['in','out'].flatMap(type=>L.cats(type).map(c=>[type+'|'+c.name,c.id]));
  const categoryIds=new Map(categories);
  // 修正視窗只核對日期和數字。完整預覽才需要從歷史紀錄判斷分類。
  let classify;
  const guess=(title,type)=>preview?.validateOnly||!title?null:(classify??=L.classifier(bookId))(title,type);
  // 來源留在預覽資料旁，絕不放到要入帳或暫存的物件上。
  const out=[], problems=[],sources=[],positions=[],categoryTitles=new Map();
  rows.forEach((row,i)=>{
    const patch=preview?.edits?.get(i);
    const g=k=>{
      const value=patch&&map[k]>=0&&editableColumns.includes(k)&&Object.hasOwn(patch,k)?String(patch[k]).trim():read(row,k);
      if(['reference','origin','invoice','targetReference','targetInvoice'].includes(k))return scrubBankText(value)===value?value:'';
      return ['title','shop','note','tags','cat'].includes(k)?scrubBankText(value):value;
    }, fail=why=>problems.push({row:i+2,why});
    const date=dateIn(g('date'),order);
    if(!date)return fail('無法判讀日期');
    let n=patch?.amount!=null?numIn(g('amount'),decimalComma):all[i], t=g('type');
    const explicit=g('title'), shop=g('shop'), title=explicit||shop, cat=g('cat'), source=g('account');
    // 兩個獨立欄位即使同名，日後也能分開修改。商家代填或同一欄重複對應時沿用舊行為。
    const named=explicit&&map.title!==map.cat;
    const payment=card&&/^(payment|payment received|還款|还款|繳款|自動扣繳)$/i.test(t);
    const moved=/轉帳|转账|不計收支|不计收支|^move$|internal transfer|^transfer$|^xfer$/i.test(t)||skipTransfer&&/^transfer\s*:/i.test(title);
    if(!reconcile&&payment)return fail('繳款不重複列入支出');

    if(!reconcile&&moved)return fail('轉帳請開啟「先對帳」核對兩端');
    if(!(map.amount>=0)){
      const debit=numIn(g('debit'),decimalComma), credit=numIn(g('credit'),decimalComma);
      if(debit&&credit)return fail('收支兩欄都有金額');
      n=debit||credit;
      t=debit?'支出':credit?'收入':t;
    }
    if(!n||!Number.isFinite(n)||Math.abs(n)>1e12)return fail('無法判讀金額或超出範圍');
    const code=g('currency'), raw=g('amount')||g('debit')||g('credit');
    const token=/(?:NT|US|HK|CN)\$|[€£₩]|[A-Z]{3}/i;
    // 單改數字時沿用原幣。使用者明填的幣別或新幣別符號優先。
    const prior=patch&&(read(row,'amount')||read(row,'debit')||read(row,'credit'));
    const priorSymbol=prior?.match(token)?.[0];
    const symbol=raw.match(token)?.[0]||(priorSymbol&&resolveCurrency(priorSymbol)?priorSymbol:null);
    const cur=code?resolveCurrency(code):symbol?resolveCurrency(symbol):currency;
    if(!cur)return fail('無法辨識幣別');
    const amount=L.round(Math.abs(n),cur);
    if(amount===0)return fail('小於幣別最小單位');
    const hint=!!(reconcile&&(payment||moved||/轉入|轉出|转入|转出|^transfer/i.test(t)));
    const refund=!hint&&(refundFile||(card&&(n<0||/^credit$/i.test(t)))||/退款|退費|退费|退货|退貨|refund|reversal|返金/i.test(t+' '+cat+' '+title)&&!/^(支出|out|debit|DR)$/i.test(t));
    const income=!card&&/收入|income|入帳|存入|^credit$|^CR$|^in$|收款|^转入$|^轉入$/i.test(t);
    const type=payment||hint&&(n>0&&signed||/轉入|转入|^in|^credit/i.test(t))||refund||income||(!card && (!t||signedType) && ((signed && n>0) || sign==='income' || (sign==='auto' && /^\+/.test(g('amount')))))?'in':'out';
    const group=refund?'out':type, found=categoryIds.get(group+'|'+cat);
    const clock=/(?:^|[T ])([01]?\d|2[0-3]):([0-5]\d)/;
    const h=clock.exec(g('time')||g('date'))||(!g('time')&&patch?.date?clock.exec(read(row,'date')):null);
    const acc=accounts.get(source);
    // 財務軟體匯出的一行式轉帳必須有明確的兩個帳戶。只允許先放入待確認。
    const move=moved&&reconcile&&g('to');
    const target={};
    if(move){
      const from=account?enabled.find(a=>a.id===account):acc,to=accounts.get(move);
      if(project||!from||!to||from.hide||to.hide||from===to||from.currency!==cur||
        (account&&source&&acc!==from))return fail('請核對轉出、轉入帳戶與幣別');
      const targetCur=g('targetCur')?resolveCurrency(g('targetCur')):to.currency;
      const targetAmount=g('targetAmount')?numIn(g('targetAmount'),decimalComma):to.currency===cur?amount:null;
      const targetDate=g('targetDate')?dateIn(g('targetDate'),order):date;
      if(targetCur!==to.currency||!targetDate||!(targetAmount>0&&targetAmount<=1e12)||
        L.round(targetAmount,targetCur)!==targetAmount||targetCur===cur&&targetAmount!==amount)
        return fail('請核對實際到帳的金額、幣別和日期');
      Object.assign(target,{to:to.id,targetDate,
        ...(targetCur!==cur&&{targetCur,targetAmount}),
        ...(g('targetReference')&&{targetReference:g('targetReference').slice(0,100)}),
        ...(g('targetInvoice')&&{targetInvoice:g('targetInvoice').slice(0,40)})});
    }
    const rateOk=!g('rateTo') || resolveCurrency(g('rateTo'))===L.base();
    if(!rateOk&&patch?.rate)return fail('換算目標不是 '+L.base()+'，請檢查換算幣別欄位');
    // 不先用今天的常用匯率填滿待配對退款。配對後才能決定是否沿用原單匯率。
    const fallback=refund&&g('origin')?null:L.rateFor(cur);
    const rate=g('rate')&&rateOk?numIn(g('rate'),decimalComma):rates[cur]?Number(rates[cur]):fallback;
    if(g('rate') && rateOk && !rate)return fail('無法判讀匯率');
    if(cur!==L.base() && rate!=null && (!Number.isFinite(rate)||!(rate>0)))return fail('匯率需大於零');
    if(row.excelSource)sources[out.length]=row.excelSource;
    if(preview)positions.push(i);
    out.push({type:move?'move':type,...target,date,time:h?h[1].padStart(2,'0')+':'+h[2]:null,amount,currency:cur,
      ...(rate>0&&cur!==L.base()&&{rate,rateTo:L.base()}),
      category:move?null:found||cat.slice(0,60)||guess(title,group)||null,title:!named&&title===cat?'':title.slice(0,60),
      note:g('note').slice(0,500),account:project?null:account||acc?.id||null,...(project&&{projectId:project}),
      ...(hint&&!move&&{transferHint:true}),...(bookId&&{bookId}),...(refund&&g('origin')&&{originalRef:g('origin').slice(0,100)}),
      ...(refund&&{refundOf:'external'}),
      ...(shop&&{shop:shop.slice(0,40)}),...(g('reference')&&{reference:g('reference').slice(0,100)}),
      ...(g('invoice')&&{invoice:g('invoice').slice(0,40)}),
      ...(g('tags')&&{tags:[...new Set(g('tags').split(/[、,，;；|]+/).map(x=>x.trim()).filter(Boolean))]})
    });
    // 舊版曾省略和分類相同的名稱。只在這次預覽留下查重對照，不寫入交易。
    if(preview&&named&&title===cat&&!move){
      const item=out.at(-1);
      categoryTitles.set(item.type+'|'+item.category,item.title);
    }
  });
  return {out,bad:problems.length,problems,...(sources.length&&{sources}),...(preview&&{positions,signed}),...(categoryTitles.size&&{categoryTitles})};
}
