import assert from 'node:assert/strict';

// Both entry points write to the real scoped video DB in an isolated browser context.
// WebKit may reject Blob values here while accepting plain ArrayBuffers.
export async function verifyLocalVideo(page,frame,openMain,select) {
  // Only a conversation needs the media picker. Exercise its real entry
  // point before writing a video, also on the second visit after reload.
  const mediaReady=async f=>{
    await select(f,1);
    await f.waitForFunction(()=>typeof window.WarmthChatPics?.keep==='function',null,{timeout:10000});
  };
  await mediaReady(frame);
  const expected=[0,255,63,0,17,21];
  const key=await frame.evaluate(async bytes=>{
    const input=new File([new Uint8Array(bytes)], '我的影片.mp4', {type:'video/mp4'});
    return WarmthChatPics.keep(input,input.name);
  },expected);
  await page.evaluate(async bytes=>{
    await YWClip.keep('v_sample',new Blob([new Uint8Array(bytes)],{type:'video/mp4'}));
  },expected);
  async function verify(frame,key,name) {
    const result=await frame.evaluate(async key=>{
      const store=await import('/os/chat-video-store.mjs');
      const record=await store.videoTransaction('readonly',s=>s.get(key),()=>WOS.isCurrentProfile());
      const blob=store.videoBlob(record);
      return {name:record.name,ageValid:record.at>0,format:record.format||'blob',type:blob?.type,
        bytes:blob ? [...new Uint8Array(await blob.arrayBuffer())] : null};
    },key);
    const {format,...record}=result;
    assert.deepEqual(record,{name,ageValid:true,type:'video/mp4',bytes:expected});
    assert.ok(['blob','warmth.chat.video/bytes-1'].includes(format));
    return format;
  }
  const formats=[await verify(frame,key,'我的影片.mp4'),await verify(frame,'v_sample','')];
  await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  frame=await openMain();
  await mediaReady(frame);
  assert.deepEqual([await verify(frame,key,'我的影片.mp4'),await verify(frame,'v_sample','')],formats);

  const result=await frame.evaluate(async expected=>{
    const store=await import('/os/chat-video-store.mjs');
    const proto=IDBObjectStore.prototype,orig=proto.put;
    const oldOwner=WOS.draftOwner,owner=oldOwner();
    let active=true, attempts=0, reads=0, type;
    const read=()=>store.videoTransaction('readonly',s=>s.get('v_sample'),()=>true);
    async function fail(name) {
      active=true;
      attempts=reads=0;
      type=name;
      const file=new Blob([name],{type:'video/mp4'});
      const real=file.arrayBuffer.bind(file);
      file.arrayBuffer=async()=>{
        reads++;
        if (name==='owner') active=false;
        if (name==='truncated') return new ArrayBuffer(1);
        return real();
      };
      if (name==='oversize') Object.defineProperty(file,'size',{value:16*1024*1024+1});
      let error='';
      try { await store.saveVideo('v_sample',file,'',()=>active); }
      catch (e) { error=e.name; }
      active=true;
      return {attempts,reads,error};
    }
    try {
      proto.put=function(item,...args) {
        if (this.name==='v') {
          attempts++;
          if (item.blob) {
            if (type==='generic') throw new DOMException('database busy','UnknownError');
            if (type==='quota') throw new DOMException('full','QuotaExceededError');
            if (type==='transient') throw new DOMException('interrupted','AbortError');
            if (type==='wk') throw new DOMException('Error preparing Blob/File data','UnknownError');
            throw new DOMException('cannot store blob','DataCloneError');
          }
          if (type==='fullBytes') throw new DOMException('full','QuotaExceededError');
        }
        return orig.call(this,item,...args);
      };
      const errors={};
      for (const k of ['quota','generic','transient','oversize','owner','truncated','fullBytes']) errors[k]=await fail(k);
      const before=await read();
      const intact=[...new Uint8Array(await store.videoBlob(before).arrayBuffer())];
      type='wk';
      const forced=await WarmthChatPics.keep(new Blob([new Uint8Array(expected)],{type:'video/mp4'}),'相簿');
      const record=await store.videoTransaction('readonly',s=>s.get(forced),()=>true);
      const bytes=[...new Uint8Array(await store.videoBlob(record).arrayBuffer())];
      const legacy=store.videoBlob({blob:new Blob(['old'])}).size;
      const corrupt=[{},null,{...record,size:1},{...record,format:'unknown'},
        {...record,bytes:{}},{...record,type:null}].every(r=>store.videoBlob(r)===null);
      WOS.draftOwner=()=>active?owner:'other';
      const changed=new Blob(['change']);
      changed.arrayBuffer=async()=>{active=false;return new ArrayBuffer(changed.size);};
      let changedError='';
      try { await WarmthChatPics.keep(changed,''); } catch(e) { changedError=e.name; }
      return {intact,errors,bytes,legacy,corrupt,changedError};
    } finally {
      WOS.draftOwner=oldOwner;
      proto.put=orig;
    }
  },expected);
  assert.deepEqual(result.intact,expected);
  assert.deepEqual(result.bytes,expected);
  assert.equal(result.legacy,3);
  assert.equal(result.corrupt,true);
  assert.equal(result.changedError,'AbortError');
  for (const [name,error] of Object.entries({
    quota:'QuotaExceededError',generic:'UnknownError',transient:'AbortError',oversize:'DataCloneError',
    owner:'AbortError',truncated:'Error',fullBytes:'QuotaExceededError'
  })) {
    assert.deepEqual(result.errors[name],{attempts:name==='fullBytes'?2:1,
      reads:['owner','truncated','fullBytes'].includes(name)?1:0,error},name);
  }
  console.log('video storage, reload, consent, failure safety',formats);
}
