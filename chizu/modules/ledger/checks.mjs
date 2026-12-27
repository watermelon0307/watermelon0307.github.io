// 工具、報表、匯入共同採用曆日。拒絕會被 Date 正規化成其他月份的值。
import { today, endOfMonth, addMonths } from '../../core/time.mjs';

export function validDate(d){
  return typeof d==='string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
}
// 轉帳可能隔日才到帳，帳單在兩邊到期以前仍是草稿。
export const dueOn=e=>e.targetDate>e.date?e.targetDate:e.date;
export const needsTime=(e,T=today())=>dueOn(e)>T;
export function day(d){
  if(d==null||d==='')return today();
  if(!validDate(d))throw Error('請用 YYYY-MM-DD 填寫有效日期');
  return d;
}
export function postingDay(d){
  const date=day(d);
  if(date>today())throw Error('未來的交易請先保留，入帳日到達後再確認。');
  return date;
}
export function monthlyStart(n,T=today()){
  if(!Number.isInteger(n)||n<1||n>31)throw Error('扣款日請填 1 到 31 日');
  const at=month=>{
    const d=month.slice(0,8)+String(n).padStart(2,'0'), end=endOfMonth(month);
    return d>end?end:d;
  };
  const start=at(T);
  return start<T?at(addMonths(T,1)):start;
}
export function validAmount(n,cur,round){
  if(typeof n!=='number'||!Number.isFinite(n)||n<=0||n>1e12||!(round(n,cur)>0))
    throw Error('請核對金額和幣別的小數位數');
  return round(n,cur);
}
