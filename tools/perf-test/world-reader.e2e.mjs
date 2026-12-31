// World Studio should not receive private biographies, room settings or messages.
// Exercise the live local SQLite API and shell with a disposable test profile.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser({width:370,height:740},[],{
  serve(req,res,path){
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(75000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
try{
  await page.addInitScript(()=>{
    if(top!==window||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'abyss',quality:'low',sound:false}));
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_live',login:'live',nick:'測試'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  });
  await page.addInitScript(()=>{
    if(top===window)return;
    const original=Crypto.prototype.randomUUID;
    window.localIds=0;
    Crypto.prototype.randomUUID=function(){
      window.localIds++;
      return original.call(this);
    };
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const before=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,at=Date.now();
    db.tx(()=>{
      for(let i=0;i<500;i++){
        const ch='wc'+i,id='wr'+i;
        db.run('INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,?,?,?,?)',
          ch,'日光 '+i,i===2?'npc':'custom',JSON.stringify({persona:'花園'.repeat(250),growth:{enabled:false}}),at+i,at);
        const type=i===0||i===4?'story':i===1||i===5?'group':'direct';
        const settings={localOnly:'備註'.repeat(150)};
        if(i===6)settings.branchOf='wr2';
        db.run('INSERT INTO conversations(id,title,members,type,settings,created_at,last_message_at,pinned) VALUES(?,?,?,?,?,?,?,?)',
          id,i===1?'晨星':'',JSON.stringify([i===3?'missing':ch]),type,JSON.stringify(settings),at+i,i?at+i:0,i===8?1:0);
        if(i)db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
          'wm'+i,id,ch,'不應傳送的預覽',at+i);
      }
    });
    const real=fetch.bind(window);
    const data=await Promise.all(['/api/characters','/api/conversations'].map(async path=>(await real(path)).text()));
    let q=window.studioMeter={calls:[],attempts:0};
    window.fetch=async(input,init)=>{
      const {pathname,searchParams}=new URL(input?.url||input,location.href);
      if(pathname==='/api/world-studio' && init?.method==='PUT'){
        q.attempts++;
        if(q.hold)await new Promise(done=>q.release=done);
        if(q.fail)return new Response('{"error":"試存失敗"}',{status:503});
      }
      const response=await real(input,init);
      if(['/api/characters','/api/conversations'].includes(pathname) && searchParams.get('view')==='labels'){
        const text=await response.clone().text();
        q.calls.push({pathname,bytes:new TextEncoder().encode(text).length,headers:response.headers.get('Cache-Control'),
          rows:JSON.parse(text)});
      }
      return response;
    };
    return {full:data.map(text=>new TextEncoder().encode(text).length),
      characters:JSON.parse(data[0]).map(({id,name})=>({id,name})),
      rooms:JSON.parse(data[1]).map(({id,title})=>({id,title}))};
  });
  await page.evaluate(()=>WarmthOS.nav('WorldBook.html'));
  const studio=page.frameLocator('iframe[src*="WorldBook.html"]');
  await studio.locator('.card').first().click();
  await studio.locator('[data-action=settings]').first().click();
  const field=studio.locator('[data-field=title][data-owner=book]');
  await field.waitFor();
  const f=page.frames().find(f=>f.url().includes('/WorldBook.html'));
  const initial=await f.evaluate(()=>{
    const ids=Array.from({length:3},()=>WOS.beginMessage('未送出的測試文字'));
    for(const id of ids)WOS.confirmMessage(id,WOS.draftOwner());
    return {ids,localIds:window.localIds};
  });
  // Hold a save, make another edit before the first commit completes, then
  // fail the next write. Neither a bulk close nor an update can lose the edit.
  await page.evaluate(()=>studioMeter.hold=true);
  const readable=await field.evaluate(el=>{
    el.value='從車站出發';
    el.dispatchEvent(new Event('input',{bubbles:true}));
    return top.WarmthOS.readyForUpdate();
  });
  await page.waitForFunction(()=>!!studioMeter.release);
  const inFlight=await page.evaluate(()=>WarmthOS.readyForUpdate());
  await field.fill('走到圖書館');
  await page.evaluate(()=>{studioMeter.hold=false;studioMeter.release()});
  await page.waitForFunction(()=>studioMeter.attempts===2);
  await f.waitForFunction(()=>document.querySelector('#status').textContent==='已儲存');
  const challenge=await f.evaluate(()=>{
    window.checkLeave=reason=>document.dispatchEvent(new CustomEvent('wos:before-update',{cancelable:true,detail:{reason}}));
    return window.checkLeave('update');
  });
  await page.evaluate(()=>studioMeter.fail=true);
  await field.fill('回到廣場');
  await f.waitForFunction(()=>document.querySelector('#status').classList.contains('fail'));
  const denied=await f.evaluate(()=>['eviction','update','close'].map(window.checkLeave));
  const meter=await page.evaluate(()=>studioMeter);
  const bytes=meter.calls.map(c=>c.bytes);
  console.log(JSON.stringify({full:before.full,bytes,localIds:initial.localIds,readable,inFlight,challenge,denied,attempts:meter.attempts}));
  assert.equal(readable,false);
  assert.equal(inFlight,false);
  assert.equal(challenge,true);
  assert.deepEqual(denied,[false,false,false]);
  assert.equal(meter.attempts,3);
  assert.equal(await field.inputValue(),'回到廣場');
  const stored=()=>page.evaluate(()=>YWVecMemApp.db.getSetting('world.studio').books[0]);
  assert.equal((await stored()).title,'走到圖書館');
  await page.evaluate(()=>studioMeter.fail=false);
  await field.fill('從廣場回家');
  await f.waitForFunction(()=>document.querySelector('#status').textContent==='已儲存');
  assert.equal(await f.evaluate(()=>window.checkLeave('update')),true);
  const b=await stored();
  assert.equal(b.title,'從廣場回家');
  assert.equal(b.entries.length,4);
  const ids=[...initial.ids,b.id,...b.entries.map(r=>r.id)];
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ids)assert.match(id,/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i);
  assert.equal(initial.localIds,0);
  for(const key of ['characters','conversations']){
    const read=meter.calls.find(c=>c.pathname==='/api/'+key);
    assert.ok(read);
    assert.match(read.headers,/private, no-store/);
    assert.deepEqual(read.rows,key==='characters'?before.characters:before.rooms);
  }
  assert.ok(bytes.reduce((a,b)=>a+b,0)<before.full.reduce((a,b)=>a+b,0)/10);
  assert.equal(await studio.locator('[data-field=character] option[value=wc2]').textContent(),'日光 2');
  assert.equal(await studio.locator('[data-field=conversation] option[value=wr2]').textContent(),'日光 2');
  assert.equal(await studio.locator('[data-field=conversation] option[value=wr0]').count(),0);
  const closed=await page.evaluate(async()=>{
    const mirror=localStorage.getItem('yowen_session');
    const db=YWVecMemApp.db;
    const data=db.getSetting('world.studio');
    const rev=data.revision;
    data.books[0].title='不應寫入';
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_other',login:'second'}));
    try {
      const paths=['/api/world-studio','/api/characters?view=labels','/api/conversations?view=labels'];
      const hidden=await Promise.all(paths.map(path=>fetch(path).then(r=>!r.ok)));
      const write=await fetch(paths[0],{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      return {hidden,rejected:!write.ok,preserved:db.getSetting('world.studio').revision===rev};
    }finally{localStorage.setItem('yowen_session',mirror)}
  });
  assert.deepEqual(closed,{hidden:[true,true,true],rejected:true,preserved:true});
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close()}
