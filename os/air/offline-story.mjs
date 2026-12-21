// Device copies of the public ANGEL FM master recordings only. No API
// endpoints, audio supplied by users, account IDs or progress go in this cache.
import {storyById} from './letters.mjs';
import {checked,intact,playable,originalBytes} from './original.mjs';

const bucket='warmth-fm-public-1';
function recording(id){
  const story=storyById(id);
  if(!story||!['letters.mp3','weather.mp3','platform.mp3'].includes(story.src))throw Error('episode');
  const url=new URL(story.src,import.meta.url);
  if(!/^https?:$/.test(url.protocol)||url.origin!==location.origin)throw Error('unavailable');
  return {story,url:url.href,key:story.src};
}
function device(){
  try{
    if(globalThis.indexedDB&&globalThis.crypto?.subtle&&globalThis.btoa)return;
  }catch{}
  throw Error('unavailable');
}
function exclusive(id,task){
  // Web Locks also cover the post-write readback in supporting browsers.
  return navigator.locks?.request?navigator.locks.request(bucket+'/'+id,task):task();
}
// One record per original, no request headers or metadata. The dedicated
// store never enters the user's account/backup DB. Waiting for transaction
// completion is important: a successful put request can still roll back.
function record(key,action='get',data){
  device();
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(bucket,1);
    let db,tx,done=false;
    const finish=(err,value)=>{
      if(done)return;
      done=true;
      clearTimeout(timeout);
      db?.close();
      if(err)reject(err);else resolve(value);
    };
    const timeout=setTimeout(()=>{
      try{tx?.abort();}catch{}
      finish(Error('unavailable'));
    },action==='get'?5000:15000);
    req.onblocked=()=>finish(Error('unavailable'));
    req.onerror=()=>finish(req.error);
    req.onupgradeneeded=()=>{
      if(done){req.transaction.abort();return;}
      req.result.createObjectStore('episodes');
    };
    req.onsuccess=()=>{
      db=req.result;
      if(done){db.close();return;}
      db.onversionchange=()=>db.close();
      try{
        tx=db.transaction('episodes',action==='get'?'readonly':'readwrite');
        const table=tx.objectStore('episodes');
        const op=action==='get'?table.get(key):action==='remove'?table.delete(key):table.put(data,key);
        tx.onabort=()=>finish(tx.error||Error('storage'));
        tx.oncomplete=()=>finish(null,op.result);
      }catch(e){finish(e);}
    };
  });
}
// Return a verified structured clone. Native Web Audio can decode these
// bytes directly, without allocating a second copy as a base64 data URL.
export async function readAudio(id){
  const {key,story}=recording(id);
  const cached=await record(key);
  return cached===undefined?null:intact(cached,story);
}
export async function readEpisode(id){
  try{
    const data=await readAudio(id);
    if(!data)return {state:'missing'};
    return {state:'saved',url:await playable(data)};
  }catch(e){return {state:e?.message==='damaged'?'damaged':'unavailable'};}
}
export async function saveEpisode(id,options={}){
  const {story,key,url}=recording(id);
  device();
  const {signal}=options;
  checked(signal);
  const bytes=await originalBytes(story,url,options);
  return exclusive(id,async()=>{
    checked(signal);
    options.committing?.();
    await record(key,'put',bytes);
    const result=await readEpisode(id);
    if(result.state!=='saved')throw Error('storage');
    return result;
  });
}
export async function removeEpisode(id){
  const {key}=recording(id);
  await exclusive(id,async()=>{
    await record(key,'remove');
    if(await record(key)!==undefined)throw Error('storage');
  });
}

