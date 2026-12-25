import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';
const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const timer='e.scheduler.start(5e3)';
assert.equal(src.split(timer).length,2);
const body=src.replace(timer,'(window.lab={ywSoulStep,ywCoreTick,ywCoreHandle})');
const wide=process.env.CORE_DESKTOP==='1';
await withAngel(async (page,base)=>{
  page.setDefaultTimeout(16000);
  const warnings=[];
  page.on('console',m=>{if(/^\[core\]/.test(m.text()))warnings.push(m.text());});
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#account'));
  const settings=page.frameLocator('iframe[src*="Settings.dc.html"]').last();
  await settings.locator('[data-wos=corehub]').click();
  const frame=page.frameLocator('iframe[src*="Universe.html"]').last();
  const change=(k,enabled=true)=>frame.locator('#permissions [data-cmd="'+k+'"][aria-checked="'+String(!enabled)+'"]').click();
  for(const source of ['life','agenda','social']) {
    await change(source);
    await frame.locator('#permissions [data-cmd="'+source+'"][aria-checked=true]').waitFor();
  }
  const result=await page.evaluate(async()=>{
    const app=YWVecMemApp,db=app.db,T=sim.now;
    db.setSetting('social:roster',{off:[],npc:[]});
    for(const id of ['reader','painter']) {
      angelAdd(id,{likes:['閱讀']});
      await api('characters/'+id+'/state');
    }
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{ai:false,freq:'normal',participate:true});
    const c=await api('an/community',{name:'讀書會',topic:'閱讀',members:['reader','painter']});
    const id=(await api('an/post',{event:true,community:c.id,vis:'public',title:'PRIVATE_TITLE',text:'一起看書',startsAt:T+18e5,durationMin:60})).event;
    sim.now+=36e5;
    lab.ywSoulStep(app,'reader',sim.now);lab.ywSoulStep(app,'painter',sim.now);
    const replay=lab.ywSoulStep(app,'reader',sim.now);
    const feed=await api('core/events');
    const external=await fetch('/api/core/events',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({topic:'mcp.execute'})});
    return {id,calls:sim.calls,feed,replay,external:external.status,visits:db.all('SELECT account FROM an_visits')};
  });
  assert.equal(result.visits.length,2);
  assert.equal(result.replay,false);
  assert.equal(result.calls,0);
  assert.ok(result.external>=400);
  assert.doesNotMatch(JSON.stringify(result.feed),/PRIVATE_|一起看書/);
  assert.equal(result.feed.items.filter(x=>x.topic==='life.day').length,2);
  assert.equal(result.feed.items.filter(x=>x.topic==='club.visit').length,2);
  assert.ok(result.feed.items.some(x=>x.topic==='agenda.change'));
  const entries=frame.locator('article');
  const cardFor=topic=>frame.locator('article[data-id="'+result.feed.items.find(x=>x.topic===topic).id+'"]');
  const life=cardFor('life.day'),visit=cardFor('club.visit');
  await life.locator('[data-cmd=defer]').click();
  const read=()=>page.evaluate(()=>api('core/events'));
  const role=result.feed.items.find(x=>x.topic==='life.day');
  const stale=await page.evaluate(async id=>(await fetch('/api/core/events/'+id,{method:'POST',headers:{'content-type':'application/json'},body:'{"command":"cancel","revision":1}'})).status,role.id);
  assert.equal(stale,409);
  await visit.locator('[data-cmd=cancel]').click();
  await visit.getByText(/已取消/).waitFor();
  await page.evaluate(()=>{sim.now+=35000;lab.ywCoreTick(YWVecMemApp);});
  await cardFor('agenda.change').locator('[data-cmd=replay]').waitFor();
  assert.equal((await read()).items.find(x=>x.id===role.id).status,'pending');
  await life.locator('[data-cmd=deliver]').click();
  await life.locator('[data-cmd=replay]').click();
  await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM core_audit WHERE op='replay'").n===1);
  await life.locator('[data-cmd=replay]').waitFor();
  await life.locator('[data-cmd=history]').click();
  await life.locator('ol li').last().waitFor();
  assert.deepEqual((await page.evaluate(id=>api('core/events/'+id),role.id)).log.map(x=>x.op),
    ['scheduled','defer','deliver','delivered','replay','delivered']);
  assert.equal(await frame.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  assert.equal(await entries.count(),result.feed.items.length);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get('SELECT COUNT(*) n FROM core_activity').n),result.feed.items.length-1);
  await frame.locator('#sources').selectOption('social');
  await frame.locator('article:has-text("已參加社團活動")').first().waitFor();
  await page.evaluate(async()=>{await api('an/cfg',{participate:false});});
  await entries.first().waitFor({state:'detached'});
  page.once('dialog',d=>d.accept());
  await change('social',false);
  await frame.locator('#permissions [data-cmd=social][aria-checked=false]').waitFor();
  const latest=await page.evaluate(()=>api('core/activity'));
  assert.deepEqual(Object.keys(latest.recent).sort(),['at','topic']);
  assert.ok(['agenda.change','life.day'].includes(latest.recent.topic));
  await page.evaluate(()=>WarmthOS.nav('Workspace.html'));
  const ws=page.frameLocator('iframe[src*="Workspace.html"]').last();
  const receipt=ws.locator('#ws-receipt');
  await receipt.waitFor();
  assert.doesNotMatch(await receipt.innerText(),/reader|painter|PRIVATE_|一起看書|讀書會/);
  await receipt.click();
  // Reopening a window already in the stack calls popTo, then history.go.
  // An article in the covered frame can be visible before either has finished.
  // Starting a full navigation in the middle cancels one of the two requests.
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Universe"]') &&
    !document.querySelector('.wos-moving,.wos-slash') && history.state?.wos===WarmthOS.depth);
  await page.frameLocator('.wos-win.top.ready iframe[src*="Universe.html"]').locator('article').first().waitFor();
  const db=await page.evaluate(async()=>{
    await __yuwenLocal.flush();
    const db=YWVecMemApp.db;
    return [sim.calls,db.get("SELECT COUNT(*) n FROM core_events WHERE topic='club.visit'").n,db.get("SELECT COUNT(*) n FROM an_visits").n];
  });
  assert.deepEqual(db,[0,0,2]);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000});
  const saved=await page.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM core_events WHERE topic='life.day'").n);
  assert.equal(saved,2);
  assert.deepEqual(warnings,[]);
  console.log('PASS Core settings, actual role + social + agenda data, delay, cancellation, replay, profile reload, permission revocation');
},wide?{width:1366,height:910}:{width:390,height:844},page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})));
