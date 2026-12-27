import {store} from '../../core/store.mjs';
import {db} from '../../core/db.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {runAction,filesOf,handle,connection} from '../../connect/index.mjs';
import {folderReady} from '../../connect/folder.mjs';
import {acceptsNote,safePath,mdPath,fingerprint,direction,incoming,outgoing} from './exchange-plan.mjs';
import {keepIds,setBlocks,makeNote} from './data.mjs';

const dbKey=c=>'notes.exchange.'+c.id;
const history=async c=>await db.kvGet(dbKey(c))||[];
const signature=c=>JSON.stringify([c?.service,c?.config,c?.secrets,c?.allow]);
export const isDirectory=c=>['folder','webdav'].includes(c.service);
export const canSend=c=>c.allow.includes(isDirectory(c)?'update':c.service==='memos'?'create':'external');
const dateTime=()=>new Date().toISOString();
function guard(c,signal){
  if(signal?.aborted)throw new DOMException('已停止','AbortError');
  if(!c||signature(c)!==signature(connection(c.id)))throw Error('連線或權限有變更，請再次預覽。');
  if(c.service!=='folder'&&localOnly())throw Error('純本機模式下不可使用遠端連接。');
}
const openFolder=async c=>{if(c.service==='folder')await folderReady(await handle(c).folder(),{ask:true});};
const isMd=row=>{
  if(!row.name||/[\\/]/.test(row.name)||!row.dir&&!/\.md$/i.test(row.name))return false;
  try{return safePath(row.path)===row.path;}catch{return false;}
};
export async function browse(c,{dir='',cursor='',signal}={}){
  guard(c,signal);
  if(!c.allow.includes('read')||c.service==='flomo')throw Error('請先允許此連線讀取資料。');
  if(c.service==='memos'){
    const page=await runAction(c.id,'list',{limit:50,cursor},{signal});
    guard(c,signal);
    const known=await history(c),items=[];
    for(const row of page.items){
      const key=await fingerprint(row.id),link=known.find(x=>x.key===key);
      if(link&&!acceptsNote(store.peek(link.id)))continue;
      items.push({path:row.id,name:row.content.trim().split('\n')[0].slice(0,140),id:link?.id});
    }
    return {items,cursor:page.cursor};
  }
  await openFolder(c);guard(c,signal);
  const result=await filesOf(c.id).list(safePath(dir),{signal});
  guard(c,signal);
  const known=await history(c);
  const items=await Promise.all(result.filter(isMd).map(async row=>{
    if(row.dir||!known.length)return row;
    const key=await fingerprint(row.path),link=known.find(x=>x.key===key);
    if(link&&!acceptsNote(store.peek(link.id)))return null;
    return {...row,id:link?.id};
  }));
  return {items:items.filter(Boolean).sort((a,b)=>Number(b.dir)-Number(a.dir)||a.name.localeCompare(b.name)),cursor:''};
}
async function remoteInfo(c,path,signal){
  if(!path)return null;
  guard(c,signal);
  if(c.service==='memos'){
    const row=await runAction(c.id,'get',{id:path},{signal});
    return {text:row.content};
  }
  const dir=path.split('/').slice(0,-1).join('/');
  const index=await filesOf(c.id).list(safePath(dir),{signal});
  const file=index.find(x=>x.path===path);
  if(!file){
    if(index.some(x=>x.path.normalize().toLowerCase()===path.normalize().toLowerCase()))throw Error('已有大小寫或編碼相近的檔名，請從目錄裡挑選原檔。');
    return null;
  }
  if(file.dir||!isMd(file)||file.size>400000)throw Error('請選擇十萬字內的 Markdown 文件。');
  guard(c,signal);
  const bytes=await filesOf(c.id).get(path,{signal,as:'bytes'});
  if(bytes.length>400000)throw Error('請分段後再試。');
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('這份檔案需要轉成 UTF-8。');}
  return {text,etag:file.etag};
}
export async function compare(c,{id,path,dir='',signal}={}){
  guard(c,signal);
  if(!isDirectory(c)&&!['memos','flomo'].includes(c.service))throw Error('不支援此連線。');
  if(isDirectory(c)){
    await openFolder(c);
    if(path&&(!/\.md$/i.test(path)||safePath(path)!==path))throw Error('請使用目錄內的 Markdown 檔案。');
    if(!path&&id)path=mdPath(dir,store.peek(id)?.title);
  }
  if(c.service==='flomo'&&path)throw Error('Flomo 只能新增筆記。');
  if(!id&&!path)throw Error('請挑選一份筆記。');
  const key=path?await fingerprint(path):null,links=await history(c);
  const link=key&&links.find(x=>x.key===key);
  if(link&&id&&link.id!==id)throw Error('這個位置已配對其他筆記。請更換檔名。');
  const noteId=link?.id||id,note=store.peek(noteId);
  if(noteId&&!acceptsNote(note))throw Error('筆記已移除、上鎖或含有進階格式，不會重新帶回。');
  const local=note?outgoing(note):null;
  const remote=await remoteInfo(c,path,signal);
  guard(c,signal);
  if(!remote&&!local)throw Error('文件不存在，請重新整理清單。');
  const doc=remote?incoming(remote.text,c.service==='memos'?'Memos':path):null;
  const lh=local?await fingerprint(local):null,rh=remote?await fingerprint(remote.text):null;
  const kind=direction(lh,rh,link);
  const existing=links.find(x=>x.id===id&&!path&&x.local===lh);
  if(noteId&&(!acceptsNote(store.peek(noteId))||outgoing(store.peek(noteId))!==local))throw Error('筆記已變更，請再比對一次。');
  const push=canSend(c)&&!!local&&!doc?.literal&&(!remote||isDirectory(c)&&!!remote.etag);
  return {id:noteId,path,local,remote,doc,key,link,kind:existing?'same':kind,lh,rh,existing,
    canPush:push&&(!remote||!!link),canPull:!!remote&&!doc.literal&&(!note||!!link),canPair:kind==='pair'};
}
const changing=new Set();
export async function apply(c,plan,mode,{signal}={}){
  guard(c,signal);
  if(changing.has(c.id))throw Error('此連線正在對照筆記。');
  changing.add(c.id);
  try{
    if(!({pull:plan.canPull,push:plan.canPush,copy:!!plan.remote,pair:plan.canPair})[mode]||
       !['pull','push','copy','pair'].includes(mode))throw Error('無法進行這項變更。');
    const {id,path,local,remote,link}=plan;
    const fresh=await compare(c,{id,path,signal}),doc=fresh.doc;
    guard(c,signal);
    if(fresh.local!==local||fresh.remote?.text!==remote?.text||fresh.remote?.etag!==remote?.etag||
       fresh.kind!==plan.kind||JSON.stringify(fresh.link)!==JSON.stringify(link))throw Error('預覽後有新變更，請重新對照。');
    let note=id?store.peek(id):null,target=path,rh=plan.rh;
    if(note&&(!acceptsNote(note)||outgoing(note)!==local))throw Error('筆記已變更，請重新對照。');
    if(mode==='push'){
      if(!fresh.canPush)throw Error('已失去寫入權限。');
      if(isDirectory(c)){
        await filesOf(c.id).put(path,local,{type:'text/markdown;charset=utf-8',overwrite:!!remote,ifMatch:remote?.etag,signal});
      }else{
        const r=await runAction(c.id,c.service==='flomo'?'send':'create',{content:local},{signal});
        target=r.id||('flomo/'+id);
      }
      rh=plan.lh;
    }else if(mode==='pull'||mode==='copy'){
      if(mode==='copy'||!note){
        note=makeNote({title:doc.title+(mode==='copy'?' · 副本':''),blocks:doc.blocks});
      }else{
        store.tx('從筆記對照更新',()=>{
          setBlocks(id,keepIds(note.blocks,doc.blocks));
          if(doc.title!==note.title&&note.type!=='journal')store.update(id,{title:doc.title});
        });
        note=store.peek(id);
      }
      if(mode==='copy')return note;
    }
    guard(c,signal);
    const key=await fingerprint(target),links=await history(c);
    const row={key,id:note.id,local:mode==='pull'?await fingerprint(outgoing(note)):plan.lh,remote:rh,at:dateTime()};
    guard(c,signal);
    await db.kvSet(dbKey(c),[row,...links.filter(x=>x.key!==key)]);
    return note;
  }finally{changing.delete(c.id);}
}
