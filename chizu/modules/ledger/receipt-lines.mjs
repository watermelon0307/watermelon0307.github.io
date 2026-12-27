// 本機收據明細。只讀結帳總額以前的商品列；有單價和數量時也驗算乘積。
// 金額和幣別沿用收據總計的判讀，不能從幾個不相干的數字猜一張帳單。
import { digits,resolveCurrency,rounded } from './currencies.mjs';
import { divide } from './apportion.mjs';
import { scrubBankText } from './bank-model.mjs';

const header=/^(?:商品名(?:稱|称)?|品名|品[項项]|明[細细]|[商产產]品|名称|名稱|item|description|product|品目|상품명)(?:\s|數|数|單|单|金|總|总|小|價|价|[|:.,]|$)/i;
const qtyHead=/數量|数量|件數|件数|qty|quantity|点数|수량/i;
const unitHead=/單價|单价|unit(?: price)?|単価|단가/i;
const subtotal=/^(?:小[計计]|商品合[計计]|折扣前|sub\s*total|소계)/i;
const discount=/^(?:整[單单]折[扣抵]|[折優优]惠(?:券|金[額额])?|[折抵]扣(?:金[額额])?|折抵|立減|立减|現折|优惠减免|discount|coupon|値引き?|割引|할인)\s*[:：]?\s*/i;
const extra=/^(?:服務費|服务费|稅額|税[額额]|消費税|加收|稅金|税金|運費|运费|配送費|配送费|vat|tax|sales tax|shipping|service fee|부가세|배송비)\s*[:：]?\s*/i;
// 訂單資訊、信用卡尾號、個人資訊、條碼與對帳數字即使加得起來也不是商品。
const exclude=/(?:卡[片号號別别]|簽單|末[四碼]|尾[號号码碼]|[密代]碼|验证码|認證|[統统]編|统编|[帳账帐]號|账号|戶名|户名|會員|会员|點數|积分|紅利|紅包|儲值|餘[額额]|余额|現金|现金|找零|找[錢钱]|付款|支付|[收交]款|交易|匯率|匯款|轉帳|[收寄]件|信箱|電[話话]|电话|手機|手机|[訂订]單|订单|單號|单号|日期|有效|金[額额]|地[址点點]|收銀|收银|發票|发票|載具|载具|條碼|条码|[稅税]率|[點点]數|餐桌|桌[號号]|店[號号名]|門市|[應应實实]付|數量|数量|買受人|地區|郵遞|[刷簽]卡|信用卡|簽名|統一編號|小費|小费|小計|合計|总计|總計|折扣|折[讓让]|優惠|优惠|www\.|https?:|\b(?:total|subtotal|cash|address|phone|number|order|card|receipt|refund|change|balance|price|net|points?|cashier|terminal|register|invoice|payment|debit|credit|visa|mastercard|account|tax|vat|tender|loyalty|tip|amount|auth|code|otp|pin|cvv|tel|date|coupon|member|discount)\b|[釣預]り|お預|お[釣会]|消費税|合計|決済|電話|会員|レジ|クレジット|현금|결제|영수증|포인트|카드|총액|거스름)/i;
const badName=/[<>@|:#=\\\u0000-\u001f\u007f]|••|[0-9]{4}|(?:\d[- .]?){5}|[¥£€$₩%]|^[-+*]|(?:^|\s)\d+(?:[.,]\d+)?$/;
const hasLetter=/[A-Za-z\u00C0-\u02AF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7A3]/;
const clean=s=>s.trim().replace(/^[•·●・]\s*/,'').replace(/\s+/g,' ');
const tail=/(?:^|\s+)([+-]?\s*(?:(?:NT|US|HK|CN)?[$¥€£₩]\s*)?\d[\d,.]*(?:\s*(?:元|圓|円|원|[a-z]{3}))?)$/i;
const minor=(n,c)=>Math.round(n*10**digits(c));
const equals=(a,b,c)=>Number.isSafeInteger(minor(a,c))&&minor(a,c)===minor(b,c);
function readItem(raw,{quantity,unit,unitFirst,price,currency}){
  const line=clean(raw.replace(/\s*\|\s*/g,' '));
  const last=line.match(tail);
  if(!last||!last.index)return;
  let name=line.slice(0,last.index).trim(),sum=last[1],n=1,rate=null;
  const code=name.match(/\s([a-z]{3})$/i)?.[1];
  if(code&&resolveCurrency(code.toUpperCase())){
    name=name.slice(0,-3).trim();
    sum=code+' '+sum;
  }
  const paid=price(sum);
  if(!paid||paid.signed||paid.currency!==currency)return;
  const calc=name.match(/\s(\d{1,3})\s*(?:件|個|个|本|份)?\s*[@x×*]\s*(\S+)\s*=?$/i);
  const pair=name.match(/\s(\S+)\s+(\S+)$/);
  const single=name.match(/\s[x×*]\s*(\d{1,3})$/i)||name.match(/\s(\d{1,3})\s*(?:件|個|个|本|份)$/)||
    (quantity&&!unit&&name.match(/\s(\d{1,3})$/));
  if(calc||(!single&&quantity&&unit&&pair)){
    const fields=calc||pair;
    const reverse=!calc&&unitFirst;
    const units=fields[reverse?2:1];
    if(!/^\d{1,3}$/.test(units))return;
    n=Number(units);rate=price(fields[reverse?1:2]);
    if(!rate||rate.currency!==currency||rate.signed||!equals(rate.amount*n,paid.amount,currency))return;
    name=name.slice(0,fields.index).trim();
  }else if(single){
    n=Number(single[1]);name=name.slice(0,single.index).trim();
  }else if(quantity||unit)return;
  if(!n||n>999||!name||name.length>48||!hasLetter.test(name)||badName.test(name)||exclude.test(name)||scrubBankText(name)!==name)return;
  return {name,n,amount:paid.amount};
}

export function receiptLines(lines,{amount,currency,price,stop}){
  const end=lines.findIndex(stop);
  if(end<=0)return {};
  const head=lines.slice(0,end).findIndex(s=>header.test(s)&&(qtyHead.test(s)||unitHead.test(s)||/金[額额]|小[計计]|總價|总价|amount|price|total/i.test(s)));
  const quantity=head>=0&&qtyHead.test(lines[head]),unit=head>=0&&unitHead.test(lines[head]);
  const unitFirst=unit&&quantity&&lines[head].search(unitHead)<lines[head].search(qtyHead);
  const items=[];
  let delta=0,summary=false,invalid=false,declared=null;
  for(let index=head+1;index<end;index++){
    const line=lines[index];
    if(subtotal.test(line)){
      const printed=price(line.replace(subtotal,''));
      if(printed){
        if(printed.signed||printed.currency!==currency||declared!=null&&declared!==printed.amount)return {};
        declared=printed.amount;
      }else if(/\d/.test(line))return {};
      summary=true;
      continue;
    }
    const off=line.match(discount),plus=line.match(extra);
    if(off||plus){
      const change=price(line.slice((off||plus)[0].length));
      if(!change||change.currency!==currency||off&&change.signed==='+'||plus&&change.signed&&change.signed!=='+')invalid=true;
      else delta+=minor(change.amount,currency)*(off?-1:1);
      continue;
    }
    if(summary)continue;
    const found=readItem(line,{quantity,unit,unitFirst,price,currency});
    if(!found){
      if(/\d/.test(line)&&(head>=0||/\d\s*[@x×*]\s*\S+\s+.*\d/i.test(line)))return {};
      continue;
    }
    if(items.length===60)return {};
    items.push(found);
  }
  if(items.length<(head>=0?1:2))return {};
  const total=items.reduce((sum,i)=>sum+minor(i.amount,currency),0),paid=minor(amount,currency);
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(paid))return {};
  if(declared!=null&&total!==minor(declared,currency))return {};
  if(total===paid)return {items};
  // 例如小計 165、折扣 15、實付 150。差額有逐字標明才允許使用者選擇如何處理。
  if(invalid||!delta||total+delta!==paid)return {};
  return {items,lineAdjustment:{currency,paid:amount,total:total/10**digits(currency)}};
}

// 只有原始金額、幣別和品項全數對上才提供分攤，改過實付金額就重新核對。
export function adjustedLines(r){
  const a=r.lineAdjustment,c=r.currency;
  if(!a||!r.items?.length||r.type!=='out'||r.transferHint||r.refundOf||r.more||a.currency!==c||a.paid!==Number(r.amount))return;
  const sum=rounded(r.items.reduce((n,it)=>n+it.amount,0),c);
  if(sum!==a.total||a.total===a.paid)return;
  const parts=divide(a.paid,c,r.items.map(i=>i.amount));
  if(parts.size!==r.items.length||[...parts.values()].some(n=>!(n>0)))return;
  return r.items.map((item,i)=>({...item,amount:parts.get(String(i))}));
}
