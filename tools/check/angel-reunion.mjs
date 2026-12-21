// Loopback only. Use actual RSVP decisions and wait for the life engine
// to record two visits. Neither an RSVP nor a club membership is a visit.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const H=3600000,width=Number(process.env.SLOT_WIDTH||390),dir=process.env.SLOT_SHOTS;
export async function verifyReunion(page,base,reboot){
  const x=await page.evaluate(async H=>{
    const db=YWVecMemApp.db, actors=['小禾','晴子','霧白','阿初'];
    const when=new Date(sim.now+7*24*H);
    const week=when.getFullYear()+'-'+String(when.getMonth()+1).padStart(2,'0')+'-'+String(when.getDate()).padStart(2,'0');
    db.tx(()=>{
      for(const id of actors){
        angelAdd(id,{likes:['閱讀']},id==='阿初'?'工作':'閱讀時段');
        db.run("INSERT INTO daily(date,kind,ref,data) SELECT ?,'schedule',ref,data FROM daily WHERE kind='schedule' AND ref=?",week,id);
      }
    });
    for(const id of actors)await api('characters/'+encodeURIComponent(id)+'/state');
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{freq:'normal',participate:true,ai:false,quiet:{on:true,from:'22:00',to:'08:00'}});
    const {id}=await api('an/community',{name:'週末讀書會',topic:'閱讀',members:actors});
    const post=await api('an/post',{event:true,community:id,title:'交換一本書',text:'上次的地點',startsAt:sim.now+H/2,durationMin:90,vis:'public'});
    const e=await api('an/event/'+post.event);
    const row=db.get("SELECT data FROM daily WHERE kind='schedule' AND ref='霧白' AND date<>?",week);
    const busy=JSON.parse(row.data);
    busy.splice(-1,0,{time:'14:30',activity:'臨時工作',busy:true});
    db.run("UPDATE daily SET data=? WHERE kind='schedule' AND ref='霧白' AND date<>?",JSON.stringify(busy),week);
    sim.now+=H;
    return {id,week,old:e.id,now:sim.now,yes:e.counts.yes};
  },H);
  assert.equal(x.yes,4);
  await page.waitForFunction(t=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM inner_state WHERE character_id IN ('小禾','晴子','霧白','阿初') AND updated_at=?",t).n===4,x.now,{timeout:45000});
  const prior=()=>page.evaluate(id=>api('an/event/'+id),x.old);
  assert.deepEqual((await prior()).attendance.people.map(r=>r.id).sort(),['小禾','晴子']);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=page.frameLocator('iframe[src*="Angel.html"]').last();
  const open=async()=>{
    await f.getByRole('button',{name:'ANGEL.NET 設定',exact:true}).first().waitFor();
    await f.locator('body').evaluate((_,id)=>{AN.closeSheet(true,true);AN.closeAside();AN.openComm(id);},x.id);
    await f.locator('.an-ptabs button[data-tab="events"]').click();
    await f.locator('[data-evid]').first().waitFor();
  };
  const shot=async label=>{
    for(const el of await f.locator('.an-sh-b:visible').all())
      assert(await el.evaluate(b=>b.scrollWidth<=b.clientWidth+1),'horizontal overflow');
    if(!dir)return;
    await mkdir(dir,{recursive:true});
    await page.screenshot({path:join(dir,'again-'+width+'-'+label+'.png'),animations:'disabled',scale:'css'});
  };
  await open();
  const again=f.locator('[data-ev="again"]');
  assert.equal(await again.count(),0);
  await page.evaluate(H=>sim.now+=H,H);
  await open();
  if(dir){
    await again.evaluate(el=>el.scrollIntoView({block:'nearest'}));
    await shot('attendance');
  }
  await again.click();
  const name=f.locator('#an-ev-n'),at=f.locator('#an-ev-at'),note=f.locator('#an-ev-d');
  const length=f.locator('#an-ev-length'),day=f.locator('[data-slot-day]');
  const save=f.locator('#ansheet [data-save]'),slots=f.locator('.an-slot');
  const compare=async()=>{
    await f.locator('[data-find-slots]').click();
    await slots.first().waitFor({timeout:5000}).catch(async e=>{
      console.error('availability',await f.locator('[data-slot-info]').textContent());throw e;
    });
  };
  await f.locator('[data-slot-normal]').click();
  assert(!await at.evaluate(el=>el.readOnly));
  assert(await at.isVisible());
  assert(await f.locator('[data-returning]').isHidden());
  assert.equal(await save.innerText(),'發起活動');
  await open();
  await again.click();
  await shot('start');
  if(!reboot && process.env.REUNION_OFFLINE==='1'){
    await page.context().setOffline(true);
    await page.waitForFunction(()=>!navigator.onLine);
  }
  assert.equal(await name.inputValue(),'交換一本書');
  assert.equal(await note.inputValue(),'','do not copy descriptions');
  assert.equal(await length.inputValue(),'90');
  assert.equal(await day.inputValue(),x.week);
  assert.equal(await day.locator('option').count(),8);
  assert(await at.evaluate(el=>el.readOnly));
  assert(await at.isHidden());
  assert(await save.isDisabled());
  await name.fill('交換一本書 · 第二回');
  await compare();
  assert.equal(await slots.count(),3);
  assert.match(await slots.first().innerText(),/上次到場的 2 位角色有空/);
  await slots.first().click();
  assert((await at.inputValue()).startsWith(x.week+'T'));
  assert.match(await f.locator('[data-slot-summary]').textContent(),/下一場.*\d\d:\d\d.*\d\d:\d\d/);
  await shot('times');
  await day.selectOption({index:2});
  assert.equal(await slots.count(),0);
  assert(await save.isDisabled());
  assert.equal(await at.inputValue(),'');
  await day.selectOption(x.week);
  await compare();
  await slots.first().click();
  const revoke=on=>page.evaluate(on=>{
    YWVecMemApp.db.run("UPDATE characters SET data=json_set(data,'$.autoOff.share',json(?)) WHERE id='晴子'",String(on));
  },on);
  await revoke(true);
  await save.click();
  await f.locator('[data-err]:visible').waitFor({timeout:5000});
  assert.equal(await name.inputValue(),'交換一本書 · 第二回');
  assert(await save.isDisabled());
  assert(!(await prior()).following);
  await shot('expired');
  await revoke(false);
  await compare();
  await slots.first().click();
  if(dir){await save.scrollIntoViewIfNeeded();await shot('review');}
  await save.click();
  const link=f.locator('[data-series]');
  await link.filter({hasText:'上一場'}).waitFor({timeout:6500});
  assert.equal(await link.count(),2);
  assert.equal(await again.count(),0);
  await f.locator('#antoast.on').waitFor({state:'hidden',timeout:6500});
  await link.first().evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('linked');
  if(!reboot && process.env.REUNION_OFFLINE==='1'){
    assert(await page.evaluate(()=>!navigator.onLine));
    await page.context().setOffline(false);
    console.log('✓ preview, change, failed send, re-select, posted locally without network');
  }
  const newer=(await prior()).following;
  assert.equal(newer.title,'交換一本書 · 第二回');
  const report=await page.evaluate(async x=>{
    const db=YWVecMemApp.db;
    const r=await api('an/event/'+x.id),cal=await api('life/calendar?from='+x.week+'&to='+x.week+'&src=event');
    const post=db.get('SELECT text,basis FROM an_posts WHERE id=?',x.post);
    await __yuwenLocal.flush();
    return {visits:r.attendance.people.length,waiting:r.counts.waiting,ref:r.previous?.id,
      calendar:JSON.stringify(cal).includes(x.title),note:post.text,basis:post.basis,calls:sim.calls};
  },{...newer,week:x.week});
  assert.deepEqual(report,{visits:0,waiting:4,ref:x.old,calendar:true,note:'交換一本書 · 第二回',basis:'{}',calls:0});
  await link.filter({hasText:'上一場'}).click();
  await f.locator('.an-sh-h h2:visible').filter({hasText:'貼文'}).last().waitFor({timeout:5000});
  await f.getByText('上次的地點',{exact:true}).last().waitFor({timeout:5000});
  if(reboot)await reboot();
  else await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000});
  const rows=await page.evaluate(id=>YWVecMemApp.db.all('SELECT id,prior_event FROM an_events WHERE community=? ORDER BY created_at',id),x.id);
  assert.deepEqual(rows,[{id:x.old,prior_event:null},{id:newer.id,prior_event:x.old}]);
  console.log('✓',width,'real life visits, 7 day picker, stale consent, both public links, independent RSVPs, calendar and persistence');
}
