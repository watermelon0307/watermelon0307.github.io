// Loopback-only role phone integration. Hold the provider to reproduce races
// without spending tokens or posting anything on a real user's behalf.
import assert from 'node:assert/strict';
import {withMeetings} from './angel-dialogue-fixture.mjs';

await withMeetings(async page=>{
  const phase=await page.evaluate(async()=>{
    const {list,send,preview,enabled,allow,use,count,calls}=meet;
    await enabled(true);
    await allow();
    use();
    const statuses=[],record=async(...args)=>statuses.push((await send(...args)).status);
    const {token}=await list();
    await record('preview',token,0,'reader',{text:'INJECTED'});
    await record('generate',token);
    await record('transcript',token);
    await record('preview',token,0,'artist');
    await record('preview',token,-1);
    const choice=await preview();
    await record('source',choice.token);
    await record('preview',choice.token);
    await record('generate',choice.token,1);
    await record('generate',choice.token);
    const old=await preview();
    await enabled(false);
    await enabled(true);
    await record('generate',old.token);
    const account=await preview();
    sim.model.model='changed';
    await record('generate',account.token);
    const sleepy=async enabled=>api('proactive',{quiet:{enabled,start:'16:30',end:'19:00'}},'PUT');
    await sleepy(true);
    const quiet=await preview();
    await sleepy(false);
    const revoked=await preview();
    await allow(false,'artist');
    await allow(true);
    await record('generate',revoked.token);
    const delayed=await preview();
    sim.now+=300001;
    await record('generate',delayed.token);
    return {statuses,quiet:quiet.reason,calls:calls.length,n:count()};
  });
  assert.deepEqual(phase,{statuses:[400,409,409,409,400,409,409,409,409,409,409,409,409],quiet:'quiet',calls:0,n:0});
  console.log('PASS invalid methods, impersonation, old selection, replay, permission cycle, model switch, quiet hours, expiry.');
  const started=await page.evaluate(async()=>{
    const {preview,send,use,calls}=meet;
    use(()=>new Promise(resolve=>meet.release=resolve));
    const [left,right]=await Promise.all([preview(),preview('artist')]);
    meet.jobs=[send('generate',left.token),send('generate',left.token),send('generate',right.token,0,'artist')];
    return [left.state,right.state];
  });
  assert.deepEqual(started,['ready','ready']);
  await page.waitForFunction(()=>!!meet.release);
  const together=await page.evaluate(async()=>{
    const {preview,release,answer,jobs,calls,count,phone}=meet;
    const locked=await preview();
    const extra=await phone('extras','artist');
    release(answer);
    const results=await Promise.all(jobs);
    return {locked:locked.reason,n:count(),calls:calls.length,extra:extra.chats.length,
      saved:results.some(r=>r.state==='saved'),denied:results.some(r=>r.status===409)};
  });
  assert.deepEqual(together,{locked:'limit',n:1,calls:1,extra:0,saved:true,denied:true});
  const dates=await page.evaluate(async()=>{
    const {preview,phone,count,calls}=meet;
    sim.now+=26*36e5;
    const next=await preview();
    sim.now+=48*36e5;
    return {next:next.state,hidden:(await preview()).reason,left:(await phone('chatlog')).chats.length,
      right:(await phone('chatlog','artist')).chats.length,n:count(),calls:calls.length};
  });
  assert.deepEqual(dates,{next:'saved',hidden:'past',left:0,right:0,n:1,calls:1});
  console.log('PASS concurrent confirmations from either phone, ordinary read, one saved row, three-day display cutoff.');
});

