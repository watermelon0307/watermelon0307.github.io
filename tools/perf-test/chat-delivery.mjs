// Exercise the real SQLite writer, bus, delayed recall and chat renderer.
// Only expose the module's internal entry points to this loopback fixture.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function installDeliveryTest(page){
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source+'\nwindow.deliveryTest={Et,pa,lRA,Ul,Xn,zA,ttA,eQ,pY,_S};'}));
}

export async function verifyDelivery(page,frame,baseline){
  const state=await page.evaluate(()=>{
    const a=YWVecMemApp, {db}=a, f=deliveryTest;
    const cid='room_1',sender='reader_1';
    const tuning=a.data.tuning;
    const actor=f.zA(db,sender);
    const test={voiceChance:tuning.chat.voiceMessageChance,recall:actor.data.alive?.recall,delays:[tuning.alive.recallDelayMinSec,tuning.alive.recallDelayMaxSec]};
    a.llm.get=()=>({name:'offline',model:'local',stream:async(input,write)=>{
      if(input.purpose!=='chat')return '';
      const line='明天一起去看花';
      write(line);return line;
    }});
    f.add=(content,who=sender,id=cid)=>f.Et(a,{conversationId:id,sender:who,content});
    f.recall=m=>f.lRA(a,m.conversationId,m.sender,m,m.turnId,m.variant);
    f.read=id=>db.get('SELECT content,kind,deleted_at,meta FROM messages WHERE id=?',id);
    f.turn=()=>f.Ul(a,{live:true,conv:f.Xn(db,cid),character:actor,allowActions:false});
    return test;
  });
  // 泡泡會逐字出現（os/chat-reveal.js）；這裡看的是訊息送到之後的內容，先讓正在露的那顆補齊
  const tick=()=>frame.evaluate(()=>new Promise(done=>{const i=WOS.instance();if(i.__finishReveal)i.__finishReveal();requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)));}));
  const read=async id=>page.waitForFunction(id=>{
    return YWVecMemApp.db.get('SELECT m.created_at<=c.last_read_at AS seen FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE m.id=?',id)?.seen;
  },id);
  const visible=phrase=>frame.locator('#msglist').evaluate((el,t)=>el.innerText.includes(t),phrase);
  const m=await page.evaluate(()=>deliveryTest.add('回家后记得看那本书'));
  await read(m.id);await tick();
  assert.ok(await visible(m.content));
  await frame.locator('#draft').fill('好，我还想问');
  await page.evaluate(async m=>{
    const f=deliveryTest;
    f.eQ.wait=async()=>{};
    await f.recall(m);
  },m);
  await tick();
  state.alreadyRead=await visible(m.content);
  state.draft=await frame.locator('#draft').inputValue();
  state.sqlRecalled=await page.evaluate(id=>!!JSON.parse(deliveryTest.read(id).meta).recalled,m.id);
  const {voice,otherPreserved}=await page.evaluate(async()=>{
    const a=YWVecMemApp,source=a.db.raw;
    a.data.tuning.chat.voiceMessageChance=1;
    const other=source.watchRoom('room_8');
    const voice=await deliveryTest.turn();
    return {voice,otherPreserved:source.watchRoom('room_8')===other};
  });
  if(!baseline)assert.equal(otherPreserved,true,'voice conversion should not invalidate an unrelated conversation');

  const v=voice.find(v=>v.kind==='voice');
  assert.ok(v);
  await read(v.id);await tick();
  state.voiceText=await visible(v.content);

  // An automatic voice conversion keeps the text. Manual collapse/expand must
  // still work, including after a history refresh or a later usage update.
  const refresh=()=>frame.evaluate(()=>{const i=WOS.instance();return i.__loadThread(i.state.who);});
  if(!baseline) {
    const toggle=frame.locator('#msglist .xp-vtt').last();
    await toggle.click();
    await refresh();await tick();
    assert.equal(await visible(v.content),false);
    await toggle.click();
    await tick();
    assert.ok(await visible(v.content));
  }
  // A delayed response to a history read must not replace the final content
  // of a row which was still being written when the read began.
  const old=await page.evaluate(()=>deliveryTest.add('初稿'));
  await read(old.id);
  await frame.evaluate(async()=>{
    const api=WOS.api,i=WOS.instance();
    let queued;
    const paused=new Promise(done=>{queued=done;});
    WOS.api=async function(path,...args) {
      const result=await api.call(this,path,...args);
      if(path==='/api/conversations/room_1/messages?limit=60') {
        WOS.api=api;
        await new Promise(resume=>{window.releaseRead=resume;queued();});
      }
      return result;
    };
    window.loadTest=i.__loadThread(i.state.who);
    await paused;
  });
  const finalText='一起去看海和日出';
  const concurrent=await page.evaluate(([id,text])=>{
    const f=deliveryTest;
    f.pa(YWVecMemApp,id,text);
    const next=f.add('今天有空');
    YWVecMemApp.bus.publish({type:'message',message:next});
    return next;
  },[old.id,finalText]);
  await frame.evaluate(()=>{releaseRead();return window.loadTest;});
  await tick();
  if(!baseline) await frame.waitForFunction(t=>document.querySelector('#msglist')?.innerText.includes(t),finalText,{timeout:5000}).catch(async e=>{
    console.log('refresh',await frame.evaluate(id=>{
      const i=WOS.instance(),ms=i.state.threads[i.state.who],row=ms.find(r=>r.sid===id);
      const el=document.querySelector('#msglist');
      return {row:row?.text,at:ms.indexOf(row),length:ms.length,visible:el.innerText.slice(-130),draft:i.state.draft};
    },old.id));
    throw e;
  });
  state.finalAfterRefresh=await visible(finalText);
  state.copies=await frame.evaluate(id=>{
    const i=WOS.instance();
    return i.state.threads[i.state.who].filter(x=>x.sid===id).length;
  },concurrent.id);
  // The proactive repeat check used to delete a reply even if the conversation
  // had been read before the background task finished.
  state.duplicate=await page.evaluate(async m=>{
    const f=deliveryTest,a=YWVecMemApp;
    f._S(a,m.sender,'share',m.content);
    let attempts=0;
    await f.ttA(a,m.sender,async()=>{attempts++;return [m];});
    return {attempts,kept:f.read(m.id).deleted_at==null};
  },v);
  state.background=await page.evaluate(async()=>{
    const f=deliveryTest,a=YWVecMemApp;
    const sent=f.add('周五一起出门','reader_2','room_2');
    f.add('可以','user','room_2');
    await f.recall(sent);
    const edited=f.add('周三出门','reader_3','room_3');
    f.pa(a,edited.id,'周四出门',{edited:true});
    await f.recall(edited);
    const pending=f.add('周日一起出门','reader_4','room_4');
    await f.recall(pending);
    const recalled=m=>!!JSON.parse(f.read(m.id).meta).recalled;
    return {answered:recalled(sent),edited:recalled(edited),unread:recalled(pending)};
  });
  // Explicit deletion is authoritative even if the chat refreshes again.
  await page.evaluate(id=>deliveryTest.pY(YWVecMemApp,id),concurrent.id);
  await refresh();await tick();
  state.deleted=!(await visible(concurrent.content));
  // Reproduce both completion orders. The 100-row quote lookup overlaps
  // the 40-row scroll read, but at least one older page still exists.
  await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    const at=db.get("SELECT MIN(created_at) AS t FROM messages WHERE conversation_id='room_1'").t;
    db.tx(()=>{
      for(let j=0;j<40;j++) db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,'room_1','reader_1','text',?,?)",
        'older_'+j,'歷史 '+j,at-40+j);
    });
  });
  state.history=[];
  for(const first of ['scroll','jump']){
    const result=await frame.evaluate(async first=>{
      const i=WOS.instance(),key=i.state.who,api=WOS.api;
      await i.__threadReady(key);
      i.__trimThread(key,60);
      const ids=['read_1_80','read_1_20'];
      const expected=first==='scroll'?'已改到週日':'改到下週三';
      const pages=[],pause=Promise.withResolvers(),release={scroll:Promise.withResolvers(),jump:Promise.withResolvers()};
      const updated=Promise.withResolvers(),received=new Set();
      const off=WOS.on(e=>{
        if(e.type==='message_update' && ids.includes(e.message.id) && e.message.content===expected){
          received.add(e.message.id);
          if(received.size===2)updated.resolve();
        }
      });
      WOS.api=async function(path,...args){
        const rows=await api.call(this,path,...args);
        if(path.startsWith('/api/conversations/room_1/messages?limit=') && path.includes('&before=')){
          pages.push(rows.length);
          if(pages.length===2)pause.resolve();
          await release[path.includes('limit=40')?'scroll':'jump'].promise;
        }
        return rows;
      };
      let timeout;
      const limit=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('History fixture stalled')),8000);});
      try {
        const tasks={scroll:i.__loadOlder(key),jump:i.__loadUntil(key,ids[1])};
        await Promise.race([pause.promise,limit]);
        for(const id of ids)for(const text of ['改到週六',expected])top.deliveryTest.pa(top.YWVecMemApp,id,text);
        await Promise.race([updated.promise,limit]);
        for(const name of [first,first==='scroll'?'jump':'scroll']){
          release[name].resolve();
          await Promise.race([tasks[name],limit]);
        }
        WOS.api=api;
        const earlier=await i.__loadOlder(key);
        const list=i.state.threads[key];
        return {first,expected,pages:pages.sort((a,b)=>a-b),earlier,oldest:list[0].sid,
          texts:ids.map(id=>list.filter(m=>m.sid===id).map(m=>m.text))};
      } finally {
        clearTimeout(timeout);
        WOS.api=api;
        off();
        for(const gate of Object.values(release))gate.resolve();
      }
    },first);
    state.history.push(result);
    assert.deepEqual(result.pages,[40,100]);
    if(!baseline) {
      assert.deepEqual(result.texts,[[result.expected],[result.expected]]);
      assert.ok(result.earlier>0);
      assert.equal(result.oldest,'older_0');
    }
  }
  const saved=await page.evaluate(async([read,voice,last,deleted])=>{
    await __yuwenLocal.flush();
    return [read,voice,last,deleted].map(id=>deliveryTest.read(id).kind);
  },[m.id,v.id,old.id,concurrent.id]);
  assert.deepEqual(saved,['text','voice','text','text']);
  await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.YWVecMemApp && window.__yuwenLocal?.ok,null,{timeout:45000});
  state.reopened=await page.evaluate(([m,v,id,deleted,text])=>{
    const get=id=>YWVecMemApp.db.get('SELECT content,meta,deleted_at FROM messages WHERE id=?',id);
    return {message:get(m.id)?.content===m.content && !JSON.parse(get(m.id).meta).recalled,
      voice:get(v.id)?.content===v.content && get(v.id).deleted_at==null,
      updated:get(id)?.content===text,deleted:get(deleted)?.deleted_at!=null};
  },[m,v,old.id,concurrent.id,finalText]);
  console.log('delivery',JSON.stringify(state));
  if(!baseline) {
    assert.equal(state.alreadyRead,true);
    assert.equal(state.sqlRecalled,false);
    assert.equal(state.draft,'好，我还想问');
    assert.equal(state.voiceText,true);
    assert.equal(state.finalAfterRefresh,true);
    assert.equal(state.copies,1);
    assert.deepEqual(state.duplicate,{attempts:1,kept:true});
    assert.deepEqual(state.background,{answered:false,edited:false,unread:true});
    assert.equal(state.deleted,true);
    assert.deepEqual(state.reopened,{message:true,voice:true,updated:true,deleted:true});
  }
  return state;
}
