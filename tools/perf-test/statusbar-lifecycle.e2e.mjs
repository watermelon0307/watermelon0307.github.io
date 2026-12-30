import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
async function boot(viewport,user) {
  const env=await localBrowser(viewport,[],{mobileTouch:true});
  const {page}=env;
  env.errors=[];
  page.on('pageerror',e=>env.errors.push(e.message));
  await page.addInitScript(u=>{
    if (window!==top) {
      // Observe the real Home, including a missed size callback. Do not
      // read any geometry from the probe before the page requests it.
      const probe=window.firstPill={observed:0,measured:0,delivered:0,disconnected:0,first:null};
      const rect=Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect=function(){
        if(this.id==='ync'){
          if(!probe.measured++)probe.first=probe.delivered;
        }
        return rect.call(this);
      };
      window.ResizeObserver=class extends ResizeObserver {
        constructor(fn) {
          super((entries,observer)=>{
            if(entries.some(e=>e.target.id==='ync')){
              if(top.sessionStorage.getItem('pressure-no-size'))return;
              probe.delivered++;
            }
            fn(entries,observer);
          });
        }
        observe(element,...args) {
          if(element.id==='ync'){probe.observed++;this.pill=true;}
          return super.observe(element,...args);
        }
        disconnect() {
          if(this.pill){probe.disconnected++;this.pill=false;}
          return super.disconnect();
        }
      };
      return;
    }
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:localStorage.getItem('yowen_nc_test_user')||u,login:'tester',nick:'測試'})
    })) localStorage.setItem(key,value);
  },user);
  await page.goto(env.base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await ready(page);
  return env;
}
async function ready(page) {
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible && window.WarmthNotify && window.WarmthIsland,null,{timeout:60000});
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    await __yuwenLocal.flush();
  });
}
const home=page=>page.frames().find(f=>f.url().includes('/Home.dc.html'));
async function pillReady(page) {
  const f=home(page);
  await f.waitForFunction(()=>{const p=document.getElementById('ync');return p && !p.hidden && p.getBoundingClientRect().width>40;},null,{timeout:15000});
  return f;
}
async function seed(page) {
  return page.evaluate(async()=>{
    const {db,now,bus}=YWVecMemApp,at=now().getTime();
    const ch=(id,name)=>db.run("INSERT OR IGNORE INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",id,name,JSON.stringify({proactiveOff:true}),at,at);
    ch('nc_yan','沈硯'); ch('nc_sun','日光');
    const conv=(id,c)=>db.run("INSERT OR IGNORE INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,'direct','',?,'{}',?,?)",id,JSON.stringify([c]),at,at);
    conv('nc_cv_yan','nc_yan'); conv('nc_cv_sun','nc_sun');
    await __yuwenLocal.flush();
    return at;
  });
}
// 跟後端 Et() 一樣：寫進 messages、發 message 事件
async function say(page,id,conv,sender,content) {
  await page.evaluate(([id,conv,sender,content])=>{
    const {db,now,bus}=YWVecMemApp,t=now().getTime();
    db.run("INSERT INTO messages(id,conversation_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,0,?,'text',?,'{}',?)",id,conv,sender,content,t);
    db.run("UPDATE conversations SET last_message_at=? WHERE id=?",t,conv);
    bus.publish({type:'message',message:{id,conversationId:conv,turnId:null,variant:0,sender,kind:'text',content,meta:{},createdAt:t}});
  },[id,conv,sender,content]);
}

const {browser,page,srv,errors}=await boot({width:390,height:844},'u_home_pressure');
try{
  const frame=await pillReady(page);
  const inspect=f=>f.evaluate(()=>{
    const el=document.getElementById('ync'),p=window.firstPill;
    return [p.observed,p.first,p.disconnected,getComputedStyle(el).visibility];
  });
  assert.deepEqual(await inspect(frame),[1,1,1,'visible']);
  const stats=await frame.evaluate(()=>{
    let probes=0, reads=0;
    const body=document.body, append=body.appendChild;
    const rect=Element.prototype.getBoundingClientRect;
    body.appendChild=function(node) {
      if(node.style?.height?.includes('safe-area-inset-top'))probes++;
      return append.call(this,node);
    };
    Element.prototype.getBoundingClientRect=function() {
      if(this.style?.height?.includes('safe-area-inset-top'))reads++;
      return rect.call(this);
    };
    const t=performance.now();
    try{
      for(let i=0;i<120;i++){
        const opts={pointerId:2,isPrimary:true,clientX:80,clientY:530,pointerType:'touch',bubbles:true};
        body.dispatchEvent(new PointerEvent('pointerdown',opts));
        body.dispatchEvent(new PointerEvent('pointerup',opts));
      }
    }finally{delete body.appendChild;Element.prototype.getBoundingClientRect=rect;}
    return {probes,reads,elapsed:Math.round((performance.now()-t)*100)/100};
  });
  console.log('120 home presses',stats);
  assert.equal(stats.probes,0);
  assert.equal(stats.reads,0);
  await seed(page);
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await page.locator('.wos-win.top.ready[data-page=Notes] iframe').waitFor();
  await frame.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'));
  const hidden=await frame.evaluate(async()=>{
    const badge=document.getElementById('ync');
    let n=0;
    const obs=new MutationObserver(m=>n+=m.length);
    obs.observe(badge,{attributes:true,childList:true,subtree:true});
    for(let i=0;i<4;i++) {
      window.dispatchEvent(new Event('resize'));
      await new Promise(r=>window.top.requestAnimationFrame(r));
    }
    obs.disconnect();
    return {hidden:badge.hidden,writes:n};
  });
  assert.deepEqual(hidden,{hidden:true,writes:0});
  await say(page,'nc_pressure','nc_cv_yan','nc_yan','書店見');
  await page.waitForFunction(()=>WarmthNotify.count()===1);
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.current==='Home');
  const back=await pillReady(page);
  await back.waitForFunction(()=>document.querySelector('#ync .ync-n b').textContent==='1');
  // Simulate a restored frame. It must keep receiving the outer page's real events.
  await back.evaluate(()=>{
    for (const name of ['pagehide','pageshow'])
      window.dispatchEvent(new PageTransitionEvent(name,{persisted:true}));
  });
  await say(page,'nc_pressure2','nc_cv_sun','nc_sun','早安');
  await page.waitForFunction(()=>WarmthNotify.count()===2);
  await back.waitForFunction(()=>document.querySelector('#ync .ync-n b').textContent==='2');
  assert.equal(await back.locator('.ync').count(),1);
  assert.deepEqual(await inspect(back),[1,1,1,'visible']);
  await page.evaluate(()=>sessionStorage.setItem('pressure-no-size','1'));
  await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  await ready(page);
  const fallback=await pillReady(page);
  await fallback.waitForFunction(()=>window.firstPill.disconnected>0);
  assert.deepEqual(await inspect(fallback),[1,0,1,'visible']);
  assert.equal(await fallback.locator('#ync .ync-n').isVisible(),true);
  console.log('✓ 首次量測在排版後執行，缺少尺寸通知仍會顯示，且已解除觀察');
  assert.deepEqual(errors,[]);
  console.log('✓ Covered home stops badge changes, restores the current count and keeps listening after pageshow');
}finally{
  await browser.close();
  srv.close();
}
