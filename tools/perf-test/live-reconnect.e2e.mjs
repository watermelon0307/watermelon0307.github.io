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
    p.typing=(generation,on)=>YWVecMemApp.bus.publish({
      type:'typing',conversationId:'room_1',sender:'reader_1',generation,on,
      text:'not part of a handshake'
    });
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
  await page.evaluate(()=>feedProbe.typing('gen_old',true));
  await frame.waitForFunction(()=>{const i=WOS.instance();return i.__generating(i.state.who) && i.__isTyping(i.state.who);});
  const start=await page.evaluate(async()=>{
    const p=feedProbe;
    // The first burst-status read attaches a persistent per-store listener.
    // Finish that lazy initialization before counting subscribers, even if
    // the UI's own request is still pending on a busy WebKit worker.
    const response=await fetch('/api/conversations/room_1/burst');
    if(!response.ok || (await response.json()).n!==0)throw Error('unexpected pending burst');
    p.send(1);await p.wait(()=>p.events.includes(1));
    const old=p.sources.slice(),stats={opens:p.opens,hellos:p.hellos,bus:YWVecMemApp.bus.connected};
    for(const s of old)await s.reader.cancel();
    await p.wait(()=>old.every(s=>s.readyState===2));
    p.add(3);
    p.typing('gen_old',false);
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
  const typing=()=>{const i=WOS.instance(),k=i.state.who;return [i.__generating(k),i.__isTyping(k),i.state.typing===k];};
  assert.deepEqual(await frame.evaluate(typing),[false,false,false],'missed typing stop');
  // Reconnect while reading a group, with an unsent draft and >1 loaded
  // page. A missed cancellation, edit, deletion and same-ms inserts must
  // reconcile without marking the unread tail seen or moving the reader.
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp,at=Date.now()+1000;
    const p=feedProbe,room='gr_1',id='reader_1';
    p.groupSignal=on=>{
      bus.publish({type:'group_generation',conversationId:room,on});
      bus.publish({type:'typing',conversationId:room,sender:id,on});
    };
    p.put=(n,kind='text')=>db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,?,?,?)',
      'group_'+n,room,id,kind,'群聊 '+n,at+Math.min(n,241));
    db.tx(()=>{
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,'group',?,?,?,?,?,?)",
        room,'群聊補收',JSON.stringify([id]),'{"speakMode":"mention","dnd":true}',at+240,at+240,at);
      for(let n=1;n<=240;n++)p.put(n);
    });
    p.groupRead=()=>db.get('SELECT last_read_at AS last FROM conversations WHERE id=?',room).last;
    WarmthOS.nav('Group.html');
  });
  await page.locator('.wos-win.top.ready iframe[src*="Group.html"]').waitFor();
  const room=page.frames().find(f=>f.url().includes('/Group.html'));
  await room.waitForFunction(()=>window.GR?.S.groups.some(g=>g.id==='gr_1'));
  await room.evaluate(()=>GR.openGroup('gr_1'));
  await room.waitForFunction(()=>GR.S.msgs.length===100);
  await room.locator('#gdraft').fill('群聊草稿留在這裡');
  await room.evaluate(async()=>{
    await GR.loadMsgs(true);
    window.probeY=()=>{
      const box=document.querySelector('#gmsgs'),el=GR.findRow('group_93');
      return el?el.getBoundingClientRect().top-box.getBoundingClientRect().top:null;
    };
    const box=document.querySelector('#gmsgs');
    box.scrollTop+=probeY()-42;
  });
  await room.waitForFunction(()=>GR.S.msgs.length===200 && Math.abs(probeY()-42)<6);
  await page.evaluate(()=>feedProbe.groupSignal(true));
  await room.waitForFunction(()=>GR.S.generating && GR.S.typing.reader_1);
  const beforeY=await room.evaluate(()=>probeY());
  const readAt=await page.evaluate(async()=>{
    const {db}=YWVecMemApp,p=feedProbe,live=p.sources.at(-1);
    const read=p.groupRead();
    await live.reader.cancel();
    await p.wait(()=>live.readyState===2);
    db.tx(()=>{
      db.run("UPDATE messages SET content='更正後' WHERE id='group_68'");
      db.run("UPDATE messages SET deleted_at=? WHERE id='group_73'",Date.now());
      p.put(241);p.put(242,'thinking');p.put(243);
      db.run("UPDATE conversations SET last_message_at=? WHERE id='gr_1'",read+1);
    });
    p.groupSignal(false);
    p.typing('gen_active',true);
    p.typing(undefined,true); // a repeated signal must not erase the token
    p.typing('gen_old',false);
    return read;
  });
  await page.waitForFunction(()=>feedProbe.refreshed===2);
  await room.waitForFunction(()=>GR.S.msgs.at(-1)?.id==='group_243',{},{timeout:5000}).catch(()=>{});
  const check=await room.evaluate(()=>{
    const {msgs,typing,generating}=GR.S;
    return {tail:msgs.slice(-2).map(m=>m.id),corrected:msgs.find(m=>m.id==='group_68')?.content,
      unique:new Set(msgs.map(m=>m.id)).size,total:msgs.length,
      removed:!msgs.some(m=>m.id==='group_73'),stopped:!generating&&!typing.reader_1&&document.querySelector('.g-stop').hidden,
      draft:document.querySelector('#gdraft').value,first:msgs[0]?.id};
  });
  const afterY=await room.evaluate(()=>probeY());
  console.log('Group feed',JSON.stringify({check,beforeY,afterY}));
  assert.deepEqual(check,{tail:['group_241','group_243'],corrected:'更正後',unique:201,total:201,
    removed:true,stopped:true,draft:'群聊草稿留在這裡',first:'group_41'});
  assert.ok(Math.abs(afterY-beforeY)<5);
  assert.equal(await page.evaluate(()=>feedProbe.groupRead()),readAt);
  assert.deepEqual(await frame.evaluate(typing),[true,true,true],'preserve a new turn from the gap');
  await page.evaluate(()=>feedProbe.typing('gen_active',false));
  await frame.waitForFunction(()=>{const i=WOS.instance();return !i.__generating(i.state.who) && !i.__isTyping(i.state.who);});
  await room.evaluate(()=>GR.loadMsgs(true));
  assert.equal(await room.evaluate(()=>GR.S.msgs[0].id),'group_1');
  // Deliver two identical messages with independent operation ids. The
  // first write succeeds and publishes an event but loses its HTTP receipt.
  await room.evaluate(()=>{
    const original=WOS.api, pending=window.pendingPosts=[];
    WOS.api=(path,opts)=>{
      if (!path.endsWith('/messages') || !opts?.body?.operationId) return original(path,opts);
      return new Promise((accept,reject)=>{
        pending.push({op:opts.body.operationId,accept,reject,send:()=>original(path,opts)});
      });
    };
    window.sends=[GR.send('同樣的字'),GR.send('同樣的字')];
  });
  const ids=await room.evaluate(()=>pendingPosts.map(v=>v.op));
  assert.equal(ids.length,2);
  assert.notEqual(ids[0],ids[1]);
  await room.evaluate(()=>pendingPosts[0].send().then(m=>pendingPosts[0].mid=m.id));
  await room.waitForFunction(()=>GR.S.msgs.some(m=>m.id===pendingPosts[0].mid));
  assert.deepEqual(await room.evaluate(()=>GR.S.msgs.filter(m=>m.local).map(m=>m.operationId)),[ids[1]]);
  await room.evaluate(async()=>{
    pendingPosts[0].reject(Error('response lost after commit'));
    pendingPosts[1].accept(await pendingPosts[1].send());
    await Promise.all(sends);
  });
  const receipts=await room.evaluate(()=>GR.S.msgs.filter(m=>m.content?.includes('同樣的字')).map(m=>m.meta?.operationId));
  assert.deepEqual(receipts,ids);
  assert.equal(await room.locator('#gdraft').inputValue(),'群聊草稿留在這裡');
  console.log('Two identical texts, 2 distinct receipts, lost POST response and preserved draft');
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
  assert.deepEqual(await page.evaluate(()=>[feedProbe.opens,feedProbe.events]),[3,[1,3]]);
  assert.deepEqual(errors,[]);
} finally {
  await context.close();
  await browser.close();
  srv.close();
}
