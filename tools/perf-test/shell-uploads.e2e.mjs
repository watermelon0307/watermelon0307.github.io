// Exercise the top-level resolver against a fresh in-memory fixture. The
// view may evict preview URLs but must never own or evict user files.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>{
    if(self!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_previews',login:'fixture',nick:'媒體測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const result=await page.evaluate(async()=>{
    const files=__yuwenLocal.files, create=URL.createObjectURL, release=URL.revokeObjectURL;
    const urls=new Map(), originals=new Map();
    const count=132, size=192*1024, current=()=>[...urls.values()].reduce((a,b)=>a+b,0);
    let made=0;
    URL.createObjectURL=function(blob){
      const u=create.call(this,blob);
      if(blob.size===size){urls.set(u,blob.size);made++}
      return u;
    };
    URL.revokeObjectURL=function(url){
      urls.delete(url);
      return release.call(this,url);
    };
    const root=document.createElement('div');
    document.body.append(root);
    const link=i=>{
      const el=document.createElement('a');
      el.href='/uploads/preview-'+i+'.jpg';
      return el;
    };
    const path=i=>'/data/uploads/preview-'+i+'.jpg';
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    const read=async(url)=>{
      const res=await fetch(url);
      if(!res.ok)throw Error('preview unavailable '+res.status);
      const bytes=new Uint8Array(await res.arrayBuffer());
      return [bytes.length,bytes[0],bytes.at(-1)];
    };
    for(let i=0;i<count;i++){
      const bytes=new Uint8Array(size);
      bytes[0]=i;bytes[size-1]=255-i;
      files.set(path(i),bytes);originals.set(path(i),bytes);
    }
    try {
      const first=link(0), duplicate=link(0), reused=link(1), paint=document.createElement('div');
      paint.style.setProperty('--test','url("/uploads/preview-0.jpg")');
      root.append(first,duplicate,reused,paint);
      await tick();
      const shared=first.href.startsWith('blob:')&&duplicate.href===first.href&&
        paint.getAttribute('style').includes(first.href)&&made===2;
      const before=reused.href;
      duplicate.remove();
      // While an active player and a CSS background still refer to it,
      // file zero must survive even when all cache budgets are exceeded.
      const frame=document.createElement('video');
      frame.preload='none';frame.poster=first.href;root.append(frame);
      first.remove();
      const fragment=document.createDocumentFragment();
      for(let i=2;i<count;i++)fragment.append(link(i));
      const transient=document.createElement('section');
      transient.append(fragment);root.append(transient);
      await tick();
      // Every file still has a live consumer, even if the trim timer
      // already ran while loading the fixtures on a slower device.
      const full=current();
      reused.remove();transient.remove();
      for(let i=0;i<36&&urls.size>96;i++)await new Promise(r=>setTimeout(r,60));
      const resting=current(),n=urls.size;
      WarmthFluid.save({...WarmthFluid.config,lowMemory:true});
      for(let i=0;i<50&&urls.size>24;i++)await new Promise(r=>setTimeout(r,60));
      const compact=current();
      const original=files.get(path(0));
      original[0]=222;
      const pinned=await read(frame.poster);
      original[0]=0;
      root.append(reused);
      await tick();
      const renewed=await read(reused.href);
      const loaded=await read('/uploads/preview-2.jpg');
      const uploadURL=new URL('/uploads/preview-3.jpg',location.href);
      const response=await fetch(new Request(uploadURL));
      // Response must not alias a mutable in-memory file.
      const third=files.get(path(3));
      third[0]=77;
      const copied=new Uint8Array(await response.arrayBuffer())[0]===3;
      third[0]=3;
      // Replace the bytes at one name. A new consumer must not receive a
      // URL for the previous revision. Never invalidate a mounted preview.
      const edited=link(0);
      const bytes=new Uint8Array(size);bytes[0]=200;
      files.set(path(0),bytes);originals.set(path(0),bytes);
      root.append(edited);
      await tick();
      const fresh=await read(edited.href),old=await read(frame.poster);
      const saved=await read(new URL('/uploads/preview-3.jpg',location.href));
      const backup=__yuwenLocal.portableFiles();
      const whole=[...originals].every(([k,b])=>files.get(k)===b&&backup.get(k)===b);
      document.dispatchEvent(new Event('yw:owner-leaving'));
      const denied=await fetch('/uploads/preview-1.jpg').then(r=>!r.ok,()=>true);
      return {size,count,shared,full,resting,compact,n,whole,copied,renewed,pinned,loaded,fresh,old,
        saved,replaced:before!==reused.href,denied,left:urls.size};
    } finally {
      root.remove();
      URL.createObjectURL=create;URL.revokeObjectURL=release;
    }
  });
  console.log(result);
  const {size,count}=result;
  assert.ok(result.shared&&result.whole&&result.copied);
  assert.equal(result.full,count*size);
  assert.ok(result.n<=64&&result.resting<=16*1024*1024);
  assert.ok(result.compact<=24*size);
  assert.deepEqual(result.pinned,[size,0,255]);
  assert.ok(result.replaced);
  assert.deepEqual(result.renewed,[size,1,254]);
  assert.deepEqual(result.loaded,[size,2,253]);
  assert.deepEqual(result.fresh,[size,200,0]);
  assert.deepEqual(result.old,result.pinned);
  assert.deepEqual(result.saved,[size,3,252]);
  assert.ok(result.denied);
  assert.equal(result.left,0);
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
