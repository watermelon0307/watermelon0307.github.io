// 將有明確邊界的查帳用語拆成可檢查的日期和單筆金額。不推測沒有寫出的匯率。
import {addDays,addMonths,endOfMonth} from '../../core/time.mjs';
import {validDate} from './checks.mjs';

const pad=x=>String(+x).padStart(2,'0');
const plain=x=>String(x||'').slice(0,180).normalize('NFKC').replace(/(\d)\s+(?=\d)/g,'$1，').replace(/\s/g,'');
const calendarDay=(y,m,d)=>y+'-'+pad(m)+'-'+pad(d);
const periodError='查不到這個日期範圍，請核對起訖日。';

// 先把西曆年月日寫成帶有單位的文字，避免將「支出 2026-12-15」判為金額區間。
// 價格符號、小數金額與日期相似，保留有貨幣符號、元或比較詞的數字。
function dateText(s){
  return s.replace(/(^|[^\d$¥￥])((?:19|20|21)\d{2})([-./])(\d{1,2})(?:\3(\d{1,2}))?(?![\d元塊块]|以[上下內内])/g,
    (v,start,y,sep,m,d,index)=>{
      if(sep==='.'&&!d&&/(?:單筆|金額|超過|高於|低於|少於|大於|小於|不滿|至少|至多|最多|等於|[><=≥≤])$/.test(s.slice(0,index+start.length)))return v;
      return start+y+'年'+m+'月'+(d?d+'日':'');
    })
    .replace(/(^|\D)(\d{1,2})\/(\d{1,2})(?!\d)/g,'$1$2月$3日');
}
export function monthHint(text){
  return dateText(plain(text)).match(/(?:(\d{4})年)?(1[0-2]|0?[1-9])月/);
}

export function namedRange(text,T){
  const s=plain(text);
  const Y=String(+T.slice(0,4)-(/去年/.test(s)?1:0));
  let m=s.match(/(?:最近|過去|过去|近)(\d{1,5})(天|日|週|周|個月|个月|月|年)/);
  if(m){
    const n=+m[1],days=/天|日/.test(m[2])?n:/週|周/.test(m[2])?n*7:0;
    if(!n||days>3660||(!days&&n*(m[2]==='年'?12:1)>120))throw Error('查詢期間請選擇 1 天到 10 年。');
    return [days?addDays(T,1-days):addDays(addMonths(T,-n*(m[2]==='年'?12:1)),1),T];
  }
  m=s.match(/(?:(\d{4})年?)?(?:第?([一二三四1-4])季(?:度)?|Q([1-4])(?!\d))/i);
  if(m){
    const k=m[2]||m[3],q=+k||'一二三四'.indexOf(k)+1;
    return [calendarDay(m[1]||Y,q*3-2,1),endOfMonth(calendarDay(m[1]||Y,q*3,1))];
  }
  // 避開 12.50 元、型號等數字。月份不帶日期時，區間的結束日使用該月最後一天。
  const norm=dateText(s);
  const piece=/(?:(\d{4})年)?(\d{1,2})月(?:(\d{1,2})(?:日|號|号))?/;
  const a=piece.exec(norm);
  if(!a)return null;
  const rest=norm.slice(a.index+a[0].length);
  if(+a[2]<1||+a[2]>12)throw Error(periodError);
  // 整月仍依使用者設定的帳務月計算。
  if(!a[3]&&!/^(?:至|到|[-–—\x7e])/.test(rest))return null;
  const start=calendarDay(a[1]||Y,a[2],a[3]||1);
  if(!validDate(start))throw Error(periodError);
  if(!/^(?:至|到|[-–—\x7e])/.test(rest))return [start,start];
  const right=rest.slice(1);
  const b=piece.exec(right),day=right.match(/^(\d{1,2})[日號号]/);
  if(!day&&(!b||b.index!==0)){
    if(/^([現现]在|今天|今日|今)/.test(right)&&T>=start)return [start,T];
    if(!/^\d/.test(right)&&rest.startsWith('到')&&!/^到[今現现]/.test(rest))return a[3]?[start,start]:null;
    throw Error(periodError);
  }
  const y=day?a[1]||Y:b[1]||a[1]||Y;
  let end=calendarDay(y,day?a[2]:b[2],day?day[1]:b[3]||1);
  if(!validDate(end))throw Error(periodError);
  if(!day&&!b[3])end=endOfMonth(end);
  if(start>end)throw Error(periodError);
  return [start,end];
}

const toNumber=x=>Number(x.replaceAll(',',''));
const number=String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
export function amountRule(text){
  const s=dateText(plain(text)),currency='(?:NT\\$|CN¥|US\\$|¥|\\$)?',units='(?:元|塊|块)?';
  const n=currency+'('+number+')'+units;
  const span=s.match(new RegExp('(?:單筆|单笔|金額|金额|消費|消费|支出|收入|價錢|價格|介於|介于)'+n+'(?:至|到|[-–—\x7e])'+n+'(?![\\d年月日號号天週周]|\\.\\d)'));
  if(span)return {min:toNumber(span[1]),max:toNumber(span[2])};
  const limits={};
  const prefix=new RegExp('(不少於|不少于|大於等於|大于等于|不低於|至少|>=|≥|超過|超过|高於|大於|大于|>|不超過|不超过|最多|不高於|小於等於|小于等于|至多|<=|≤|少於|低於|小於|小于|低于|<|等於|等于|=)'+n+'(?![\\d年月日號号天週周]|\\.\\d)','g');
  for(const [,op,amount] of s.matchAll(prefix)){
    if(/^(=|等於|等于)$/.test(op)){limits.min=limits.max=toNumber(amount);continue;}
    const where=/^(不少於|不少于|大於等於|大于等于|不低於|至少|>=|≥|超過|超过|高於|大於|大于|>)$/.test(op)?'min':'max';
    limits[where]=toNumber(amount);
    if(/^(超過|超过|高於|大於|大于|>|少於|低於|小於|小于|低于|<)$/.test(op))limits[where+'Open']=true;
  }
  for(const [,amount,op] of s.matchAll(new RegExp(n+'(以上|以下|以內|以内)','g'))){
    limits[op==='以上'?'min':'max']=toNumber(amount);
  }
  // 查「上次的 230 元」是等額條件。日期、規格、區間與被引號保護的品名不能當成金額。
  if (limits.min == null && limits.max == null && /查|搜尋|找出|列出|金額/.test(s)) {
    const marked = '(?:' + currency + '(' + number + ')(?:元|塊|块)|(?:NT\\$|CN¥|US\\$|¥|\\$)(' + number + ')(?![\\d.,年月日]))';
    const prices = [...s.matchAll(new RegExp('(?:^|[^0-9.,-])' + marked, 'g'))];
    const range = s.match(new RegExp('(?:^|[^0-9.,-])' + marked + '(?:至|到|[-–—~])' + marked));
    if (range) return { min:toNumber(range[1] || range[2]), max:toNumber(range[3] || range[4]) };
    if (prices.length === 1 && !/(?:[\d元塊块](?:至|到|[-–—~])[$¥]?\d)/.test(s)) {
      limits.min = limits.max = toNumber(prices[0][1] || prices[0][2]);
    }
  }
  return limits;
}

export function withinAmount(n,f){
  return n!=null&&(f.min==null||(f.minOpen?n>f.min:n>=f.min))&&(f.max==null||(f.maxOpen?n<f.max:n<=f.max));
}
