// 卡片只是辨識帳戶的標籤。欄位白名單限制可保留的卡片資料。
import {addDays,addMonths,endOfMonth} from '../../core/time.mjs';
import {rounded} from './currencies.mjs';

export const issuers=[
  '臺灣銀行','第一銀行','中國信託','國泰世華','台新銀行','玉山銀行','富邦銀行','永豐銀行','華南銀行',
  '中華郵政','中國工商銀行','招商銀行','中國銀行','中國建設銀行','中國農業銀行','交通銀行','滙豐銀行'
];
export const cardTypes=[
  {v:'debit',label:'儲蓄卡'},{v:'demand',label:'活期存款'},{v:'term',label:'定期存款'},{v:'credit',label:'信用卡'}
];
export const bankType=type=>['bank','card','save'].includes(type);
export const isBank=a=>!!a&&(a.type==='bank'||a.type==='card'||a.type==='save'&&!!a.bank);
export const cardType=a=>cardTypes.find(t=>t.v===(a.type==='card'?'credit':a.bank?.kind))?.label||'儲蓄卡';
const norm=v=>String(v??'').normalize('NFKC').trim();
const pan=/\d(?:[\s.\u200b\u2010-\u2015\u2212\uFF0D-]*\d){11,18}/gu;
const credential=/(?:cvv2?|cvc2?|pin(?:\s*[碼码]|(?=[\d\s:=：]))|otp(?=[\d\s:=：])|(?:verification|security|sms)\s*code|(?:簡訊|短信|手機|手机)?(?:驗證碼|验证码|認證碼|认证码|動態密碼|动态密码|安全碼|安全码)|密碼|密码|password)\s*[：:=為为是\s]*[^\s，,。；;]{3,}/gi;
// 只用等長的全形轉換找出範圍。遮蔽範圍之外保留手帳原文和標點。
function redact(source,pattern){
  const normalized=source.replace(/[０-９Ａ-Ｚａ-ｚ．＝－]/g,c=>c.normalize('NFKC'));
  if(normalized===source)return source.replace(pattern,'••••');
  let out='',last=0;
  for(const match of normalized.matchAll(pattern)){
    out+=source.slice(last,match.index)+'••••';last=match.index+match[0].length;
  }
  return out+source.slice(last);
}
export const scrubBankText=s=>redact(redact(String(s??''),pan),credential);
// 另有些舊檔把付款資料包在額外欄位內。依欄位名稱排除，保留交易參照、尾號與用量統計。
const privateField=/^(?:(?:full|credit|debit|bank|payment|primary)?card(?:number|num|no|pan|cvv2?|cvc2?|code|pin|securitycode)|(?:bank|onlinebanking|login|card|internetbanking)?(?:password|passwd|passcode|pwd)|pan|cvv2?|cvc2?|cidcode|pin(?:code)?|otp(?:code)?|sms(?:otp|code|verificationcode)|securitycode|verificationcode|banklogin|bankcredentials|accesstoken|refreshtoken|(?:完整|銀行|银行|信用|金融|儲蓄|储蓄)?卡[號号]|(?:網銀|网银|銀行|银行|登入|登錄|登录)?密[碼码]|(?:簡訊|短信|手機|手机|動態|动态)?(?:驗證|验证|安全|認證|认证)[碼码])$/;
const textField=/^(title|note|description|targetreference|targetinvoice|merchant|recipientname|payee|bankmemo|memo|supplement|shop|remark|remarks|text|name|caption|place|tags|mood|subject|label|categorypath)$/;
const fieldKey=name=>name.normalize('NFKC').toLowerCase().replace(/[\s._-]/g,'');
const privateKey=name=>privateField.test(fieldKey(name))||['__proto__','constructor','prototype'].includes(name);
// 個人分帳以稱呼作為索引。不能把稱呼當作敏感欄位略過，否則整筆的分攤比例會改變。
export function memberIssue(value,others=[],personal=false){
  const name=String(value??'').trim();
  if(!name)return '名字還沒填';
  if(name.length>12||personal&&privateKey(name))return '請改用 12 字以內的其他稱呼。';
  if(others.includes(name)||personal&&['我','me'].includes(name))return '已經有這個名字了';
  try{checkedLabel(name);}catch(e){return e.message;}
  return '';
}
export function safeFields(value,{backup=false}={}){
  function clean(v,field,depth){
    if(typeof v==='string'&&backup&&textField.test(field))return scrubBankText(v);
    if(!v||typeof v!=='object')return v;
    if(depth>36)throw Error('請確認錢包資料的格式。');
    if(Array.isArray(v))return v.map(x=>clean(x,field,depth+1));
    if(Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null)return v;
    const out={};
    for(const [name,item] of Object.entries(v)){
      const key=fieldKey(name);
      if(privateKey(name)){
        if(field==='parts'||field==='payments')throw Error('請改用 12 字以內的其他稱呼。');
        continue;
      }
      if(field==='parts'||field==='payments')checkedLabel(name);
      if(/^(?:creditcard|bank|card|paymentcard)$/.test(field)&&['number','num','no','login','auth'].includes(key))continue;
      out[name]=clean(item,key,depth+1);
    }
    return out;
  }
  return clean(value,'',0);
}
export function checkedLabel(v){
  const s=norm(v);
  if(scrubBankText(s)!==s)throw Error('請移除卡號或驗證資料。只能另外填寫卡片尾號。');
  return s;
}
export function bankFields(type,bank){
  if(!bankType(type)||!bank)return null;
  const issuer=checkedLabel(bank.issuer).slice(0,40),last4=norm(bank.last4);
  if(last4&&!/^\d{4}$/.test(last4))throw Error('卡片尾號只能填最後四個數字，亦可留空。');
  const kind=type==='card'?'credit':cardTypes.slice(0,3).some(k=>k.v===bank.kind)?bank.kind:type==='save'?'term':'debit';
  const remind=Number(bank.remind??3);
  if(type==='card'&&(!Number.isInteger(remind)||remind<0||remind>31))throw Error('提醒請設為 0 至 31 天。');
  return {issuer,last4,kind,...(type==='card'&&{remind:bank.remind===false?false:remind})};
}
export const masked=(a,full=false)=>/^\d{4}$/.test(a?.bank?.last4||'')?(full?'•••• •••• •••• ':'•••• ')+a.bank.last4:'';
export const linkedId=a=>a?.cardGroup||a?.id;
export const bankLabel=(a,translate=s=>s)=>[translate(cardType(a)),masked(a)].filter(Boolean).join(' · ');