// Saving and deletion each require their own local gesture. Switching
// episodes, hiding the app or closing the player cancels an in-flight fetch.
export function offlinePanel(target,{id,current,apply,prepare}){
  let closed=false,busy=false,task,timeout,version=0,phase='loading',channel;
  const alive=()=>!closed&&current();
  target.hidden=false;
  target.innerHTML=`<div class="af-storeButtons">
      <button type="button" data-offline="save" hidden>儲存這集　·　3.8 MB</button>
      <button type="button" data-offline="cancel" hidden>取消下載</button>
      <button type="button" data-offline="remove" hidden>移除離線音檔</button>
      <button type="button" data-offline="confirm" hidden>確認移除</button>
      <button type="button" data-offline="keep" hidden>保留</button>
    </div>
    <small data-offline-status role="status"></small>`;
  const button=key=>target.querySelector('[data-offline="'+key+'"]');
  const status=target.querySelector('[data-offline-status]');
  const note=value=>{status.textContent=value;};
  let preparing,savedHint='';
  function show(state,hint=''){
    phase=state;
    button('save').hidden=!['missing','damaged'].includes(state);
    button('save').textContent=state==='damaged'?'重新下載　·　3.8 MB':'儲存這集　·　3.8 MB';
    button('cancel').hidden=state!=='saving';
    button('remove').hidden=state!=='saved'&&state!=='damaged';
    button('confirm').hidden=button('keep').hidden=state!=='asking';
    note(hint||({
      loading:'正在檢查離線音檔…',
      missing:'把公開音檔留在這個瀏覽器，其他帳號也能聽。出門前請確認餘溫可離線開啟。',
      unavailable:'這個環境無法儲存離線音檔。仍可下載 MP3 到手機。',
      saved:savedHint||'已儲存本集，可離線播放。只存公開音檔，不含帳號或播放紀錄。清理瀏覽器資料或空間不足時可能移除。',
      damaged:'離線檔案與本集不符，已停用這份副本。請重新下載。',
      asking:'移除這集的離線音檔？所有帳號都受影響，書籤和下載到手機的檔案會保留。',
      saving:'準備下載…',committing:'已核對音檔，正在儲存…',removing:'正在移除…'
    })[state]);
  }
  let previous='missing';
  function ready(result,hint){
    if(!alive())return;
    previous=result.state;
    clearTimeout(preparing);
    // A cold main window has its own import graph. If listeners disconnect
    // on the first ready message, the desktop player must already be ready.
    // Never block the primary decoder or the remove button on that import.
    const warm=result.state==='saved'&&typeof prepare==='function';
    savedHint=warm?'本集音檔已存，正在準備隨行收聽…':'';
    apply(result.url||'');
    show(result.state,hint);
    if(!warm)return;
    const n=version;
    const finish=ok=>{
      if(!alive()||n!==version)return;
      clearTimeout(preparing);
      savedHint=ok?'':'本集可在這裡離線播放。隨行收聽尚未備妥，請連網後重新開啟餘溫。';
      if(phase==='saved')show('saved');
    };
    preparing=setTimeout(()=>finish(false),6000);
    Promise.resolve().then(prepare).then(ok=>finish(!!ok),()=>finish(false));
  }
  async function sync(){
    const n=++version;
    const result=await readEpisode(id);
    if(n===version&&!busy&&alive())ready(result);
  }
  function tell(){
    try{channel?.postMessage(id);}catch{}
  }
  function cancel(){
    if(phase==='saving')task?.abort();
    if(phase==='asking')show(previous);
  }
  async function save(){
    if(busy||!['missing','damaged'].includes(phase))return;
    ++version;busy=true;
    const controller=task=new AbortController();
    let expired=false;
    timeout=setTimeout(()=>{expired=true;controller.abort();},60000);
    show('saving');
    let percent=-1;
    try{
      const result=await saveEpisode(id,{
        signal:controller.signal,
        progress(count,total){
          const value=Math.floor(100*count/total);
          if(!alive()||percent===value)return;
          percent=value;
          note(value===100?'正在核對完整音檔…':'正在下載　'+value+'%');
        },
        committing(){clearTimeout(timeout);if(alive())show('committing');}
      });
      ready(result);
      tell();
    }catch(e){
      if(alive())show(previous,expired?'下載逾時。請確認網路後再試。':
        controller.signal.aborted?'已取消下載。':
        e.name==='QuotaExceededError'||e.message==='storage'?'儲存失敗，請檢查裝置空間或下載 MP3。':
        e.message==='damaged'?'檔案不完整或與本集不符，沒有儲存。請重試。':'下載中斷。請確認網路後再試。');
    }finally{
      clearTimeout(timeout);task=null;busy=false;
    }
  }
  async function remove(){
    if(busy||phase!=='asking')return;
    ++version;busy=true;show('removing');
    try{
      await removeEpisode(id);
      ready({state:'missing'},'已移除離線音檔。其他視窗已載入的音訊可能繼續播放到關閉為止。');
      tell();
    }catch{
      if(alive())show(previous,'無法移除這份音檔，請重試。');
    }finally{busy=false;}
  }
  const click=e=>{
    const b=e.target.closest('button[data-offline]');
    if(!b||b.hidden||!alive()||document.hidden)return;
    switch(b.dataset.offline){
      case 'save':return save();
      case 'remove':if(!busy)show('asking');return;
      case 'confirm':return remove();
      case 'cancel':case 'keep':return cancel();
    }
  };
  target.addEventListener('click',click);
  try{
    channel=new BroadcastChannel(bucket);
    channel.onmessage=e=>{if(e.data===id&&alive()&&!busy)sync();};
  }catch{}
  show('loading');
  return {
    ready:sync(),suspend:cancel,
    destroy(){
      closed=true;++version;
      clearTimeout(preparing);clearTimeout(timeout);task?.abort();channel?.close();
      target.removeEventListener('click',click);
    }
  };
}
