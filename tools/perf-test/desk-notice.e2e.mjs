// Same-origin real bridge and desk module, including a delayed or missing sheet.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,context,base,browser,srv}=await localBrowser({width:820,height:820},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
let release;
try {
  await context.route(base+'/notice-*',route=>{
    const root=route.request().url().endsWith('shell');
    const setup='<script>localStorage.setItem("yowen_session",JSON.stringify({id:"one"}))</script>';
    return route.fulfill({contentType:'text/html; charset=utf-8',body:
      '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+
      (root?setup:'')+'<script src="/yw-idn.js"></script>'+
      (root?'<iframe width="390" height="700" src="/notice-child"></iframe>':'<script src="/os/bridge.js"></script><button id="other">Other</button>')});
  });
  const delayed=new Promise(resolve=>{release=resolve});
  let requests=0;
  await context.route(base+'/os/desk/desk.css',async route=>{
    if (++requests===1) { await delayed; return route.continue() }
    return route.abort()
  });
  await page.goto(base+'/notice-shell');
  const child=page.frames().find(f=>f.url().endsWith('/notice-child'));
  await child.evaluate(async()=>{
    const {snack}=await import('/os/desk/picker.mjs');
    window.runs=[];
    // Track only the handlers registered synchronously by snack().
    // Playwright also installs its own pointer interceptor in this window.
    let installing=false;
    window.notice=(name,ms)=>{
      installing=true;
      try { snack(name,'Undo',()=>runs.push(name),ms) }
      finally { installing=false }
    };
    window.action=()=>document.querySelector('.dk-snack button');
    window.later=()=>new Promise(r=>setTimeout(r,410));
    window.fg=type=>dispatchEvent(new Event('wos:'+type));
    window.gone=()=>!document.querySelector('.dk-snack');
    window.listenerSet=new Set();
    const add=window.addEventListener,remove=window.removeEventListener;
    window.addEventListener=function(type,fn,...rest){
      if(installing && type==='pointerup') listenerSet.add(fn);
      add.call(this,type,fn,...rest);
    };
    window.removeEventListener=function(type,fn,...rest){
      if(type==='pointerup') listenerSet.delete(fn);
      remove.call(this,type,fn,...rest);
    };
  });
  assert.equal(await child.evaluate(async()=>{
    notice('late',80);
    await later();
    const active=!!action() && !action().disabled;
    action()?.focus();
    return active;
  }),true,'giving up before the stylesheet arrived');
  assert.equal(requests,1);
  release();
  await child.waitForFunction(()=>document.querySelector('#dk-css')?.sheet!=null);
  assert.deepEqual(await child.evaluate(async()=>{
    await later();
    const button=action();
    button?.click();button?.click();
    return runs;
  }),['late'],'keyboard focus, exactly one action');
  await child.waitForFunction(()=>gone());
  for (const [out,back] of [['cover','uncover'],['park','unpark']]) {
    assert.equal(await child.evaluate(async out=>{
      notice(out,80);
      if(out==='park') action().dispatchEvent(new PointerEvent('pointerdown',{isPrimary:true,pointerId:32,pointerType:'touch'}));
      fg(out);
      await later();
      action()?.click();
      return !!action()&&!action().disabled&&runs.length===1;
    },out),true,'covered action stays pending');
    await child.evaluate(back=>fg(back),back);
    await child.waitForFunction(()=>gone());
  }
  assert.equal(await child.evaluate(async()=>{
    notice('held',80);
    const pointer=type=>action()?.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:37,isPrimary:true}));
    pointer('pointerdown');
    await later();
    const active=!!action()&&!action().disabled;
    pointer('pointercancel');
    return active;
  }),true,'expiry interrupted a pointer');
  await child.waitForFunction(()=>gone());
  assert.deepEqual(await child.evaluate(async()=>{
    notice('hover',80);
    action().dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
    await later();
    const old=action();
    notice('escape',80);
    old?.click();
    action().focus();
    action().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    return [!!old,gone(),runs,listenerSet.size];
  }),[true,true,['late'],0]);
  await child.evaluate(()=>{
    for(let i=0;i<100;i++)notice(String(i),9000);
    notice('tap',30000);
  });
  const button=child.locator('.dk-snack button');
  assert.equal(await button.count(),1);
  await button.tap();
  await child.waitForFunction(()=>gone());
  assert.deepEqual(await child.evaluate(()=>[runs,listenerSet.size]),[['late','tap'],0]);
  await child.evaluate(()=>{
    document.querySelector('#dk-css').remove();
    notice('offline',30000);
  });
  await child.waitForFunction(()=>!document.querySelector('#dk-css'));
  const box=await button.boundingBox();
  assert(box && box.height>=44 && box.y>0 && box.y+box.height<=720);
  await button.tap();
  assert.deepEqual(await child.evaluate(()=>{
    notice('expired session',400);
    const old=action();
    localStorage.setItem('yowen_session',JSON.stringify({id:'two'}));
    old.click();
    notice('logout',400);
    top.document.dispatchEvent(new Event('yowen:logout'));
    action()?.click();
    return [runs,listenerSet.size,gone()];
  }),[['late','tap','offline'],0,true]);
  assert.deepEqual(errors,[]);
  console.log('✓ Deferred styles, focus, one-shot Undo, cover, park, pointer cancel, Escape, repeated replacement, offline fallback, owner change');
} finally {
  release?.();
  await browser.close();
  srv.close();
}
