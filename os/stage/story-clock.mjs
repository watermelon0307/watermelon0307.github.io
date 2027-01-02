// Story dates are local calendar labels. Never fill a missing year from the
// device clock, and never convert a scene to the reader's timezone.
function leap(y){
  return y%4===0&&(y%100!==0||y%400===0);
}
function ordinal(year,month,day){
  const days=[31,leap(year)?29:28,31,30,31,30,31,31,30,31,30,31];
  if(year<1||year>9999||month<1||month>12||day<1||day>days[month-1])return null;
  const y=year-1;
  return 365*y+Math.floor(y/4)-Math.floor(y/100)+Math.floor(y/400)
    +days.slice(0,month-1).reduce((sum,v)=>sum+v,0)+day;
}

// A label must identify one date. Free-form prose, ranges and relative labels
// remain in the user's text without manufacturing an exact day offset.
const clock=/^(?:T|凌晨|清晨|早晨|早上|上午|中午|午後|下午|傍晚|晚上|夜晚|深夜|清早|晚間|夜裡)?\s*(?:(?:[01]?\d|2[0-3])(?::[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?|[點点時时](?:半|[0-5]?\d分?)?))?$/u;
function parse(value){
  if(typeof value!=='string'||value.length>128)return null;
  const text=value.normalize('NFKC').trim();
  const zh=text.match(/^(?:(?:民[國国]\s*([1-9]\d{0,2})|(\d{4}))\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日號号]/u);
  const numeric=!zh&&text.match(/^(?:(\d{4})([-/.]))?(\d{1,2})([-/.])(\d{1,2})(?!\d)/u);
  if(!zh&&!numeric)return null;
  if(numeric&&numeric[2]&&numeric[2]!==numeric[4])return null;
  const suffix=text.slice((zh||numeric)[0].length).trim();
  if(!clock.test(suffix)||suffix==='T')return null;
  const year=zh?(zh[1]?1911+Number(zh[1]):zh[2]):numeric[1];
  return {year:year===undefined?null:Number(year),month:Number((zh||numeric)[3]),day:Number(zh?zh[4]:numeric[5])};
}
function between(a,b,y1,y2){
  const start=ordinal(y1,a.month,a.day),end=ordinal(y2,b.month,b.day);
  if(start===null||end===null||end<start)return null;
  return end-start;
}

// Two yearless dates are in one story year. Never assume a rollover. If that
// unknown year's leap status would change the answer, keep the date ambiguous.
export function elapsedDays(earlierTime,currentTime){
  const a=parse(earlierTime),b=parse(currentTime);
  if(!a||!b)return null;
  if(a.year!==null&&b.year!==null)return between(a,b,a.year,b.year);
  if(a.year!==b.year)return null;
  const days=between(a,b,2000,2000);
  return days!==null&&days===between(a,b,2001,2001)?days:null;
}
