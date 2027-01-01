// Real local SQL and workspace scopes. Hold only the public editor script.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

let loads=0, release, notify;
const started=new Promise(resolve=>{notify=resolve;});
const held=new Promise(resolve=>{release=resolve;});
await withAngel(async page=>{
  page.setDefaultTimeout(16000);
  const card=page.locator('#ywk-root .ywk-sheet');
  const send=(...ids)=>page.evaluate(ids=>ids.map(id=>YWWorkAgent.handleMessage(samples[id])),ids);
  const claims=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.local.work-claims')||'[]'));
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    angelAdd('writer');
    await api('core/files',{op:'create',id:'folder_for_work',parent:'',kind:'folder',title:'工作目錄'});
    await api('core/files/folder_for_work/sharing',{actor:'writer',mode:'w'});
    window.samples={};
    for(const id of ['retry','recalled','edited','next']) {
      const conv='direct_'+id;
      db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,'direct','',?,'{}',?,?)",
        conv,JSON.stringify(['writer']),sim.now,sim.now);
      const content='[[工作區 動作=新資料夾 路徑=工作目錄/子目錄'+id+']]';
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'writer','text',?,'{}',?)",
        id,conv,content,sim.now);
      samples[id]={id,sender:'writer',kind:'text',conversationId:conv,content,createdAt:sim.now};
    }
    const original=window.fetch;
    window.eventsSeen=[];
    window.fetch=async function(...args){
      const path=new URL(args[0]?.url||args[0],document.baseURI);
      const res=await original.apply(this,args);
      if(path.pathname==='/api/core/workspace/writer/context') eventsSeen.push('check:'+path.searchParams.get('source'));
      if(path.pathname.endsWith('/action')) {
        const action=JSON.parse(args[1].body);
        eventsSeen.push(action.text?'reply':'action');
      }
      return res;
    };
    const active=new Set(), add=window.addEventListener, remove=window.removeEventListener;
    window.watchers=()=>active.size;
    window.addEventListener=function(type,fn,...opts){
      if(type==='resize'&&fn.name==='place')active.add(fn);
      return add.call(this,type,fn,...opts);
    };
    window.removeEventListener=function(type,fn,...opts){
      active.delete(fn);
      return remove.call(this,type,fn,...opts);
    };
  });
  assert.equal(await page.evaluate(()=>YWWorkAgent.handleMessage({...samples.retry,content:'普通聊天'})),false);
  assert.equal(loads,0);
  assert.deepEqual(await send('retry','retry'),[true,false]);
  await page.frameLocator('iframe[src*="Home.dc.html"]').first()
    .locator('.wos-toast').filter({hasText:'文件編輯器載入失敗'}).waitFor();
  assert.equal(loads,1);
  assert.deepEqual(await claims(),[]);
  assert.deepEqual(await send('retry','recalled','edited'),[true,true,true]);
  try {
    await Promise.race([started,page.waitForTimeout(6000)]);
    assert.equal(loads,2);
    await page.evaluate(()=>{
      const db=YWVecMemApp.db;
      db.run("UPDATE messages SET meta=? WHERE id='recalled'",JSON.stringify({recalled:true}));
      db.run("UPDATE messages SET content='改了' WHERE id='edited'");
    });
    assert.deepEqual(await claims(),[]);
  } finally {release();}
  await card.getByText('新增',{exact:true}).waitFor();
  await page.waitForFunction(()=>eventsSeen.filter(x=>x.startsWith('check:')).length===3);
  assert.equal(loads,2);
  assert.equal((await claims()).length,1);
  assert.equal(await page.evaluate(()=>watchers()),1);
  // A normal close releases the transient root, stylesheet and resize hook.
  await card.getByText('不要',{exact:true}).click();
  await page.waitForFunction(()=>eventsSeen.includes('action'));
  await page.waitForFunction(()=>!document.querySelector('#ywk-root,#ywk-css'));
  assert.equal(await page.evaluate(()=>watchers()),0);
  // A damaged ledger must never be interpreted as an empty list. Do
  // not clear the malformed value or submit a request on the user's behalf.
  const verified=await claims();
  assert.match(verified[0].ref,/^v2:[a-f0-9]{64}$/);
  await page.evaluate(()=>localStorage.setItem('warmth.local.work-claims','{bad'));
  assert.deepEqual(await send('next'),[true]);
  await page.frameLocator('iframe[src*="Home.dc.html"]').first()
    .locator('.wos-toast').filter({hasText:'無法核對最近的操作'}).waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.local.work-claims')),'{bad');
  assert.equal(await card.count(),0);
  // Preserve a legacy duplicate at the **front** of a long, still live
  // ledger. Queue the next message in the same room directly behind it.
  await page.evaluate(prior=>{
    const m=samples.legacy={...samples.next,id:'legacy',content:samples.next.content.replace('next','legacy')};
    YWVecMemApp.db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'writer','text',?,'{}',?)",
      m.id,m.conversationId,m.content,sim.now);
    const at=Date.now(), ref=[WMCP.owner(),m.conversationId,m.id].join('|');
    const recent=Array.from({length:105},(_,i)=>({at,ref:'older'+i}));
    localStorage.setItem('warmth.local.work-claims',JSON.stringify([{at,ref},...recent,...prior,{at:at-630000,ref:'expired'}]));
  },verified);
  assert.deepEqual(await send('legacy','next'),[true,true]);
  await card.filter({hasText:'子目錄next'}).getByText('新增',{exact:true}).waitFor();
  const saved=await claims();
  assert.equal(saved.length,108);
  assert.ok(saved[0].ref.endsWith('|legacy')&&!saved.some(x=>x.ref==='expired'));
  assert.match(saved.at(-1).ref,/^v2:[a-f0-9]{64}$/);
  console.log('PASS bad receipts preserved, active legacy receipt retained beyond 100, new references omit raw IDs');
  await card.getByText('不要',{exact:true}).evaluate(button=>{
    button.click();
    document.dispatchEvent(new Event('yw:owner-leaving'));
  });
  assert.equal(await page.locator('#ywk-root,#ywk-css').count(),0);
  assert.deepEqual(await page.evaluate(()=>[watchers(),YWWorkAgent.busy,sim.calls]),[0,false,0]);
  assert.equal(loads,2);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM os_documents WHERE parent='folder_for_work'").n),0);
  console.log('PASS shared editor import, failure retry, duplicate delivery, recall, edit, card disposal and profile exit');
},undefined,async page=>{
  await page.route('**/work-editor.mjs*',async route=>{
    ++loads;
    if(loads===1)return route.fulfill({status:503,contentType:'text/javascript',body:'',headers:{'Cache-Control':'no-store'}});
    if(loads===2){notify();await held;}
    return route.continue();
  });
});