await withMeetings(async page=>{
  const result=await page.evaluate(async()=>{
    const {preview,allow,enabled,phone,use,send,calls,count,answer}=meet;
    // An established connection can discuss a previous shared activity.
    await api('relations',{a:'reader',b:'artist',aSeesB:'一起修復圖冊的插畫家',bSeesA:'修書的朋友'});
    await enabled(true);
    await allow();
    use(async()=>'{bad');
    const gen=async index=>send('generate',(await preview('reader',index)).token,index);
    const failed=await gen(1);
    const blocked=await preview();
    await phone('retry','reader',{block:'pair'});
    const normal=await phone('chatlog');
    const n=calls.length;
    const approvals=await Promise.all([preview('reader',1),preview('reader',1)]);
    use();
    const retry=await Promise.all(approvals.map(r=>send('generate',r.token,1)));
    const {db}=YWVecMemApp;
    return {failed:failed.status,blocked:blocked.reason,normal:normal.chats.length,before:n,
      ready:approvals.map(a=>a.retry),saved:retry.some(r=>r.state==='saved'),n:count(),calls:calls.length,
      actual:(await phone('chatlog')).chats[0].lines.map(l=>l.text),expected:Object.values(JSON.parse(answer)),
      used:db.getSetting('taphone:retry:reader',{}).n,request:calls[1]?.messages};
  });
  const {actual,expected,request,...counts}=result;
  assert.deepEqual(counts,{failed:502,blocked:'limit',normal:0,before:1,ready:[true,true],saved:true,n:1,calls:2,used:1});
  assert.deepEqual(actual,expected);
  assert.match(JSON.stringify(request),/修書的朋友/);
  assert.match(JSON.stringify(request),/一起修復圖冊的插畫家/);
  assert.doesNotMatch(JSON.stringify(request),/PRIVATE_|交換一本詩集|湖邊的散文課/);
  console.log('PASS no substitute text, explicit retry bound to original activity, shared retry budget and directed relationships.');
});

await withMeetings(async page=>{
  await page.evaluate(async()=>{
    const {preview,send,allow,enabled,use}=meet;
    await enabled(true);
    await allow();
    use(()=>new Promise(resolve=>meet.release=resolve));
    meet.pending=send('generate',(await preview()).token);
  });
  await page.waitForFunction(()=>!!meet.release);
  const after=await page.evaluate(async()=>{
    const {set,pending,calls,count,answer,release,phone}=meet;
    await set('artist',false);
    const aborted=calls[0].signal.aborted;
    release(answer);
    const res=await pending;
    await phone('extras');
    return {aborted,status:res.status,calls:calls.length,n:count(),shown:(await phone('chatlog')).chats.length};
  });
  assert.deepEqual(after,{aborted:true,status:409,calls:1,n:0,shown:0});
  console.log('PASS withdrawal aborts the request. A provider returning anyway cannot write a private conversation.');
});

await withMeetings(async page=>{
  await page.evaluate(async()=>{
    await meet.enabled(true);
    await meet.allow();
    meet.use(()=>new Promise(resolve=>meet.release=resolve));
    sessionStorage.setItem('warmth.life.char','reader');
    WarmthOS.nav('LifeFile.html');
  });
  const frame=page.frameLocator('iframe[src*="LifeFile.html"]').last();
  const btn=name=>frame.locator('[data-a="out-'+name+'"]').first();
  await btn('open').click();
  await btn('topic').click();
  await btn('generate').click();
  await page.waitForFunction(()=>!!meet.release);
  await frame.getByRole('button',{name:'停止並返回'}).click();
  await btn('topic').waitFor();
  const recovered=await page.evaluate(async()=>{
    const {calls,release,answer,count,preview,use,send,phone}=meet;
    const aborted=calls[0].signal.aborted;
    release(answer);
    const blocked=await preview();
    await phone('extras');
    const n=count(),attempts=calls.length;
    sim.now+=120001;
    use();
    const retry=await preview();
    const done=await send('generate',retry.token);
    return {aborted,blocked:blocked.reason,n,attempts,retry:retry.retry,state:done.state,total:count(),calls:calls.length};
  });
  assert.deepEqual(recovered,{aborted:true,blocked:'limit',n:0,attempts:1,retry:true,state:'saved',total:1,calls:2});
  console.log('PASS foreground stop aborts provider, no automatic rerun, reserved for two minutes, explicit recovery works.');
});
