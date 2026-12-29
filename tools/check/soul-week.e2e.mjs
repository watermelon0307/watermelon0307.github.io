// A single standalone local profile, two different local calendars. Freeze the
// periodic timer and call its real per-role step, including SQLite transactions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';
const start='e.scheduler.start(5e3)';
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
assert.equal(source.split(start).length,2);
const body=source.replace(start,'(window.weekStep={ywSoulStep,ywPauseSet,Fm,fc,EmA})');
await withAngel(async (page,base)=>{
  const data=await page.evaluate(async ()=>{
    const e=YWVecMemApp,db=e.db,{ywSoulStep:step,ywPauseSet:pause,fc,EmA}=weekStep;
    const half=18e5;
    sim.now=Date.UTC(2026,11,16,15,30);
    const raw=id=>JSON.parse(db.get('SELECT data FROM inner_state WHERE character_id=?',id).data).life;
    const read=async id=>(await api('characters/'+id+'/life?view=soul')).soul;
    const add=(id,zone,extra,v)=>{
      angelAdd(id,{timezone:zone,...extra});
      const m=EmA(sim.now,{},e.data.tuning.emotion);
      m.valence=v;
      fc(e,id,m);
    };
    add('east','Asia/Taipei',{},.89);
    add('west','America/Los_Angeles',{},.27);
    add('hide','Asia/Taipei',{emotion:{showMood:false}},.8);
    add('blocked','Asia/Taipei',{proactiveOff:true},.8);
    const initial=raw('blocked');
    for(let i=0;i<3;i++) {
      if(i>0) {
        for (const [id,v] of [['east',.82],['west',.45],['hide',.7]]) {
          const m=EmA(sim.now,{},e.data.tuning.emotion);
          m.valence=v;
          fc(e,id,m);
        }
      }
      sim.now+=half;
      for(const id of ['east','west','hide','blocked']) step(e,id,sim.now);
    }
    const before=JSON.stringify(raw('east'));
    const replay=step(e,'east',sim.now);
    const east=await read('east'),west=await read('west'),hide=await read('hide');
    const unchanged=before===JSON.stringify(raw('east'));
    const off=JSON.stringify(initial)===JSON.stringify(raw('blocked'));
    const hiddenStored=raw('hide').week;
    pause(e,true);sim.now+=half*8;
    const skipped=step(e,'east',sim.now),paused=await read('east');
    pause(e,false);
    const since=sim.now;
    sim.now+=half;
    step(e,'east',sim.now);
    const resumed=await read('east');
    await __yuwenLocal.flush();
    return {east,west,hide,unchanged,off,replay,hiddenStored,skipped,paused,resumed,since,
      stored:raw('east').week,calls:sim.calls,now:sim.now};
  });
  assert.equal(data.calls,0);
  assert.deepEqual(data.east.days.map(d=>[d.day,d.mood,d.samples]),[['2026-12-16',89,1],['2026-12-17',82,2]]);
  assert.deepEqual(data.west.days.map(d=>[d.day,d.mood,d.samples]),[['2026-12-16',39,3]]);
  assert.equal(data.east.state.trend.days,2);
  assert.equal(data.west.state.trend,undefined);
  assert.equal(data.replay,false);
  assert.equal(data.unchanged && data.off,true);
  assert.equal(data.hide.days.length,2);
  assert.equal(data.hide.state,null);
  assert.ok(data.hide.days.every(d=>!('mood' in d) && !('samples' in d)));
  assert.ok(data.hiddenStored.every(d=>!('v' in d) && !('n' in d)));
  assert.equal(data.skipped,false);
  assert.equal(data.paused.status,'paused');
  assert.equal(data.paused.days,undefined);
  assert.ok(data.resumed.curve.every(p=>p.at>=data.since));
  assert.equal(data.resumed.days.flatMap(d=>d.activities).reduce((n,a)=>n+a.minutes,0),120);
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE/);
  // On WebKit the boot reconciliation may run before the first
  // evaluate after navigation. Keep the same simulation date throughout
  // re-entry so this assertion covers storage rather than catch-up.
  await page.clock.setFixedTime(new Date(data.now));
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.weekStep && window.WarmthOS?.homeReady,null,{timeout:45000});
  assert.deepEqual(await page.evaluate(now=>{
    const e=YWVecMemApp;
    e.now=()=>new Date(now);
    const row=e.db.get('SELECT data FROM inner_state WHERE character_id=?','east');
    sessionStorage.setItem('warmth.life.char','east');
    WarmthOS.nav('LifeFile.html');
    return JSON.parse(row.data).life.week;
  },data.now),data.stored);
  const profile=page.frameLocator('iframe[src*="LifeFile.html"]').last().locator('#lf-soul');
  const week=profile.locator('[data-part=week]');
  await profile.locator('summary').first().click({timeout:20000});
  await week.locator('summary').click({timeout:5000});
  assert.match(await week.innerText(),/近期心境.*2 日平均/);
  assert.match(await week.innerText(),/2026-12-16/);
  assert.doesNotMatch(await week.innerText(),/PRIVATE/);
  assert.equal(await week.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  const before=await week.elementHandle();
  // A redundant notification still checks its authorized view but must
  // leave the open disclosure and its DOM untouched.
  await before.evaluate(()=>{
    const read=WOS.api;
    window.soulRead=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{WOS.api=read;reject(Error('missing soul read'));},5000);
      WOS.api=async function(path,...options){
        const data=await read.call(this,path,...options);
        if (path.includes('/east/life?view=soul')) {
          WOS.api=read;
          clearTimeout(timer);
          setTimeout(resolve,0);
        }
        return data;
      };
    });
  });
  await page.evaluate(()=>YWVecMemApp.bus.publish({type:'refresh',scope:'soul:east'}));
  assert.ok(await before.evaluate(async el=>{await window.soulRead;return el.isConnected && el.open;}));
  // Advance a real half hour in the scheduler. The new readings must
  // replace the previous snapshot while the same disclosure stays open.
  assert.ok(await page.evaluate(now=>{
    const e=YWVecMemApp;
    e.now=()=>new Date(now);
    return weekStep.ywSoulStep(e,'east',now);
  },data.now+18e5));
  await before.evaluate(el=>new Promise((resolve,reject)=>{
    if (!el.isConnected) return resolve();
    const obs=new MutationObserver(()=>{
      if (!el.isConnected) { obs.disconnect(); clearTimeout(timeout); resolve(); }
    });
    const timeout=setTimeout(()=>{obs.disconnect();reject(Error('profile was not refreshed'));},5000);
    obs.observe(el.parentElement.parentElement,{childList:true,subtree:true});
  }));
  assert.equal(await week.evaluate(el=>el.open),true);
  console.log('PASS per-role calendar dates, pause gap, no mood leaks, idempotent writes and real SQLite re-entry');
},process.env.SOUL_DESKTOP ? {width:1360,height:840} : {width:390,height:844},
  page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})));
