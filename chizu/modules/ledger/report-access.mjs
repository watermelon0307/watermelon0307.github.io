// 報表與日程共用相同的可見性判斷。查看信用卡繳款日時不需要載入報表目錄。
import { store } from '../../core/store.mjs';
import { kindOff } from '../../core/privacy.mjs';
import * as L from './data.mjs';
import {toolAllows,acceptsBook} from './ai-access.mjs';
import { bookShut } from './lock.mjs';

export const safeBook=(b,ai=false)=>b?.kind==='lbook'&&!b.deletedAt&&!bookShut(b)&&!b.locked&&!b.secret&&
  (!ai||acceptsBook(b));
export function allowed(o,ai=false){
  if(!o||o.deletedAt||o.locked||o.secret||(ai&&(kindOff(o.kind)||!toolAllows(o))))return false;
  if(o.kind==='assetshot'&&L.missingEntries())return false;
  if(o.kind==='lbook')return safeBook(o,ai);
  if(o.bookId&&!safeBook(store.get(o.bookId),ai))return false;
  if(o.kind==='account'&&o.hide)return false;
  if(o.kind==='possession'&&o.expenseId){
    const e=store.get(o.expenseId);
    if(e&&!allowedExpense(e,ai))return false;
  }
  return true;
}
export function allowedExpense(e,ai){
  if(e?.kind!=='expense'||!allowed(e,ai))return false;
  if(ai && [e.account,e.to].some(id=>id&&store.get(id)?.hide))return false;
  return true;
}
