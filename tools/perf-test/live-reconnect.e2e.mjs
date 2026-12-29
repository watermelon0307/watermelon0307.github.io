// Real local SQLite router and EventSource. No calls to a remote provider.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,context,page,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
    const p=window.feedProbe={opens:0,sources:[],hellos:0};
    let ctor=window.EventSource;
    Object.defineProperty(window,'EventSource',{configurable:true,get(){return ctor;},set(value){
      ctor=class extends value { constructor(url,...rest){
        super(url,...rest);
        if(url==='/api/events'){
          p.opens++;
          p.sources.push(this);
          this.addEventListener('hello',()=>p.hellos++);
        }
      }};
    }});
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.YWVecMemApp?.bus && window.__yuwenLocal?.ok && feedProbe.opens>0);
  await page.evaluate(()=>{
    const p=feedProbe;
    p.turn=()=>new Promise(resolve=>setTimeout(resolve,0));
    p.wait=async condition=>{
      for(let i=0;i<320;i++){
        if(condition())return;
        await p.turn();
      }
      throw Error('missing feed event');
    };
    p.events=[];p.refreshed=0;
    WarmthOS.subscribe(ev=>{if(ev.type==='refresh' && ev.scope==='conversations' && ev.reconnected)p.refreshed++;});
    p.off=WarmthOS.subscribe(e=>{if(e.type==='qa-probe')p.events.push(e.order);});
    p.send=order=>YWVecMemApp.bus.publish({type:'qa-probe',order});
  });
  await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp,at=now().getTime()-120000;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    const cid='room_1',id='reader_1',p=feedProbe;
    p.add=n=>{
      db.tx(()=>{
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
          'read_1_'+n,cid,id,'補收訊息 '+n,at+n);
        db.run("UPDATE conversations SET last_message_at=? WHERE id=?",at+n,cid);
      });
    };
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      id,'測試角色',JSON.stringify({proactiveOff:true}),at,at);
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      cid,JSON.stringify([id]),at+2,at+2,at);
    p.add(1);p.add(2);
    await __yuwenLocal.flush();
    WarmthOS.nav('Main.dc.html');
  });
  await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor();
  const frame=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await frame.waitForFunction(()=>!!window.WOS?.instance()?.__live?.keyOfConv?.room_1);
  await frame.evaluate(()=>{ WOS.instance().__openConv('room_1'); });
  const has=n=>{
    const i=WOS.instance(),rows=i.state.threads?.[i.state.who];
    return i.__viewingConv?.()==='room_1' && rows?.at(-1)?.sid==='read_1_'+n &&
      !!document.querySelector('#draft') && document.querySelectorAll('#msglist .xp-bub').length>1;
  };
  await frame.waitForFunction(has,2);
  const draft=frame.locator('#draft');
  await draft.fill('保留草稿');
  const start=await page.evaluate(async()=>{
    const p=feedProbe;
    p.send(1);await p.wait(()=>p.events.includes(1));
    const old=p.sources.slice(),stats={opens:p.opens,hellos:p.hellos,bus:YWVecMemApp.bus.connected};
    for(const s of old)await s.reader.cancel();
    await p.wait(()=>old.every(s=>s.readyState===2));
    p.add(3);
    p.send(2);
    return stats;
  });
  console.log('Initial feed',start);
  // After EOF, refresh the real thread. No private drafts in the event stream.
  await page.waitForFunction(n=>feedProbe.hellos>n,start.hellos,{timeout:15000});
  await page.evaluate(async()=>{
    const p=feedProbe;
    const old=p.sources[0];
    old.dispatchEvent(new Event('error'));
    old.dispatchEvent(new MessageEvent('ev',{data:JSON.stringify({type:'qa-probe',order:99})}));
    p.send(3);await p.turn();
  });
  const recovered=await frame.waitForFunction(has,3,{timeout:6000}).then(()=>true,()=>false);
  const result=await page.evaluate(()=>({
    opens:feedProbe.opens,hellos:feedProbe.hellos,bus:YWVecMemApp.bus.connected,
    refreshed:feedProbe.refreshed,events:feedProbe.events
  }));
  console.log('Events before/after unexpected EOF',JSON.stringify({start,recovered,result}));
  assert.equal(start.opens,1);
  assert.equal(start.hellos,1);
  assert.deepEqual(result,{opens:2,hellos:2,bus:start.bus,refreshed:1,events:[1,3]});
  assert.equal(recovered,true);
  assert.equal(await draft.inputValue(),'保留草稿');
  assert.equal(await frame.evaluate(()=>{const i=WOS.instance();return i.state.threads[i.state.who].filter(m=>m.sid==='read_1_3').length;}),1);
  await page.evaluate(async()=>{
    const p=feedProbe;
    p.off();
    const s=p.sources.at(-1);
    await s.reader.cancel();
    await p.wait(()=>s.readyState===2);
    document.dispatchEvent(new Event('yw:owner-leaving'));
    p.send(4);
  });
  // Observe beyond one retry delay. An old owner must not reconnect.
  await page.waitForTimeout(2000);
  assert.deepEqual(await page.evaluate(()=>[feedProbe.opens,feedProbe.events]),[2,[1,3]]);
  assert.deepEqual(errors,[]);
} finally {
  await context.close();
  await browser.close();
  srv.close();
}
