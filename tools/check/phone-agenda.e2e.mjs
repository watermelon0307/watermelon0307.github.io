// Real calendar read path, local user, one changed consent while a response is in flight.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';
const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const start='e.scheduler.start(5e3)';
assert.equal(src.split(start).length,2);
const body=src.replace(start,'(window.lifeStep=ywSoulStep)');
const wide=process.env.PHONE_DESKTOP==='1';
await withAngel(async page=>{
  page.setDefaultTimeout(12000);
  const before=await page.evaluate(async()=>{
    const app=YWVecMemApp,db=app.db,t=sim.now;
    db.setSetting('social:roster',{off:[],npc:[]});
    for(const id of ['reader','guest']) {
      angelAdd(id,{likes:['閱讀'],privacyLock:{phone:false}});
      await api('characters/'+id+'/state');
    }
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{ai:false,freq:'normal',participate:true});
    const club=await api('an/community',{name:'讀書會',topic:'閱讀',members:['reader','guest']});
    const event=(await api('an/post',{event:true,community:club.id,vis:'public',title:'海邊的小書店',text:'不送出內文',startsAt:t+18e5,durationMin:60})).event;
    window.rows=async()=> (await api('characters/reader/phone/calendar')).items.filter(x=>x.kind==='social');
    const plan=await rows();
    sim.now+=36e5;
    lifeStep(app,'reader',sim.now);
    // sql.js reopens the connection on export, resetting total_changes().
    // Finish the previous write first. Check both counters within one connection.
    await window.__yuwenLocal.flush();
    const changes=db.get('SELECT total_changes() n').n;
    const arrival=await rows();
    const delta=db.get('SELECT total_changes() n').n-changes;
    const common=await api('life/calendar?char=reader');
    return {plan,arrival,delta,event,common:common.items.filter(x=>x.src==='event'),calls:sim.calls};
  });
  assert.equal(before.plan.length,1);
  assert.equal(before.plan[0].state,'accepted');
  assert.equal(before.plan[0].time,'14:30');
  assert.equal(before.arrival.length,1);
  assert.equal(before.arrival[0].state,'attended');
  assert.equal(before.arrival[0].ref,null);
  assert.doesNotMatch(JSON.stringify(before.arrival),/reader|guest|不送出內文|PRIVATE/);
  assert.ok(!JSON.stringify(before.arrival).includes(before.event));
  assert.equal(before.common.length,0);
  assert.equal(before.delta,0);
  assert.equal(before.calls,0);
  await page.evaluate(()=>{sessionStorage.setItem('warmth.taphone.char','reader');WarmthOS.nav('TaPhone.html?c=reader');});
  const frame=page.frameLocator('iframe[src*="TaPhone.html"]').last();
  const button=frame.locator('[data-a="app"][data-id="calendar"]').first();
  await button.waitFor();
  await button.evaluate(()=>{
    const api=window.WOS.api;
    window.WOS.api=async (path,...args)=>{
      const r=await api(path,...args);
      if(path.includes('/phone/calendar') && r.items?.some(x=>x.kind==='social') && !window.held){
        window.held=true;
        await new Promise(resolve=>{window.releaseCal=resolve;});
      }
      return r;
    };
  });
  await button.click();
  const f=page.frames().find(f=>f.url().includes('/TaPhone.html'));
  await f.waitForFunction(()=>!!window.releaseCal);
  await page.evaluate(()=>api('an/cfg',{participate:false}));
  await f.waitForFunction(()=>document.querySelector('.tp-cweek') && !/讀取中/.test(document.querySelector('#tpbody').innerText));
  await f.evaluate(async()=>{window.releaseCal();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  assert.doesNotMatch(await frame.locator('#tpbody').innerText(),/海邊的小書店|已出席/);
  assert.deepEqual(await page.evaluate(()=>rows()),[]);
  await page.evaluate(async()=>{
    await api('an/cfg',{participate:true});
    const t=sim.now,club=YWVecMemApp.db.get("SELECT community FROM an_events WHERE src='user'").community;
    await api('an/post',{event:true,community:club,vis:'public',title:'午後書展',text:'新邀請',startsAt:t+18e5,durationMin:60});
  });
  await frame.getByText('午後書展',{exact:true}).waitFor();
  const visible=await frame.locator('#tpbody').innerText();
  assert.match(visible,/已答應/);
  assert.doesNotMatch(visible,/海邊的小書店|不送出內文|新邀請/);
  await page.evaluate(()=>api('an/cfg',{participate:false}));
  await frame.getByText('午後書展',{exact:true}).waitFor({state:'detached'});
  const after=await page.evaluate(async()=>{
    await api('characters/reader',{data:{privacyLock:{phone:true}}},'PUT');
    return {locked:await api('characters/reader/phone/calendar'),calls:sim.calls};
  });
  assert.equal(after.locked.locked,true);
  assert.equal(after.locked.items,undefined);
  assert.equal(after.calls,0);
  console.log('PASS opt-in role calendar, read-only attendance, live consent, delayed response and locked phone');
},wide?{width:1320,height:890}:{width:390,height:844},page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})));
