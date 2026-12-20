// Only disposable roles and a simulated provider. No external messages.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  page.setDefaultTimeout(15000);
  const fresh=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    window.addRole=(id,more={})=>{
      angelAdd(id,{privacyLock:{phone:false},...more});
      const date=db.get("SELECT date FROM daily WHERE ref=? AND kind='schedule'",id).date;
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone_extra',?,?)",date,id,
        JSON.stringify({date,npc:[],ledger:[],photos:[],src:{npc:'ai',ledger:'ai',photos:'ai'}}));
    };
    window.pair=(a,b,text='一起練習畫畫的同學')=>api('relations',{a,b,aSeesB:text,bSeesA:text});
    window.book=id=>api('characters/'+id+'/phone/links');
    window.read=id=>api('characters/'+id+'/phone/extras');
    window.privateChat=id=>api('characters/'+id+'/phone/chatlog');
    window.prefer=(body)=>api('proactive',body,'PUT');
    window.setRole=(id,data)=>data.rel?api('characters/'+id+'/rel',data.rel):api('characters/'+id,{data},'PUT');
    window.access=(id,token,on)=>api('characters/'+id+'/phone/links',{token,on},'PUT');
    window.calls=[];
    window.okLines=JSON.stringify({A1:'畫到港口了嗎？',B1:'剛給小船上色。',A2:'那一艘藍色的？',B2:'對，接著畫倒影。'});
    sim.model={name:'fixture',model:'local',async stream(q){calls.push(q);return okLines;}};
    for(const id of ['first','second','third']){
      addRole(id);
      const t=sim.now;
      db.run("INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES(?,'direct','',?,'{}',?)",
        'dm_'+id,JSON.stringify([id]),t);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,meta) VALUES(?,?,'user','text','PRIVATE_DIRECT',?,'{}')",
        'msg_'+id,'dm_'+id,t);
    }
    await prefer({aiChats:false});
    await api('user',{nickname:'PRIVATE_NAME',aiChats:true},'PUT');
    const stale=(await api('proactive')).aiChats;
    await api('user',{aiChats:true},'PUT');
    const on=(await api('proactive')).aiChats;
    await Promise.all([read('first'),read('second')]);
    return {stale,on,calls:calls.length,peers:(await book('first')).links.length};
  });
  assert.deepEqual(fresh,{stale:false,on:true,calls:0,peers:0});
  console.log('PASS stale bulk profile cannot grant permission, sharing an owner creates no pair.');
  const muted=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    await pair('first','second');
    const events=[];
    const run=async label=>{await read('first');events.push([label,calls.length]);};
    await prefer({quiet:{enabled:true,start:'13:50',end:'15:30'}});
    await run('quiet');
    await prefer({quiet:{enabled:false,start:'13:50',end:'15:30'}});
    await api('autonomy/pause',{paused:true},'PUT');
    await run('pause');
    await api('autonomy/pause',{paused:false},'PUT');
    for(const [key,on,off] of [['proactiveDailyCap',0,3],['activeness',0,50],['proactiveOff',true,false],
        ['autoOff',{share:true},{share:false}],['rel',{hidden:true},{hidden:false}],['rel',{mute:true},{mute:false}]]){
      await setRole('second',{[key]:on});
      await run(key);
      await setRole('second',{[key]:off});
    }
    await setRole('second',{privacyLock:{phone:true}});
    // A one-off grant to visit a role is not a grant for joint generation.
    db.setSetting('privacy:second:phone',{until:sim.now+120000,askedAt:sim.now});
    await run('temporary');
    const visible=(await book('first')).links.length;
    await setRole('second',{privacyLock:{phone:false}});
    return {events,visible};
  });
  assert.equal(muted.visible,0);
  assert.ok(muted.events.every(e=>e[1]===0),JSON.stringify(muted));
  console.log('PASS quiet time, pause, both party settings, zero budget, hidden, muted and temporary access.');
  const once=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    await pair('second','third');
    const tasks=await Promise.all(['first','third','second','first','second'].map(id=>read(id)));
    const row=db.get('SELECT a,b,COUNT(*) n FROM ai_chats');
    const links=(await book(row.a)).links;
    const other=links.find(x=>x.count===1);
    if(!other)throw Error('expected one peer');
    await access(row.a,other.token,false);
    const hidden=(await privateChat(row.b)).chats.length;
    const settingsBefore=db.all("SELECT key FROM settings WHERE key GLOB 'yw:phone-link:v1:*'").length;
    // Delete an actual linked role. The remaining role cannot use a second slot.
    const gone=row.a==='second'?row.b:row.a;
    const r=await fetch('/api/characters/'+gone,{method:'DELETE'});
    await read('second');
    return {count:row.n,deleted:r.ok,visible:tasks.some(t=>t.chats?.length===1),hidden,calls:calls.length,
      settingsBefore,settingsAfter:db.all("SELECT key FROM settings WHERE key GLOB 'yw:phone-link:v1:*'").length,
      noFormer:!JSON.stringify(db.getSetting("yw:phone-turns:v1",null)).includes(gone),
      rows:db.get('SELECT COUNT(*) n FROM ai_chats').n};
  });
  assert.deepEqual(once,{count:1,deleted:true,visible:true,hidden:0,calls:1,settingsBefore:1,settingsAfter:0,noFormer:true,rows:0});
  console.log('PASS three-way race, daily slot, deletion removes the matching grant and leaves the other role booked.');
  const fail=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    for(const id of ['dawn','dusk'])addRole(id);
    await pair('dawn','dusk');
    calls.length=0;
    sim.model.stream=async q=>{calls.push(q);return calls.length===1?'{"A1":"不完整"}':okLines;};
    const first=await read('dawn');
    await read('dawn');await read('dusk');
    const rows=db.get("SELECT COUNT(*) n FROM ai_chats").n;
    const n=calls.length;
    const retries=await Promise.all([1,2,3].map(()=>api('characters/dawn/phone/retry',{block:'pair'})));
    return {retries:retries.map(r=>[r.ok,r.retry.left]),failed:first.pairRetry,rows,n,calls:calls.length,
      retry:(await privateChat('dawn')).pairRetry,done:(await privateChat('dusk')).chats.length};
  });
  assert.deepEqual(fail,{retries:[[true,2],[true,2],[true,2]],failed:true,rows:0,n:1,calls:2,retry:false,done:1});
  console.log('PASS failed model stored no transcript, reopening did not charge, simultaneous retries use one explicit attempt.');
  const revoked=await page.evaluate(async()=>{
    const cases=[];
    const flip=async(parent,peer,kind)=>{
      addRole(parent);addRole(peer);
      await pair(parent,peer);
      let started,done,signal;
      const request=new Promise(ok=>started=ok);
      sim.model.stream=async q=>{signal=q.signal;started();return new Promise(ok=>done=()=>ok(okLines));};
      const task=read(parent);
      await Promise.race([request,task.then(()=>{throw Error('request did not start '+kind);})]);
      if(kind==='authority'){
        const current=(await book(peer)).links[0];
        await access(peer,current.token,false);
        await access(peer,(await book(peer)).links[0].token,true);
      }else if(kind==='lock'){
        for(const phone of [true,false])await setRole(peer,{privacyLock:{phone}});
      }else if(kind==='quiet'){
        for(const enabled of [true,false])await prefer({quiet:{enabled,start:'13:00',end:'15:00'}});
      }else if(kind==='global'){
        for(const aiChats of [false,true])await api('user',{aiChats},'PUT');
      }else if(kind==='relation'){
        await pair(parent,peer,'共同的畫室成員');await pair(parent,peer);
      }else if(kind==='character')await setRole(peer,{persona:'改成做旅遊導覽的角色'});
      done();
      await task;
      await new Promise(ok=>requestAnimationFrame(ok));
      cases.push({kind,abort:signal.aborted,rows:(await privateChat(parent)).chats.length});
    };
    for(const kind of ['authority','lock','quiet','global','relation','character'])await flip(kind+'1',kind+'2',kind);
    return cases;
  });
  assert.ok(revoked.every(r=>r.abort && r.rows===0),JSON.stringify(revoked));
  console.log('PASS late results after pair revocation, lock, quiet time, global toggle, relationship edit and recast.');
});
