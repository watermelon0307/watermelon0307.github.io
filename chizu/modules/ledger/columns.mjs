import { layoutOf } from './layouts.mjs';
// 每個欄位最多分配一次。先比完整標題，最後才用模糊比對，避免把「交易類型」當成支付寶的「收/支」。
export const fields=[
 ['date','日期',/^(交易時間|交易时间|交易日期|日期|date|timestamp|消费时间|建立時間|訂單日期|付款日期|成交時間|发生时间)$/i,/日期|時間|时间|date|day/i],
 ['time','時刻',/^(時間|时间|time)$/i],
 ['type','收入或支出',/^(收[/／]支|收支|收支類型|收入[/／]支出|direction|debit.credit|款項類別)$/i,/^(類型|类型|type|交易性質|交易類型|交易类型)$/i],
 ['amount','金額',/^(金額|金额|amount|gross|支付金[額额]|交易金[額额]|付款金额|實付金額|price)$/i,/金[額额]|amount|price|花費|消費|總計|實付|order total/i],
 ['debit','支出欄',/^(支出|支取|借方|debit|withdrawal|扣款|提款金額|expense|支出金[额額])$/i],
 ['credit','收入欄',/^(收入|存入|貸方|credit|deposit|存款金額|income|收入金[额額])$/i],
 ['cat','分類',/^(分類|分类|類別|category|交易分類|交易分类)$/i,/分類|分类|類別|category/i],
 ['title','名稱',/^(商品|名称|名稱|品項|項目|說明|摘要|title|description|商品说明|商品說明|商品名稱|商品名称|name|item title)$/i,/商品|名称|名稱|品項|項目|說明|摘要|title|description|name/i],
 ['currency','幣別',/^(幣別|币种|币别|幣種|currency)$/i,/幣別|币种|币别|幣種|currency/i],
 ['shop','店家',/交易对方|交易對方|店家|商家|商戶|商户|特店|merchant|shop|store|payee/i],
 ['to','轉入帳戶',/^(轉到|轉入帳戶|转入账户|destination account|to account)$/i],
 ['targetCur','轉入幣別',/^(轉入幣別|转入币种|target currency|destination currency)$/i],
 ['targetAmount','轉入金額',/^(轉入金額|转入金额|target amount|destination amount)$/i],
 ['targetDate','轉入日期',/^(轉入日期|转入日期|target date|destination date)$/i],
 ['targetReference','轉入編號',/^(轉入編號|转入编号|target reference)$/i],
 ['targetInvoice','轉入發票',/^(轉入發票|转入发票|target invoice)$/i],
 ['account','帳戶',/帳戶|账户|account|付款方式|支付方式|收\/付款方式|payment method/i],
 ['note','備註',/備註|备注|note|memo/i],
 ['tags','標籤',/標籤|标签|tags?/i],
 ['invoice','發票',/發票|发票|invoice/i],
 ['rateTo','換算幣別',/^(換算幣別|rateTo|rate currency)$/i],
 ['rate','匯率',/^(匯率|汇率|rate|exchange rate)$/i],
 ['origin','原交易編號',/^(原交易編號|原交易單號|原交易单号|原交易订单号|原訂單編號|original transaction id|reference txn id|refunded transaction id)$/i],
 ['reference','交易編號',/^(交易編號|交易编号|交易单号|交易單號|交易序號|交易订单号|交易訂單號|交易号|訂單號|訂單編號|订单号|订单编号|transaction id|order id|reference|fitid)$/i]
];
export function mapFields(head) {
  const m=Object.fromEntries(fields.map(([k])=>[k,-1])), used=new Set();
  const preset=layoutOf(head), ignore=new Set(preset?.ignore||[]);
  for(const [field,i] of Object.entries(preset?.fields||{})){m[field]=i;used.add(i);}
  if(m.credit>=0&&m.debit>=0)ignore.add('amount');
  for(const step of [2,3]) for(const f of fields){
    const re=f[step], k=f[0];if(!re||m[k]!==-1||ignore.has(k)||(k==='amount'&&m.credit>=0&&m.debit>=0))continue;
    const j=head.findIndex((h,i)=>!used.has(i)&&re.test(String(h).trim()));
    if(j>=0){m[k]=j;used.add(j);}
  }
  if(m.type<0&&m.credit>=0&&m.debit>=0&&preset?.fields.debit!=null)m.amount=-1;
  return m;
}
export function dateIn(value,order='ymd'){
  const s=String(value||'').trim();
  let m=/^(\d{4})[-年./](\d{1,2})[-月./](\d{1,2})(?!\d)/.exec(s)||/^(\d{4})(\d\d)(\d\d)$/.exec(s);
  if(!m) {
    const a=/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?!\d)/.exec(s);
    if(a&&order!=='ymd')m=[s,a[3],a[order==='dmy'?2:1],a[order==='dmy'?1:2]];
    const roc=/^(?:民國)?(\d{2,3})[-年./](\d{1,2})[-月./](\d{1,2})(?!\d)/.exec(s);
    if(!m&&roc) m=[s,String(1911+Number(roc[1])),roc[2],roc[3]];
    if(!m&&/^\d{5}(\.\d+)?$/.test(s)) return new Date((Math.floor(+s)-25569)*86400000).toISOString().slice(0,10);
  }
  if(!m || +m[1]<1000)return null;
  const d=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  return Number.isNaN(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d?null:d;
}
export function numIn(raw,decimalComma=false) {
  let s=String(raw??'').normalize('NFKC').replace(/\s/g,'').replace(/−/g,'-').replace(/(\d)[’'](?=\d{3}(?:\D|$))/g,'$1').replace(/^(.*\d)-$/,'-$1').replace(/(?:US|HK|NT|CN|CA|A|S)?\$|[元￥¥€₩£]/gi,'')
    .replace(/^([+-]?)[a-z]{3}(?=\d)/i,'$1').replace(/([0-9])[a-z]{3}$/i,'$1');
  if(/^\(.*\)$/.test(s))s='-'+s.slice(1,-1);
  if(decimalComma)s=s.replace(/[.,]/g,x=>x==='.'?',':'.');
  if(!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(s))return null;
  const n=Number(s.replace(/,/g,''));
  return Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER?n:null;
}
export function jsonRows(text) {
  const data=JSON.parse(text);
  const list=Array.isArray(data)?data:data?.transactions||data?.records||data?.expenses||data?.list;
  if(!Array.isArray(list)||!list.length)throw Error('JSON 需要一個交易陣列。');
  if(list.length>50001)throw Error('交易太多，請分成幾份再試。');
  if(list.every(x=>Array.isArray(x))){
    if(list.some(x=>x.length>100))throw Error('欄位超過 100 個，請保留需要的欄位。');
    return list;
  }
  if(!list.every(x=>x && typeof x==='object' && !Array.isArray(x)))throw Error('每筆交易都需要欄位名稱。');
  const keys=[...new Set(list.flatMap(Object.keys))];
  if(keys.length>100||list.length>50000)throw Error('交易太多，請分成幾份再試。');
  return [keys,...list.map(x=>keys.map(k=>{
    if(!Object.hasOwn(x,k))return '';
    const v=x[k];
    return Array.isArray(v)?v.filter(t=>typeof t==='string').join('、'):typeof v==='object'?'':String(v);
  }))];
}
