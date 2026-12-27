// 只讀使用者挑選的單封郵件。不把 HTML 放進文件，跳過附件、追蹤圖片與較早的回信。
import { parseHtml,textOf } from '../../fmt/html-parse.mjs';
import { dateIn,numIn } from './columns.mjs';
import { resolveCurrency } from './currencies.mjs';

export const maxMail=4*1024*1024;
function decode(raw,encoding,charset){
  if(/base64/i.test(encoding))raw=atob(raw.replace(/\s/g,''));
  else if(/quoted-printable/i.test(encoding))raw=raw.replace(/=\r?\n/g,'').replace(/=([a-f0-9]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
  return new TextDecoder(charset||'utf-8').decode(Uint8Array.from(raw,c=>c.charCodeAt(0)));
}
function parts(raw,depth,count) {
  if(depth>5||++count.n>72)throw Error('郵件結構太複雜，請改貼收據內容。');
  const cut=/\r?\n\r?\n/.exec(raw);
  if(!cut||cut.index>65536)return '';
  const headers=raw.slice(0,cut.index).replace(/\r?\n[ \t]+/g,' ');
  const body=raw.slice(cut.index+cut[0].length);
  const type=/^Content-Type:\s*(.+)/im.exec(headers)?.[1]||'text/plain';
  if(/^Content-Disposition:\s*attachment/im.test(headers)||/[; ]name=/i.test(type))return '';
  if(/^multipart\//i.test(type)){
    const boundary=/\bboundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(type);
    const name=boundary?.[1]||boundary?.[2];
    if(!name||name.length>160)return '';
    const list=body.split('--'+name,74).slice(1);
    let html='';
    for(const part of list){
      if(part.startsWith('--'))break;
      const text=parts(part.replace(/^\r?\n/,''),depth+1,count);
      if(!text.trim())continue;
      if(!/^Content-Type:\s*text\/html/im.test(part))return text;
      html ||= text;
    }
    return html;
  }
  if(!/^text\/(?:plain|html)\b/i.test(type))return '';
  const encoding=/^Content-Transfer-Encoding:\s*(\S+)/im.exec(headers)?.[1];
  const charset=/charset\s*=\s*["']?([\w.-]+)/i.exec(type)?.[1];
  const s=decode(body,encoding,charset).slice(0,250000);
  return /^text\/html/i.test(type)?textOf(parseHtml(s),'\n'):s;
}
export function readMail(bytes) {
  if(!bytes?.length||bytes.length>maxMail)throw Error('請選擇 4 MB 以內的電子收據。');
  let raw='';
  for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const text=parts(raw,0,{n:0}).split(/(?:^|\n)(?:> |On [^\n]{1,120} wrote:|[- ]{2,}Original Message[- ]{2,})/i)[0].trim();
  if(!text)throw Error('沒有讀到郵件正文，請改貼收據內容或匯入附件。');
  return text.slice(0,16000);
}

// 付款收據常同時列出小計、折扣、應付和實付。只採用優先級最高且唯一的金額。
const amount=/(實付(?:金額)?|交易金額|付款金額|支付金額|已付款|訂單總額|總計|合計|总计|实付(?:金额)?|交易金额|付款金额|支付金额|总额|grand total|amount paid|total paid|transaction amount|\btotal\b|(?:^|[\s,、])金[額额])\s*[:：]?\s*((?:(?:NT|US|HK|CN|CA|A|S)?\$|[¥￥€£₩]|[a-z]{3})?[ \t]*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,3})?)(?![.,]?\d)(?:[ \t]*(元|[a-z]{3}\b))?/gi;
const rank=label=>/實付|实付|已付款|paid/i.test(label)?3:/付款金|支付金|交易金|transaction amount/i.test(label)?2:/^金[額额]$/.test(label.trim())?0:1;
function payment(text,base){
  const hits=Array.from(text.matchAll(amount));
  const best=Math.max(-1,...hits.map(h=>rank(h[1])));
  let chosen;
  for(const [,label,raw,unit] of hits){
    if(rank(label)!==best)continue;
    const value=numIn(raw), marker=raw.replace(/[\d.,\s]/g,'');
    const prefix=marker&&marker!=='$'?resolveCurrency(marker):'';
    const suffix=unit&&unit!=='元'?resolveCurrency(unit):'';
    if(!(value>0)||prefix===null||suffix===null||(prefix&&suffix&&prefix!==suffix))return null;
    const currency=prefix||suffix||base;
    if(chosen&&(chosen.amount!==value||chosen.currency!==currency))return null;
    chosen={amount:value,currency};
  }
  return chosen;
}
function field(text,re){
  return re.exec(text)?.[1].split(/\s+(?=(?:交易|支付|付款|實付|实付|日期|發票|订单|訂單|總計|合計|品名|金額|商品名稱|描述|total|amount|item|description|date|invoice))/i)[0].trim()||'';
}
export function receiptRow(raw,base='TWD') {
  const text=String(raw||'').normalize('NFKC').replace(/\r/g,'').slice(0,16000);
  if(/交易失[敗败]|取消付款|尚未支付|支付失[敗败]|付款失[敗败]|未付款|待(?:付款|支付|扣款)|尚未扣款|驗證碼|验证码|付款驗證|退款|退費|退费|refund(?:ed)?|one.time (?:password|code)|payment failed|payment due|not paid|unpaid|declined|pending payment/i.test(text))return null;
  const paid=payment(text,base);
  if(!paid)return null;
  const shop=field(text,/(?:商家名稱|商店名稱|交易對象|商家|商戶|店家|商家名称|商户|merchant|sold by)\s*[:：]\s*([^\n]{1,60})/i);
  const title=field(text,/(?:商品名稱|品名|消費項目|項目|商品名称|item|description)\s*[:：]\s*([^\n]{1,60})/i)||shop||'電子收據';
  const d=/\b(20\d\d[-/.年]\d{1,2}[-/.月]\d{1,2})(?!\d)/.exec(text);
  const date=d?dateIn(d[1]):null;
  if(d&&!date)return null;
  const invoice=/(?:發票|发票)(?:號碼|号码)?\s*[:：]?\s*([A-Z]{2})-?(\d{8})\b/i.exec(text);
  return {title,shop,...paid,type:'out',...(date&&{date}),...(invoice&&{invoice:invoice[1].toUpperCase()+invoice[2]})};
}
