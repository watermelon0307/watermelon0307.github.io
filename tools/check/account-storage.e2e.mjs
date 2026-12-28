// Two top-level tabs and an iframe. Real Storage, IDB and storage events on loopback.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {context,browser,page,base,srv}=await localBrowser();
const errors=[];
const accounts=['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'];
const asLogin=id=>({user:{id},access_token:'fixture-'+id});
try {
  await context.route(base+'/account-fixture*',route=>{
    const mode=new URL(route.request().url()).searchParams.get('mode');
    const root=mode==='root';
    return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
      ${mode==='plain'?'':'<script src="/yw-idn.js"'+(root?' data-account-root':'')+'></script>'}
      </head><body><main></main><script>
      window.events=[];
      window.addEventListener('storage',e=>{ if (e.key && e.key.startsWith('warmth.')) events.push(e.key); });
      document.querySelector("main").textContent=localStorage.getItem("warmth.notes")||'沒有紀錄';
      window.__yuwenLocal={flush:async()=>{sessionStorage.setItem('flushed','1')}};
      window.db=async value=>{
        const request=indexedDB.open('test-room',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('chat');
        const conn=await new Promise((ok,no)=>{request.onsuccess=()=>ok(request.result);request.onerror=()=>no(request.error);});
        try{
          const tx=conn.transaction('chat',value?'readwrite':'readonly');
          const table=tx.objectStore('chat');
          if (value) table.put(value,'history');
          const read=table.get('history');
          await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});
          return read.result ?? null;
        }finally{conn.close();}
      };
      window.readData=async()=>({
        notes:localStorage.getItem('warmth.notes'), coins:localStorage.getItem('warmth.coins'),
        opt:localStorage.getItem('warmth.cloud.optout'), tab:sessionStorage.getItem('warmth.memory.char'),
        idb:await db(), keys:Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k?.startsWith('warmth.')).sort()
      });
      </script></body></html>`});
  });
  const other=await context.newPage();
  for(const tab of [page,other])tab.on('pageerror',e=>errors.push(e.message));
  const url=mode=>base+'/account-fixture?mode='+mode;
  const switchLogin=async id=>other.evaluate(({id,auth})=>{
    if(id) {
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(auth));
      localStorage.setItem('yowen_session',JSON.stringify({id,nick:'回訪測試'}));
    }else{
      localStorage.removeItem('yowen_supabase_auth_v1');
      localStorage.removeItem('yowen_session');
    }
  },{id,auth:asLogin(id)});
  await other.goto(url('plain'));
  await switchLogin(accounts[0]);
  await page.goto(url('plain'));
  await page.evaluate(async()=>{
    localStorage.setItem('warmth.notes','甲手記');
    localStorage.setItem('warmth.coins','349');
    localStorage.setItem('warmth.cloud.optout','停用');
    sessionStorage.setItem('warmth.memory.char','甲角色');
    await db('甲聊天');
  });
  await page.goto(url('root'));
  const read=()=>page.evaluate(()=>readData());
  const first=await read();
  assert.deepEqual(first,{notes:'甲手記',coins:'349',opt:'停用',tab:'甲角色',idb:'甲聊天',
    keys:['warmth.cloud.optout','warmth.coins','warmth.notes']});
  const switchAndReload=async id=>{
    const next=page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame()});
    await switchLogin(id);
    await next;
    await page.waitForFunction(user=>window.YWIdn?.isCurrent() && YWIdn.account===user && window.readData!=null,id);
  };
  await switchAndReload(accounts[1]);
  assert.equal(await page.locator('main').textContent(),'沒有紀錄');
  const empty={notes:null,coins:null,opt:null,tab:null,idb:null,keys:[]};
  assert.deepEqual(await read(),empty);
  assert.deepEqual(await page.evaluate(async()=> (await indexedDB.databases()).map(d=>d.name)),['test-room']);
  await page.evaluate(async src=>{
    localStorage.setItem('warmth.notes','乙手記');
    localStorage.setItem('warmth.coins','533');
    sessionStorage.setItem('warmth.memory.char','乙角色');
    await db('乙聊天');
    window.events=[];
    const el=document.createElement('iframe');el.src=src;document.body.appendChild(el);
  },url('frame'));
  const frame=page.frameLocator('iframe');
  await frame.locator('main').waitFor();
  assert.equal(await frame.locator('main').textContent(),'乙手記');
  await frame.locator('main').evaluate(()=>localStorage.setItem('warmth.notes','乙更新'));
  await page.waitForFunction(()=>events.includes('warmth.notes'));
  assert.deepEqual(await page.evaluate(()=>events),['warmth.notes']);
  const second=await read();
  assert.deepEqual(second,{notes:'乙更新',coins:'533',opt:null,tab:'乙角色',idb:'乙聊天',keys:['warmth.coins','warmth.notes']});
  await switchAndReload(accounts[0]);
  assert.deepEqual(await read(),first);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('flushed')),'1');
  await switchAndReload('');
  assert.deepEqual(await read(),empty);
  await switchAndReload(accounts[1]);
  assert.deepEqual(await read(),second);
  await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();indexedDB.deleteDatabase('test-room');});
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('warmth.notes'),localStorage.getItem('warmth.coins')]),[null,'533']);
  await switchAndReload(accounts[0]);
  assert.deepEqual(await read(),first);
  const leaving=page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame()});
  await page.evaluate(()=>{
    localStorage.removeItem('yowen_supabase_auth_v1');
    localStorage.removeItem('yowen_session');
    document.dispatchEvent(new CustomEvent('yowen:logout'));
    if (!document.body.inert || window.YWIdn.isCurrent()) throw Error('同頁登出仍可操作');
  });
  await leaving;
  await page.waitForFunction(()=>window.YWIdn?.isCurrent() && !YWIdn.account && window.readData!=null);
  assert.deepEqual(await read(),empty);
  await switchAndReload(accounts[0]);
  assert.deepEqual(await read(),first);
  assert.deepEqual(errors,[]);
  console.log('✓ 兩分頁切換帳號、舊頁儲存、匿名隔離、內嵌頁同步、刪除與復原');
} finally { await browser.close();srv.close(); }
