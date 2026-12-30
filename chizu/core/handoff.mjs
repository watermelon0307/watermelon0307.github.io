// 只在同一個頁面內交接檔案。網址是一次性代碼；未完成的交接在切換身分或停用任一工具後失效。
import {effect} from './lib.mjs';
import {isOn} from './registry.mjs';
import {me} from './account.mjs';
import {shortId} from './id.mjs';

export function handoff(target,tools,ttl=5*60*1000){
  const pending=new Map();
  function discard(key){
    const item=pending.get(key);
    if(!item)return;
    clearTimeout(item.timer);
    pending.delete(key);
    return item;
  }
  effect(()=>{
    const owner=me.value.id,active=isOn(target);
    const sources=tools.filter(isOn);
    for(const [key,item] of pending)
      if(!active||item.owner!==owner||!sources.includes(item.tool))discard(key);
  });
  function stage(tool,payload){
    if(!tools.includes(tool)||!isOn(tool)||!isOn(target))return;
    if(pending.size>=5)discard(pending.keys().next().value);
    const key=shortId(24);
    pending.set(key,{owner:me.peek().id,until:Date.now()+ttl,tool,payload,timer:setTimeout(()=>discard(key),ttl)});
    return key;
  }
  function take(key,tool){
    if(tool&&tool!==pending.get(key)?.tool)return;
    const item=discard(key);
    if(!item||item.owner!==me.peek().id||Date.now()>=item.until||!isOn(target)||!isOn(item.tool))return;
    return item.payload;
  }
  return {stage,take};
}
