// Disposable profile, simulated clock, loopback-only network, real IndexedDB + SQLite.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
import {fixtureProbe} from './fixture-probe.mjs';
export async function withAngel(run,viewport,prepare,browserOptions) {
  const {browser,page,base,srv}=await localBrowser(viewport,[],browserOptions);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if (/^\[angel2\]/.test(m.text())) errors.push(m.text().slice(0,200));});
  try {
    if(prepare)await prepare(page);
    await page.addInitScript(()=>{
      if (window!==top) return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      sessionStorage.setItem('warmth.intro.session','1');
      for (const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
        'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'u_angel',login:'local',nick:'測試'})})) localStorage.setItem(k,v);
    });
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    try {
      await page.waitForFunction(()=>window.__yuwenLocal && window.YWAngel && window.WarmthOS?.homeReady,null,{timeout:45000});
    } catch(error) {
      // Never log page text, request paths, account IDs or the last exception.
      const progress=await fixtureProbe(()=>page.evaluate(()=>{
        const state=window.WarmthOS?.startupStatus
        return {styles:!window.wosStylesReady,local:!!window.__yuwenLocal,social:!!window.YWAngel,
          shell:!!window.WarmthOS,home:!!window.WarmthOS?.homeReady,
          phase:state?.stage,failed:!!state?.failed,delayed:state?.delayed}
      }))
      console.error('Startup checkpoints',progress)
      throw error
    }
    await prepareAngel(page);
    await run(page,base);
    assert.deepEqual(errors,[]);
  } catch (err) {
    if (errors.length) console.error(errors);
    throw err;
  } finally { await browser.close();srv.close(); }
}

// Shared only by disposable, local profiles.
export async function prepareAngel(page){
    return page.evaluate(()=>{
      window.api=async (path,body,method)=>{
        const r=await fetch('/api/'+path,body ? {method:method||'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
        const result=await r.json();
        if (!r.ok) throw Error(path+' '+r.status+' '+JSON.stringify(result));
        return result;
      };
      const app=window.YWVecMemApp, db=app.db;
      const t=new Date();t.setHours(14,0,0,0);
      window.sim={now:t.getTime(),calls:0,model:{name:'mock',stream(){++sim.calls;throw Error('unexpected request');}}};
      app.now=()=>new Date(sim.now);app.rand=()=>.36;
      app.llm.get=()=>sim.model;
      db.setSetting('angel:sim',false);
      db.setSetting('an:cfg',{freq:'off',ai:false});
      db.setSetting('yw:initMode','all');
      db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
      window.angelAdd=(id,extra={},activity='看書',action='study')=>{
        const data={growth:{enabled:false},persona:'生活角色',likes:['閱讀'],dims:{cur:92},...extra};
        const start=sim.now;
        const life={energy:90,fatigue:0,needs:Object.fromEntries(['好奇','生產','放鬆','社交','創作','學習','反思','娛樂'].map(k=>[k,55])),
          doing:action,steppedAt:start,day:'2026-01-01',footprintsToday:0,copyToday:0,hold:null};
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",id,id,JSON.stringify(data),start,start);
        db.run("INSERT INTO inner_state(character_id,data,updated_at) VALUES(?,?,?)",id,JSON.stringify({life,bornAt:start}),start);
        const d=new Date(start), date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
        const agenda=[{time:'07:15',activity:'起床'},{time:'08:00',activity:'工作',busy:true},{time:'12:00',activity:'午餐'},
          {time:'13:00',activity:activity+' PRIVATE_ACTIVITY',inner:'PRIVATE_THOUGHT',place:'PRIVATE_PLACE'},
          {time:'22:00',activity:'準備休息'}];
        db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",date,id,JSON.stringify(agenda));
      };
    });
}
