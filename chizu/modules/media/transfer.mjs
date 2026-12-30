// 跨工作室只移交使用者選擇的文字和標題，網址不含內容或檔名。
import {effect} from '../../core/lib.mjs';
import {isOn} from '../../core/registry.mjs';
import {me} from '../../core/account.mjs';
import {shortId} from '../../core/id.mjs';

const pending=new Map(),ttl=5*60*1000;
const available=tool=>(tool==='scan'||tool==='voice')&&isOn(tool)&&isOn('media');
effect(()=>{
  const owner=me.value.id,media=isOn('media'),scan=isOn('scan'),voice=isOn('voice');
  for(const [key,item] of pending)
    if(!media||item.owner!==owner||!(item.tool==='scan'?scan:voice))pending.delete(key);
});
export function sendText(pane,tool,text,title){
  if(!available(tool))return;
  if(!text.trim())throw Error('請先輸入文字。');
  if(text.length>500000)throw Error('文字超過 50 萬字，請分批選取。');
  const token=shortId(24);
  if(pending.size>=5)pending.delete(pending.keys().next().value);
  pending.set(token,{owner:me.peek().id,tool,until:Date.now()+ttl,
    doc:{text,name:title.trim()||(tool==='scan'?'影像筆記':'語音筆記')}});
  setTimeout(()=>pending.delete(token),ttl);
  pane.go('#/media?'+tool+'='+token);
}
export function takeText(tool,token){
  const item=pending.get(token);
  if(!item||tool!==item.tool)return;
  pending.delete(token);
  if(item.owner!==me.peek().id||Date.now()>=item.until||!available(tool))return;
  return item.doc;
}
