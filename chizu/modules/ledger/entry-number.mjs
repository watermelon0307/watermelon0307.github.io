// 只判斷品名、型號、數量和規格。不要截掉原文，價格核對與分筆都需要相同的字元位置。
export const UNIT = /^\s*(?:分鐘|分|小[時时]|[點点時时頁页]|次|筆|笔|項|项|杯|瓶|包(?!子|裹|包|裝|装|車|车)|袋|盒(?!飯|饭)|罐|碗|公斤|公克|毫升|cc|公里|公尺|步|下|[個个]|字|人|[歲岁]|%|％|：|:|\/|／|-|年|月|日|[號号]|天|[週周]|集|章|題|[組组]|[張张]|本|件|份|樓|度|折|倍|台|隻|顆|片|期|班|桌|位|名|排)/i;
const modelBefore=/(?:^|[^a-z])(?:[a-z]|cr|lr|sr|usb|hdmi|rtx|gtx|gpt|ps)$/i;
const series=/(?:^|[^a-z])(?:iphone|ipad|pixel|galaxy|airpods|wi-?fi) ?$/i;
const measure=/^\s*(?:支(?!付|出)|只(?!有|用|付)|[双雙套把條条枝棵盆箱串吋寸尺卷颗粒部张组]|公分|公升|毫米|厘米|英寸|英吋|英尺|(?:[mkc]?g|[mc]?l|[cmk]?m|gb|tb|mb|mah|oz|inches?|lbs?)(?![a-z]))/i;
const modelAfter=/^(?:[234]D|[2348]K|[2-6]G|[1-9]B|[1-9]H|[1-9]C)(?![a-z])/i;

// 只看鄰近字元。幣別清楚的數字優先當作金額，例如「A4紙 60 元」裡的 60。
export function itemNumber(text,start,end){
  const pre=text.slice(Math.max(0,start-26),start),post=text.slice(end,end+20);
  if(/^\s*(?:元|塊|块|圓|圆|日幣|日圓|美元)/.test(post)||/[$＄¥￥€£₩]\s*$/.test(pre))return false;
  if(UNIT.test(post)||measure.test(post)||modelBefore.test(pre))return true;
  if(end-start<=2&&(series.test(pre)||modelAfter.test(text.slice(start,end+2))))return true;
  return false;
}

// 「2 塊 180 元」中的塊是單位，「奶茶 20 塊」中的塊是金額。
export function pieceCount(text,start,end){
  if(!/[塊块]/.test(text[end-1]))return false;
  const tail=text.slice(end,end+32);
  if(/^\s*\d+(?:\.\d{1,2})?\s*[元圓圆]/.test(tail))return true;
  return /^[1-9一二兩两三四五六七八九]\s*[塊块]$/.test(text.slice(start,end))
    && /^\s*(?:蛋糕|巧克力|豆腐|餅乾|饼干|糕點|糕点|香皂|肥皂|麵包|面包)/.test(tail);
}
