// 真實 WARMTH OS 視窗、ANGEL.NET 與本機資料庫，網路只開回環位址。
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
const desktop=!!process.env.ANGEL_DESKTOP;
const vp=desktop?{width:1360,height:920}:{width:390,height:844};
await withAngel(async page=>{
  page.setDefaultTimeout(17000);
  const frame=async file=>{
    const doc=page.locator('.wos-win.top.ready iframe[src*="'+file+'"]').last();
    const f=await (await doc.elementHandle()).contentFrame();
    await f.waitForFunction(()=>window.WOS?.live);
    return f;
  };
  const open=async file=>{
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(file=>WarmthOS.nav(file,{}),file);
    return frame(file);
  };
  const info=await page.evaluate(async()=>{
    const app=YWVecMemApp, db=app.db;
    db.tx(()=>{angelAdd('a');angelAdd('b');});
    await api('an/tick',{sync:true,syncOnly:true});
    const club=await api('an/community',{name:'自然觀察社',topic:'繪畫',members:['a','b']});
    window.changes=[];
    const old=app.bus.publish.bind(app.bus);
    app.bus.publish=e=>{if(e?.scope==='life:calendar')changes.push({...e});return old(e);};
    const ev=await api('an/post',{event:true,community:club.id,vis:'public',startsAt:sim.now+36e5,
      title:'河畔寫生',text:'一起畫風景',durationMin:90});
    window.evt='an/event/'+ev.event;
    return {club:club.id,event:ev.event,post:ev.id,changes};
  });
  assert.deepEqual(info.changes,[{type:'refresh',scope:'life:calendar'}]);
  const totals=await page.evaluate(async()=>{
    const src='life/calendar?src=event&carry=1';
    return [(await api(src)).total,await api(src+'&summary=total')];
  });
  assert.deepEqual(totals,[1,{total:1}]);
  const ws=await open('Workspace.html');
  const row=ws.locator('.ws-ev[data-src="event"]').filter({hasText:'河畔寫生'}).first();
  await row.waitFor();
  assert.match(await row.innerText(),/你說會到/);
  assert.match(await row.innerText(),/16:30/);
  await ws.locator('#ws-s').fill('不應被日程更新覆寫的文字');
  await page.evaluate(()=>api(evt+'/time',{ver:1,startsAt:sim.now+2*36e5}));
  await ws.waitForFunction(()=>/已改期/.test(document.querySelector('.ws-ev[data-src="event"]')?.innerText));
  assert.doesNotMatch(await row.innerText(),/你說會到/);
  assert.match(await row.innerText(),/17:30/);
  assert.equal(await ws.locator('#ws-s').inputValue(),'不應被日程更新覆寫的文字');
  const rejected=await page.evaluate(async()=>{
    const before=changes.length;
    const res=await fetch('/api/'+evt+'/rsvp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ver:1,state:'no'})});
    return [res.status,changes.length-before];
  });
  assert.deepEqual(rejected,[409,0]);
  console.log('PASS workspace updated on successful reschedule, stale write ignored, draft retained');
  await row.locator('[data-a="event"]').click({trial:true});
  const target=await row.locator('[data-a="event"]').boundingBox();
  assert.ok(target && target.width>=44 && target.height>=44,JSON.stringify(target));
  await row.locator('[data-a="event"]').click();
  // 新帳號先到應用中心。取得組合包後，原本的社團和活動仍在同一個分頁裡。
  const market=await frame('Market.html');
  const enter=market.locator('#mk-talkpack .mk-pack-a button').filter({hasText:'ANGEL.NET'});
  await enter.waitFor();
  assert.ok(await enter.isDisabled());
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('an:open')).event),info.event);
  await market.locator('#mk-talkpack [data-bi="get"]').click();
  await market.locator('#mk-talkpack [data-bi="del"]').waitFor();
  await enter.click();
  const club=await frame('Angel.html');
  const card=club.locator('[data-evid="'+info.event+'"]').first();
  await card.waitFor({state:'visible'});
  assert.equal(await club.locator('[data-tab="events"][aria-selected="true"]').count(),1);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('an:open')),null);
  await card.locator('[data-ev="rsvp"][data-v="maybe"]').click();
  await club.waitForFunction(()=>document.querySelector('[data-ev="rsvp"][data-v="maybe"]')?.getAttribute('aria-pressed')==='true');
  const settings=await open('Settings.dc.html');
  await settings.waitForFunction(()=>window.WOS?.instance?.()?.push);
  await settings.evaluate(()=>WOS.instance().push('todo'));
  const entry=settings.locator('.ev[data-id="event:'+info.event+'"]');
  await entry.waitFor({state:'visible'});
  assert.match(await entry.innerText(),/你還不確定/);
  const first=await page.evaluate(async()=>{
    sim.now+=2*36e5;
    const before=await api('life/calendar?src=event&open=1');
    await api(evt+'/checkin',{ver:2});
    const after=await api('life/calendar?src=event&open=1');
    return [before.items[0]?.event,after.items[0]?.event,changes.length];
  });
  assert.equal(first[0].phase,'running');
  assert.equal(first[0].checkedIn,false);
  assert.equal(first[1].checkedIn,true);
  assert.equal(first[2],4);
  await settings.waitForFunction(()=>/已報到/.test(document.querySelector('.ev[data-src="event"]')?.innerText));
  assert.match(await entry.innerText(),/進行中/);
  await entry.locator('[data-life="open-event"]').click({trial:true});
  const touch=await entry.locator('[data-life="open-event"]').boundingBox();
  assert.ok(touch && touch.width>=44 && touch.height>=44,JSON.stringify(touch));
  await entry.locator('[data-life="open-event"]').click();
  const back=await frame('Angel.html');
  await back.waitForFunction(()=>document.querySelector('[data-tab="events"][aria-selected="true"]') && /已報到/.test(document.querySelector('[data-evid]')?.innerText));
  console.log('PASS workspace → club → week → cached club, only the current user checked in');
  const clear=await page.evaluate(async club=>{
    sim.now+=90*60000;
    const closed=await api('life/calendar?src=event&open=1');
    const history=await api('life/calendar?src=event');
    await api('an/community/'+club+'/archive',{on:true});
    return {open:closed.total,phase:history.items[0].event.phase,after:(await api('life/calendar?src=event')).total,
      bus:changes,calls:sim.calls};
  },info.club);
  assert.deepEqual([clear.open,clear.phase,clear.after,clear.calls],[0,'finished',0,0]);
  assert.ok(clear.bus.every(e=>Object.keys(e).sort().join()==='scope,type'));
  const again=await open('Workspace.html');
  await again.waitForFunction(()=>document.querySelector('.ws-day') && !document.querySelector('.ws-ev[data-src="event"]'));
  assert.doesNotMatch(await again.locator('#ws-grid').innerText(),/河畔寫生|PRIVATE_/);
  console.log('PASS ending boundary, archived club removed from cached week, event signal contains no private data, no model');
  const liveGroup=await page.evaluate(async()=>{
    // 此處只要群組資料，直接植入兩個測試角色，避免觸發新群組的模型開場白。
    const db=YWVecMemApp.db;
    db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES('g1','group','美術群','[\"a\",\"b\"]','{}',?,?)",sim.now,sim.now);
    await api('conversations/g1',{settings:{activities:[{id:'g-act',title:'整理畫具',desc:'帶筆',startsAt:sim.now+600000,ver:1}]}},'PUT');
    return (await api('life/calendar?src=event')).items;
  });
  assert.equal(liveGroup.length,1);
  assert.equal(liveGroup[0].event.origin,'group');
  const group=again.locator('.ws-ev').filter({hasText:'整理畫具'}).first();
  await group.waitFor();
  assert.match(await group.innerText(),/群聊.*美術群/);
  assert.doesNotMatch(await group.innerText(),/ANGEL.NET/);
  await page.evaluate(()=>api('conversations/g1',{title:'校刊組'},'PUT'));
  await again.waitForFunction(()=>/校刊組/.test(document.querySelector('.ws-ev[data-src="event"]')?.textContent));
  await page.evaluate(()=>api('conversations/g1',{},'DELETE'));
  await group.waitFor({state:'detached'});
  await again.waitForFunction(()=>document.querySelector('.ws-day') && !document.querySelector('.ws-ev[data-src="event"]'));
  const stats=await page.evaluate(async()=>[changes.length,sim.calls,(await api('life/calendar?src=event')).total]);
  assert.deepEqual(stats,[8,0,0]);
  console.log('PASS group save, rename, delete refreshed the same day, zero model calls');
},vp);
