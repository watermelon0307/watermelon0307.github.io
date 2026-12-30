// 只提取收據上可以定位的欄位。稅額、餘額、找零、折扣與卡號都不能當作總額。
import {receiptLines} from './receipt-lines.mjs';
import {resolveCurrency,rounded} from './currencies.mjs';
import {dateIn,numIn} from './columns.mjs';
import {scrubBankText} from './bank-model.mjs';

const failed=/待付款|等待支付|尚未付款|請付款|请付款|(?:付款|支付|交易|扣款|退款)(?:失敗|失败|取消|關閉|关闭|處理中|处理中|中)|交易未完成|退款申[請请]|申[請请]退款|待退款|拒[絕绝]|已撤[銷销]|作[廢废]|支払[い]?(?:待ち|未完了)|未決済|未付款|未支付|未繳費|결제\s*(?:실패|취소|대기)|\b(?:unpaid|declined|cancelled|canceled|pending|refused|voided|failed|payment due|not paid|awaiting payment)\b/i;
// 有些訂單同時顯示原刷金額、退款申請或部分退款。未到帳不當作支出，也不把訂單全額當成退款。
const uncertain=/(?:待|未|尚未|等待|確認|确认)(?:[收付]款|[入到]帳|[入到]账|繳費|缴费|退款|轉帳|转账)|(?:退款|退回|支付|扣款|收款|交易|款項|款项|費用|费用)(?:待|未|尚未|預計|预计|申請|申请|審核|审核|進行中|进行中)|正在(?:付款|支付|處理|处理)|已取消|已關閉|已关闭|返金(?:処理中|手続|申請)|返金待ち|환불\s*(?:신청|처리|예정)|\b(?:not\s+(?:yet\s+)?(?:refunded|received|completed|settled|processed|approved)|payment\s+(?:processing|required)|(?:refund|return)\s+(?:request(?:ed)?|submitted|initiated|processing|in progress|expected|approved|to follow)|awaiting\s+(?:refund|settlement)|incomplete|reversed|void)\b/i;
const refund=/退款(?:成功|已到[帳账]|完成)|已退款|退回成功|refund(?:ed| completed| successful)|返金(?:済|完了)|환불\s*완료/i;
const incoming=/收款成功|收到轉帳|到账通知|到帳通知|已收款|payment received|入金完了|입금\s*완료/i;
const done=/付款成功|支付成功|已付款|交易成功|已扣款|(?:payment|transaction)\s+(?:successful|complete[d]?|approved)|支払い完了|決済完了|결제\s*완료/i;
const refundLabel=/^(?:退款金[額额]|退回金[額额]|refund(?:ed)?\s*amount|返金額|환불\s*금액)/i;
const incomingLabel=/^(?:收款金[額额]|轉入金額|转入金额|入[帳账]金[額额])/;
const statusLine=new RegExp('^(?:'+[done,incoming,refund].map(x=>x.source).join('|')+')','i');
const compactCJK=s=>s.replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'$1');
const transfer=/轉帳|转账|(?:bank|funds?) transfer|振込|계좌\s*이체/i;
const total=/^(?:總[計计]|总计|總額|总额|合計(?:金額)?|合计(?:金额)?|總金額|总金额|訂單總額|订单总额|含[稅税](?:總額|总额|合計|合计)|應付金額|应付金额|消費金額|消费金额|交易金[額额]|grand\s*total|order\s*total|total(?:\s*(?:amount|incl\.?\s*tax))?|お?会計|税込合計|합계|총\s*금액)/i;
const settled=/^(?:[實实][付收](?:款)?(?:金[額额])?|[付收]款金[額额]|支付金[額额]|扣款金[額额]|刷卡金[額额]|已支付|已付款|amount\s*paid|paid\s*amount|total\s*paid|payment\s*amount|refund(?:ed)?\s*amount|お支払[い]?(?:金額)?|決済金額|결제\s*금액)/i;
const merchant=/^(?:商[店家戶户](?:名[稱称]?)?|特約商店|收款方|店(?:家|名|舖|铺)|商[號号]|[賣卖]家|merchant|store(?: name)?|vendor|店舗名|加盟店|가맹점)\s*[:：]\s*(.+)$/i;
const date=/((?:民國\s*)?(?:19\d{2}|20\d{2}|1\d{2})\s*[-年./]\s*\d{1,2}\s*[-月./]\s*\d{1,2})(?!\d)/;
const currencyCode=token=>token==='円'?'JPY':token==='원'?'KRW':token==='CN¥'?'CNY':resolveCurrency(token);
const gross=/^([+−-])?\s*(NT\$|US\$|HK\$|CN¥|[A-Za-z]{3}|人民[幣币]|新[臺台]幣|台幣|[$¥€£₩])?\s*([+−-])?\s*(\d[\d,.]*)\s*(元|圓|円|원|[A-Za-z]{3}|人民[幣币]|新[臺台]幣|美元|日圓|日元|港幣|韓元|歐元)?$/i;

