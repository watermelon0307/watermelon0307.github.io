// Local web build, real roles and SQLite. Never uses a model or network.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {withAngel} from './angel-fixture.mjs';

const width=Number(process.env.SLOT_WIDTH||390),dir=process.env.SLOT_SHOTS;
const M=60000,H=60*M;
await withAngel(async (page,base)=>{
  const {club,now}=await page.evaluate(async H=>{
    sim.now+=24*H;
    const {db}=YWVecMemApp;
    db.tx(()=>{
      for(const id of ['小禾','霧白','晴子','阿初'])angelAdd(id,{likes:['閱讀']},'閱讀');
      const row=db.get("SELECT data FROM daily WHERE ref='小禾' AND kind='schedule'");
      const agenda=JSON.parse(row.data);
      agenda.splice(-1,0,{time:'14:49',activity:'私人工作',busy:true},{time:'14:50',activity:'自由休息'});
      db.run("UPDATE daily SET data=? WHERE ref='小禾' AND kind='schedule'",JSON.stringify(agenda));
      db.run("UPDATE characters SET data=json_set(data,'$.autoOff.share',json('true')) WHERE id='阿初'");
    });
    for(const id of ['小禾','霧白','晴子','阿初'])await api('characters/'+encodeURIComponent(id)+'/state');
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{ai:false,freq:'normal',participate:true,quiet:{on:true,from:'22:00',to:'08:00'}});
    const {id}=await api('an/community',{name:'週末讀書會',topic:'閱讀',members:['小禾','霧白','晴子','阿初']});
    window.slots=(arg={})=>api('an/community/'+encodeURIComponent(id)+'/slots',{durationMin:90,...arg});
    window.events=()=>db.all("SELECT id,starts_at,ver FROM an_events WHERE community=?",id);
    return {club:id,now:sim.now};
  },H);
  assert.ok(club);
  const scan=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const snapshot=()=>JSON.stringify(db.all('SELECT * FROM daily'))+JSON.stringify(events())+JSON.stringify(db.all('SELECT * FROM an_visits'));
    const before=snapshot(),start=performance.now(),r=await slots();
    return {r,ms:performance.now()-start,unchanged:snapshot()===before,model:sim.calls};
  });
  assert.equal(scan.model,0);
  assert.equal(scan.unchanged,true);
  assert.equal(scan.r.slots[0]?.available,3,JSON.stringify(scan));
  assert.equal(scan.r.slots[0].estimated,false);
  assert.equal(scan.r.slots[0].startsAt,now+H,'one busy minute at 14:49 rules out 14:30');
  assert.doesNotMatch(JSON.stringify(scan),/PRIVATE|私人|小禾|晴子|霧白|阿初|schedule|busy|room|account|character/i);
  console.log('✓ local comparison',Math.round(scan.ms),'ms, no model, missing minute detected, role with sharing disabled excluded');
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=page.frameLocator('iframe[src*="Angel.html"]').last();
  const find=f.locator('[data-find-slots]'),list=f.locator('.an-slot'),at=f.locator('#an-ev-at');
  const save=f.locator('#ansheet [data-save]'),name=f.locator('#an-ev-n'),length=f.locator('#an-ev-length');
  const shot=async label=>{
    assert(await f.locator('#ansheet .an-sh-b').evaluate(b=>b.scrollWidth<=b.clientWidth+1),'sheet overflow');
    if(!dir)return;
    await f.locator('#antoast.on').waitFor({state:'hidden',timeout:6500});
    await mkdir(dir,{recursive:true});
    await page.screenshot({path:join(dir,'club-'+width+'-'+label+'.png'),animations:'disabled',scale:'css'});
  };
  const open=async()=>{
    await f.getByRole('button',{name:'ANGEL.NET 設定',exact:true}).first().waitFor();
    await f.locator('body').evaluate((_,id)=>{AN.closeSheet(true,true);AN.closeAside();AN.openComm(id);},club);
    await f.locator('.an-ptabs button[data-tab="events"]').click();
    await f.locator('[data-ev="new"]').click();
    await name.fill('交換一本書');
    await length.selectOption('90');
  };
  const lookup=async()=>{
    await find.click();
    await f.locator('.an-slot').first().waitFor({timeout:5000}).catch(async e=>{
      console.error('availability:',await f.locator('[data-slot-info]').textContent());throw e;
    });
  };
  await open();
  await page.evaluate(()=>api('an/cfg',{participate:false}));
  await find.click();
  await f.locator('[data-slot-info]').filter({hasText:'允許角色參與社團活動'}).waitFor();
  assert.equal(await list.count(),0);
  await page.evaluate(()=>api('an/cfg',{participate:true}));
  const manual=await page.evaluate(t=>{
    const d=new Date(t),z=v=>String(v).padStart(2,'0');
    return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())+'T18:00';
  },now);
  await at.fill(manual);
  await lookup();
  await list.first().click();
  await page.evaluate(()=>sim.now+=301000);
  await save.click();
  const accept=f.locator('[data-slot-accept]');
  await accept.waitFor();
  assert.equal(await at.inputValue(),manual);
  assert(await save.isDisabled(),'never submit an old manually entered time after a stale selection');
  assert.equal((await page.evaluate(()=>events())).length,0);
  await accept.click();
  assert(await save.isEnabled());
  await at.fill('');
  await lookup();
  assert.equal(await list.count(),3);
  assert.match(await list.first().innerText(),/15:00.*16:30/);
  assert.match(await list.first().innerText(),/3 位角色有空/);
  assert.equal(await at.inputValue(),'');
  assert(await save.isDisabled());
  await list.first().click();
  assert((await at.inputValue()).endsWith('T15:00'));
  assert.match(await f.locator('[data-slot-summary]').innerText(),/15:00.*16:30/);
  await shot('choose');
  await list.first().click();
  assert.equal(await at.inputValue(),'');
  assert.equal(await f.locator('[data-slot-summary]').textContent(),'');
  await list.nth(1).click();
  await length.selectOption('120');
  assert.equal(await list.count(),0);
  assert.equal(await at.inputValue(),'');
  await length.selectOption('90');
  await lookup();
  await list.first().click();
  // Race: a user schedule changed while the form stayed open.
  await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    const roster=JSON.parse(db.get("SELECT data FROM daily WHERE ref='小禾' AND kind='schedule'").data);
    roster.splice(-1,0,{time:'15:40',activity:'工作',busy:true},{time:'16:00',activity:'閱讀'});
    db.run("UPDATE daily SET data=? WHERE ref='小禾' AND kind='schedule'",JSON.stringify(roster));
  });
  await save.click();
  await f.locator('[data-err]').filter({hasText:'共同空檔已變更'}).waitFor();
  assert.equal(await name.inputValue(),'交換一本書');
  assert.equal(await at.inputValue(),'');
  assert.equal((await page.evaluate(()=>events())).length,0);
  await shot('changed');
  await lookup();
  await list.first().click();
  assert((await at.inputValue()).endsWith('T16:00'));
  await save.click();
  const card=f.locator('[data-evid]').first();
  await card.waitFor();
  const id=await card.getAttribute('data-evid');
  const posted=await page.evaluate(id=>api('an/event/'+id),id);
  assert.equal(posted.durationMin,90);
  assert.equal(posted.startsAt,now+2*H);
  assert.equal(posted.attendance.people.length,0);
  assert.doesNotMatch(JSON.stringify(posted),/PRIVATE|PRIVATE_PLACE|slot_|共同空檔|estimated/);
  await card.locator('[data-ev="time"]').click();
  await lookup();
  assert(!((await list.first().innerText()).includes('16:00 – 17:30')));
  await list.first().click();
  await shot('reschedule');
  const newTime=await at.evaluate(input=>new Date(input.value).getTime());
  await save.click();
  await page.waitForFunction(()=>events()[0]?.ver===2);
  const data=await page.evaluate(async id=>{
    const r=await api('an/event/'+id), calendar=await api('life/calendar');
    await __yuwenLocal.flush();
    return {when:r.startsAt,length:r.durationMin,events:events().length,calls:sim.calls,
      calendar:JSON.stringify(calendar).includes('交換一本書')};
  },id);
  assert.deepEqual(data,{when:newTime,length:90,events:1,calls:0,calendar:true});
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000});
  assert.deepEqual(await page.evaluate(club=>YWVecMemApp.db.all('SELECT id,starts_at,ver FROM an_events WHERE community=?',club),club),
    [{id,starts_at:newTime,ver:2}]);
  console.log('✓',width,'px, disabled, expiry, manual draft, undo, changed duration, stale time, event and calendar persisted after reload');
},{width,height:844},undefined,{mobileTouch:width<=440});
