// Start an auto batch in real SQLite, close the page, then reopen the same local
// account with a new JS heap. No external requests are permitted by the fixture.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';

const {browser,context,base,srv}=await localBrowser();
const errors=[];
let page;
try {
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const start='e.scheduler.start(5e3)';
  assert.equal(source.split(start).length,2);
  await context.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source.replace(start,'(window.burstLab=e)')+
      '\nwindow.burstFixture={ywBurstTurn,ywBurstState};'}));
  await context.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'u_test'},refresh_token:'fixture-only'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  async function open(){
    if(page) {
      await page.evaluate(()=>__yuwenLocal.flush());
      await page.close();
    }
    page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp && window.burstLab && window.burstFixture,null,{timeout:45000});
    await page.evaluate(()=>{
      const e=YWVecMemApp,gate=Promise.withResolvers();
      e.db.setSetting('yw:initMode','none');
      e.db.setSetting('angel:sim',false);
      e.data.tuning.chat.voiceMessageChance=0;
      window.requests=[];
      window.unhold=gate.resolve;
      window.api=async(path,body,method='POST')=>{
        const response=await fetch(path,body===undefined?{}:{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        if(!response.ok)throw Error(path+' '+response.status);
        return response.json();
      };
      e.llm.get=()=>({name:'offline',model:'local',stream:async(q,write)=>{
        if(q.purpose!=='chat')return '';
        requests.push({id:q.ywWid,tools:!!q.tools?.length});
        await gate.promise;
        const text='週日三點到圖書館。';
        write?.(text);
        return text;
      }});
    });
  }
  await open();
  const room=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const {conversationId:cid,character}=await api('/api/characters',{
      // This fixture asserts one physical bubble. A deliberate recall and
      // follow-up can produce two rows for a single, correctly settled turn.
      name:'露青',data:{persona:'喜歡看書。',relation:'同學',proactiveOff:true,opening:'',alive:{recall:false,typo:false}}
    });
    const path='/api/conversations/'+cid;
    await api(path,{settings:{burst:'auto'}},'PUT');
    const ids=[];
    for (const text of ['週末讀書會，','想改時間，']) {
      const operationId=crypto.randomUUID();
      const m=await api(path+'/messages',{text,operationId});
      const repeated=await api(path+'/messages',{text,operationId});
      if (!repeated.dup || repeated.id!==m.id) throw Error('duplicate operation was not acknowledged');
      ids.push(m.id);
    }
    const saved=db.getSetting('chat:manual:'+cid);
    const wait=await api(path+'/burst');
    return {path,cid,actor:character.id,ids,saved,wait};
  });
  assert.equal(room.wait.n,2);
  assert.ok(room.wait.until>0);
  assert.equal(room.wait.mode,'auto');
  assert.deepEqual(room.saved,{actor:room.actor,ids:room.ids});
  await open();
  const status=()=>page.evaluate(async({path,cid})=>{
    const {n,mode,until}=await api(path+'/burst');
    return {n,mode,until,requests:requests.length,timer:!!burstFixture.ywBurstState(YWVecMemApp).queue.get(cid)?.timer};
  },room);
  assert.deepEqual(await status(),{n:2,mode:'manual',until:0,requests:0,timer:false});
  console.log('✓ automatic batch on disk, duplicate POST acknowledged, restored with no timer');
  const interrupted=await page.evaluate(async({path,cid,ids})=>{
    const id=burstFixture.ywBurstTurn(YWVecMemApp,cid,ids[1]).id;
    return {id,accepted:(await api(path+'/burst',{})).went};
  },room);
  assert.ok(interrupted.accepted);
  await page.waitForFunction(()=>requests.length===1);
  const firstRequest=await page.evaluate(()=>requests[0].id);
  assert.equal(firstRequest,interrupted.id+'~0');
  assert.equal(await page.evaluate(id=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE turn_id=?",id).n,interrupted.id),0);
  // Close with a real provider call outstanding, not just a pre-populated turns row.
  await open();
  assert.deepEqual(await status(),{n:2,mode:'manual',until:0,requests:0,timer:false});
  const retry=await page.evaluate(async({path,cid,ids})=>{
    const e=YWVecMemApp;
    const id=burstFixture.ywBurstTurn(e,cid,ids[1]).id;
    const results=await Promise.all([api(path+'/burst',{}),api(path+'/burst',{}),api(path+'/burst',{})]);
    return {id,accepted:results.filter(x=>x.went).length};
  },room);
  assert.equal(retry.accepted,1);
  assert.equal(retry.id,interrupted.id);
  await page.waitForFunction(()=>requests.length>0);
  assert.deepEqual(await page.evaluate(()=>requests),[{id:retry.id+'~0',tools:false}]);
  await page.evaluate(()=>unhold());
  await page.waitForFunction(id=>!burstFixture.ywBurstState(YWVecMemApp).active.has(id),room.cid);
  const rows=await page.evaluate(({cid,actor,saved})=>{
    const {db}=YWVecMemApp;
    const pending=db.getSetting('chat:manual:'+cid,null);
    const data=db.all('SELECT sender,turn_id,content FROM messages WHERE conversation_id=? AND deleted_at IS NULL',cid);
    // An obsolete duplicate queue from a snapshot must not replay a completed turn.
    db.setSetting('chat:manual:'+cid,saved);
    return {pending,rows:data.filter(m=>m.sender===actor&&m.turn_id).map(m=>m.turn_id),users:data.filter(m=>m.sender==='user').length};
  },room);
  assert.deepEqual(rows,{pending:null,rows:[retry.id],users:2});
  assert.deepEqual(await page.evaluate(()=>requests),[{id:retry.id+'~0',tools:false}]);
  console.log('✓ three simultaneous submissions, one request, one restored turn and matching receipt ID');
  await open();
  assert.deepEqual(await status(),{n:0,mode:'auto',until:0,requests:0,timer:false});
  assert.equal(await page.evaluate(async path=>(await api(path+'/burst',{})).went,room.path),false);
  assert.equal(await page.evaluate(()=>requests.length),0);
  console.log('✓ completed turn rejected after old queue reappears on disk');
  await page.evaluate(async({path})=>{
    await api(path+'/messages',{text:'第一段，'});
    await api(path+'/messages',{text:'這則撤回，'});
    const id=YWVecMemApp.db.get("SELECT id FROM messages WHERE sender='user' ORDER BY created_at DESC LIMIT 1").id;
    await api('/api/messages/'+id+'/recall',{});
  },room);
  await open();
  assert.deepEqual(await status(),{n:1,mode:'manual',until:0,requests:0,timer:false});
  await page.evaluate(async path=>api(path+'/wipe',{forget:true}),room.path);
  await open();
  assert.equal((await status()).n,0);
  assert.equal(await page.evaluate(()=>requests.length),0);
  assert.deepEqual(errors,[]);
  console.log('✓ recall survives restart, clearing chat also clears the pending batch');
} finally {await browser.close();srv.close();}
