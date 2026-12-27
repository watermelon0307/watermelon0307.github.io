import {digits,rounded} from './currencies.mjs';

// 對帳單以應付金額表達卡費，帳本以資產增減表達每筆收付。先轉回帳本方向。
// 期初有落差時，只找這段期間新增的差額。沒填期初時由介面說明假設。
export function periodNeed(snap,diff){
  if(!snap||!diff||diff.error||!Number.isFinite(diff.gap))return null;
  const movement=diff.movement??diff.gap;
  return rounded(snap.credit?-movement:movement,snap.currency)||null;
}

// 用幣別最小單位查找單筆或兩筆同向草稿。遇到多種組合時不選任一組當作答案。
export function balanceClues(snap,diff,rows,drafts){
  const amount=periodNeed(snap,diff),scale=10**digits(snap.currency);
  const unit=v=>Number.isFinite(v)?Math.round(v*scale):null;
  const goal=unit(amount),items=[],index=new Map(),seen=new Set();
  let pair=null,ambiguous=false;
  const within=r=>r.date>=snap.from&&r.date<=snap.to;
  if(!goal||!Number.isSafeInteger(goal))return {items,ambiguous};
  for(const row of drafts){
    if(!within(row)||!row.id||seen.has(row.id))continue;
    const n=unit(row.value);
    if(!Number.isSafeInteger(n)||!n||Math.sign(n)!==Math.sign(goal))continue;
    seen.add(row.id);
    if(n===goal){items.push({kind:'draft',rows:[row]});continue;}
    if(Math.abs(n)>Math.abs(goal))continue;
    const before=index.get(goal-n);
    if(before){
      if(pair||before.more)ambiguous=true;
      else pair={kind:'pair',rows:[before.row,row]};
    }
    const hit=index.get(n);
    if(hit)hit.more=true;
    else index.set(n,{row});
  }
  if(pair&&!ambiguous)items.push(pair);
  // 帳內多一筆收付時，該筆的正負方向與差額相反。只提示使用者回查，不反向入帳。
  for(const r of rows){
    if(within(r)&&(!r.checked||r.flagged)&&unit(r.value)===-goal)items.push({kind:'posted',rows:[r]});
  }
  return {items,ambiguous};
}
