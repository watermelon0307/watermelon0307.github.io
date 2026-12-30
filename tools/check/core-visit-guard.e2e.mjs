// Local clock and disposable SQLite. Hold the reply across permission and
// visibility changes. No external posts, sign-ins, tools or models.
import {enterAngel} from './core-visit.mjs';
import {withAngel} from './angel-fixture.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const timer='e.scheduler.start(5e3)';
assert.equal(src.split(timer).length,2);
const body=src.replace(timer,'(window.visitLab={ywSoulStep,ywCoreTick})');
const width=Number(process.env.VISIT_WIDTH)||390;
await withAngel(async page=>{
  page.setDefaultTimeout(15000);
  const data=await page.evaluate(async()=>{
    const {db}=YWVecMemApp,id='city_artist';
    const initial=await api('core/events');
    const consent=on=>api('core/events').then(({policy})=>api('core/permissions',{source:'social',on,revision:policy.revision},'PUT'));
    if(!initial.policy.allowed.social)await consent(true);
    angelAdd(id,{likes:['美術','插畫']},'寫生時段');
    await api('characters/'+id+'/state');
    await api('an/tick',{syncOnly:true,sync:true});
    const start=sim.now;
    await api('an/cfg',{world:true,worldActors:true,ai:false,freq:'high',quiet:{on:false}});
    const world=db.get("SELECT e.id,e.ref,e.starts_at FROM an_events e WHERE e.src='city' AND e.created_at>=?",start);
    const t=new Date(world.starts_at);
    sim.now+=36e5;
    visitLab.ywSoulStep(YWVecMemApp,id,sim.now);
    const read=async()=>(await api('core/events?source=social')).items.find(e=>e.actor===id&&e.topic==='world.visit');
    const call=async(path,b)=>{
      const r=await fetch('/api/core/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});
      return {status:r.status,result:await r.json(),cache:r.headers.get('cache-control')};
    };
    const event=await read();
    if(!event)throw Error('missing receipt '+JSON.stringify(db.all('SELECT account,state FROM an_rsvp')));
    const route='events/'+event.id;
    const issue=async()=>call(route+'/source',{revision:(await read()).revision});
    const use=token=>call('sources/visit',{token});
    const take=async()=>{const x=await issue();if(x.status!==200)throw Error('issue '+x.status);return x.result.token;};
    window.probe={read,consent,issue,take,use,call,route};
    const bad=await call(route+'/source',{revision:event.revision,id:'someone'});
    const old=await take();
    await api('core/'+route,{revision:event.revision,command:'defer'});
    const stale=await use(old);
    const x=await take();
    sim.now+=60000;
    const expired=await use(x);
    const y=await take();
    const refused=await call('sources/visit',{token:y,post:'other'});
    const pair=await Promise.all([use(y),use(y)]),ok=pair.find(p=>p.status===200);
    // A replacement with a recycled identifier must not inherit attendance.
    const prior=await take();
    db.run('UPDATE characters SET created_at=? WHERE id=?',sim.now,id);
    const foreign=await read(), denied=await use(prior);
    db.run('UPDATE characters SET created_at=? WHERE id=?',start,id);
    const retry=await use(prior);
    return {minute:t.getMinutes(),gap:world.starts_at-start,
      untrusted:[bad.status,stale.status,expired.status,refused.status,!!foreign,denied.status,retry.status],
      pair:pair.map(p=>p.status).sort(),post:ok?.result.post?.id,cache:ok?.cache,
      event,world,calls:sim.calls};
  });
  assert([0,30].includes(data.minute));
  assert(data.gap>=18e5 && data.gap<36e5);
  assert.deepEqual(data.untrusted,[400,409,409,400,false,404,409]);
  assert.deepEqual(data.pair,[200,409]);
  assert.equal(data.post,data.world.ref);
  assert.equal(data.cache,'no-store');
  assert.equal(data.calls,0);
  console.log('PASS exact city news, one redemption, stale/expired/extra fields/role replacement refused.');
  await page.evaluate(async()=>{
    const {route,read}=probe;
    await api('core/'+route,{command:'deliver',revision:(await read()).revision});
  });
  await page.waitForFunction(id=>!!YWVecMemApp.db.get("SELECT 1 FROM core_activity WHERE event_id=?",id),data.event.id);
  const delivery=await page.evaluate(async()=>{
    const get=()=>api('core/activity?link=1'),x=await get(),y=await get();
    const follow=b=>probe.call('activity/open',b);
    const denied=await follow({token:y.token,id:1});
    const other=await follow({token:'receipt_'+'0'.repeat(40)});
    const [ok,reused]=await Promise.all([follow({token:y.token}),follow({token:y.token})])
      .then(r=>r.sort((a,b)=>a.status-b.status));
    const saved=await get();
    probe.token=saved.token;
    return [Object.keys(x).sort(),Object.keys(x.recent).sort(),x.token===y.token,denied.status,
      other.status,ok.status,ok.cache,ok.result.items[0].id,reused.status,saved.token!==y.token];
  });
  assert.deepEqual(delivery,[['recent','token'],['at','topic'],true,400,409,200,'no-store',data.event.id,409,true]);
  console.log('PASS workspace handoff is redacted, single-use, bounded to the recorded delivery and refreshable.');
  const ready=async name=>page.waitForFunction(name=>document.querySelector('.wos-win.top.ready[data-page="'+name+'"]') &&
    !document.querySelector('.wos-moving,.wos-slash'),name,{timeout:20000});
  const nav=async name=>{
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(name=>WarmthOS.nav(name+'.html'),name);
    await ready(name);
  };
  const frame=name=>page.frameLocator('.wos-win.top.ready[data-page="'+name+'"] iframe').last();
  const hub=frame('Universe'),angel=frame('Angel'),source=hub.locator('article[data-id="'+data.event.id+'"] [data-cmd=open]');
  const post=angel.locator(':is(#ansheet,#anaside) .an-post').first();
  const gone=angel.locator('[data-gone=visit]').first();
  let firstVisit=true;
  const visit=async()=>{
    await nav('Universe');
    await source.waitFor();
    await hub.locator('body').evaluate(()=>{
      const fn=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k==='an:open')top.handoff=JSON.parse(v);
        return fn.call(this,k,v);
      };
    });
    if(firstVisit){
      firstVisit=false;
      // Pause only the first navigation. A second click before delivery
      // must not replace its receipt. Subsequent opens use the real bridge.
      await hub.locator('body').evaluate(()=>{
        const go=WOS.go;
        WOS.go=function(target,...rest){
          WOS.go=go;
          if(target!=='Angel.html')return go.call(this,target,...rest);
          top.__deferredAngel=true;
        };
      });
      await source.click();
      await page.waitForFunction(()=>window.__deferredAngel);
      const old=await page.evaluate(()=>sessionStorage.getItem('an:open'));
      assert.ok(JSON.parse(old).visit);
      await source.click();
      await hub.getByText(/有待開啟的內容/).waitFor();
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('an:open')),old);
      await page.evaluate(()=>{
        const old=JSON.parse(sessionStorage.getItem('an:open'));
        sessionStorage.setItem('an:open',JSON.stringify({...old,t:Date.now()-61000}));
      });
      await enterAngel(page,()=>source.click());
      assert.notEqual(await page.evaluate(()=>top.handoff?.visit),JSON.parse(old).visit);
      console.log('PASS direct link, live receipt protected, expired receipt refreshed.');
    }else await source.click();
    await ready('Angel');
    const r=await page.evaluate(()=>top.handoff);
    assert.deepEqual(Object.keys(r).sort(),['owner','t','visit']);
    assert.match(r.visit,/^visit_[a-z0-9]{36,64}$/);
    assert(!JSON.stringify(r).includes('city_artist')&&!JSON.stringify(r).includes(data.world.ref));
    assert(!page.url().includes(r.visit));
    assert(!await angel.locator('body').evaluate(()=>location.href.includes(top.handoff.visit)));
  };
  await visit();
  await post.waitFor();
  assert.equal(await post.getAttribute('data-post'),data.world.ref);
  await angel.locator('body').evaluate(()=>{
    const call=AN.W.api,render=AN.openPost;
    top.rendered=0;
    AN.openPost=(...args)=>{++top.rendered;return render(...args);};
    AN.W.api=async function(path,options){
      if(path!=='/api/core/sources/visit')return call.call(this,path,options);
      const detail=await call.call(this,path,options);
      await new Promise(resolve=>{top.release=resolve;});
      return detail;
    };
  });
  const held=async()=>{
    await page.evaluate(()=>{top.release=null;});
    await visit();
    await page.waitForFunction(()=>!!top.release);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('an:open')),null);
  };
  const check=async()=>{
    await gone.waitFor();
    await page.evaluate(()=>top.release());
    await angel.locator('body').evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    assert.equal(await post.count(),0);
    assert.equal(await page.evaluate(()=>top.rendered),0);
  };
  await held();
  await nav('Universe');
  await nav('Angel');
  await check();
  console.log('PASS covered while waiting for a city invitation. No stale panel on resume.');
  await held();
  if(width<1180){
    await angel.locator('body').evaluate(()=>AN.panel({title:'另一張卡片',body:'<p data-open>新的選擇</p>'}));
    await page.evaluate(()=>top.release());
    await angel.locator('[data-open]').waitFor();
    await angel.locator('body').evaluate(()=>AN.closeSheet(true));
    await gone.waitFor();
    assert.equal(await page.evaluate(()=>top.rendered),0);
    console.log('PASS a stacked sheet is not displaced. Returning to the interrupted jump has a finite error state.');
    await held();
  }
  const final=await page.evaluate(async()=>{
    const active=await probe.take();
    await api('an/cfg',{worldActors:false});
    const blocked=await probe.use(active);
    const old=await probe.read();
    const stale=await probe.call('activity/open',{token:probe.token});
    await probe.consent(false);
    const db=YWVecMemApp.db;
    return [!!old,blocked.status,stale.status,db.get("SELECT COUNT(*) n FROM an_visits WHERE account='me'").n,
      db.get("SELECT COUNT(*) n FROM an_visits WHERE account='city_artist'").n,sim.calls];
  });
  assert.deepEqual(final,[false,409,404,0,1,0]);
  await check();
  console.log('PASS permission revoked after resolution. Source hidden, attendance preserved, no implied user action.');
},{width,height:844},page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
{mobileTouch:width<=430,timezoneId:process.env.VISIT_ZONE});