function money(raw,base,japanese){
  const s=raw.replace(/^[\s:*=・]+/,'').trim().replace(/\s+/g,' ');
  const found=s.match(gross);
  if(!found||found[1]&&found[3])return null;
  const [,sign0,prefix,sign,digits,end]=found;
  const codes=new Set();
  for(const token of [prefix,end].filter(Boolean)){
    if(/^[元圓$¥]$/.test(token))continue;
    const code=currencyCode(token.toUpperCase());
    if(!code)return null;
    codes.add(code);
  }
  if(codes.size>1)return null;
  const currency=[...codes][0]||(prefix==='¥'?japanese||base==='JPY'?'JPY':'CNY':base);
  if(!resolveCurrency(currency))return null;
  const decimalComma=/,\d{1,2}$/.test(digits)&&(!digits.includes('.')||/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(digits));
  const amount=numIn(digits,decimalComma);
  if(!(amount>0&&amount<=1e12&&rounded(amount,currency)===amount))return null;
  return {amount,currency,explicit:!!(prefix||end),signed:sign0||sign||''};
}
const unique=values=>new Map(values.map(x=>[x.currency+' '+x.amount,x]));
const safeName=s=>s&&s.length<=48&&!/[<>@]|••••|\d{5}|[電电]話|电话|密碼|密码|www\.|https?:/i.test(s)?s.trim():'';
const receiptStamp=(lines,fallback)=>{
  const candidates=[];
  for(const line of lines){
    if(/到期|有效|效期|截止|期限|expires?|due date/i.test(line))continue;
    const d=line.match(date)?.[1];
    if(!d)continue;
    const value=dateIn(d.replace(/\s/g,''));
    if(!value)continue;
    const time=line.match(/(?:^|[T\s])([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?:$|[^\d])/);
    candidates.push({date:value,...(time&&{time:time[1].padStart(2,'0')+':'+time[2]})});
  }
  if(candidates.length&&candidates.every(c=>c.date===candidates[0].date))return candidates[0];
  return {date:fallback,assumedDate:true};
};
// 辨識器回傳截斷的文本時，可能剛好漏掉最後的付款狀態，不能採用前段的金額或留圖。
const oversize=()=>({sensitive:true,row:null,reason:'收據過長，請只保留一筆交易的完整內容，或改用手動記帳。'});
export function receiptFromText(input,{base,today,guess=()=>null,localOCR=false}){
  if(input===null||String(input??'').length>=12000)return oversize();
  const original=String(input??'').normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'');
  // 辨識引擎常在中文詞中插入空白，例如「驗 證 碼」或「星河 文 具 店」。去掉空格後再遮蔽。
  const source=original.split(/\r\n?|\n/).map(compactCJK);
  if(source.length>300||source.some(s=>s.trim().length>360))return oversize();
  const normalized=source.join('\n');
  const sensitive=scrubBankText(normalized)!==normalized;
  const lines=source.map(s=>scrubBankText(s.trim())).filter(Boolean);
  const text=lines.join('\n'),japanese=/[ぁ-ヿ]|円|消費税|領収書/.test(text);
  const isRefund=refund.test(text),received=incoming.test(text);
  const stop=reason=>({reason,sensitive,row:null});
  if(!isRefund&&(/退款中|退貨處理|返金処理/.test(text)||lines.some(s=>refundLabel.test(s))))
    return stop('請先確認退款是否已到帳。');
  if(failed.test(text)||uncertain.test(text))return stop('付款狀態不明，請先確認是否完成交易。');
  if(!received&&!isRefund&&lines.some(s=>incomingLabel.test(s)))return stop('請先確認收款是否已到帳。');
  const returns=[],paid=[],totals=[],single=[];
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const returned=line.match(refundLabel),status=line.match(statusLine);
    const strong=returned||status||line.match(settled)||line.match(incomingLabel);
    const match=strong||line.match(total);
    if(match){
      let rest=line.slice(match[0].length).replace(/^\s*[:=*]+\s*/,'').trim();
      if(!rest)rest=lines[i+1]||'';
      // 裝置有時會把 NT$ 讀成 NTS 或 NTS$。只在有明確總額標題的數字前接受，
      // 不更動數字、品名、貼上的內容或不完整的貨幣代碼。
      const inferred=localOCR&&rest.match(/^NTS\$?\s*(\d[\d,.]*)$/);
      const found=money(inferred?'NT$'+inferred[1]:rest,base,japanese);
      if(found&&(!status||found.explicit)){
        if(inferred)found.inferredTWD=true;
        const bucket=returned||status&&refund.test(status[0])?returns:strong?paid:totals;
        bucket.push(found);
      }
    }else{
      const found=money(line,base,japanese);
      if(found?.explicit)single.push(found);
    }
  }
  if(isRefund&&!returns.length&&(paid.length||totals.length))return stop('請先確認退款金額。');
  const amounts=unique(returns.length?returns:paid.length?paid:totals.length?totals:done.test(text)||isRefund||received?single:[]);
  if(amounts.size!==1){
    const result=stop(amounts.size?'讀到不同的總額，請自行核對。':'找不到明確的付款總額。');
    if(localOCR&&!sensitive&&text)result.editable=true;
    return result;
  }
  const [{amount,currency,signed,inferredTWD}]=amounts.values();
  const shop=safeName(lines.map(x=>x.match(merchant)?.[1]).find(Boolean))||
    safeName(lines.slice(0,3).find(x=>/(?:便利店|便利商店|書店|文具店|超市|咖啡店|書局|超商|餐廳|cafe|stationery|market|商店|本屋|カフェ|서점)$/i.test(x)));
  const invoice=text.match(/(?:發票號碼|发票号码|電子發票|invoice\s*(?:no\.?|#)?)\s*[:#]?\s*([A-Z]{2})[- ]?(\d{8})(?!\d)/i);
  const stamp=receiptStamp(lines,today);
  if(!received&&!isRefund&&signed==='+')return stop('請先確認收款是否已到帳。');
  const type=received||isRefund?'in':'out';
  const title=shop||(isRefund?'退款':received?'收款':'');
  const row={type,date:stamp.date,...(stamp.time&&{time:stamp.time}),amount,currency,title,shop,category:guess(title,isRefund?'out':type),
    ...(isRefund&&{refundOf:'external'}),...(transfer.test(text)&&!isRefund&&{transferHint:true}),
    ...(invoice&&{invoice:invoice[1].toUpperCase()+invoice[2]})};
  // 發票號碼緊接西元日期時，跨行的數字可能被當成卡號。只在讀商品列時區分這兩個已核對欄位，
  // 照片仍採原始全文的判斷。任何其他跨行卡號或驗證碼都不取品項。
  let clear=!sensitive;
  if(!clear&&invoice&&!stamp.assumedDate){
    const separated=normalized.replace(/^((?:電子發票|發票號碼|发票号码|invoice no\.?)\s*[:#]?\s*[A-Z]{2}[- ]?\d{8})[ \t]*\n([ \t]*(?:19|20)\d\d[./-]\d\d?[./-]\d\d?)(?=[ \t\n]|$)/gim,
      (full,no,day)=>dateIn(day.trim())===stamp.date?no+'\n日期 '+day:full);
    clear=scrubBankText(separated)===separated;
  }
  if(type==='out'&&!row.transferHint&&clear){
    const detail=receiptLines(lines,{amount,currency,price:s=>money(s,currency,japanese),
      stop:s=>statusLine.test(s)||settled.test(s)||total.test(s)});
    if(detail.items){
      Object.assign(row,detail);
      if(!row.title&&detail.items.length===1)row.title=detail.items[0].name;
      const guessByItem=guess(detail.items.map(x=>x.name).join(' '),'out');
      if(!row.category&&guessByItem)row.category=guessByItem;
    }
  }
  return {sensitive,row,assumedDate:!!stamp.assumedDate,...(inferredTWD&&{inferredTWD})};
}