// This fixture switches profiles while the optional editor is in flight.
// A late import may install static code, but must not claim or read a turn.
await withAngel(async page=>{
  const path='**/work-editor.mjs*';
  let release, ready;
  const held=new Promise(ok=>{release=ok;});
  const started=new Promise(ok=>{ready=ok;});
  await page.route(path,async route=>{
    ready();
    await held;
    await route.continue();
  });
  await page.evaluate(()=>{
    const original=window.fetch;
    window.workspaceLookups=0;
    window.fetch=function(...args){
      if (String(args[0]?.url||args[0]).includes('/api/core/workspace/'))++workspaceLookups;
      return original.apply(this,args);
    };
  });
  const finished=page.waitForResponse(path);
  try {
    assert.equal(await page.evaluate(()=>YWWorkAgent.handleMessage({id:'late',sender:'writer',
      kind:'text',conversationId:'prior',content:'[[工作區 動作=新資料夾 路徑=工作目錄/子目錄]]'})),true);
    assert.equal(await Promise.race([started.then(()=>true),page.waitForTimeout(6000).then(()=>false)]),true);
    await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  } finally {release();}
  await (await finished).finished();
  const after=await page.evaluate(async()=>{
    await import('/os/work-editor.mjs');
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())));
    return [workspaceLookups,sim.calls,YWWorkAgent.busy,!!document.querySelector('#ywk-root,#ywk-css'),
      JSON.parse(localStorage.getItem('warmth.local.work-claims')||'[]').length];
  });
  assert.deepEqual(after,[0,0,false,false,0]);
  console.log('PASS sign-out during shared editor import leaves no request, claim, sheet or generation');
});
