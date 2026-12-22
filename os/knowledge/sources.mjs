import {need,invalid,real,docID,memoID,fold,record} from './document.mjs';

// Images, checkboxes without text, addresses in attachment attributes,
// archived, locked and deleted memos never enter the picker or search.
function notes(host){
  let db;
  try{
    const raw=host.memos();
    if(raw==null||raw==='')return new Map();
    if(typeof raw!=='string'||raw.length>12*1024*1024)throw invalid();
    db=JSON.parse(raw);
    if(db?.v!==2||!Array.isArray(db.notes))throw invalid();
  }catch{throw invalid('notes_unavailable',409);}
  const entries=new Map(),unsafe=new Set();
  for(const n of db.notes){
    if(!record(n)||!memoID(n.id))continue;
    if(entries.has(n.id)||n.lock||n.del||n.arch||n.smart==='diary'||n.private||n.hidden||!Array.isArray(n.blocks)){
      unsafe.add(n.id);continue;
    }
    entries.set(n.id,n);
  }
  for(const id of unsafe)entries.delete(id);
  return entries;
}
const textTypes=new Set(['p','h1','h2','h3','bul','num','quote','todo','toggle','text']);
function flatten(n){
  const body=n.blocks.filter(b=>record(b)&&textTypes.has(b.t)&&typeof b.v==='string').map(b=>b.v).join('\n');
  const title=typeof n.title==='string'?n.title.trim().slice(0,100):'';
  return {id:n.id,title:title||body.trim().slice(0,24),body,stamp:String(n.at??'')};
}
function projection(kind,source,hash){
  if(!source)return null;
  const {id,title,body,stamp}=source;
  if(!title&&!body.trim())return null;
  const digest=hash(JSON.stringify([kind,id,title,body,stamp]));
  return {kind,ref:id,title,body,digest,...kind==='file'?{rev:Number(stamp)}:{}};
}
export function sources(host){
  // Only memoized for one API request. No document titles or text in
  // persisted nodes. Unavailable and trashed sources have identical shape.
  let index;
  const memos=()=>{
    if(!index)index=notes(host);
    return index;
  };
  function list({kind,q='',cursor=0}){
    need(typeof q==='string'&&q.length<=100&&real(cursor,0,100000));
    if(kind==='file')return host.files.catalog('text',q,cursor);
    need(kind==='memo');
    const term=fold(q);
    const rows=[...memos().values()].map(flatten)
      .filter(v=>v.title&&(!term||fold(v.title).includes(term)))
      .sort((a,b)=>(Number(b.stamp)||0)-(Number(a.stamp)||0)||a.id.localeCompare(b.id));
    return {items:rows.slice(cursor,cursor+30).map(({id,title,stamp})=>({id,title,updated:Number(stamp)||0})),
      next:cursor+30<rows.length?cursor+30:null};
  }
  function live(kind,ref,strict=false){
    if(kind==='memo'){
      need(memoID(ref));
      let n;
      try{n=memos().get(ref);}catch(e){if(strict)throw e;return null;}
      if(!n)return null;
      const source=flatten(n);
      if(source.body.length>131072){
        if(strict)throw invalid('source_large',409);
        return null;
      }
      return projection(kind,source,host.hash);
    }
    need(kind==='file'&&docID(ref));
    const row=host.files.source(ref);
    return row?projection(kind,{...row,stamp:String(row.rev)},host.hash):null;
  }
  function preview({kind,ref}){
    const r=live(kind,ref,true);
    need(r,'missing_source',404);
    return r;
  }
  function read(card){
    if(card.kind==='card')return {state:'ok',title:card.title,body:card.text};
    const r=live(card.kind,card.ref);
    if(!r)return {state:'missing'};
    if(r.digest!==card.digest)return {state:'changed'};
    return {state:'ok',title:r.title,body:r.body};
  }
  return {list,read,preview};
}
