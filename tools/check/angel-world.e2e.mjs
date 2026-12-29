// 只使用回環網路、合成角色與可控制的本機時鐘。讀取真正的桌面、儲存與生命排程。
import {withAngel} from './angel-fixture.mjs';
import {enterAngel} from './core-visit.mjs';
import assert from 'node:assert/strict';
const vp=process.env.ANGEL_DESKTOP?{width:1360,height:920}:{width:390,height:844};
const H=36e5;
await withAngel(async(page,base)=>{
  page.setDefaultTimeout(18000);
  const T=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.tx(()=>{
      for (const id of ['a','b','c'])angelAdd(id,{likes:['美術','插畫']},id==='c'?'工作':'寫生時段');
    });
    for(const id of ['a','b','c'])await api('characters/'+id+'/state');
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    await api('an/tick',{syncOnly:true,sync:true});
    const cfg=await api('an/cfg',{ai:false,freq:'normal',quiet:{on:false}});
    if (cfg.world || cfg.worldActors || cfg.participate || cfg.soul)throw Error('應預設關閉');
    return sim.now;
  });
  const enter=async file=>{
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(file=>WarmthOS.nav(file,{}),file);
    return page.frameLocator('iframe[src*="'+file+'"]').last();
  };
  const f=await enter('Angel.html');
  const settings=f.getByRole('button',{name:'ANGEL.NET 設定',exact:true}).first();
  await settings.click();
  const world=f.locator('[data-k="world"]'), actors=f.locator('[data-k="worldActors"]');
  assert.equal(await world.getAttribute('aria-checked'),'false');
  assert.equal(await actors.getAttribute('aria-checked'),'false');
  await actors.click();
  assert.equal(await actors.getAttribute('aria-checked'),'false');
  await world.click();
  await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).world);
  const angel=await (await page.locator('.wos-win.top.ready iframe[src*="Angel.html"]').last().elementHandle()).contentFrame();
  await angel.waitForFunction(()=>AN.S.cfg.world===true);
  const solo=await page.evaluate(async()=>{
    const e=(await api('an/events')).events.find(e=>e.world);
    return [e?.world?.level,e?.phase,e?.actors?.length,e?.id,YWVecMemApp.db.get("SELECT COUNT(*) n FROM an_rsvp").n];
  });
  assert.deepEqual(solo.slice(0,3),['城市事件','upcoming',0]);
  assert.equal(solo[4],0);
  const id=solo[3];
  await actors.click();
  await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).worldActors);
  await f.locator('body').evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  await f.locator('[role="tab"][data-tab="events"]').first().click();
  const card=f.locator('[data-world-id="'+id+'"]').first();
  await card.waitFor({state:'visible'});
  assert.equal(await card.locator('[data-choice]').count(),0);
  const initial=await page.evaluate(()=>YWVecMemApp.db.all("SELECT account,state FROM an_rsvp WHERE gen='sys' ORDER BY account"));
  console.log('decisions',JSON.stringify(initial));
  assert.deepEqual(initial.map(x=>x.state),['yes','yes','no']);
  await page.evaluate(H=>{sim.now+=H;},H);
  try{
    await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT count(*) n FROM an_visits WHERE source='rule'").n===2,null,{timeout:45000});
  }catch(e){
    console.log('visits',await page.evaluate(()=>[YWVecMemApp.db.all('SELECT account FROM an_visits'),YWVecMemApp.db.all("SELECT character_id,updated_at FROM inner_state WHERE character_id IN ('a','b','c')")]));
    throw e;
  }
  await card.locator('[data-choice="b"]').waitFor({state:'visible'});
  assert.doesNotMatch(await card.innerText(),/PRIVATE_/);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) n FROM an_visits WHERE account='me'").n),0);
  console.log('PASS observer mode, 3 plans → 2 visitors, zero implied user attendance');
  const ws=await enter('Workspace.html');
  const item=ws.locator('.ws-ev[data-src="event"]').filter({hasText:'廣場上空白的牆'}).first();
  await item.waitFor({state:'visible'});
  assert.match(await item.innerText(),/世界事件 · 進行中/);
  await item.locator('[data-a="event"]').click();
  await enterAngel(page,true,{kind:'world',id});
  await page.waitForFunction(()=>sessionStorage.getItem('an:open')===null);
  await card.locator('[data-choice="b"]').click();
  await card.getByText(/已報到 · 你選擇/).waitFor({state:'visible'});
  const joined=await page.evaluate(async id=>{
    const retry=await api('an/world/'+id+'/choice',{choice:'b',ver:1});
    const rows=await api('life/calendar?src=event&open=1');
    const actors=(await api('an/events')).events.find(e=>e.id===id).actors;
    const visits=YWVecMemApp.db.all("SELECT account,peer FROM an_visits ORDER BY account");
    return {retry,calendar:rows.items.find(x=>x.ref.event===id)?.event,actors:actors.map(x=>x.id).sort(),visits};
  },id);
  assert.equal(joined.retry.duplicate,true);
  assert.equal(joined.calendar.checkedIn,true);
  assert.deepEqual(joined.actors,['a','b','me']);
  assert.equal(joined.visits.length,3);
  assert.deepEqual(joined.visits.map(v=>v.peer),['b','a',null]);
  console.log('PASS WARMTH OS → same world event, 1 branch choice, 1 pair, exactly 3 visits');
  await settings.click();
  await actors.click();
  await page.waitForFunction(()=>!YWVecMemApp.db.getSetting('an:cfg',{}).worldActors);
  await f.locator('body').evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  const result=await page.evaluate(async({id,T,H})=>{
    const db=YWVecMemApp.db;
    const old=(await api('an/events')).events.find(e=>e.id===id);
    sim.now=T+3*H;
    const step=await api('an/world/advance',{});
    const news=db.get("SELECT text FROM an_posts WHERE author='news' AND event=?",id).text;
    const closed=(await api('an/events')).events.find(e=>e.id===id);
    sim.now=T+4*24*H;
    await api('an/world/advance',{});
    const list=(await api('an/events')).events.filter(e=>e.world);
    await api('an/cfg',{world:false});
    await __yuwenLocal.flush();
    return {old:old.actors.map(a=>a.id),news,step,branch:closed.world.result,phase:closed.phase,
      next:list[0].world.level,parent:list[0].world.parent,n:list.length,calls:sim.calls};
  },{id,T,H});
  assert.deepEqual(result.old,['me']);
  assert.match(result.news,/畫出熟悉的星空/);
  assert.doesNotMatch(result.news,/PRIVATE_/);
  assert.match(result.branch,/下一站/);
  assert.deepEqual([result.phase,result.n,result.parent,result.next,result.calls],['finished',2,id,'季節事件',0]);
  console.log('PASS revocation, outcome in city news, exactly one next chapter after four days, no model');
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.YWVecMemApp?.db && window.WarmthOS?.homeReady);
  const persisted=await page.evaluate(()=>{
    const db=YWVecMemApp.db,c=db.getSetting('an:cfg',{});
    return [db.get("SELECT COUNT(*) n FROM an_world").n,db.get("SELECT COUNT(*) n FROM an_visits").n,db.get("SELECT COUNT(*) n FROM an_world WHERE result='b'").n,c.world,c.worldActors];
  });
  assert.deepEqual(persisted,[2,3,1,false,false]);
  console.log('PASS reopening local IndexedDB retained outcomes and permissions');
},vp);
