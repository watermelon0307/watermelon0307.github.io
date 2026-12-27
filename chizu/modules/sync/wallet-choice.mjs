// 比對中的資料只活在這個分頁。狀態、日誌與錯誤物件只含筆數和不含資料的索引。
import {canonical} from '../../text/diff.mjs';
import {SyncError} from './remotes.mjs';

const pending=new WeakMap(),confirmed=new WeakMap();
const matches=(data,scope)=>data&&data.scope===scope&&data.until>=Date.now();
const valid=(versions,picks)=>picks instanceof Map&&picks.size===versions.size&&
  [...versions].every(([id,group])=>Number.isInteger(picks.get(id))&&group[picks.get(id)]);

export function chooseWallet(scope,answer){
  return versions=>{
    const prior=confirmed.get(answer);
    if(matches(prior,scope)&&valid(versions,prior.picks)&&canonical([...versions])===prior.seen)
      return prior.picks;
    const notice={};
    pending.set(notice,{versions,scope,until:Date.now()+300000});
    throw new SyncError(`有 ${versions.size} 筆錢包紀錄在不同裝置改過，請選擇要保留的版本。`,
      {money:true,notice});
  };
}

export function readChoices(notice,scope){
  const data=pending.get(notice);
  if(!matches(data,scope))return null;
  return data.versions;
}

export function pickChoices(notice,scope,picks){
  const data=pending.get(notice);
  if(!matches(data,scope)||!valid(data.versions,picks))throw new SyncError('請重新同步，再比對版本。');
  pending.delete(notice);
  const answer={};
  confirmed.set(answer,{scope,seen:canonical([...data.versions]),picks:new Map(picks),until:data.until});
  return answer;
}
export const finishChoice=answer=>confirmed.delete(answer);
