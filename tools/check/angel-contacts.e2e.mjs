// 同一場活動走過生活排程、主頁、手機與設定，涵蓋窄版的抽屜堆疊和桌面的側欄。
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
const desktop=!!process.env.PHONE_DESKTOP;
const screen=desktop?{width:1440,height:960}:{width:390,height:844};
await withAngel(async(page)=>{
  page.setDefaultTimeout(15000);
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    for(const id of ['a','b']){
      angelAdd(id,{privacyLock:{phone:false},likes:['美術','插畫']},'寫生時段');
      await api('characters/'+id+'/state');
    }
    db.run("UPDATE characters SET name='澄川' WHERE id='b'");
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    await api('an/tick',{sync:true,syncOnly:true});
    await api('an/cfg',{world:true,worldActors:true,ai:false,freq:'normal',quiet:{on:false}});
    sim.now+=36e5;
    WarmthOS.nav('Angel.html',{});
  });
  await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM an_visits WHERE peer IS NOT NULL").n===2,null,{timeout:45000});
  const f=page.frames().find(frame=>frame.url().includes('/Angel.html'));
  await f.waitForFunction(()=>window.AN?.openProfile);
  const read=()=>page.evaluate(async()=>{
    const a=await api('an/account/a'),friends=await api('characters/a/phone/contacts');
    return {log:a.log.filter(e=>e.act==='event_meet').length,ties:a.ties.map(r=>r.who.id),friends:friends.contacts};
  });
  assert.deepEqual(await read(),{log:1,ties:['b'],friends:[{name:'澄川',source:'meeting'}]});
  const waitState=(active)=>f.waitForFunction(yes=>{
    const pg=document.querySelector('.an-prof'), log=pg?.querySelector('[data-tab="log"].an-ppanel');
    return !!log && !!pg.querySelector('.an-tie [data-id="b"]')===yes && log.textContent.includes('澄川')===yes;
  },active);
  await f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();AN.openProfile('a');});
  await waitState(true);
  await f.locator('.an-prof .an-ptabs [data-tab="ties"]').click();
  await page.evaluate(()=>api('an/block',{target:'b',kind:'mute'}));
  await waitState(false);
  await page.evaluate(()=>api('an/block',{target:'b',kind:'none'}));
  await waitState(true);
  if (!desktop) await f.evaluate(()=>AN.panel({title:'測試上層',key:'test',body:'等待權限變動'}).isConnected);
  await page.evaluate(()=>api('an/cfg',{worldActors:false}));
  if (!desktop) {
    const stale=await f.evaluate(()=>{
      AN.closeSheet(true);
      return !!document.querySelector('.an-prof .an-tie [data-id="b"]');
    });
    assert.equal(stale,false,'下層內容須先收起');
  }
  await waitState(false);
  assert.equal(await f.locator('.an-prof .an-ptabs [aria-selected="true"]').getAttribute('data-tab'),'ties');
  const empty={log:0,ties:[],friends:[]};
  assert.deepEqual(await read(),empty);
  await page.evaluate(()=>api('an/cfg',{worldActors:true}));
  assert.deepEqual(await read(),empty,'不得追溯舊授權');
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) n FROM an_visits WHERE peer IS NOT NULL").n),2);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('PASS',screen.width,'real visits, authoritative profile, muted participant, visible/stacked profile, phone, revoke and reopen without replay');
},screen);
