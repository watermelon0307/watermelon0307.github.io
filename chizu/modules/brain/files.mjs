// 只保留擷取的文字，離開頁面或移除後，還在讀取的工作也不能重用來源。
import {me} from '../../core/account.mjs';
import {shortId} from '../../core/id.mjs';
import {isOn,canLeave} from '../../core/registry.mjs';
import {readState,areaOf} from '../../core/privacy.mjs';

const live=new WeakSet();
export const kinds='.pdf,.docx,.pptx,.xlsx,.txt,.md,.markdown,.csv,.tsv,.srt,.vtt,.json';
const extensions=new Set(kinds.split(','));
export function available(doc,ctx){
  return live.has(doc)&&(!ctx||readState(areaOf('know'))!=='off'&&canLeave({kind:'file'}));
}
export function release(docs){
  for(const doc of docs)live.delete(doc);
}
export function tempDocuments(rows,owner,existing=[]){
  if(owner!==me.peek().id)throw Error('使用者已切換，請重新選擇檔案。');
  let chars=existing.reduce((n,f)=>n+f.text.length,0);
  const out=[];
  for(const f of rows){
    if(typeof f.name!=='string'||typeof f.text!=='string'||!f.text.trim())continue;
    if((chars+=f.text.length)>500000)throw Error('文字超過 50 萬字，請先分段。');
    if([...existing,...out].some(d=>d.title===f.name&&d.text===f.text))continue;
    const doc=Object.freeze({title:f.name,text:f.text,owner,id:'file-'+shortId(14),type:'file'});
    out.push(doc);
  }
  out.forEach(d=>live.add(d));
  return out;
}
export async function extract(files,existing,owner,signal){
  const {readFile}=await import('../chat/files.mjs');
  const check=()=>{
    if(signal.aborted||owner!==me.peek().id||!isOn('brain'))throw new DOMException('已停止','AbortError');
  };
  let docs=[];
  const errors=[];
  try{
    for(const file of files){
      check();
      try{
        if(file.type.startsWith('audio/')||!extensions.has(file.name.slice(file.name.lastIndexOf('.')).toLowerCase()))
          throw Error('請選文字文件、試算表、簡報、PDF 或字幕。');
        // 與閱讀器共用離線解析器，這裡不用語音、圖片或外部轉檔服務。
        const row=await readFile(file);
        check();
        const batch=tempDocuments([row],owner,[...existing,...docs]);
        if(!batch.length)throw Error('已加入相同檔案');
        docs.push(...batch);
      }catch(e){
        if(e.name==='AbortError')throw e;
        errors.push(file.name+' · '+e.message);
      }
    }
    return {docs,errors};
  }catch(e){release(docs);throw e;}
}
export function pageOf(text,at){
  let page;
  for(const m of text.slice(0,at).matchAll(/^\[p\.(\d{1,3})\]$/gm))page=m[1];
  return page;
}
