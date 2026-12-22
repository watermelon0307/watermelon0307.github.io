// Per-identity local media store. yw-idn adds the active identity's database
// suffix. Within it every key also starts with the current OS profile. Clips
// never enter localStorage, SQLite, sync, a shared draft, or the model.
import {uuid} from '../shared/uuid.mjs';
import {assets,budget,check,normalize,source,whole,layerFormat} from './reel-model.mjs';

const database='warmth.local.studio.cuts.v1';
const maxProjects=12;
const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[0-9a-f]{4}){3}-[a-f0-9]{12}$/i.test(x);
function clean(row){
  check(row&&id(row.id)&&whole(row.rev,1,2147483647)&&Number.isSafeInteger(row.updated)&&
    Array.isArray(row.ready)&&new Set(row.ready).size===row.ready.length,'CUT_STORE');
  const doc=normalize(row.doc),all=assets(doc);
  check(row.ready.every(hash=>all.has(hash)),'CUT_STORE');
  const bytes=row.ready.reduce((n,key)=>n+all.get(key).bytes,0);
  return {id:row.id,rev:row.rev,updated:row.updated,doc,ready:[...row.ready],bytes};
}
export function library({owner,live,writable}){
  let buffers=false;
  const guard=(write=false)=>{
    check(typeof owner==='string'&&owner&&live(),'CUT_SCOPE');
    if(write)check(writable(),'CUT_BUSY');
  };
  function run(write,signal,work){
    return new Promise((resolve,reject)=>{
      guard(write);check(!signal?.aborted,'CUT_SCOPE');
      let blocked=false,open;
      try{open=indexedDB.open(database,1);}
      catch{return reject(new Error('CUT_STORE'));}
      open.onblocked=open.onerror=()=>{blocked=true;reject(new Error('CUT_STORE'));};
      open.onupgradeneeded=()=>{
        open.result.createObjectStore('cuts');
        open.result.createObjectStore('sources');
      };
      open.onsuccess=()=>{
        const db=open.result;
        if(blocked){db.close();return;}
        let tx,reason,result;
        const abort=()=>{
          reason??=new Error('CUT_SCOPE');
          try{tx.abort();}catch{}
        };
        const checked=cb=>(...args)=>{
          try{
            guard(write);check(!signal?.aborted,'CUT_SCOPE');
            cb(...args);
          }catch(e){reason=e;abort();}
        };
        const detach=()=>{
          db.close();signal?.removeEventListener('abort',abort);
        };
        try{
          tx=db.transaction(['cuts','sources'],write?'readwrite':'readonly');
          tx.onabort=()=>{
            detach();
            const issue=reason||tx.error;
            if(issue?.name==='DataCloneError'||issue?.name==='UnknownError'&&/blob|file data/i.test(issue.message))
              return reject(new Error('CUT_BLOB'));
            reject(reason||new Error(issue?.name==='QuotaExceededError'?'CUT_SPACE':'CUT_STORE'));
          };
          tx.oncomplete=()=>{
            detach();
            try{guard();check(!signal?.aborted,'CUT_SCOPE');resolve(result);}catch(e){reject(e);}
          };
          signal?.addEventListener('abort',abort,{once:true});
          db.onversionchange=abort;
          const cuts=tx.objectStore('cuts'),sources=tx.objectStore('sources');
          checked(()=>work({cuts,sources,checked,set:value=>{result=value;}}))();
        }catch{detach();reject(new Error('CUT_STORE'));}
      };
    });
  }
  // v1 readers normalize every row in the original string partition.
  // Use a nested key for a multitrack row so it can never break their list.
  // Both partitions share the source keys, quota and transaction.
  const multi=[owner,layerFormat];
  const keyFor=(doc,id)=>[doc?.format===layerFormat?multi:owner,id];
  const partition=key=>IDBKeyRange.bound([key],[key,[]]);
  function rows(cuts,checked,done){
    const result=[],seen=new Set();
    for(const key of [owner,multi]){
      cuts.getAll(partition(key)).onsuccess=checked(e=>{
        for(const raw of e.target.result){
          const row=clean(raw);
          check(!seen.has(row.id)&&(row.doc.format===layerFormat)===(key===multi),'CUT_STORE');
          seen.add(row.id);result.push(row);
        }
        // IndexedDB requests on this transaction finish in creation order.
        if(key===multi)done(result);
      });
    }
  }
  function list(signal){
    return run(false,signal,({cuts,checked,set})=>{
      rows(cuts,checked,all=>set(all.sort((a,b)=>b.updated-a.updated)));
    });
  }
  // The version check happens in the same read-write transaction as blob
  // replacement and quota accounting. No awaits inside an IDB callback.
  async function save(previous,doc,addition,signal){
    guard(true);check(!signal?.aborted,'CUT_SCOPE');
    const remove=doc===null;
    check(!remove||previous);
    const key=previous?previous.id:uuid();
    check(id(key)&&(!previous||whole(previous.rev,1,2147483646)));
    const rev=previous?.rev??0;
    const fresh=remove?null:normalize(doc);
    const refs=remove?new Map():assets(fresh);
    const incoming=addition&&source(addition.media);
    if(incoming){
      check(JSON.stringify(incoming)===JSON.stringify(refs.get(incoming.hash))&&
        addition.file instanceof Blob&&addition.file.size===incoming.bytes,'CUT_MEDIA');
    }
    const blob=incoming?addition.file.slice(0,incoming.bytes,addition.file.type):null;
    const commit=payload=>run(true,signal,({cuts,sources,checked,set})=>{
      rows(cuts,checked,all=>{
        const old=all.find(x=>x.id===key);
        check((old?.rev??0)===rev,'CUT_STALE');
        check(old||all.length<maxProjects,'CUT_COUNT');
        const available=new Set(old?.ready), prior=old?assets(old.doc):null,drop=[];
        for(const hash of available){
          if(!refs.has(hash)){
            drop.push(hash);available.delete(hash);
          }else{
            // The same digest cannot be relabelled as a different asset.
            check(JSON.stringify(prior.get(hash))===JSON.stringify(refs.get(hash)),'CUT_MEDIA');
          }
        }
        if(incoming)available.add(incoming.hash);
        const row=remove?null:clean({id:key,rev:rev+1,updated:Date.now(),doc:fresh,ready:[...available]});
        if(row)check(all.reduce((n,x)=>n+(x.id===key?0:x.bytes),row.bytes)<=budget,'CUT_SPACE');
        function finish(){
          for(const hash of drop)sources.delete([owner,key,hash]);
          if(old&&old.doc.format!==fresh?.format)cuts.delete(keyFor(old.doc,key));
          if(row)cuts.put(row,keyFor(row.doc,key));
          set(row);
        }
        // WebKit can fail to deliver the abort event if another write is
        // queued behind a failing Blob put. Save the source in isolation,
        // still inside this transaction. Only schedule dependent writes in
        // its success callback, after rechecking identity and cancellation.
        if(incoming)sources.put(payload,[owner,key,incoming.hash]).onsuccess=checked(finish);
        else finish();
      });
    });
    // Some WebKit storage modes cannot commit a Blob. Just like Album,
    // retry only after the full transaction aborts. The same revision,
    // capacity, visibility and write permission checks run again.
    if(!incoming)return commit(null);
    if(!buffers){
      try{return await commit(blob);}
      catch(e){if(e.message!=='CUT_BLOB')throw e;}
    }
    guard(true);check(!signal?.aborted,'CUT_SCOPE');
    const bytes=await blob.arrayBuffer();
    check(bytes.byteLength===incoming.bytes,'CUT_MEDIA');
    const result=await commit({bytes,type:blob.type});
    buffers=true;
    return result;
  }
  function read(row,item,signal){
    const ref=source(item);
    check(id(row.id));
    return run(false,signal,({cuts,sources,checked,set})=>{
      cuts.get(keyFor(row.doc,row.id)).onsuccess=checked(e=>{
        const now=e.target.result;
        check(now&&now.rev===row.rev,'CUT_STALE');
        const current=clean(now);
        check(current.ready.includes(ref.hash)&&
          JSON.stringify(assets(current.doc).get(ref.hash))===JSON.stringify(ref),'CUT_MISSING');
        sources.get([owner,row.id,ref.hash]).onsuccess=checked(ev=>{
          let file=ev.target.result;
          if(file?.bytes instanceof ArrayBuffer){
            check(file.bytes.byteLength===ref.bytes&&typeof file.type==='string','CUT_MISSING');
            file=new Blob([file.bytes],{type:file.type});
          }
          check(file instanceof Blob&&file.size===ref.bytes,'CUT_MISSING');
          set(file);
        });
      });
    });
  }
  async function confirm(row,signal){
    const current=(await list(signal)).find(r=>r.id===row.id);
    check(current&&current.rev===row.rev,'CUT_STALE');
    return current;
  }
  return {list,save,read,confirm};
}
