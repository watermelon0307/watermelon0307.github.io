import {rounded} from './currencies.mjs';
import {scrubBankText} from './bank-model.mjs';
import {dueOn} from './checks.mjs';
import {samePeriod,totalsChanged,historicalGap,periodRecord} from './period-model.mjs';
import {toDelimited} from '../../calc/delimited.mjs';

// 月度整理沿用錢包的結算日。這個範圍的待確認項目只包含已到期的草稿與安排。
export function bookWindow(m,span,now){
  if(typeof m!=='string'||!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(m))return null;
  const [from,end]=span(m);
  if(!from||from>now||end<from)return null;
  return {m,from,to:end>now?now:end,end};
}
export const inWindow=({from,to},d)=>!!d&&from<=d&&d<=to;
export function dueIn(scope,r){
  return inWindow(scope,r.kind==='sub'?r.next:dueOn(r));
}

// 「期末相符」只指餘額，未逐筆核對或期初就有差額時都要另列。
export function condition(snap,history=[]){
  if(!snap)return {state:'missing'};
  const record=history.find(x=>samePeriod(x,snap));
  const saved=periodRecord(record);
  if(!record)return {state:'new'};
  if(!saved||totalsChanged(saved,snap))return {state:'stale'};
  const gap=historicalGap(saved),sign=saved.credit?-1:1;
  const drift=saved.initial==null?null:rounded(saved.initial-sign*saved.start,saved.currency);
  return {state:gap!==0?'gap':drift?'opening':'match',gap,drift,at:saved.at};
}
export function progress(accounts){
  const checked=accounts.filter(x=>x.state==='match').length;
  const needs=accounts.filter(x=>['gap','opening','stale','missing'].includes(x.state)).length;
  return {checked,needs,open:accounts.length-checked-needs};
}
export function monthCSV(model){
  const {range,summary:s,currency,counters,accounts}=model;
  const line=(label,n)=>[label,currency,n];
  const rows=[['月度核對',range.from,range.to],['項目','幣別','金額'],
    line('收入',s.in),line('支出',s.out),line('結餘',s.net),[],
    ['待核對事項','數量','單位'],...counters.map(x=>[x.label,x.count,x.unit]),[],
    ['帳戶','幣別','期初','期末','狀態','期初差額','期末差額','交易筆數','已逐筆核對','標記異常']
  ];
  for(const r of accounts){
    const {snap}=r;
    rows.push([scrubBankText(r.name),r.currency,snap?.start??'',snap?.end??'',states[r.state],r.drift??'',r.gap??'',snap?.count??'',snap?.checked??'',snap?.flagged??'']);
  }
  rows.push([],['帳戶使用餘額正負值，信用卡差額按帳單的待還款方向。'],['轉帳本金不列入收支。數量是各組分別統計，同一筆可能出現在不同組。']);
  return '\uFEFF'+toDelimited(rows,',',{guard:true});
}
export const states={new:'尚未核對',gap:'期末有差額',opening:'期初有差額',match:'期末相符',stale:'需重新核對',missing:'缺少匯率'};