// 每期分別用原定結帳日計算，避免 2 月之後日子漂到 28 日。
export function cycleDate(ref,n,offset=0){
  if(!Number.isInteger(+n)||n<1||n>31)return null;
  const first=addMonths(ref.slice(0,7)+'-01',offset);
  const date=first.slice(0,8)+String(n).padStart(2,'0');
  const limit=endOfMonth(first);
  return date>limit?limit:date;
}
export function cycle(a,date,ago=0){
  const end=cycleDate(date,a.close);
  if(!end)return null;
  // 結帳日當天仍可能有新消費，次日才視為已出帳。
  const last=cycleDate(date,a.close,(end>=date?-1:0)-ago);
  const next=cycleDate(last,a.close,1),from=addDays(cycleDate(last,a.close,-1),1);
  const candidate=cycleDate(last,a.due);
  const due=candidate&&candidate<=last?cycleDate(last,a.due,1):candidate;
  return {from,last,next,due};
}
export function statementOf(a,date,closing,transactions,ago=0){
  const period=cycle(a,date,ago);
  if(!period)return null;
  const {from,last,next}=period;
  const cash=n=>rounded(n,a.currency||'TWD');
  let paid=0,credits=0,refunds=0,purchases=0,repayments=0,extra=0,fresh=0,fees=0,miss=0;
  const lines=[],after=[];
  for(const t of transactions){
    if(t.date<from||t.date>date||t.date>next)continue;
    const recent=t.date>last;
    if(!Number.isFinite(t.value)){miss++;continue;}
    (recent?after:lines).push(t);
    if(recent){
      extra+=t.value;
      if(t.value>0){
        if(t.type==='move')paid+=t.value;
        else credits+=t.value;
      }
    }else if(t.value>0){
      if(t.type==='move')repayments+=t.value;
      else refunds+=t.value;
    }else{
      purchases-=t.value;
      if(t.fee)fees-=t.value;
    }
  }
  const owed=cash(Math.max(0,-closing)),left=cash(Math.max(0,owed-paid-credits)),now=cash(Math.max(0,-closing-extra));
  fresh=cash(Math.max(0,now-left));
  return {...period,owed,left,now,fresh,paid:cash(paid),credits:cash(credits),refunds:cash(refunds),
    repayments:cash(repayments),purchases:cash(purchases),fees:cash(fees),miss,lines,after};
}
