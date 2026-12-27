import {receiptRow} from './receipt-inbox.mjs';
import {rounded} from './currencies.mjs';

// 僅接受清楚標記的完成付款。交易失敗、轉帳、驗證碼、催繳及退款不能當成消費。
const failed=/未完成|尚未|無法|取消|失败|失敗|拒[绝絕]|不成功|待[付支扣確]|撤[銷销]|退[款費费]|匯款|汇款|轉[入出帳]|转[入出账]|收[款入]|入[賬帳账]|儲值|充值|提[領款现]|繳款通知|預[計授]|预[计授]|即將|即将|剩[餘余]|退款|(?:not|un) ?paid|declined|reversed|refund|pending|scheduled|payment due|cancelled|failed|received|transfer/i;
const secret=/驗證|验证|認證|认证|一次性|動態碼|动态码|密碼|密码|安全[碼码]|授權碼|授权码|\b(?:otp|pin|cvv|cvc|password|passcode|verification|code)\b|https?:|(?:\d[ -]?){12,19}/i;
const done=/(?:付款|支付|扣款|消費|消费|刷卡|交易|扣[帳款])(?:已)?(?:成功|完成)|已(?:經|经)?(?:支付|付款|扣款|消費|消费|刷卡)|實付金額|实付金额|\b(?:you paid|payment (?:successful|completed)|paid successfully|amount paid)\b/i;
export function notificationRow(value,base){
  const text=String(value||'').normalize('NFKC').trim();
  if(!text||text.length>1500||failed.test(text)||secret.test(text)||!done.test(text))return null;
  // 有些通知把實付直接接在「支付成功」後面，其他數字仍須有金額標記。
  const marked=text.replace(/(?:已(?:經|经)?(?:支付|付款|扣款|消費|消费|刷卡)|(?:支付|付款|扣款|消費|消费|刷卡)(?:成功|完成)|\byou paid\b)\s*[:：]?\s*(?=(?:(?:(?:NT|US|HK|CN|CA|A|S)?\$|[¥￥€£₩]|[A-Za-z]{3})\s*\d|\d[\d,.]*\s*元))/gi,' 實付金額 ');
  const row=receiptRow(marked,base);
  if(!row||row.amount>1e12||rounded(row.amount,row.currency)!==row.amount)return null;
  const shop=/^[\u3400-\u9fff\u3040-\u30ffA-Za-z\d .&()·-]{1,36}$/.test(row.shop)&&
    !/卡號|卡号|末[四碼码尾]|帳[號戶]|账号|賬號|[\d -]{5,}/.test(row.shop)?row.shop:'';
  return {type:'out',title:shop||'付款通知',shop,amount:row.amount,currency:row.currency,...(row.date&&{date:row.date})};
}
export const ttl=24*60*60*1000;
export function candidates(items,{app,base,now,localDay}){
  const result=[],seen=new Set();
  if(!app||!Number.isFinite(now)||!Array.isArray(items))return [];
  for(const item of items.slice(0,20)){
    if(item?.app!==app||!Number.isSafeInteger(item.at)||item.at<now-ttl||item.at>now||!item.key||seen.has(item.key))continue;
    seen.add(item.key);
    const row=notificationRow([item.title,item.text].filter(Boolean).join('\n'),base);
    if(!row||row.date>localDay(now))continue;
    result.push({...row,date:row.date||localDay(item.at)});
  }
  return result;
}
