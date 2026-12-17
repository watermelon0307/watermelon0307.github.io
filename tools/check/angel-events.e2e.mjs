// No model credentials. Real ANGEL.NET controls, application routes, local SQLite,
// background scheduler, event bus, life files, two visitors, one last-minute conflict.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
const H=3600000, M=60000;
await withAngel(async (page,base)=>{
  page.on('console',m=>{ if(m.text().includes('[soul]')) console.log(m.text().slice(0,104)); });
  const info=await page.evaluate(async H=>{
    sim.now+=24*H;
    const db=YWVecMemApp.db;
    db.tx(()=>{
      for(const id of ['a','b','c','d'])angelAdd(id,{likes:['讀書','閱讀']},id==='d'?'工作':'閱讀時段');
    });
    for(const id of ['a','b','c','d'])await api('characters/'+id+'/state');
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    await api('an/tick',{syncOnly:true,sync:true});
    const initial=await api('an/cfg',{freq:'normal',ai:false});
    const c=await api('an/community',{name:'週末讀書會',topic:'閱讀',members:['a','b','c','d']});
    const d=new Date(sim.now+H/2),p=n=>String(n).padStart(2,'0');
    return {id:c.id,initial:initial.participate,start:sim.now,when:d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())};
  },H);
  assert.equal(info.initial,false);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  await frame.getByRole('button',{name:'ANGEL.NET 設定',exact:true}).first().click();
  const toggle=frame.locator('[data-k="participate"]');
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  await toggle.click();
  await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).participate);
  const open=async()=>{
    await frame.locator('body').evaluate((_,id)=>{AN.closeSheet(true,true);AN.closeAside();AN.openComm(id);},info.id);
    await frame.locator('.an-ptabs button[data-tab="events"]').click();
  };
  await open();
  await frame.locator('[data-ev="new"]').click();
  await frame.locator('#an-ev-n').fill('週末書展');
  await frame.locator('#an-ev-at').fill(info.when);
  await frame.locator('#an-ev-length').selectOption('90');
  await frame.locator('#an-ev-d').fill('交換書評');
  await frame.locator('#ansheet [data-save]').click();
  const card=frame.locator('[data-evid]').first();
  await card.waitFor({state:'visible',timeout:12000});
  const id=await card.getAttribute('data-evid');
  const get=()=>page.evaluate(id=>api('an/event/'+id),id);
  const before=await get();
  const answers=before.rsvps.filter(r=>r.gen==='sys').map(r=>[r.who.id,r.state]).sort();
  console.log('decisions',JSON.stringify(answers));
  assert.deepEqual(answers,[['a','yes'],['b','yes'],['c','yes'],['d','no']]);
  assert.equal(before.startsAt,info.start+30*M);
  assert.equal(before.durationMin,90);
  assert.equal(before.phase,'upcoming');
  assert.equal(before.attendance.people.length,0);
  assert.equal(await frame.locator('[data-ev="checkin"]').count(),0);
  assert.match(await card.innerText(),/90 分鐘 · 尚未開始/);
  await page.evaluate(H=>{
    const db=YWVecMemApp.db;
    const schedule=JSON.parse(db.get("SELECT data FROM daily WHERE kind='schedule' AND ref='c'").data);
    schedule.splice(-1,0,{time:'14:30',activity:'臨時工作',busy:true});
    db.run("UPDATE daily SET data=? WHERE kind='schedule' AND ref='c'",JSON.stringify(schedule));
    sim.now+=H;
  },H);
  try {
    await page.waitForFunction(t=>YWVecMemApp.db.get("SELECT count(*) n FROM inner_state WHERE character_id IN ('a','b','c','d') AND updated_at=?",t).n===4,info.start+H,{timeout:45000});
  } catch(e) {
    console.log('state',await page.evaluate(()=>YWVecMemApp.db.all('SELECT character_id,updated_at FROM inner_state ORDER BY character_id LIMIT 6')));
    throw e;
  }
  const current=await get();
  assert.equal(current.phase,'running');
  assert.equal(current.counts.yes,4);
  assert.deepEqual(current.attendance.people.map(x=>x.id).sort(),['a','b']);
  assert.equal(current.attendance.pairs,1);
  assert.equal(current.attendance.mine,false);
  const checkin=frame.locator('[data-ev="checkin"]');
  await checkin.waitFor({state:'visible',timeout:6000});
  await frame.getByText('實際報到 2 人 · 角色共同參與 1 組',{exact:true}).waitFor({timeout:5000});
  await checkin.click();
  await frame.getByText('你已報到',{exact:true}).last().waitFor({timeout:5000});
  await checkin.waitFor({state:'hidden'});
  const seen=await get();
  assert.equal(seen.attendance.mine,true);
  assert.equal(seen.attendance.people.length,3);
  assert.ok((await page.evaluate(id=>api('an/event/'+id+'/checkin',{ver:1}),id)).duplicate);
  const outcome=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    const histories={};
    for (const id of ['a','b','c','d']) histories[id]=(await api('characters/'+id+'/life?view=soul')).soul.history;
    await __yuwenLocal.flush();
    return {histories,calls:sim.calls,visits:db.all('SELECT * FROM an_visits'),logs:db.all("SELECT * FROM an_log WHERE act LIKE 'event_%'"),
      ties:db.all("SELECT * FROM an_ties WHERE a IN ('a','b') AND b IN ('a','b')"),cfg:db.getSetting('an:cfg',{}),
      posts:db.all("SELECT * FROM an_posts WHERE author IN ('a','b','c','d')")};
  });
  assert.equal(outcome.calls,0);
  assert.ok(!outcome.cfg.soul && !outcome.cfg.library);
  assert.deepEqual(outcome.posts,[]);
  assert.equal(outcome.ties.length,2);
  assert.equal(outcome.visits.length,3);
  assert.doesNotMatch(JSON.stringify([before,current,outcome]),/PRIVATE_/);
  for(const id of ['a','b','c','d']){
    const trace=outcome.histories[id].filter(x=>x.reason==='event');
    assert.equal(trace.length,id==='a'||id==='b' ? 1:0);
    if(trace.length)assert.equal(trace[0].action,'study');
  }
  await page.evaluate(H=>{sim.now+=H;},H);
  await open();
  assert.match(await card.innerText(),/已結束/);
  assert.equal((await get()).attendance.people.length,3);
  assert.equal(await frame.locator('[data-ev="checkin"]').count(),0);
  await page.evaluate(()=>__yuwenLocal.flush());
  // Re-enter the same disposable local profile. No Supabase token or real intro login.
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000});
  const persisted=await page.evaluate(()=>YWVecMemApp.db.all('SELECT account,peer FROM an_visits ORDER BY account'));
  assert.deepEqual(persisted,[{account:'a',peer:'b'},{account:'b',peer:'a'},{account:'me',peer:null}]);
  console.log('PASS real scheduler, 4 decisions, 2 rule visits, 1 pair, 1 user check-in, no model; re-entry retained exactly 3 visits');
},process.env.ANGEL_DESKTOP ? {width:1360,height:840} : {width:390,height:844});
