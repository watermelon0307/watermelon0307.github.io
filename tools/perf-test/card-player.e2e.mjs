// Exercise the real shell and player without requesting any external
// media, generating a reply or granting a tool permission.
import {strict as assert} from 'node:assert';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
let requests=0,mode='fail',resolveRequest,release;
const wait=()=>new Promise(resolve=>{resolveRequest=resolve;});
const pending=wait();
const external=[];
try{
  await page.route('**/os/douyin-player.mjs*',async route=>{
    requests++;
    if(mode==='fail')return route.abort();
    if(mode==='hold'){
      const gate=new Promise(resolve=>{release=resolve;});
      resolveRequest();
      await gate;
    }
    return route.continue();
  });
  page.on('request',r=>{
    if(/douyin[.]com/.test(new URL(r.url()).hostname)||r.url().endsWith('/action'))external.push(r.resourceType());
  });
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  assert.equal(requests,0);
  await page.evaluate(()=>{
    localStorage.setItem('yw_douyin_together_v1',JSON.stringify({follow:false}));
    window.items=Array.from({length:6},(_,i)=>({id:String(1234560+i),d:'測試卡片 '+i,img:1}));
    window.card=i=>({items,cid:'local',convId:'local',name:'測試',at:i});
    if(!YWDouyin.summary(items,400)||YWDouyin.isOpen||YWDouyin.note('local'))throw Error('unexpected early state');
    const listeners=new Set(),keys=new Set();
    function track(target,type,set){
      const add=target.addEventListener,del=target.removeEventListener;
      target.addEventListener=function(k,fn,...rest){
        if(k===type)set.add(fn);
        return add.call(this,k,fn,...rest);
      };
      target.removeEventListener=function(k,fn,...rest){
        if(k===type)set.delete(fn);
        return del.call(this,k,fn,...rest);
      };
    }
    track(window,'resize',listeners);
    track(document,'keydown',keys);
    const os=WarmthOS;
    // Observe the real subscription and its disposer for each open.
    const proxy=Object.create(os);
    let count=0;
    Object.defineProperty(proxy,'subscribe',{value:fn=>{
      const off=os.subscribe(fn);
      count++;
      return ()=>{off();count--;};
    }});
    window.WarmthOS=proxy;
    window.listeners=()=>[listeners.size,keys.size,count];
  });
  assert.equal(await page.evaluate(()=>YWDouyin.open(card(0))),false);
  assert.equal(requests,1);
  mode='hold';
  await page.evaluate(()=>{
    window.activations=[YWDouyin.open(card(0)),YWDouyin.open(card(2))];
    YWDouyin.close();
  });
  await pending;
  release();
  assert.deepEqual(await page.evaluate(()=>Promise.all(activations)),[false,false]);
  assert.equal(requests,2);
  assert.equal(await page.locator('#ywd-root').count(),0);
  assert.equal(await page.evaluate(()=>YWDouyin.open(card(1),()=>false)),false);
  const rows=await page.evaluate(async()=>{
    const before=listeners();
    const states=[];
    for(let i=0;i<12;i++){
      if(!await YWDouyin.open(card(0)))throw Error('open');
      const showing=listeners();
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown'}));
      const next=YWDouyin.current;
      const pushed=YWDouyin.push('someone-else',items);
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
      states.push({showing,next,pushed,closed:!YWDouyin.isOpen,after:listeners()});
    }
    return {before,states};
  });
  for(const item of rows.states){
    assert.deepEqual(item.after,rows.before);
    assert.deepEqual(item.showing,rows.before.map(n=>n+1));
    assert.equal(item.next.i,1);
    assert.equal(item.next.n,6);
    assert.equal(item.pushed,false);
    assert.equal(item.closed,true);
  }
  await page.locator('.ywd-view').first().waitFor({state:'detached'});
  await page.waitForFunction(()=>!document.querySelector('.ywd-view'));
  const gone=await page.evaluate(async()=>{
    if (!await YWDouyin.open(card(0)))throw Error('reopen');
    const saved=!!YWDouyin.note('local');
    document.dispatchEvent(new Event('yw:owner-leaving'));
    return {saved,open:YWDouyin.isOpen,last:!!YWDouyin.note('local'),views:document.querySelectorAll('.ywd-view').length};
  });
  assert.deepEqual(gone,{saved:true,open:false,last:false,views:0});
  assert.equal(requests,2);
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  console.log({requests,opens:rows.states.length,addedAfterClose:rows.states.at(-1).after.map((n,i)=>n-rows.before[i]),external});
}finally{await browser.close();srv.close();}
