// Freeze just the gap between a deliberate automatic recall and its
// follow-up. All profiles and message records are disposable local fixtures.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:src+'\nwindow.recallFixture={eQ,lRA,ea,UhA,Et,pa,ywBurstState,ywBurstRun,ywRoomBusy};'}));
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db &&
    window.WarmthExtras?.local);

  // A reply is durable before its optional recall delay is over. Exercise
  // the same live room lock and move/undo APIs as the channel picker.
  const locked=await page.evaluate(async()=>{
    const e=YWVecMemApp, {db}=e, {eQ,lRA,Et,pa,ywBurstRun,ywRoomBusy}=recallFixture
    const local=(path,body={})=>WarmthExtras.local(path,body)
    const actor=await local('/api/characters',{name:'林雨',data:{
      persona:'喜歡散步。',alive:{recall:true},opening:'',proactiveOff:true
    }})
    const room=actor.conversationId,speaker=actor.character.id
    const add=(sender,content)=>Et(e,{conversationId:room,sender,content})
    // Warm up the one permanent per-database queue observer before
    // accounting for temporary listeners installed during each turn.
    recallFixture.ywBurstState(e)
    const wait=eQ.wait,rand=e.rand,report={}
    try {
      e.rand=()=>.48
      for(const task of ['read','before','reply','edit','delete','second','parallel']){
        const msg=add('user','書單 '+task)
        const move=await local('/api/conversations/'+room+'/move',{ids:[msg.id],title:'閱讀',memory:'off'})
        const item=add(speaker,'週末去圖書館。')
        const read=()=>local('/api/conversations/'+room+'/read')
        if(task==='before')await read()
        let waits=0,abortCount=0,release,otherFinish,until,expired
        const start=new Promise(r=>{release=r})
        const other=new Promise(r=>{otherFinish=r})
        const ready=new Promise(r=>{until=r})
        const unexpected=[]
        const before=e.bus.connected
        eQ.wait=(ms,signal)=>{
          ++waits
          if(task==='second' && waits===1)return Promise.resolve()
          until()
          signal?.addEventListener('abort',()=>abortCount++,{once:true})
          return wait(15000,signal)
        }
        const run=()=>lRA(e,room,speaker,item,item.turnId,item.variant)
          .catch(err=>unexpected.push(String(err)))
        ywBurstRun(e,room,run,release)
        const deadline=new Promise((_,reject)=>{
          expired=setTimeout(()=>reject(Error(task+': room stayed busy during cancelled recall')),3500)
        })
        try {
          if(task!=='before'){
            await Promise.race([ready,deadline])
            if(task==='parallel')ywBurstRun(e,room,()=>other)
            // Other rooms and unrelated events do not release a live turn.
            e.bus.publish({type:'inbox_read',conversationId:move.to})
            e.bus.publish({type:'inbox_read',conversationId:room})
            if(!ywRoomBusy(e,room)||abortCount)throw Error('released a live generation')
            if(task==='reply')add('user','好')
            else if(task==='edit')pa(e,item.id,'改到下午',{edited:true})
            else if(task==='delete'){
              const res=await fetch('/api/messages/'+encodeURIComponent(item.id),{method:'DELETE'})
              if(!res.ok || !db.get("SELECT deleted_at FROM messages WHERE id=?",item.id).deleted_at)
                throw Error('fixture deletion did not commit')
            }
            else await read()
          }
          await Promise.race([start,deadline])
          if(task==='parallel'){
            if(!ywRoomBusy(e,room))throw Error('cancelled an unrelated generation')
            otherFinish()
            await other
          }
        } finally { clearTimeout(expired);otherFinish() }
        if(unexpected.length)throw Error(unexpected[0])
        const remaining=ywRoomBusy(e,room)
        const restored=await local('/api/messages/'+move.note+'/unmove')
        const n=db.get('SELECT COUNT(*) AS n FROM messages WHERE id=? AND conversation_id=?',msg.id,room).n
        const recalled=!!JSON.parse(db.get('SELECT meta FROM messages WHERE id=?',item.id).meta).recalled
        report[task]={waits,abortCount,remaining,restored:!!restored.ok,n,recalled,subscriptions:e.bus.connected-before}
      }
    } finally {eQ.wait=wait;e.rand=rand}
    return report
  })
  for(const [task,entry] of Object.entries(locked)){
    assert.deepEqual(entry,{waits:task==='before'?0:task==='second'?2:1,abortCount:task==='before'?0:1,
      remaining:false,restored:true,n:1,recalled:task==='second',subscriptions:0},task)
  }
  console.log('✓ ended obsolete timers without unlocking another reply, restored messages via the channel API')

  const results=await page.evaluate(async()=>{
    const e=YWVecMemApp, {db}=e, {eQ,lRA,ea,UhA}=recallFixture;
    const a=await WarmthExtras.local('/api/characters',{name:'若青',data:{
      persona:'喜歡讀書。',alive:{recall:true},opening:'',proactiveOff:true
    }});
    const room=a.conversationId,speaker=a.character.id, events=[];
    const stop=e.bus.subscribe(ev=>{if(ev.type==='typing'&&ev.conversationId===room)events.push(ev);});
    const savedWait=eQ.wait, savedRand=e.rand;
    const outcomes={};
    try {
      e.rand=()=>.48;
      let at=Date.now();
      for (const task of ['normal','read','reply','edit','sameTime','switch','deleted','archive','profile','denied','reset','wipe','exception','blocked','legacyBlock','owner']) {
        const actorRow=db.get('SELECT data FROM characters WHERE id=?',speaker).data;
        db.run("UPDATE conversations SET last_read_at=0, settings='{}' WHERE id=?",room);
        const id='source_'+task,turn='turn_'+task;
        db.run('INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES (?,?,0,2,?)',turn,room,++at);
        db.run("INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,created_at) VALUES (?,?,?,0,?,'text','週日三點到圖書館。',?)",
          id,room,turn,speaker,at);
        const candidate=ea(db.get('SELECT * FROM messages WHERE id=?',id));
        const modify=()=>{
          if(task==='read')db.run('UPDATE conversations SET last_read_at=? WHERE id=?',at,room);
          if(task==='reply'||task==='sameTime')db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES (?,?,'user','好',?)",
            'answer_'+task,room,task==='reply'?++at:at);
          if(task==='edit')db.run("UPDATE messages SET content='編輯版' WHERE id=?",id);
          if(task==='switch')db.run('UPDATE turns SET active_variant=1 WHERE id=?',turn);
          if(task==='deleted')db.run('UPDATE messages SET deleted_at=? WHERE id=?',at,id);
          if(task==='archive')db.run("UPDATE conversations SET settings=? WHERE id=?",JSON.stringify({sealAt:at}),room);
          if(task==='denied'||task==='blocked'||task==='legacyBlock')db.run('UPDATE characters SET data=? WHERE id=?',
            JSON.stringify({...JSON.parse(actorRow),...(task==='denied'?{alive:{recall:false}}:{blocked:task==='blocked'?{at,reasonKey:'boundary'}:true})}),speaker);
          if(task==='reset'||task==='profile')UhA(e);
          if(task==='exception')throw Error('typing interrupted');
          if(task==='owner')localStorage.setItem('yowen_session',JSON.stringify({id:'new_owner'}));
        };
        let waits=0;
        eQ.wait=async()=>{
          if(++waits===(task==='profile'?1:2)) {
            if(task==='wipe')await WarmthExtras.local('/api/conversations/'+room+'/wipe',{forget:false});
            else modify();
          }
        };
        events.length=0;
        let lines;
        try {lines=await lRA(e,room,speaker,candidate,turn,0);}
        catch(error){if(task!=='exception'||error.message!=='typing interrupted')throw error;}
        const extras=db.get('SELECT COUNT(*) n FROM messages WHERE turn_id=? AND id<>? AND deleted_at IS NULL',turn,id).n;
        const recalled=!!JSON.parse(db.get('SELECT meta FROM messages WHERE id=?',id).meta||'{}').recalled;
        const balanced=task==='profile'?events.length===0:events.length===2&&events[0].on&&!events[1].on&&
          events[0].generation&&events[0].generation===events[1].generation;
        outcomes[task]={extras,recalled,waits,balanced:!!balanced,sent:lines?.length||0};
        if(task==='denied'||task==='blocked'||task==='legacyBlock')db.run('UPDATE characters SET data=? WHERE id=?',actorRow,speaker);
      }
    } finally {eQ.wait=savedWait;e.rand=savedRand;stop?.();}
    return outcomes;
  });
  for(const [task,result] of Object.entries(results)){
    const expected=task==='normal'?1:0;
    assert.deepEqual(result,{extras:expected,recalled:!['profile','wipe'].includes(task),
      waits:task==='profile'?1:2,balanced:true,sent:expected},task);
  }
  assert.deepEqual(errors,[]);
  console.log('✓',Object.keys(results).length,'組自動撤回與補話測試，貼合原對話、版本、權限，打字狀態成對收尾');
} finally {
  await context.close();await browser.close();srv.close();
}
