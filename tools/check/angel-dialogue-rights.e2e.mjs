import assert from 'node:assert/strict';
import {withMeetings} from './angel-dialogue-fixture.mjs';

await withMeetings(async page=>{
  const check=await page.evaluate(async()=>{
    const {send,preview,enabled,list,phone,use,count,calls}=meet;
    await enabled(true);
    use();
    const book=async()=> (await phone('links','artist')).links[0];
    const ask=async ()=>send('permission',(await list()).token);
    const denied=[];
    const deny=async (...args)=>denied.push((await send(...args)).status);
    const off=await ask();
    await deny('generate',off.token);
    await deny('toggle',off.token);
    const initial=await book();
    const fresh=await ask();
    const older=await ask();
    const other=await ask();
    await deny('toggle',other.token,0,'artist');
    await deny('toggle',older.token,1);
    await deny('toggle',fresh.token,0,'reader',{on:true});
    await deny('toggle',(await list()).token);
    const left=await ask(),right=await send('permission',(await list('artist')).token,0,'artist');
    const results=await Promise.all([send('toggle',left.token),send('toggle',right.token,0,'artist')]);
    const after=await book();
    const gen=await preview();
    await deny('toggle',gen.token);
    await deny('generate',gen.token);
    const confirmation=await ask();
    await deny('generate',confirmation.token);
    const saved=await send('generate',(await preview()).token);
    const thread=await phone('chatlog');
    return {state:off.state,denied,before:initial.enabled,after:after.enabled,result:results.map(r=>r.status).sort(),
      saved:saved.state,n:count(),calls:calls.length,threads:thread.chats.length,changed:confirmation.enabled};
  });
  assert.deepEqual(check,{state:'permission',denied:[409,409,409,409,400,409,409,409,409],before:false,after:true,
    result:[200,409],saved:'saved',n:1,calls:1,threads:1,changed:true});
  console.log('PASS neither list nor model approval can grant contact, contact cannot generate, concurrent toggles only apply once.');

  await page.evaluate(()=>{sessionStorage.setItem('warmth.life.char','artist');WarmthOS.nav('LifeFile.html');});
  const f=page.frameLocator('iframe[src*="LifeFile.html"]').last();
  const btn=name=>f.locator('[data-a="out-'+name+'"]').first();
  await btn('open').click();
  await btn('topic').click();
  await btn('read').click();
  await f.locator('.lf-out-lines').waitFor();
  await btn('back').click();
  await btn('topic').click();
  await btn('permission').click();
  await f.getByRole('button',{name:'確認停止來往'}).click();
  await f.getByText(/已停止來往，舊對話已隱藏/).waitFor();
  assert.equal(await page.evaluate(async()=> (await meet.phone('links')).links[0].enabled),false);
  await btn('topic').click();
  await btn('permission').click();
  await f.getByRole('button',{name:'確認允許來往'}).click();
  await btn('topic').click();
  await f.getByText(/今天的名額/).waitFor();
  assert.equal(await btn('read').count(),0);
  assert.equal(await btn('generate').count(),0);
  const status=await page.evaluate(async()=>{
    const {phone,calls,count,send,list}=meet;
    return {seen:(await phone('chatlog')).chats.length,reverse:(await phone('chatlog','artist')).chats.length,
      old:(await send('transcript',(await list()).token)).status,n:count(),calls:calls.length};
  });
  assert.deepEqual(status,{seen:0,reverse:0,old:409,n:1,calls:1});
  console.log('PASS actual stop in second drawer, old data stays private, reallow cannot reopen history or spend another slot.');
});

await withMeetings(async page=>{
  await page.evaluate(()=>{sessionStorage.setItem('warmth.life.char','reader');WarmthOS.nav('LifeFile.html');});
  const f=page.frameLocator('iframe[src*="LifeFile.html"]').last();
  for(const name of ['open','topic','policy'])await f.locator('[data-a="out-'+name+'"]').first().click();
  const config=page.frameLocator('iframe[src*="Proactive.html"]').last();
  await config.getByText('角色之間會私下聊天',{exact:true}).first().waitFor();
  assert.equal(await f.locator('.lf-out').count(),0);
  assert.deepEqual(await page.evaluate(async()=>({on:(await api('proactive')).aiChats,n:meet.count(),calls:sim.calls})),{on:false,n:0,calls:0});
  console.log('PASS policy opens the real setting without changing the master switch or calling a model.');
});
