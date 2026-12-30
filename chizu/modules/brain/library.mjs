// 只讀取三種有原文、可回看的來源。不要從搜尋索引反查同名物件或展開嵌入物件。
import {me} from '../../core/account.mjs';
import {store} from '../../core/store.mjs';
import {isOn,titleOf,routeOf,canLeave,canShareWithAI} from '../../core/registry.mjs';
import {walk,blocksToText} from '../../fmt/blocks.mjs';
import {textOf} from '../notes/data.mjs';
import {available,pageOf} from './files.mjs';
import {intent,inspect,choose,excerpt} from './evidence.mjs';

export const types={note:'筆記',research:'研究',card:'知識卡'};
export const icons={note:'note',research:'flask',card:'cards-three',file:'file-text'};
export const categories={...types,file:'暫用文件'};
const area={note:'notes',research:'research',card:'cards'};
export const changed='來源已變更，請重新查詢。';
const readable=(o,ctx)=>{
  if(!o||o.secret||o.locked||o.private||o.archived||o.deletedAt||o.encrypted)return false;
  if(!ctx)return true;
  return ctx.source==='ai'&&!ctx.local?canShareWithAI(o,ctx.grants):canLeave(o);
};
export function current(doc,ctx){
  if(!doc||doc.owner!==me.value.id||!isOn('brain'))return false;
  if(doc.type==='file')return available(doc,ctx);
  if(!isOn(area[doc.type]))return false;
  return [doc.item,doc.deck].filter(Boolean).every(o=>o===store.get(o.id)&&readable(o,ctx));
}
const key=(obj,source)=>JSON.stringify([obj.id,source?.id||'']);
function source(item,owner,ref,deck){
  const type=item.kind,title=ref?.title||item.front||titleOf(item);
  return {
    id:key(item,ref),item,owner,type,deck,title,group:ref?titleOf(item):deck?titleOf(deck):'',
    path:routeOf(item),updated:item.updatedAt,ref:ref?.id,
    get text(){
      if(ref)return ref.text;
      if(deck)return [item.front,item.back].filter(Boolean).join(' · ');
      return textOf(item)||item.markdown||'';
    }
  };
}
export function library(ctx){
  if(!isOn('brain'))return [];
  const owner=me.value.id,out=[];
  for(const [kind,mod] of Object.entries(area)){
    if(!isOn(mod))continue;
    for(const item of store.all(kind,{archived:false})){
      if(!readable(item,ctx))continue;
      if(kind==='research'){
        for(const ref of item.sources||[]){
          if(ref.id&&typeof ref.text==='string'&&ref.text.trim()&&readable(ref,null))out.push(source(item,owner,ref));
        }
      }else if(kind==='card'){
        const deck=store.get(item.deckId);
        if(deck?.kind==='deck'&&readable(deck,ctx)&&item.front&&item.back)out.push(source(item,owner,null,deck));
      }else if(!item.knowledgeAnswer&&(item.excerpt?.trim()||item.markdown?.trim()||textOf(item).trim()))out.push(source(item,owner));
    }
  }
  return out.sort((a,b)=>b.updated.localeCompare(a.updated));
}
export function verify(result,ctx){
  if(result.owner!==me.value.id||!isOn('brain'))return false;
  return result.rows.every(row=>current(row.doc,ctx));
}
export const forModel={source:'ai',local:true};
export function checked(result,ctx){
  if(!verify(result,ctx))throw Error(changed);
  for(const row of result.rows)excerpt(row.doc,row,0);
}
export async function ask(input,docs,{ctx,signal,limit=8,progress}={}){
  const owner=me.value.id,question=intent(input);
  let clock=performance.now(),rows=[],visited=0;
  function check(){
    if(signal?.aborted)throw new DOMException('已停止','AbortError');
    if(me.peek().id!==owner||!isOn('brain'))throw Error(changed);
  }
  check();
  for(const doc of docs){
    if(!current(doc,ctx))throw Error(changed);
    const pass=inspect(doc,question);
    for(;;){
      if(performance.now()-clock>12){
        progress?.(visited);
        await new Promise(ok=>setTimeout(ok,0));
        check();
        if(!current(doc,ctx))throw Error(changed);
        clock=performance.now();
      }
      const {value,done}=pass.next();
      if(done){
        for(const hit of value){
          const page=doc.type==='file'&&/\.pdf$/i.test(doc.title)?pageOf(doc.text,hit.at):null;
          rows.push({...hit,doc,page});
        }
        break;
      }
    }
    visited++;
  }
  check();
  const result={owner,input:question.question,rows:choose(rows,limit),visited};
  checked(result,ctx);
  return result;
}
export function quoted(row,n){
  const {doc,paragraph,quote}=row;
  return {source:n+1,title:doc.title.slice(0,160),paragraph,quote};
}
export function checkSnapshot(result,ctx){
  checked(result,ctx);
  if(!result.rows.length||!isOn('notes'))throw Error('請先選擇來源並開啟筆記。');
}


// 深層連結只帶物件、段落或位置，搜尋問題及文字不放進網址、瀏覽紀錄。
export function sourcePath(row){
  const {doc,at,quote}=row;
  if(!current(doc))throw Error(changed);
  excerpt(doc,row,0);
  if(doc.type==='file')return null;
  if(doc.type==='research'){
    const params=new URLSearchParams({source:doc.ref,v:doc.item.version,at,len:quote.length});
    return doc.path+'?'+params;
  }
  if(doc.type==='note'){
    let pos=0,id;
    walk(doc.item.blocks,b=>{
      if(b.type==='columns')return;
      const text=blocksToText([b]);
      if(!text)return;
      if(at>=pos&&at+quote.length<=pos+text.length){
        id=b.id;
        return 'stop';
      }
      pos+=text.length+1;
    });
    if(id)return doc.path+'?b='+encodeURIComponent(id);
  }
  return doc.path;
}

// 工作室已開啟的文件只在這一次查詢中使用，不存檔名或建立全站索引。
export async function fileAnswer(files,input,signal,references){
  const {tempDocuments,release}=await import('./files.mjs');
  const rows=tempDocuments(files,me.peek().id);
  try{
    const result=await ask(input,rows,{signal});
    if(!result.rows.length)throw Error('找不到相符的原文。');
    return result.rows.map(({doc,page,paragraph,at,quote})=>{
      const index=files.findIndex(f=>f.text===doc.text&&f.name===doc.title);
      if(references&&index>=0&&doc.text.slice(at,at+quote.length)===quote){
        // 編輯框的行尾固定為 LF，用換算後的位置回到同一段。重複段落不能從頭搜尋。
        const from=doc.text.slice(0,at).replace(/\r\n?/g,'\n').length;
        const text=quote.replace(/\r\n?/g,'\n');
        references.push({index,page,paragraph,from,to:from+text.length,text});
      }
      const place=page?' · p.'+page:'';
      return '['+(index+1)+'] '+doc.title+place+' · 第 '+paragraph+' 段\n'+quote;
    }).join('\n\n');
  }finally{release(rows);}
}
