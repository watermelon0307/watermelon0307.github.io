// Real frame, storage partition and shell events. No app data or network services.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,context,base,browser,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await context.route(base+'/observer-*',route=>{
    const root=route.request().url().endsWith('shell');
    const setup='<script>localStorage.setItem("yowen_session",JSON.stringify({id:"one"}))</script>';
    return route.fulfill({contentType:'text/html; charset=utf-8',body:
      '<!doctype html><title>Owners</title>'+(root?setup:'')+
      '<script src="/yw-idn.js"></script>'+
      (root?'<iframe src="/observer-child"></iframe>':'<script src="/os/bridge.js"></script>')});
  });
  await context.addInitScript(()=>{
    const raw=Storage.prototype.getItem;
    window.reads=0;
    Storage.prototype.getItem=function(k){
      if(k==='yowen_session'||k==='yowen_supabase_auth_v1')reads++;
      return raw.apply(this,arguments);
    };
    if(window!==top)return;
    window.connections=new Set();
    const {addEventListener:add,removeEventListener:remove}=document;
    document.addEventListener=function(k,fn){
      if(k==='yowen:authenticated')connections.add(fn);
      return add.apply(this,arguments);
    };
    document.removeEventListener=function(k,fn){
      if(k==='yowen:authenticated')connections.delete(fn);
      return remove.apply(this,arguments);
    };
  });
  await page.goto(base+'/observer-shell');
  await page.waitForFunction(()=>frames[0].WOS?.onOwnerChange);
  const result=await page.evaluate(()=>{
    const child=frames[0], W=child.WOS, calls=[], visible=[];
    const count=()=>reads+child.reads;
    const login=id=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id}}));
    const save=id=>localStorage.setItem('yowen_session',JSON.stringify({id}));
    const storage=key=>window.dispatchEvent(new StorageEvent('storage',{key}));
    const transition=type=>{
      const e=new child.Event(type);
      Object.defineProperty(e,'persisted',{value:true});
      child.dispatchEvent(e);
    };
    let installed=0;
    const stopEarly=W.bindHost(()=>{
      installed++;
      transition('pagehide');
      return ()=>installed--;
    });
    const interrupted=installed;
    stopEarly();transition('pageshow');
    const first=W.onOwnerChange(()=>calls.push('first'));
    const before=connections.size;
    let at=count();login('one');const one=count()-at;
    const remove=Array.from({length:50},(_,i)=>W.onOwnerChange(()=>calls.push(i)));
    const added=connections.size-before;
    at=count();login('one');const many=count()-at;
    const duplicate=W.onOwnerChange(()=>calls.push('off'));
    duplicate();duplicate();remove[0]();
    const offView=W.onVisibility(value=>visible.push(value));
    save('two');storage('ignored');save('one');
    const early=calls.length;
    transition('pagehide');
    const hidden=connections.size;
    login('two');
    const detached=calls.length;
    transition('pageshow');
    const resumed=connections.size;
    at=count();login('one');const again=count()-at;
    save('two');storage('yowen_session');
    storage('yowen_session');login('two');
    const blocked=W.isCurrentProfile()===false;
    const stale=W.onOwnerChange(()=>calls.push('stale'));stale();
    offView();first();remove.forEach(fn=>fn());
    save('one');
    const released=connections.size;
    const actions=[];
    const unsubscribe=W.onOwnerChange(()=>actions.push('logout'));
    document.dispatchEvent(new Event('yowen:logout'));
    document.dispatchEvent(new Event('yowen:logout'));
    unsubscribe();
    const authKey='yowen_supabase_auth_v1';
    const offAuth=W.onOwnerChange(()=>actions.push('auth-only'));
    localStorage.setItem(authKey,JSON.stringify({user:{id:'two'}}));
    storage(authKey);offAuth();
    localStorage.removeItem(authKey);
    let stopB;
    const stopA=W.onOwnerChange(()=>{
      actions.push('a');stopB();
      document.dispatchEvent(new Event('yowen:logout'));
    });
    stopB=W.onOwnerChange(()=>actions.push('b'));
    const stopC=W.onOwnerChange(()=>actions.push('c'));
    login('different');
    stopA();stopB();stopC();
    let late;
    const off=W.onOwnerChange(()=>{
      actions.push('bfcache');
      late=W.bindHost(()=>{
        actions.push('attached');
        return ()=>actions.push('released');
      });
    });
    transition('pagehide');
    save('two');transition('pageshow');off();late?.();
    return {interrupted,before,added,one,many,again,early,hidden,detached,resumed,blocked,released,
      calls,visible,actions,remaining:connections.size};
  });
  const {calls,visible,actions,...counts}=result;
  console.log('Owner event reads and connections',JSON.stringify(counts));
  assert.deepEqual(calls,['first',...Array.from({length:49},(_,i)=>i+1),'stale']);
  assert.deepEqual(visible,[true,false,true,false]);
  assert.deepEqual(actions,['logout','auth-only','a','c','bfcache','attached','released']);
  assert.deepEqual(errors,[]);
  assert.equal(counts.early+counts.hidden+counts.detached+counts.released+counts.remaining,0);
  assert.ok(counts.blocked);
  assert.equal(counts.interrupted,0,'a binding whose first callback hid the view was not released');
  assert.equal(counts.before,1);
  assert.equal(counts.added,0);
  assert.equal(counts.resumed,1);
  assert.ok(counts.one>0 && counts.one<=5);
  assert.equal(counts.one,counts.many);
  assert.equal(counts.one,counts.again);
  console.log('✓ Owner changes notify each active subscriber once, with one check per frame and event');
}finally{await browser.close();srv.close();}
