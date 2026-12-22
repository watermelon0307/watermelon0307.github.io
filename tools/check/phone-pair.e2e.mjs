import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const result=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e;
    const names=['left','right'];
    await api('proactive',{aiChats:true},'PUT');
    const calls=[];
    const signal=[];
    let saw,finish;
    const started=new Promise(ok=>{saw=ok;});
    const waiting=new Promise(ok=>{finish=ok;});
    for(const id of names){
      angelAdd(id,{privacyLock:{phone:false},track:'bond'});
      const date=db.get("SELECT date FROM daily WHERE ref=? AND kind='schedule'",id).date;
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone_extra',?,?)",date,id,
        JSON.stringify({date,npc:[],ledger:[],photos:[],src:{npc:'ai',ledger:'ai',photos:'ai'}}));
    }
    db.run("INSERT INTO relations(a,b,description) VALUES('left','right','同班同學')");
    sim.model={name:'fixture',model:'local',async stream(q){
      calls.push(q.tag);
      signal.push(!!q.signal);
      if(q.tag!=='phone')return '{}';
      saw();
      await waiting;
      return JSON.stringify({lines:Array.from({length:e.data.tuning.peek.aichat.roundsMin*2},(_,i)=>({speaker:names[i%2],text:i%2?'我會帶紙和筆。':'一起畫一張海報吧。'}))});
    }};
    const read=id=>api('characters/'+id+'/phone/extras');
    const tasks=Promise.all([read('left'),read('right'),read('left'),read('right')]);
    await Promise.race([started,tasks.then(()=>{throw Error('expected a shared conversation');})]);
    // Let both local route handlers reach the provider before it resolves.
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    finish();
    const four=await tasks;
    const again=await read('left');
    const count=db.get("SELECT count(*) n FROM ai_chats WHERE (a='left' AND b='right') OR (a='right' AND b='left')").n;
    const blocked=await api('characters/right/block',{on:true});
    if (!blocked.data?.blocked?.at) throw Error('block did not apply');
    const hidden=await read('left');
    const values=[...four,again].map(x=>x.chats?.map(chat=>chat.id));
    // Block and unblock before a delayed provider finishes. No late chat
    // may appear simply because both settings happen to match again.
    await api('characters/right/block',{on:false});
    db.run('DELETE FROM ai_chats');
    await read('left');
    if(calls.length!==1)throw Error('lost history must not dispatch again');
    sim.now+=864e5;
    db.run("UPDATE daily SET date=date(date,'+1 day') WHERE ref IN ('left','right')");
    let entered,release,cancelSignal;
    const fired=new Promise(ok=>{entered=ok;});
    sim.model.stream=async q=>{
      cancelSignal=q.signal;
      entered();
      return new Promise(ok=>{release=()=>ok('{}');});
    };
    const task=read('left');
    await Promise.race([fired,task.then(()=>{throw Error('expected another shared conversation');})]);
    await api('characters/right/block',{on:true});
    await api('characters/right/block',{on:false});
    release();
    await task;
    await new Promise(ok=>requestAnimationFrame(ok));
    const late=db.get('SELECT count(*) n FROM ai_chats').n;
    return {calls,signal,count,values,hidden:hidden.chats?.length,late,cancelled:cancelSignal.aborted};
  });
  assert.deepEqual(result.calls,['phone']);
  assert.deepEqual(result.signal,[true]);
  assert.equal(result.count,1);
  assert.ok(result.values.every(list=>list.length===1&&list[0]===result.values[0][0]));
  assert.equal(result.hidden,0);
  assert.equal(result.cancelled,true);
  assert.equal(result.late,0);
  console.log('✓ four simultaneous phone reads, one shared conversation, one model call, hidden after block');
});
