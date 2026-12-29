// 口述「總共」是核對用的數字。只取獨立的合計，保留「兩杯咖啡一共 80 元」這類品名。
import {itemNumber} from './entry-number.mjs';
import { amounts, cnAmount } from '../../text/numbers.mjs';
import { digits, resolveCurrency } from './currencies.mjs';

const marker=/(?:共|[總总](?:金[額额]|[開开][銷销]|支出|收入|花[費费]|消[費费])|[總总合小][計计]|\b(?:grand )?total\b|총액|합계)/i;
const label=/(?:(?:以上|上述|這|这)?\s{0,3}([零〇一二兩两三四五六七八九十百\d]{1,6})\s*[筆笔項项]\s*)?(?:[總总]共|[總总](?:金[額额]|[開开][銷销]|支出|收入|花[費费]|消[費费])|[總总合小][計计]|一共|共[計计]?|\b(?:grand )?total\b|총액|합계)\s*(?:花費|花费|花|支出|收入|消費|消费|付款)?\s*(?:了|是|為|为|is)?\s*[:=]?\s*([^\n]{1,44})$/i;
const numeric=/^(?:(nt\$|us\$|hk\$|cn¥|jp¥|[a-z]{3}|[$¥€£₩]|新[台臺]幣|人民[幣币]|美[金元]|日幣)\s*)?(\d{1,12}(?:\.\d{1,3})?|[零〇一二兩两三四五六七八九十百千萬万億亿]{1,24})\s*(塊錢|块钱|[塊块元圓圆円]|[台臺]幣|人民[幣币]|美[金元]|日[圓圆元幣币]|港[幣币元]|[歐欧]元|[韓韩][元幣币]|[a-z]{3}|원)?$/i;
const detailEnd=/(?:\d|[零〇一二兩两三四五六七八九十百千萬万])\s*(?:元|塊錢?|块钱?|圓|圆|円|美元|美金|日圓|日幣|港元|원)?$/;
function endsWithPrice(head){
  if(!head||detailEnd.test(head))return true;
  // 「買了一杯六十五元的奶茶總共…」最後一筆的品名可能在金額後面。
  const last=amounts(head).at(-1);
  return !!last&&/^的[\p{L}\d ]{1,20}$/u.test(head.slice(last.span[1]).trim());
}
const price=(s,base)=>{
  const n=/^([零〇一二兩两三四五六七八九十百\d]{1,6})\s*[筆笔項项]\s*[:=]?\s*(.*)$/.exec(s);
  if(n){
    const count=/^\d+$/.test(n[1])?Number(n[1]):cnAmount(n[1]);
    const rest=n[2]?money(n[2],base):{};
    return rest&&count>0?{...rest,count}:null;
  }
  return money(s,base);
};
const money=(s,base)=>{
  const m=numeric.exec(s);
  if(!m)return null;
  const amount=/^\d/.test(m[2])?Number(m[2]):cnAmount(m[2]);
  if(!Number.isFinite(amount)||amount<0)return null;
  const mark=m[1]||m[3];
  if(!mark)return {amount};
  let currency=resolveCurrency(mark)||amounts(s)[0]?.currency;
  if(mark==='원')currency='KRW';
  if(base==='CNY'&&/^(?:[元圆圓塊块¥]|[塊块][錢钱])$/.test(mark))currency=base;
  if(mark==='$'&&['USD','HKD','SGD','CAD','AUD'].includes(base))currency=base;
  return currency?{amount,currency}:null;
};

// 只處理金額及標點的全形字元。保留原本的品名，例如「印刷 ①」。
const normalize=text=>text.replace(/[０-９．，：＝＄￥]/g,x=>x.normalize('NFKC')).replace(/(\d),(?=\d{3}(?!\d))/g,'$1');
const trailing=/\s*(?:[（(](?:現金|现金|刷卡|已付|付現|轉帳|转账)[）)]|(?:請|请)?(?:幫|帮|替)我(?:記帳|记账|記下來|记下来|記一下|记一下))\s*$/;
function declared(s,base){
  const hit=marker.test(s)&&label.exec(s);
  if(!hit)return null;
  const head=s.slice(0,hit.index).trimEnd();
  if(!endsWithPrice(head))return null;
  const raw=hit[2].trim().replace(trailing,'').replace(/([元圓圆塊块])整$/,'$1');
  const suffix=/^(.+?)\s*(?:共|[總总]共)?\s*([零〇一二兩两三四五六七八九十百\d]{1,6})\s*[筆笔項项]$/.exec(raw);
  const stated=price(raw,base)||suffix&&money(suffix[1],base);
  if(!stated)return null;
  const count=hit[1]||suffix?.[2];
  if(count&&stated.count==null)stated.count=/^\d+$/.test(count)?Number(count):cnAmount(count);
  return {head,stated};
}
export function standaloneTotal(text,base){
  const part=declared(normalize(text).trim(),base);
  return part&&!part.head?part.stated:null;
}
const detailPrice=/(?:\d{1,12}(?:\.\d{1,3})?(?![\d.])|[十百千萬万][零〇一二兩两三四五六七八九]{0,10}(?![零〇一二兩两三四五六七八九十百千萬万]))(?!\s*(?:杯|瓶|碗|盒|件|份|張|本|包|袋|顆|筆|笔|項|项|天|日|年|月|號|分鐘|小時))|[一二兩两三四五六七八九]\s*[元塊块圓圆]/;

