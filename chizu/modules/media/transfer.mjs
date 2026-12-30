// 跨工作室只移交使用者選擇的文字和標題，網址不含內容或檔名。
import {handoff} from '../../core/handoff.mjs';
const {stage,take}=handoff('media',['scan','voice','chat']);
function send(pane,tool,doc){
  const token=stage(tool,doc);
  if(token)pane.go('#/media?'+tool+'='+token);
}
export function sendText(pane,tool,text,title){
  if(tool!=='voice'&&tool!=='scan')return;
  if(!text.trim())throw Error('請先輸入文字。');
  if(text.length>500000)throw Error('文字超過 50 萬字，請分批選取。');
  send(pane,tool,{text,name:title.trim()||(tool==='scan'?'影像筆記':'語音筆記')});
}

// 對話草稿不必先傳送。只取兩份文字附件，不帶輸入框、圖片、對話紀錄或關聯物件。
export function sendPair(pane,docs){
  if(docs.length!==2||docs.some(f=>!f.text?.trim()))throw Error('版本比較請勾選兩份來源。');
  if(docs[0].text.length+docs[1].text.length+1>500000)throw Error('文字超過 50 萬字，請先分段。');
  send(pane,'chat',docs.map(({name,text,stats})=>({name,text,stats})));
}
export const takeText=(tool,token)=>take(token,tool);
