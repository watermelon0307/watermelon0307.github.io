// No provider, notification permission or production profile. Use the real scheduler
// and local API in Chromium, with a movable application clock and disposable SQLite.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const desk=process.env.SOUL_DESKTOP==='1';
const {browser,page,base,srv}=await localBrowser(desk?{width:1280,height:840}:{width:390,height:844});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if (/^\[(soul|inner)\]/.test(m.text())) errors.push(m.text().slice(0,100));});
const H=36e5;
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'u_soul',login:'local',nick:'測試'})})) localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.YWLivingSoul && window.WarmthOS?.homeReady,null,{timeout:45000});
  const T=await page.evaluate(async H=>{
    const app=window.YWVecMemApp, db=app.db, tomorrow=app.now();
    tomorrow.setDate(tomorrow.getDate()+1);
    tomorrow.setHours(16,0,0,0);
    const t=tomorrow.getTime(), start=t-72*H;
    window.soulTest={now:start,calls:0};
    app.now=()=>new Date(soulTest.now);app.rand=()=>.36;
    app.llm.get=()=>({name:'mock',async complete(){++soulTest.calls;throw Error('unexpected model call');},
      async chat(){++soulTest.calls;throw Error('unexpected model call');}});
    db.setSetting('angel:sim',false);
    db.setSetting('an:cfg',{freq:'off',ai:false});
    db.setSetting('yw:initMode','all');
    const life={energy:90,fatigue:0,needs:Object.fromEntries(['好奇','生產','放鬆','社交','創作','學習','反思','娛樂'].map(k=>[k,55])),
      doing:'rest',steppedAt:start,day:'2026-01-01',footprintsToday:0,copyToday:0,hold:null};
    const add=(id,extra)=>{
      const data={growth:{enabled:false},persona:'生活角色',likes:['閱讀'],dims:{cur:92},...extra};
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",id,id,JSON.stringify(data),start,start);
      db.run("INSERT INTO inner_state(character_id,data,updated_at) VALUES(?,?,?)",id,JSON.stringify({life,bornAt:start}),start);
    };
    db.tx(()=>{
      add('book',{});add('hide',{emotion:{showMood:false}});add('off',{proactiveOff:true});
      add('locked',{growth:{enabled:true,startRelation:'stranger'}});
      add('noemo',{emotion:{off:true}});add('pause',{rel:{pause:{at:start,autoResume:false}}});add('sandbox',{sandbox:true});
      add('ban',{blocked:{at:start}});add('deny',{rel:{restrict:{proactive:false}}});
      const date=tomorrow.getFullYear()+'-'+String(tomorrow.getMonth()+1).padStart(2,'0')+'-'+String(tomorrow.getDate()).padStart(2,'0');
      const agenda=[{time:'07:15',activity:'起床'},{time:'08:00',activity:'工作',busy:true},{time:'12:00',activity:'午餐'},
        {time:'13:00',activity:'閱讀時段'},{time:'15:00',activity:'看書',inner:'NEVER_SHARE_THOUGHT',place:'NEVER_SHARE_PLACE'},
        {time:'22:00',activity:'準備休息'}];
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",date,'book',JSON.stringify(agenda));
    });
    const r=await fetch('/api/characters/book/state');
    if (!r.ok) throw Error('state '+r.status);
    // Simulate multiple days with no chat opened. Only the most recent day may run.
    // Suppress unrelated pre-existing jobs that would be due on a jump to tomorrow.
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    soulTest.now=t;
    return t;
  },H);
  async function waitAt(at) {
    await page.waitForFunction(t=>{
      const row=YWVecMemApp.db.get("SELECT data FROM inner_state WHERE character_id='book'");
      return JSON.parse(row.data).life.steppedAt===t;
    },at,{timeout:35000}).catch(async e=>{
      console.log('queue',await page.evaluate(()=>[WarmthTasks.snapshot(),document.hidden,YWVecMemApp.db.all('SELECT character_id,updated_at FROM inner_state')]),errors);
      throw e;
    });
  }
  await waitAt(T);
  await page.waitForFunction(t=>YWVecMemApp.db.all("SELECT updated_at FROM inner_state WHERE character_id IN ('hide','locked')").every(x=>x.updated_at===t),T,{timeout:20000});
  const initial=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    const fetchSoul=async id=>(await (await fetch('/api/characters/'+id+'/life?view=soul')).json()).soul;
    const rows=()=>JSON.stringify(db.all('SELECT character_id,data,updated_at FROM inner_state ORDER BY character_id'));
    const emotions=()=>JSON.stringify(db.all('SELECT character_id,data FROM char_state ORDER BY character_id'));
    const before=rows(),beforeMood=emotions(), count=()=>db.get('SELECT count(*) n FROM footprints').n;
    const old=count();
    const soul=await fetchSoul('book');
    const full=await (await fetch('/api/characters/book/life')).json();
    const hidden=await fetchSoul('hide'),locked=await fetchSoul('locked');
    const stopped={};
    for (const k of ['off','noemo','pause','sandbox','ban','deny']) stopped[k]=(await fetchSoul(k)).status;
    const same=before===rows() && beforeMood===emotions() && count()===old;
    return {soul,hidden,locked,stopped,same,read:{inner:before===rows(),mood:beforeMood===emotions(),count:count()===old},match:JSON.stringify(soul)===JSON.stringify(full.soul),calls:soulTest.calls,
      counts:db.all("SELECT character_id,updated_at FROM inner_state WHERE character_id NOT IN ('book','hide','locked')"),
      duplicates:db.all('SELECT id FROM footprints GROUP BY id HAVING count(*)>1').length,
      noChat:db.get("SELECT count(*) n FROM conversations WHERE type='direct' AND members='[\"book\"]'").n===0};
  });
  assert.equal(initial.soul.status,'running');
  assert.equal(initial.soul.asOf,T);
  assert.equal(initial.soul.history.length,48);
  assert.equal(initial.soul.history[0].at,T-24*H);
  assert.equal(initial.soul.activity.action,'study');
  assert.equal(initial.soul.history.at(-1).reason,'schedule');
  assert.deepEqual(Object.keys(initial.soul.metrics).sort(),['energy','focus','mood','satisfaction','social','stress']);
  assert.equal(initial.soul.curve.length,48);
  assert.doesNotMatch(JSON.stringify(initial),/NEVER_SHARE/);
  assert.equal(initial.soul.history.some(s=>s.action==='sleep'),true);
  assert.equal(initial.soul.history.some(s=>s.action==='work'),true);
  assert.deepEqual([initial.read,initial.same,initial.match,initial.noChat],[{inner:true,mood:true,count:true},true,true,true]);
  assert.equal(initial.duplicates,0);
  assert.equal(initial.calls,0);
  assert.deepEqual(Object.keys(initial.hidden.metrics),['energy']);
  assert.equal(initial.hidden.state,null);assert.deepEqual(initial.hidden.curve,[]);
  assert.equal(initial.locked.status,'locked');
  assert.equal(initial.locked.activity,null);assert.deepEqual(initial.locked.history,[]);
  assert.equal(initial.counts.length,6);
  assert.ok(initial.counts.every(x=>x.updated_at===T-72*H));
  assert.ok(Object.values(initial.stopped).every(s=>s==='off'));
  console.log('✓ 無聊天視窗補算 72 小時，保留最後 48 步，6 項數值，角色、情緒與日程權限分開，讀取沒有寫入。');
  await page.evaluate(()=>{sessionStorage.setItem('warmth.life.char','book');WarmthOS.nav('LifeFile.html');});
  const box=page.frameLocator('iframe[src*="LifeFile.html"]').last().locator('#lf-soul');
  await box.locator('summary').first().waitFor({state:'visible',timeout:16000});
  assert.match(await box.innerText(),/看書學東西/);
  const profile=page.frameLocator('iframe[src*="LifeFile.html"]').last();
  const record=await page.evaluate(async ()=>(await (await fetch('/api/characters/book/life')).json()).engine);
  assert.deepEqual([record.started,record.chatted],[true,false]);
  assert.equal(await profile.locator('.lf-cv-s').innerText(),'TA 已有生活紀錄。你們還沒在私聊說過話。');
  assert.ok(await profile.locator('.lf-cv-date').isVisible());
  const openFromEdge=async (target,bottom)=>{
    const size=await target.evaluate(x=>[x.offsetWidth,x.offsetHeight]);
    assert.ok(size.every(x=>x>=44),'活動與歷程都能從 44px 觸控範圍開啟 '+size);
    await target.click({position:{x:Math.floor(size[0]/2),y:bottom?size[1]-3:2}});
    assert.equal(await target.evaluate(x=>x.parentElement.open),true);
  };
  await openFromEdge(box.locator('summary').first(),false);
  assert.equal(await box.locator('.lf-meters li').count(),6);
  assert.equal(await box.locator('.lf-spark .ln').count(),1);
  await openFromEdge(box.locator('summary').last(),true);
  assert.equal(await box.locator('ol li').count(),48);
  assert.doesNotMatch(await box.innerText(),/NEVER_SHARE/);
  assert.match(await box.innerText(),/規則模擬/);
  await box.locator('[data-a="soul-relation"]').click();
  assert.equal(await page.frameLocator('iframe[src*="LifeFile.html"]').last().locator('#lf-tabs [data-tab="growth"]').getAttribute('aria-selected'),'true');
  const pause=on=>page.evaluate(async paused=>{
    const r=await fetch('/api/autonomy/pause',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({paused})});
    if(!r.ok)throw Error('pause '+r.status);
    return (await r.json()).paused;
  },on);
  assert.equal(await pause(true),true);
  await box.getByText('自主生活已暫停。').waitFor();
  assert.equal(await box.locator('.lf-meters').count(),0);
  const read=()=>page.evaluate(()=>JSON.parse(YWVecMemApp.db.get("SELECT data FROM inner_state WHERE character_id='book'").data).life);
  const before=await read();
  await page.evaluate(H=>{soulTest.now+=4*H;},H);
  await page.waitForTimeout(5400);
  assert.deepEqual(await read(),before);
  assert.equal(await pause(false),false);
  const thaw=await read();
  assert.equal(thaw.steppedAt,T+4*H);
  const pending=await page.evaluate(async()=>(await (await fetch('/api/characters/book/life?view=soul')).json()).soul);
  assert.equal(pending.status,'pending');
  assert.equal(pending.activity,null);
  await page.evaluate(H=>{soulTest.now+=H;},H);
  await waitAt(T+5*H);
  const advanced=await read();
  assert.deepEqual(advanced.trail.filter(s=>s.at>=T).map(x=>x.at),[T+4*H,T+4.5*H]);
  assert.equal((new Set(advanced.trail.map(x=>x.at))).size,advanced.trail.length);
  await box.locator('summary').first().waitFor({state:'visible',timeout:16000});
  if (!(await box.locator('details').first().evaluate(x=>x.open))) await box.locator('summary').first().click();
  if (desk) {
    await box.locator('[data-a="soul-phone"]').click();
    await page.frameLocator('iframe[src*="TaPhone.html"]').last().locator('.tp-grid,.tp-lock').first().waitFor();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.taphone.char')),'book');
  } else {
    await box.locator('[data-a="soul-schedule"]').click();
    await page.frameLocator('iframe[src*="Schedule.html"]').last().locator('#sd-chars [data-id="book"][aria-selected="true"]').waitFor();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.schedule.char')),null);
  }
  const outcome=await page.evaluate(()=>({calls:soulTest.calls,versions:YWVecMemApp.db.all("SELECT COUNT(*) n FROM daily WHERE kind='schedule' AND ref='book'")}));
  assert.equal(outcome.calls,0);assert.equal(outcome.versions[0].n,1);
  assert.deepEqual(errors,[]);
  console.log('✓ 生命檔案讀到日程、狀態與曲線，暫停 4 小時不動，恢復後只新增 2 步，不補發、不呼叫模型。');
} finally {
  await browser.close();
  srv.close();
}
