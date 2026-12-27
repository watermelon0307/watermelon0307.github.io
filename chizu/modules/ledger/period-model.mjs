// 對帳保存的是該次比對，不會製造一筆調整交易。帳單輸入方向一律先轉成帳戶正負值。
import {validDate} from './checks.mjs';
import {currencyIndex,rounded} from './currencies.mjs';
import {moneyValue} from './calc.mjs';

export function rangeError(from,to,now){
  if(!validDate(from)||!validDate(to))return '請核對起訖日';
  if(from>to)return '起日不能晚於迄日';
  if(to>now)return '只能核對今天或之前的帳單';
  return '';
}

export function periodDiff(snapshot,{opening,ending}){
  const {credit,currency,start,end}=snapshot;
  const sign=credit?-1:1;
  const round=n=>rounded(n,currency);
  const initial=moneyValue(opening,currency),closing=moneyValue(ending,currency);
  if(!Number.isFinite(initial??0)||!Number.isFinite(closing??0))return {error:'請核對對帳單的金額與幣別'};
  const drift=initial==null?null:round(initial-start*sign);
  const gap=closing==null?null:round(closing-end*sign);
  const movement=gap==null||drift==null?null:round(gap-drift);
  return {initial,closing,drift,gap,movement};
}

export function summarizePeriod({currency,credit,from,to,start,end,rows}){
  let incoming=0,outgoing=0,flagged=0,checked=0;
  for(const r of rows){
    if(r.value==null||!Number.isFinite(r.value))throw Error('仍有未換算的交易。');
    if(r.value>=0)incoming+=r.value;
    else outgoing-=r.value;
    if(r.flagged)flagged++;
    else if(r.checked)checked++;
  }
  return {from,to,credit,currency,start,end,incoming:rounded(incoming,currency),outgoing:rounded(outgoing,currency),
    count:rows.length,flagged,checked};
}

const amounts=['start','end','incoming','outgoing','closing'];
const counts=['count','flagged','checked'];
const amount=(n,c)=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER&&rounded(n,c)===n;
export function periodRecord(o){
  if(!o||!validDate(o.at)||rangeError(o.from,o.to,o.at)||!currencyIndex.has(o.currency)||
      typeof o.credit!=='boolean'||o.initial!=null&&!amount(o.initial,o.currency)||
      !amounts.every(k=>amount(o[k],o.currency))||o.incoming<0||o.outgoing<0||
      !counts.every(k=>Number.isSafeInteger(o[k])&&o[k]>=0)||o.checked+o.flagged>o.count)return null;
  return {at:o.at,from:o.from,to:o.to,credit:o.credit,currency:o.currency,initial:o.initial??null,
    start:o.start,end:o.end,incoming:o.incoming,outgoing:o.outgoing,closing:o.closing,
    count:o.count,checked:o.checked,flagged:o.flagged};
}
export const samePeriod=(x,y)=>!!x&&!!y&&x.currency===y.currency&&x.credit===y.credit&&x.from===y.from&&x.to===y.to;
export const totalsChanged=(saved,next)=>!samePeriod(saved,next)||['start','end','incoming','outgoing',...counts].some(k=>saved[k]!==next[k]);
export const historicalGap=saved=>rounded(saved.closing-(saved.credit?-1:1)*saved.end,saved.currency);
export function recordCompare(snap,diff,at){
  if(diff.error||diff.closing==null)throw Error(diff.error||'請填入期末金額');
  const r=periodRecord({...snap,at,initial:diff.initial,closing:diff.closing});
  if(!r)throw Error('請核對日期與金額');
  return r;
}
export function periodCsv(name,snap,diff,lines){
  const {currency,from,to,credit,start,end,incoming,outgoing,count,checked,flagged}=snap;
  return [
    ['帳戶','幣別','起日','迄日','期初帳面','期間存入','期間扣除','期末帳面','筆數','已核對','已標記'],
    [name,currency,from,to,start,incoming,outgoing,end,count,checked,flagged],[],
    [credit?'期初應繳':'對帳單期初',credit?'期末應繳':'對帳單期末','期初差額','期末差額','期間異動差額'],
    [diff.initial,diff.closing,diff.drift,diff.gap,diff.movement].map(n=>n??''),[],
    ['入帳日','名稱','帳戶變化','核對狀態'],
    ...lines.map(r=>[r.date,r.title,r.value,r.flagged?'已標記':r.checked?'已核對':'未核對'])
  ];
}
