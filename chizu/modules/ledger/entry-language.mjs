// 本機文字與語音共用的草稿。只處理明確金額，不將計畫、通知狀態或查詢當成已完成交易。
import {notPurchase} from './wallet-request.mjs';
import {itemNumber} from './entry-number.mjs';
import {splitTotal} from './entry-total.mjs';
export {splitTotal};
import {fold} from '../../text/hans.mjs';
import {amounts,cnAmount} from '../../text/numbers.mjs';

const latin=/\b(?:spent|paid|bought|purchased|received|earned|income|salary|paycheck|bonus|allowance|refund(?:ed)?|transferred|withdrawal|expense|cost|at|from|with|using|for|on)\b/i;
const plans=/\b(?:tomorrow|budget|remind(?:er)?|pending|awaiting|waiting|processing|requested|scheduled|upcoming|due|unpaid|failed|declined|cancel(?:led|ed)?|plan(?:ning)?|expect(?:ing|ed)?|will|would|should|could|want|need|haven['’]?t|didn['’]?t|don['’]?t|not|next|how much|how many|why|what|when|if|every|per (?:day|week|month|year)|(?:request|apply|applied|requesting) (?:for )?(?:a )?refund|refund request)\b/i;
const notFinal=/支払い待ち|未入金|支払う予定|決済失敗|未払い?|未決済|返金待ち|返金申請|返金予定|キャンセル|予定|予算|明日|明後日|来週|来月|いくら|何円|リマインド|したい|ません|なかった|なければ|ていない|미결제|미납|입금\s*대기|결제하지|예약|결제\s*전|결제\s*실패|취소|예정|예산|계획|알림|내일|다음\s*(?:달|주)|얼마|환불\s*(?:신청|대기|요청|처리\s*중)|결제\s*대기|지\s*않|아직|안\s*(?:샀|썼|냈|받)/;
export const notPosted=t=>plans.test(t)||notFinal.test(t)||
  /想[买去]|要[买缴还]|打算|预算|明天|后天|计划|下个?月|下周|预计|记得|别忘|还没|没[买付花收]|预订|申请中/.test(fold(t));

// 待入帳通知、尚在申請的退款都不代表款項已經發生。
export const refundZh=/退款|退費|退费|退錢|退钱|退回(?:了)?(?:貨款|款項)|刷退|退刷/;
export const possibleMove=/轉帳|轉賬|转账|提領|提款|領現|存入|轉到|轉出|轉入|匯到|還款|还款|(?:還|繳)(?:了)?(?:信用卡|卡費)/;
const unconfirmed=/(?:尚未|还没|還沒|還未|沒有|没|沒|未|等待|待|正在|准备|準備)(?:收[到款]?|到[帳賬账]?|繳|缴|付款|支付|處理|确认|確認|扣款|入帳|入账|退[款錢回费費]|匯款|轉帳)|退[款费費](?:中|申請|申请|處理|处理|待[審审])|(?:申請|申请)(?:了)?(?:退|取消)|(?:交易|付款|支付|轉帳|轉賬|转账|扣款|匯款|退款|訂單|订单)(?:已經?|已)?(?:失敗|失败|取消|撤銷|撤销|關閉|关闭)|(?:取消|撤銷|撤销)(?:了)?(?:訂單|订单|交易|支付)/;
const NOT_YET = /[？?]|[嗎吗](?=[。！!~～\s]*$)|多少|幾|提醒|記得|記住|別忘|要(?:買|付|繳|去|存|還|交|花)|想(?:買|要|去)|打算|計畫|預算|每(?:個)?(?:月|週|天|年)|明天|明日|明早|明晚|後天|預計|下(?:週|個月|星期)|目標|如果|^(?:請|幫我)?(?:加|新增|建立|寫|開)?(?:一?[個則篇筆張])?(?:待辦|日程|行程|筆記|備忘|便利貼|專案|手帳|提醒|任務)/;
const intention=/(?:想|打算|準備|准备|將要|将要|要|打算去)(?:吃|喝|搭車|坐車|搭车|坐车|買|买|預訂|预订|訂購|订购|預約|预约)|(?:請|请|幫|帮)(?:你|妳)?(?:幫|帮)?我(?:去)?(?:買|买|付|訂|订|繳|缴|匯|汇|轉|转)(?!了|過|过|的)/;
// 「筆記本 80 元」是品項。仍保留「新增筆記」「便利貼」等指令，且不略過任何其他意圖檢查。
const pricedStationery=/^(?:筆記本|笔记本|筆記工具|笔记工具|便利貼|便利贴)(?=\s*(?:花了?|付了?)?\s*(?:(?:(?:NT|US|HK)?[$＄]|(?:CN|JP)?[¥￥]|RMB|CNY|JPY|TWD|USD|HKD|[€£₩])\s*[0-9０-９]|(?:[\d０-９]+(?:[.．][\d０-９]{1,2})?|[一二兩两三四五六七八九十百千萬万零]{1,16})\s*(?:[元塊块圓圆]|美[金元]|日[幣圓元]|歐元|人民[幣币])))/i;
export const notAnEntry=s=>intention.test(s)||notPurchase(s)||unconfirmed.test(s)||NOT_YET.test(s.replace(pricedStationery,''))||notPosted(s);

export function entryDates(value){
  return String(value??'').replace(/[０-９．／－，＄￥]/g,x=>x.normalize('NFKC'))
    .replace(/(?:the )?day before yesterday|一昨日|おととい|그저께/gi,'前天')
    .replace(/\byesterday\b|\blast night\b|어제/gi,'昨天')
    .replace(/\btoday\b|오늘/gi,'今天')
    .replace(/(\d{4})\s*년\s*/g,'$1年').replace(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/g,'$1月$2日')
    .replace(/(先|今)週の?([月火水木金土日])曜日?/g,(_,w,d)=>(w==='先'?'上':'這')+'週'+'一二三四五六日'['月火水木金土日'.indexOf(d)])
    .replace(/\blast (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,(_,d)=>
      '上週'+'一二三四五六日'['mon tue wed thu fri sat sun'.split(' ').indexOf(d.slice(0,3).toLowerCase())]);
}

const categories=[
  ['pay',/\b(?:salary|paycheck|wages?|payroll)\b|給与|給料|월급|급여/i],
  ['bonus',/\bbonus\b|ボーナス|賞与|보너스|상여금/i],
  ['pocket',/\ballowance\b|お小遣い|용돈/i],
  ['side',/\b(?:commission|freelance|part.time)\b|原稿料|アルバイト|외주|아르바이트/i],
  ['drink',/\b(?:coffee|tea|latte|cake|snacks?|bubble tea|smoothie)\b|コーヒー|ケーキ|おやつ|カフェ|커피|카페|밀크티|케이크/i],
  ['food',/\b(?:food|breakfast|brunch|lunch|dinner|supper|meal|restaurant|noodles?|sandwich)\b|食費|朝食|昼食|夕食|ランチ|ディナー|ラーメン|식비|아침|점심|저녁|식사/i],
  ['move',/\b(?:train|bus|transit|transport|metro|taxi|subway|parking|tram|fare|uber)\b|電車|バス|交通費|タクシー|地下鉄|교통|버스|지하철|택시|기차/i],
  ['daily',/\b(?:groceries|supermarket|household)\b|日用品|スーパー|마트|생필품/i],
  ['home',/\b(?:rent|utilities|electricity|water bill)\b|家賃|電気代|水道代|월세|전기료|수도요금/i],
  ['shop',/\b(?:clothes|shirt|dress|shoes|shopping|bag)\b|洋服|靴|買い物|쇼핑|신발|의류/i],
  ['study',/\b(?:books?|tuition|class|course|stationery)\b|書籍|教科書|文房具|学費|도서|교재|문구|학비/i],
  ['fun',/\b(?:movies?|cinema|concert)\b|映画|コンサート|영화|콘서트/i],
  ['health',/\b(?:medical|clinic|hospital|pharmacy)\b|病院|薬局|병원|약국/i],
  ['digital',/\b(?:subscriptions?|cloud storage|software)\b|サブスク|구독/i],
  ['dev',/\b(?:api|server|tokens?|domain|hosting)\b|サーバー|서버|도메인/i]
];
export const categoryIn=(text,type)=>{
  for(const [id,rule] of categories){
    if((type==='in')===['pay','bonus','pocket','side'].includes(id)&&rule.test(text))return id;
  }
  return null;
};
const incoming=/\b(?:received|earned|income|salary|paycheck|wages?|bonus|allowance|got paid)\b|給料|給与|入金|受け取|もらった|ボーナス|월급|급여|보너스|용돈|수입|받았|입금/i;
const refund=/\brefund(?:ed)?\b|返金|환불/i;
const transfer=/\b(?:transferred|transfer|withdrew|withdrawal|repayment|paid (?:my )?credit card)\b|振込|振り込|送金|引き出|返済|송금|이체|출금|상환/i;
const amount=/\d+(?:,\d{3})*(?:\.\d+)?/g;
const unit=/^\s*(?:[分時时点點年月日冊個个枚杯人回包盒袋瓶碗罐]|시간|분|명|개|번|잔|pages?\b|people\b|(?:cups?|bottles?|bags?|box(?:es)?|packs?|packets?|cans?|pieces?)\b|minutes?\b|hours?\b|seconds?\b|mins?\b|times?\b|(?:k?g|kg|km|m|ml|cm|lbs?)\b|[:/%％])/i;
const signs={'NT$':'TWD','HK$':'HKD','US$':'USD','A$':'AUD','CA$':'CAD','S$':'SGD','CN¥':'CNY','JP¥':'JPY',
  '€':'EUR','£':'GBP','₩':'KRW','円':'JPY','원':'KRW','YEN':'JPY','WON':'KRW','RMB':'CNY'};
const left=/(NT\$|HK\$|US\$|CA\$|S\$|A\$|CN¥|JP¥|\b[A-Z]{3}|[¥￥€£₩$])\s*$/i;
const right=/^\s*(円|원|[a-z]{3}\b)/i;
const currencyId=(raw,base,codes)=>{
  const w=raw?.toUpperCase();
  if(!w)return null;
  if(w==='$')return ['USD','CAD','AUD','HKD','SGD','TWD'].includes(base)?base:'TWD';
  if(w==='¥'||w==='￥')return base==='CNY'?base:'JPY';
  // 三字母幣別可能恰好是一般單字，例如 pen、all、try。少見的代碼必須用大寫。
  return signs[w]||codes?.has(w)&&(raw===w||/^(USD|TWD|JPY|KRW|EUR|GBP|HKD|CNY|SGD|AUD|CAD)$/.test(w))&&w||null;
};
function valueIn(s,base,codes){
  const prices=[];
  for(const match of s.matchAll(amount)){
    const i=match.index,j=i+match[0].length,pre=s.slice(0,i),post=s.slice(j);
    const a=pre.match(left),b=post.match(right);
    const c1=currencyId(a?.[1],base,codes),c2=currencyId(b?.[1],base,codes);
    if(c1&&c2&&c1!==c2)return null;
    if(!c1&&!c2&&(itemNumber(s,i,j)||unit.test(post)||/[\d.:/-]$/.test(pre)||/[a-z]\d*$/i.test(pre)&&!/\s$/.test(pre)))continue;
    const value=+match[0].replaceAll(',','');
    const printed=!!(c1||c2);
    if(!(value>0&&value<=1e9)||post.startsWith('.')&&/^\.\d/.test(post))return null;
    prices.push({value,currency:c1||c2||base,start:c1?a.index:i,end:c2?j+b[0].length:j,printed});
  }
  const explicit=prices.filter(p=>p.printed);
  return explicit.length===1?explicit[0]:prices.length===1?prices[0]:null;
}

export function international(s){
  return /[ぁ-んァ-ン가-힣円]|返金|交通費(?!.*[元圓圆塊块])|昼食|夕食|給料|給与/.test(s)||latin.test(s)||
    !/[\u3400-\u9fff]/.test(s)&&/[a-z]{2,}/i.test(s);
}
// 對多語言的名稱保留原文，只有動詞、介詞及幣別從顯示文字移除。
export function localDraft(input,base,codes){
  const s=input.trim();
  if(!s||notPosted(s)||/[?？]/.test(s))return null;
  const price=valueIn(s,base,codes);
  if(!price)return null;
  const {start,end,value,currency,printed}=price,ref=refund.test(s),move=transfer.test(s);
  let name=(s.slice(0,start)+' '+s.slice(end)).trim()
    .replace(/\b(?:using|in|with|by)\s+(?:my\s+)?(?:cash|credit card)\b|(?:現金|クレジットカード)で|(?:현금|신용카드)(?:으로|로)/gi,' ').trim();
  const shop=name.match(/(?:^|\s)(?:at|from)\s+([^,，。;]+)$/i)?.[1]?.trim()||
    name.match(/^(.{1,32}?)(?:で|에서)\s*/)?.[1]?.trim();
  if(shop)name=name.replace(shop,'').replace(/^\s*(?:で|에서)\s*|\s+(?:at|from)\s*$/gi,'');
  name=name.replace(/^(?:and\s+)?(?:I\s+)?(?:got paid|spent|paid|purchased|bought|received|earned|was refunded|refund(?:ed)?|transferred|withdrew)\b/i,'')
    .replace(/^\s*(?:my|on|for|at|from)\s+|\s+(?:for|on|at|from)\s*$/gi,'')
    .replace(/(?:を|に)?\s*(?:払った|支払いました|支払った|使った|買った|もらった|受け取った|支出|入金|返金)\s*$/,'')
    .replace(/(?:을|를|에)?\s*(?:결제했어요|결제|썼어요|지출|받았어요|입금|환불)\s*$/,'')
    .replace(/(?:に|を|은|는|을|를|에)\s*$/,'')
    .replace(/^[\s+,:・]+|[.,:\s・]+$/g,'').replace(/\s+/g,' ').trim();
  if(!name&&!shop&&!ref&&!move)return null;
  const type=ref||incoming.test(s)||/^[+＋]/.test(s)?'in':'out';
  const category=categoryIn(name||shop,ref?'out':type);
  const shortLabel=start>0&&end===s.length&&name.length<=32&&!/[:/]/.test(name)
    &&[...name.matchAll(/\d+(?:\.\d+)?/g)].every(x=>itemNumber(name,x.index,x.index+x[0].length));
  if(!printed&&!category&&!latin.test(s)&&!ref&&!move&&!incoming.test(s)&&!shortLabel)return null;
  return {title:(name||shop||(move?'轉帳':'退款')).slice(0,40),...(shop&&{shop:shop.slice(0,60)}),
    type,amount:value,...(currency!==base&&{currency}),category,reviewLanguage:true,
    ...(ref&&{refundOf:'external'}),...(move&&{transferHint:true})};
}


// 沒有「元」時，只在明確品項或收支用語後接受中文口語數字。保留「兩杯」、「三天」等單位。
const spoken=/([零〇一二兩两三四五六七八九十百千萬万]{1,18})$/;
export function spokenPrice(text){
  const match=spoken.exec(text.trimEnd());
  if(!match||!/[十百千萬万]/.test(match[1]))return null;
  const label=text.slice(0,match.index).trimEnd();
  if(!/(?:早餐|午餐|晚餐|宵夜|下午茶|咖啡|飲料|饮料|飲品|饮品|茶|搭車|搭车|車費|车费|捷運|地鐵|地铁|計程車|计程车|打車|打车|公車|停車費|交通費|薪水|薪資|薪资|房租|書費|紅包|零用錢|退款|退費|收入|支出|花了|付了|收到|領到|繳了|刷了)$/.test(label))return null;
  const value=cnAmount(match[1]);
  return value>=10&&value<=1e9?{value,span:[match.index,match.index+match[1].length],sure:true}:null;
}

// 只看當下的字句，不查帳戶和歷史。關閉或未載入錢包時，不把消費交給待辦、日程或聊天。
// 退款和轉帳需要補原單或帳戶，不能走一般的單筆新增工具。
export function entryIntent(text) {
  const s=text.trim().normalize('NFKC');
  if(!s || notAnEntry(s) || /(?:筆記|日記|手帳|日誌|備忘錄|笔记|日记|手帐)(?:裡|上)?(?:[ :，,]|$)/.test(s))return '';
  const special=refundZh.test(s)||possibleMove.test(s)||refund.test(s)||transfer.test(s);
  const money=amounts(s).some(m=>m.currency||!itemNumber(s,...m.span)) || (s.includes('=')&&splitTotal(s)) || s.split(/[，,、；;。！!]+/).some(part=>spokenPrice(part)) || (special||/記帳|記賬|记账|支出|收入|花了|付了|買了|买了|午餐|晚餐|早餐|薪水|薪資|交通|餐飲/.test(s))&&
    s.split(/[，、；;。！!]|,(?!\d{3}\b)/).some(p=>{
      const price=valueIn(p,'TWD');
      return price&&!/^\s*(?:秒|小時|天|分鐘|歲|步|公分|字|筆|次)/.test(p.slice(price.end));
    });
  if(!money)return '';
  return special?'review':'entry';
}
