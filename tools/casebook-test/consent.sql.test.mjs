import {setup,scene,read,offer,act,history,list,context,uuid} from './db.mjs';
import assert from 'node:assert/strict';
await setup(async({group,query,login})=>{
  const {room,players}=await group(4);
  const [host,b,c,d]=players,other=await login('public');
  const {id}=await offer(host,room,1);
  const t=scene(id,players,1);
  await t.start();
  await host.call('send',room,'text','CHAT_MUST_NOT_REACH_MODEL',{});
  for(let i=0;i<players.length;i++){
    const u=players[i];
    await assert.rejects(context(u,id,t.rev),/CONSENT/);
    await t.go(u,'agree');
  }
  const safe=data=>{
    assert.doesNotMatch(JSON.stringify(data),/CHAT_MUST|guest|writer|friend|user_id|room|pid|site|reason|phase_id|private|solution|mark[s]|vote|rev|uid|[0-9a-f]{8}-|旅人|潮聲研究社/);
    assert.deepEqual(Object.keys(data).sort(),['evidence','interviews','phase','story']);
  };
  await assert.rejects(context(other,id,t.rev),/CONSENT/);
  assert.deepEqual(await context(b,id,t.rev),{story:1,phase:'search',evidence:[],interviews:[]});
  await t.go(b,'inspect',1);
  const mine=(await read(b,id)).view.private;
  assert.equal(mine.length,1);
  for(const u of [c,d,host]){
    const {view}=await read(u,id);
    assert.deepEqual(view.private,[]);
    assert.deepEqual(view.board.evidence,[]);
    assert.doesNotMatch(JSON.stringify(view),/"mark"|"stamp"|"site"|"reason"|"solution"/);
    const model=await context(u,id,t.rev);
    safe(model);assert.deepEqual(model.evidence,[]);
  }
  const snapshot=t.rev;
  await t.go(c,'withdraw');
  for(const u of players){
    assert.equal((await read(u,id)).view.ai,false);
    for(const r of [snapshot,t.rev])await assert.rejects(context(u,id,r),/CONSENT/);
  }
  await assert.rejects(act(host,id,t.rev,'publish',1),/SEAT/);
  await t.go(b,'publish',1);
  await t.go(c,'agree');
  await assert.rejects(context(host,id,snapshot),/CONSENT/);
  for(const u of players){
    assert.deepEqual((await read(u,id)).view.private,[]);
    const qa=await context(u,id,t.rev);safe(qa);
    assert.deepEqual(qa.evidence,mine);
  }
  await assert.rejects(act(b,id,t.rev,'publish',1),/CHANGED/);
  for(const i of [0,2,3,4,5])await t.go(players[i%4],'inspect',i);
  // Compute from private observations in independent player requests. No
  // use of the game table, the answer function or a privileged identity.
  const visible=(await Promise.all(players.map(u=>read(u,id)))).flatMap(s=>s.view.private).concat(mine);
  const code=visible.sort((a,b)=>b.stamp-a.stamp).map(x=>x.mark).join('');
  await t.go(d,'code',code);
  for(let i=0;i<4;i++)await t.go(players[i],'ask',i);
  await t.go(d,'vote',11);
  const qa=await context(host,id,t.rev);safe(qa);
  assert.deepEqual(qa.evidence,mine);
  assert.deepEqual(qa.interviews.map(x=>x.id),[0,1,2,3]);
  assert.ok(!JSON.stringify(qa).includes(code));
  assert.equal((await read(host,id)).view.ownVote,undefined);
  assert.equal((await read(d,id)).view.ownVote,11);
  await assert.rejects(history(host,id),/ACCESS/);
  await t.go(host,'withdraw');
  await assert.rejects(context(host,id,t.rev),/CONSENT/);
  await d.call('block',b.pid);
  for(const u of players){
    await assert.rejects(context(u,id,t.rev),/CONSENT/);
    assert.equal((await list(u)).items.length,0);
  }
  const restricted=await query("select * from pg_class where relnamespace='warmth_cases_private'::regnamespace and relkind='r' and not relrowsecurity");
  assert.equal(restricted.length,0);
  console.log('Sealed observations, consent, withdrawal, delayed reads, host limits, interviews and ballots verified in the model projection.');
});
