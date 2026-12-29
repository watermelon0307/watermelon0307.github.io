// Resolve real uploads in a DC frame. Use only temporary, in-memory
// records. The gate delays a read without supplying a substitute response.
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
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  assert.ok(home);
  const result=await home.evaluate(async()=>{
    const files=top.__yuwenLocal.files, original=top.fetch, owner=WOS.draftOwner;
    const src=i=>'/uploads/qa-frame-'+i+'.webp';
    const file=i=>'/data'+src(i);
    const bytes=new Uint8Array(await (await top.fetch('/os/art/bluu-192.webp')).arrayBuffer());
    if(bytes.length<1000)throw Error('missing public test image');
    for(let i=0;i<9;++i)files.set(file(i),bytes);
    const panel=document.createElement('section');
    panel.hidden=true;
    document.body.append(panel);
    const add=(tag='div',root=panel)=>root.appendChild(document.createElement(tag));
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    const until=async ready=>{
      const start=performance.now();
      while(!ready()){
        if(performance.now()-start>6000)throw Error('upload rendering stalled');
        await tick();
      }
    };
    const fill=(el,id)=>el.style.background=WOS.uploadFill(src(id),true);
    const image=e=>e.style.backgroundImage.match(/blob:[^"')\s]+/)?.[0];
    const calls=[],aborts=[];
    let release,checks=0,visits=0;
    const hold=new Promise(r=>{release=r;});
    let unblock, interrupt=true;
    const changing=new Promise(r=>{unblock=r;});
    const revoke=URL.revokeObjectURL;
    const select=Element.prototype.querySelectorAll;
    try{
      top.fetch=async(path,init)=>{
        const m=String(path).match(/^\/uploads\/qa-frame-(\d+)\.webp$/);
        if(m){
          const id=Number(m[1]);
          calls.push(id);
          init.signal.addEventListener('abort',()=>aborts.push(id),{once:true});
          if(id===7&&interrupt){interrupt=false;throw Error('interrupted read');}
          if(id===8)await changing;
          await hold;
          init.signal.throwIfAborted?.();
        }
        return original.call(top,path,init);
      };
      WOS.draftOwner=()=>{checks++;return owner();};
      Element.prototype.querySelectorAll=function(q){
        if(q.includes('--wos-upload-')&&panel.contains(this))visits++;
        return select.call(this,q);
      };
      // Build a nested tree and repeatedly change styles in the same
      // render. Moving a node inside this document is not a cancellation.
      let parent=panel;
      for(let i=0;i<48;i++)parent=add('div',parent);
      const first=add('div',parent);
      fill(first,0);
      for(let i=0;i<240;i++) first.style.transform='translate3d('+i+'px,0,0)';
      const transient=add();
      fill(transient,7);
      transient.remove();
      await until(()=>calls.includes(0));
      const burst={checks,visits};
      const shared=add(), stale=add(), other=add();
      fill(shared,0);fill(stale,1);fill(other,2);
      const photo=add('img');
      photo.src=src(3);
      const old=add();
      old.style.backgroundImage='url("'+src(4)+'")';
      const mixed=add();
      mixed.style.backgroundImage='url("'+src(5)+'"),url("'+src(6)+'")';
      await until(()=>[1,2,3,4,5,6].every(i=>calls.includes(i)));
      const stop=WOS.watchUpload(src(2),()=>{throw Error('disposed thumbnail')});
      stale.remove();
      other.remove();
      panel.append(first);
      fill(shared,2);
      old.style.backgroundImage='none';
      photo.remove();
      await tick();
      stop();
      await tick();
      const beforeRelease=aborts.slice().sort();
      release();
      await until(()=>image(first)&&image(shared)&&(mixed.style.backgroundImage.match(/blob:/g)||[]).length===2);
      const urls=[image(first),image(shared)];
      if(urls[0]===urls[1]||old.style.backgroundImage!=='none'||image(stale))throw Error('stale image');
      // A detached image can be re-used by its virtualized row later.
      panel.append(photo);
      await until(()=>photo.src.startsWith('blob:')&&photo.complete);
      if(!photo.naturalWidth)throw Error('failed to decode upload');
      const ok=await Promise.all([...urls,photo.src].map(async url=>{
        const blob=await (await fetch(url)).arrayBuffer();
        return blob.byteLength===bytes.length;
      }));
      const intact=Array.from({length:9},(_,i)=>files.get(file(i))===bytes).every(Boolean);
      const expected=calls.slice();
      // A rejected local read does not permanently poison a binding.
      const retry=add();
      let failed=false;
      fill(retry,7);
      WOS.watchUpload(src(7),url=>{failed=!url;});
      await until(()=>failed);
      retry.style.opacity='.85';
      await until(()=>image(retry));
      if (calls.filter(id=>id===7).length!==2)throw Error('retry did not reread');
      const retired=add();
      const revoked=new Set();
      URL.revokeObjectURL=function(url){
        revoked.add(url);
        return revoke.call(this,url);
      };
      fill(retired,8);
      await until(()=>calls.includes(8));
      const urlsBefore=[...urls,photo.src,image(retry)];
      top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'u_second'}}));
      unblock();
      await tick();await tick();
      if (!aborts.includes(8) || image(retired) || urlsBefore.some(url=>!revoked.has(url)))
        throw Error('retired frame still has active uploads');
      return {burst,calls:expected,aborts:beforeRelease,ok:ok.every(Boolean),intact};
    }finally{
      unblock();
      URL.revokeObjectURL=revoke;
      release();
      WOS.draftOwner=owner;
      top.fetch=original;
      Element.prototype.querySelectorAll=select;
      panel.remove();
      for(let i=0;i<9;i++)files.delete(file(i));
    }
  });
  console.log('Upload bindings',JSON.stringify(result));
  assert.ok(result.intact&&result.ok);
  assert.deepEqual(result.calls.sort(),[0,1,2,3,3,4,5,6]);
  assert.deepEqual(result.aborts,[1,3,4]);
  assert.ok(result.burst.visits<=2 && result.burst.checks<12);
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
