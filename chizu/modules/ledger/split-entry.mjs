// 表單保留原文，預覽與確認共用同一個解析結果。匯入的帳本和備份仍只驗證數值。
import { moneyValue } from './calc.mjs';
import { byItem } from './apportion.mjs';

// 可以有成員不分攤或沒有先墊款。輸錯則保留 NaN，交給表單提示修正。
export function portions(fields,currency){
  return Object.fromEntries(Object.entries(fields||{}).map(([key,value])=>{
    const n=moneyValue(value,currency);
    return [key,n<0?NaN:n??0];
  }));
}
export function readLines(lines,currency){
  return lines.map(line=>({...line,amount:moneyValue(line.amount,currency)}));
}
export function readSplit(split,currency){
  if(!split)return null;
  const s={...split};
  if(s.payments)s.payments=portions(s.payments,currency);
  if(s.mode==='amount')s.parts=portions(s.parts,currency);
  if(s.mode==='items'){
    s.lines=readLines(s.lines||[],currency);
    s.parts=byItem(s.lines,currency);
  }
  return s;
}