// 「A4 紙，共 60 元」只有一筆。不要用型號或數量去對合計。
function hasDetailPrice(s){
  const label=s.replace(/\d+(?:\.\d+)?/g,(token,i)=>itemNumber(s,i,i+token.length)?'□':token);
  return detailPrice.test(label);
}

// 拆出的是數字、幣別和筆數。核對資訊不寫進任何一筆交易。
export function splitTotal(text,base='TWD',keepLines=false){
  if(!marker.test(text)&&!/[=＝]/.test(text))return null;
  const parts=[],totals=[];
  const normalized=normalize(text);
  // 有品名的加法清單才視為支出明細。一般算式、正負號記帳與等式問答維持原意。
  const equation=/^([^=\n]+)=\s*([^=\n]{1,44})$/u.exec(normalized);
  if(equation){
    const entries=equation[1].split(/[+＋]/).map(s=>s.trim());
    const stated=money(equation[2].trim(),base);
    if(stated&&entries.length>1&&entries.some(s=>/早餐|午餐|晚餐|飲料|饮料|交通|搭車|車費|元|塊|块|[$¥]/.test(s))&&entries.every(s=>/^(?:[\p{Script=Han}A-Za-z]+)\s*[$¥]?\s*\d+(?:\.\d{1,3})?\s*(?:元|塊|块|美元|日圓)?$/u.test(s)))
      return {text:entries.join('，'),totals:[stated]};
  }
  // 逐行核對時，只移去合計本身。保留空行與原行號，避免把前一行的品名接到下一行的價格。
  const lines=[];
  for(const line of normalized.split('\n')){
    const start=parts.length;
    for(const part of line.split(/[，,、；;。！!]+/)){
      const s=part.trim();
      if(!s)continue;
      const partTotal=declared(s,base);
      if(!partTotal){parts.push(s);continue;}
      if(partTotal.head)parts.push(partTotal.head);
      totals.push(partTotal.stated);
    }
    if(keepLines)lines.push(parts.slice(start).join('，'));
  }
  // 「午餐，總共 80」沒有可供核對的明細，仍是單筆。
  if(!totals.length||!parts.some(hasDetailPrice))return null;
  const details=keepLines?lines.join('\n'):parts.join('，');
  if(totals.length===2&&totals.filter(t=>t.amount!=null).length===1&&totals.filter(t=>t.count!=null).length===1)
    return {text:details,totals:[{...totals[0],...totals[1]}]};
  return {text:details,totals};
}

// 比對原幣的最小單位，不用今日匯率，也不能把退款、轉帳和支出相加。
export function checkTotal(totals,items,base){
  if(!totals?.length)return null;
  if(totals.length>1)return {problem:'原句有多個合計，請分段核對。'};
  const [{amount,currency,count}]=totals;
  if(amount==null)return {count,onlyCount:true,match:count===items.length};
  const unit=currency||items[0]?.currency||base;
  const result={amount,unit,count};
  if(!items.length)return {...result,problem:'請先選取要核對的明細。'};
  if(items.some(r=>r.type==='move'||r.refundOf||r.transferHint||(r.type||'out')!==(items[0].type||'out')))
    return {...result,problem:'交易類型不同，請分開核對。'};
  if(items.some(r=>(r.currency||base)!==unit))
    return {...result,problem:'幣別不同，請分開核對。'};
  const scale=10**digits(unit);
  const minor=n=>Math.round(n*scale);
  if(minor(amount)/scale!==amount)return {...result,problem:'請核對原句合計的小數位數。'};
  const sum=items.reduce((n,r)=>n+minor(r.amount),0);
  const delta=(sum-minor(amount))/scale;
  return {...result,delta,sum:sum/scale,match:delta===0&&(!count||count===items.length)};
}
