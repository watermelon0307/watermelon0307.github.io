// Real SQLite, IndexedDB, memory routes, index and prompt assembly. Only the model
// response is scripted. The browser fixture blocks all non-loopback requests.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
import {checkMemoryBatches} from './memory-batches.mjs';
import {lifeFile} from './memory-lifefile.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[], results={};
const check=(name,ok)=>{results[name]=ok===true;};
try {
  page.on('pageerror',e=>errors.push(e.message));
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source+'\nwindow.memProbe={Ul,Xn,zA,sc,ta,u$,Et,KF,ywMindThread,ywPMEpisodes,ywMindFixNote,ywRecallRows};'}));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'mem_fixture',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  async function boot(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.memProbe && window.YWVecMemApp &&
      window.ywMind?.pm && window.YWVecMem?._app(),null,{timeout:45000});
    await page.evaluate(()=>{
      const app=YWVecMemApp, {db}=app, f=memProbe;
      db.setSetting('yw:initMode','none');
      db.setSetting('angel:sim',false);
      YWVecMem.setCfg({mode:'local'});
      app.data.tuning.chat.voiceMessageChance=0;
      f.before='週六 15 時讀書會';
      f.after='週日 15 時讀書會';
      f.other='美術社要整理畫具';
      f.addRoom=(owner,room)=>{
        const at=app.now().getTime()-5*864e5;
        db.run("INSERT OR IGNORE INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          owner,'測試角色 '+owner,JSON.stringify({proactiveOff:true}),at,at);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          room,JSON.stringify([owner]),at+150,at+150,at);
      };
      f.message=(room,id,content,meta={},sender='user',at=app.now().getTime()-500)=>{
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'text',?,?,?)",
          id,room,sender,content,JSON.stringify(meta),at);
      };
      f.memory=(owner,id,content,src=null,state='')=>{
        db.run("INSERT INTO memories(id,character_id,kind,content,state,source_message_id,created_at) VALUES(?,?,'promise',?,?,?,?)",
          id,owner,content,state,src,app.now().getTime()-3*864e5);
      };
      f.request=async(id,owner,content)=>{
        const r=await fetch('/api/memories/'+id,{method:'PUT',headers:{'content-type':'application/json'},
          body:JSON.stringify({characterId:owner,content})});
        return {status:r.status,body:await r.json()};
      };
      f.prefs=(owner,longTerm)=>f.sc(app,owner,{data:{memoryPrefs:{longTerm}}});
      f.chat=async(owner,room)=>{
        const captures=[];
        app.llm.get=()=>({name:'offline',model:'local',stream:async(input,write)=>{
          if(input.purpose!=='chat')return '';
          captures.push({context:input.context,system:input.system,messages:input.messages});
          const line='收到。';
          write(line);
          return line;
        }});
        await f.Ul(app,{live:true,conv:f.Xn(db,room),character:f.zA(db,owner),allowActions:false});
        if(!captures.length)throw Error('No chat request captured');
        return captures;
      };
      f.verify=async()=>{
        const rows=f.ywRecallRows(app,'reader');
        const calls=await f.chat('reader','library');
        const peer=JSON.stringify(await f.chat('painter','studio'));
        const source=db.get("SELECT content FROM messages WHERE id='original'");
        const archive=db.get("SELECT * FROM memories WHERE id='meeting'");
        return {
          newVersion:rows.length===1 && rows[0].content===f.after && archive.superseded_by===rows[0].id,
          originalKept:source.content===f.before && archive.content===f.before && archive.retracted_at!=null,
          everyThread:['library','branch'].every(r=>f.ywMindThread(app,r)===null),
          daily:['library','branch'].every(r=>{
            const text=f.ywPMEpisodes(app,r);
            return text.includes(f.other)&&!text.includes(f.before);
          }),
          separate:f.ywMindThread(app,'studio')===f.other && !peer.includes(f.before) && !peer.includes(f.after),
          realContext:calls.every(({context})=>typeof context==='string' && context.includes(f.after)),
          oldOnlyInCorrection:calls.every(({context})=>typeof context==='string' &&
            context.includes('原本記成「'+f.before+'」是錯的，正確的是「'+f.after+'」') &&
            !context.replace('原本記成「'+f.before+'」','').includes(f.before))
        };
      };
    });
  }
  await boot();
  const seed=await page.evaluate(async()=>{
    const app=YWVecMemApp, {db}=app, f=memProbe, now=app.now().getTime();
    f.addRoom('reader','library');
    f.addRoom('reader','branch');
    f.addRoom('painter','studio');
    f.message('library','original',f.before,{},'user',now-4*864e5);
    // Keep the source in the archive but outside the model's recent history.
    for(let i=0;i<100;i++)f.message('library','history'+i,'整理書架第 '+i+' 格',{},i%2?'reader':'user',now-30000+i);
    f.message('library','question','讀書會的時間是什麼時候？');
    f.message('studio','otherQuestion','今天的計畫是什麼？');
    f.memory('reader','meeting',f.before,'original');
    f.KF(app,'studio',f.other);
    for(const room of ['library','branch']){
      f.KF(app,room,'約好了，'+f.before+'。');
      db.setSetting('mind:ep:'+room,ywMind.pm.epAdd(ywMind.pm.epAdd([],f.other,now-2*864e5),f.before,now-864e5));
    }
    await YWVecMem.rebuild('reader');
    const previous=app.now, at=previous();
    // A fast edit can happen in the same millisecond as the thread write.
    app.now=()=>at;
    const enabled=await fetch('/api/core/permissions',{method:'PUT',headers:{'content-type':'application/json'},
      body:JSON.stringify({source:'memory',on:true,revision:0})});
    if(!enabled.ok)throw Error('memory event opt-in failed');
    let fixed,duplicate;
    try {
      f.KF(app,'branch',f.before);
      fixed=await f.request('meeting','reader',f.after);
      duplicate=await f.request('meeting','reader','週一 15 時讀書會');
    } finally {app.now=previous;}
    const view=async()=>(await (await fetch('/api/core/events?source=memory')).json()).items;
    const log=await view(), item=log[0];
    if(log.length!==1 || item.actor!=='reader' || item.topic!=='memory.change' ||
       JSON.stringify(item).includes('讀書會'))throw Error('unexpected memory projection');
    const key='warmth.mem.meta.reader';
    localStorage.setItem(key,JSON.stringify({locks:{[fixed.body.id]:true}}));
    const hidden=await view(), history=await fetch('/api/core/events/'+item.id);
    localStorage.removeItem(key);
    if(hidden.length || history.status!==404 || (await view()).length!==1)throw Error('memory lock must filter receipts');
    return {first:fixed.status,replay:duplicate.status,versions:db.get("SELECT COUNT(*) n FROM memories WHERE character_id='reader'").n};
  });
  assert.deepEqual(seed,{first:200,replay:409,versions:2});
  for(const stage of ['edited','rebuilt','reopened']){
    if(stage==='rebuilt')await page.evaluate(()=>YWVecMem.rebuild('reader'));
    if(stage==='reopened'){
      await page.evaluate(()=>__yuwenLocal.flush());
      await boot();
    }
    const stats=await page.evaluate(()=>memProbe.verify());
    for(const [name,ok] of Object.entries(stats))check(stage+'.'+name,ok);
  }
  const isolation=await page.evaluate(async()=>{
    const app=YWVecMemApp, {db}=app, f=memProbe;
    const check={}, now=app.now().getTime();
    f.addRoom('guest','guest_chat');
    f.message('guest_chat','hello','今天有什麼安排？');
    // A malformed import must not turn foreign, pending or withdrawn rows into hints.
    for(const kind of ['foreign','pending','withdrawn','ignored']){
      const old='prior_'+kind, next='next_'+kind;
      f.message('guest_chat','msg_'+kind,'例句'+kind,{noMem:kind==='withdrawn'});
      f.memory('guest',old,'舊說法'+kind,'msg_'+kind);
      f.memory(kind==='foreign'?'painter':'guest',next,'隱私標記'+kind,kind==='ignored'?'msg_ignored':null,kind==='pending'?'待你同意':'');
      if(kind==='ignored')db.run("UPDATE messages SET meta=? WHERE id='msg_ignored'",JSON.stringify({noMem:true}));
      db.run("UPDATE memories SET superseded_by=?,retracted_at=?,fixed_at=?,fix_kind='user' WHERE id=?",next,now,now,old);
    }
    const hints=f.ywMindFixNote(app,'guest');
    for(const kind of ['foreign','pending','withdrawn','ignored'])check[kind]=!hints.includes(kind);
    f.KF(app,'library','停用前的摘要');
    db.run("INSERT INTO unresolved(id,character_id,content,created_at) VALUES('reader_loop','reader','待辦私密標記',?)",now);
    f.prefs('reader',false);
    const disabled=await f.chat('reader','library');
    check.disabled=disabled.every(({context})=>![f.before,f.after,'停用前的摘要','待辦私密標記',f.other].some(v=>context.includes(v)));
    f.prefs('reader',true);
    check.fresh=f.ywMindThread(app,'library')==='停用前的摘要';
    return check;
  });
  for(const [name,ok] of Object.entries(isolation))check('scope.'+name,ok);
  const extraction=await page.evaluate(async()=>{
    const app=YWVecMemApp, {db}=app, f=memProbe;
    const checks={}, now=app.now().getTime();
    const read=room=>f.ta(db,room,null,80);
    const source='改為週日 15 時讀書會';
    db.run("INSERT INTO unresolved(id,character_id,content,created_at) VALUES('foreign_loop','painter','別人的約定',?)",now);
    for(const mode of ['valid','disabled','wrongOwner','recalled','edited','removed','forgot','switched','optout',
      'offOn','ownerChanged','actorRemoved','quiet','sealed','newVersion','cleared']){
      const owner='actor_'+mode, room='test_'+mode, id='old_'+mode, msg='source_'+mode;
      f.addRoom(owner,room);
      f.memory(owner,id,f.before);
      f.message(room,msg,source);
      if(mode==='disabled')f.prefs(owner,false);
      const data={corrections:[{ref:'c1',quote:source,content:f.after,why:'changed'}],
        thread:f.after,unresolved_add:['待驗收約定'],unresolved_close:['foreign_loop'],
        facts:[{slot:'location',value:'海濱'}]};
      let calls=0;
      const wait=Promise.withResolvers();
      app.llm.get=()=>({name:'offline',stream:async()=>{calls++;return wait.promise;}});
      const running=f.u$(app,room,mode==='wrongOwner'?'guest':owner,read(room));
      if(mode==='recalled'||mode==='forgot')db.run('UPDATE messages SET meta=? WHERE id=?',
        JSON.stringify(mode==='forgot'?{noMem:now}:{recalled:true}),msg);
      if(mode==='edited')db.run("UPDATE messages SET content='還沒決定' WHERE id=?",msg);
      if(mode==='removed')db.run('UPDATE messages SET deleted_at=? WHERE id=?',now,msg);
      if(mode==='switched'){
        db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES('version',?,1,?)",room,now);
        db.run("UPDATE messages SET turn_id='version',variant=0 WHERE id=?",msg);
      }
      if(mode==='optout')f.prefs(owner,false);
      if(mode==='offOn'){f.prefs(owner,false);f.prefs(owner,true);}
      if(mode==='ownerChanged')db.run('UPDATE conversations SET members=? WHERE id=?',JSON.stringify(['guest']),room);
      if(mode==='actorRemoved')db.run('DELETE FROM characters WHERE id=?',owner);
      if(mode==='quiet'||mode==='sealed')db.run('UPDATE conversations SET settings=? WHERE id=?',
        JSON.stringify(mode==='quiet'?{quiet:true}:{sealAt:app.now().getTime()+1000}),room);
      if(mode==='cleared')await fetch('/api/characters/'+owner+'/episodes',{method:'DELETE'});
      if(mode==='newVersion')await f.request(id,owner,'週一舉辦閱讀會');
      wait.resolve(JSON.stringify(data));
      await running;
      const active=f.ywRecallRows(app,owner);
      const thread=f.ywMindThread(app,room);
      const extras=db.get('SELECT COUNT(*) n FROM unresolved WHERE character_id=?',owner).n+
        db.get('SELECT COUNT(*) n FROM character_fact_suggestions WHERE character_id=?',owner).n;
      if(mode==='valid'){
        checks.valid=calls===1&&thread===f.after&&active.some(r=>r.content===f.after)&&!active.some(r=>r.content===f.before);
        checks.foreignLoop=db.get("SELECT closed_at FROM unresolved WHERE id='foreign_loop'").closed_at===null;
      } else {
        const skip=['disabled','wrongOwner'].includes(mode);
        const replaced=db.get('SELECT superseded_by FROM memories WHERE id=?',id).superseded_by;
        checks[mode]=calls===(skip?0:1) && thread===null && !extras && !active.some(r=>r.content===f.after) &&
          (mode==='newVersion'?active.some(r=>r.content==='週一舉辦閱讀會'):replaced===null);
      }
    }
    const hidden='不應傳出';
    f.addRoom('source_actor','source_scope');
    for(const [id,meta] of Object.entries({held:{noMem:true},withdrawn:{recalled:true},guest:{visit:'visit'},broken:{error:true}})){
      f.message('source_scope','filter_'+id,hidden+id,meta);
      f.memory('source_actor','filter_mem_'+id,hidden+id,'filter_'+id);
    }
    f.memory('source_actor','pending_mem',hidden+'尚待同意',null,'待你同意');
    f.message('source_scope','active','今天去讀書會');
    let prompt='';
    app.llm.get=()=>({name:'offline',stream:async input=>{prompt=JSON.stringify(input.messages);return '{}';}});
    await f.u$(app,'source_scope','source_actor',read('source_scope'));
    checks.filtered=prompt.includes('今天去讀書會')&&!prompt.includes(hidden);
    f.prefs('source_actor',false);
    const ignored=f.Et(app,{conversationId:'source_scope',sender:'user',content:'停用時說的話'});
    f.prefs('source_actor',true);
    prompt='';
    await f.u$(app,'source_scope','source_actor',read('source_scope'));
    checks.duringOptout=!!ignored.meta.noMem && prompt.includes('今天去讀書會')&&!prompt.includes('停用時說的話');
    return checks;
  });
  for(const [name,ok] of Object.entries(extraction))check('extract.'+name,ok);
  // The model paraphrases source text. Permission checks must still follow
  // actual source IDs, even when a string comparison could not find it.
  const history=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,f=memProbe,checks={};
    const owner='provenance',room='provenance_chat',id='reading_slot',later='related_reader';
    const flag=async(id,noMem)=>{
      const res=await fetch('/api/messages/'+id+'/flag',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({noMem})});
      if(!res.ok)throw Error('Flag rejected');
    };
    f.addRoom(owner,room);
    const original='傍晚去閱覽室找那本散文集', paraphrase='晚些時候去查新書';
    f.message(room,id,original);
    const mocks={thread:paraphrase,unresolved_add:[{content:'還沒找到書',quote:original}]};
    app.llm.get=()=>({name:'offline',stream:async()=>JSON.stringify(mocks)});
    const first=app.now;
    const yesterday=first().getTime()-864e5;
    try {
      app.now=()=>new Date(yesterday);
      await f.u$(app,room,owner,f.ta(db,room,null,10));
    } finally {app.now=first;}
    const info=async()=>JSON.stringify((await f.chat(owner,room)).map(r=>r.context));
    const before=await info();
    checks.before=before.includes(paraphrase)&&before.includes('還沒找到書')&&f.ywPMEpisodes(app,room).includes(paraphrase);
    await flag(id,true);
    const after=await info();
    checks.noMem=!after.includes(paraphrase)&&!after.includes('還沒找到書')&&!f.ywPMEpisodes(app,room).includes(paraphrase);
    checks.preserved=db.get('SELECT content FROM messages WHERE id=?',id).content===original;
    await flag(id,false);
    const again=await info();
    checks.restored=again.includes(paraphrase)&&again.includes('還沒找到書');
    const recall=await fetch('/api/messages/'+id+'/recall',{method:'POST'});
    const gone=await info();
    checks.recalled=recall.ok&&!gone.includes(paraphrase)&&!gone.includes('還沒找到書');
    f.memory(owner,'bad_link','跨角色來源不能出現','otherQuestion');
    checks.owner=f.ywRecallRows(app,owner).every(m=>m.id!=='bad_link');
    f.message(room,later,'下次再一起討論');
    let prompt='';
    app.llm.get=()=>({name:'offline',stream:async input=>{prompt=JSON.stringify(input.messages);return '{}';}});
    await f.u$(app,room,owner,f.ta(db,room,null,10));
    checks.extraction=prompt.includes('下次再一起討論')&&!prompt.includes('還沒找到書')&&!prompt.includes('跨角色來源不能出現');
    return checks;
  });
  for(const [name,ok] of Object.entries(history))check('history.'+name,ok);
  for(const [name,ok] of Object.entries(await checkMemoryBatches(page)))check('batches.'+name,ok);
  // 生命檔案（os/LifeFile.html）的「查看來源」（2026-12-17，L2）：從經歷打開一則記憶的來源、更正它，之後聊天召回的是新的說法；
  // 「這段不對」拿掉的足跡不再出現在生命檔案、也不當話題，而且可以復原。手機 390×844 與 iPad 820×1180 各看一次版面。
  for(const [name,ok] of Object.entries(await lifeFile(page,base)))check('life.'+name,ok);
  assert.deepEqual(errors,[]);
  const failed=Object.keys(results).filter(k=>!results[k]);
  console.log('Memory correction', {engine:browser.version(), checks:Object.keys(results).length, seed,failed});
  assert.deepEqual(failed,[]);
} finally {
  await browser.close();
  srv.close();
}

// Exercise cold reload and paged indexing in a clean account.
await import('../perf-test/memory-pages.mjs');
