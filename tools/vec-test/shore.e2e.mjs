// Real local Memory screen. Hold responses only after the SQLite route has
// returned. Intentionally ignore cancellation here to exercise stale replies.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const canvas=process.env.SHORE_CANVAS||'on',unavailable=canvas!=='on';
const {browser,page,base,srv}=await localBrowser({width:390,height:844});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(55000);
try {
  await page.addInitScript(noCanvas=>{
    if (window!==top) {
      // Chromium can inject before this frame has left about:blank.
      const get=HTMLCanvasElement.prototype.getContext;
      let back=false;
      window.seaFrames=0;
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(...args) {
        if (this.canvas.closest('#mshore')) window.seaFrames++;
        return draw.apply(this,args);
      };
      HTMLCanvasElement.prototype.getContext=function(key,...args) {
        if (key==='2d' && this.closest('#mshore')) {
          if (noCanvas==='none') return null;
          if (noCanvas==='back') back=true;
        } else if (back && key==='2d' && !this.isConnected) {
          back=false;
          throw new Error('No secondary buffer');
        }
        return get.call(this,key,...args);
      };
      return;
    }
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v2','warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_shore',login:'local',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  },canvas);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady);
  await page.evaluate(()=>{
    const {db}=YWVecMemApp, t=Date.now();
    db.setSetting('angel:sim',false);
    db.setSetting('yw:initMode','none');
    YWVecMem.setCfg({mode:'local'});
    db.tx(()=>{
      for(const [i,id] of ['shore_a','shore_b'].entries()) {
        db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'custom','同名',?,?,?)",
          id,JSON.stringify({proactiveOff:true}),t+i,t+i);
        db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,'{}',?)",
          'room_'+id,JSON.stringify([id]),t);
        const title=i?'紙花':'書籤', key='memo_'+id;
        db.run("INSERT INTO memories(id,character_id,kind,content,title,importance,source,created_at) VALUES(?,?,'event',?,?,4,'user',?)",
          key,id,title,title,t);
        if(!i)db.run("INSERT INTO memories(id,character_id,kind,content,title,importance,source,created_at) VALUES('shore_old',?,'event','燈塔','燈塔',3,'user',?)",id,t-1000);
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'thinking','想起',?,?)",
          'card_'+id,'room_'+id,id,JSON.stringify({mems:[title],memIds:{[title]:key}}),t+10);
      }
    });
    const read=window.fetch, jobs=window.shoreJobs=[];
    window.fetch=async function(url,opts) {
      if(typeof url!=='string' || !url.endsWith('/recalls')) return read.call(this,url,opts);
      const job={url,signal:opts?.signal};
      jobs.push(job);
      const response=await read.call(this,url,opts);
      return new Promise(done=>{job.reply=failed=>done(failed?new Response('',{status:503}):response);});
    };
    sessionStorage.setItem('warmth.memory.char','shore_a');
    WarmthOS.nav('Memory.html',{});
  });
  const screen=page.frameLocator('.wos-win.top.ready[data-page="Memory"] iframe');
  await screen.locator('#mrc').waitFor();
  const frame=page.frames().find(f=>f.url().includes('/Memory.html'));
  await frame.waitForFunction(()=>window.MMShore && MM.S.cid==='shore_a' && !MM.S.loading);
  const counts=()=>page.evaluate(()=>shoreJobs.length);
  const started=i=>page.waitForFunction(j=>!!shoreJobs[j]?.reply,i);
  const reply=(i,fail=false)=>page.evaluate(([j,bad])=>shoreJobs[j].reply(bad),[i,fail]);
  const cancelled=i=>page.evaluate(j=>shoreJobs[j].signal?.aborted===true,i);
  const card=id=>screen.locator('#mrc [data-m=rc-open][data-v="card_shore_'+id+'"]');
  const redraw=()=>frame.evaluate(()=>{for(let i=0;i<4;i++)MM.render();});
  if(unavailable)assert.equal(await screen.locator('#mshore canvas').count(),0);
  assert.equal(await counts(),1,'recalls must not depend on the optional canvas');
  await started(0);
  await redraw();
  assert.equal(await counts(),1,'repaints must join the same read');
  await reply(0);
  await card('a').waitFor();
  await redraw();
  assert.equal(await counts(),1,'a repaint is not a data revision');
  if(!unavailable) {
    await frame.waitForFunction(()=>MMShore.grains().some(x=>x.id==='memo_shore_a'));
    await screen.locator('#mshore-c').press('End');
    assert.match(await screen.locator('#mshore-t').textContent(),/書籤/);
    const shore=screen.locator('#mshore-c');
    await shore.scrollIntoViewIfNeeded();
    await frame.waitForFunction(()=>window.seaFrames>0);
    const move=async(kind)=>frame.evaluate(async mode=>{
      const el=document.querySelector('#mshore-c'), box=el.getBoundingClientRect();
      const [older,latest]=MMShore.grains();
      function fire(type,q,dy=0) {
        el.dispatchEvent(new PointerEvent('pointer'+type,{
          isPrimary:true,bubbles:true,pointerId:32,pointerType:'pen',button:0,
          buttons:type==='up'?0:1,clientX:box.left+q.x*box.width/el.clientWidth,
          clientY:box.top+q.y*box.height/150+dy
        }));
      }
      const next=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      const start=el.getAttribute('aria-valuenow');
      fire('down',latest);
      if(mode==='vertical')fire('move',latest,24);
      for(let k=0;k<32;k++)fire('move',k%2?older:latest);
      const before=el.getAttribute('aria-valuenow');
      if(mode==='cancel')fire('cancel',older);
      if(mode==='up')fire('up',older);
      await next();
      const after=el.getAttribute('aria-valuenow');
      fire('up',latest);
      await next();
      return [start,before,after,el.getAttribute('aria-valuenow')];
    },kind);
    for(const kind of ['vertical','cancel'])assert.deepEqual(await move(kind),['2','2','2','2']);
    assert.deepEqual(await move('horizontal'),['2','2','1','2']);
    assert.deepEqual(await move('up'),['2','2','1','1']);
    assert.match(await screen.locator('#mshore-t').textContent(),/燈塔/);
    await frame.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
    const stopped=await frame.evaluate(()=>window.seaFrames);
    await page.waitForTimeout(240);
    assert.equal(await frame.evaluate(()=>window.seaFrames),stopped,'hidden animation still paints');
    await frame.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
    await frame.waitForFunction(n=>window.seaFrames>n,stopped);
    assert.equal(await counts(),1,'resuming a fresh view reread history');
    await page.emulateMedia({reducedMotion:'reduce'});
    await frame.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
    await page.waitForTimeout(320);
    const still=await frame.evaluate(()=>window.seaFrames);
    await page.waitForTimeout(250);
    assert.equal(await frame.evaluate(()=>window.seaFrames),still,'motion reduction did not stop the waves');
    await shore.press('End');
    await frame.waitForFunction(n=>window.seaFrames>n,still);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await frame.evaluate(()=>document.querySelector('#mshore canvas').dispatchEvent(new Event('contextlost')));
    assert.equal(await shore.count(),0);
    await card('a').waitFor();
  }
  await frame.evaluate(()=>MM.reload());
  await started(1);
  await frame.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  assert.ok(await cancelled(1),'covered window kept a read');
  await reply(1);
  await redraw();
  assert.equal(await counts(),2,'hidden view started another read');
  await frame.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await started(2);
  await frame.evaluate(()=>MM.go('notes'));
  assert.ok(await cancelled(2),'leaving the page kept a read');
  assert.equal(await frame.evaluate(()=>MMShore.grains().length),0,'detached canvas still references private memories');
  await frame.evaluate(()=>MM.go('core'));
  await started(3);
  await reply(3,true);
  const retry=screen.locator('[data-m=rc-again]');
  await retry.waitFor();
  await retry.click();
  await started(4);
  await screen.locator('[data-m=who]').click();
  await screen.locator('[data-m=pick-char][data-id=shore_b]').click();
  await started(5);
  assert.ok(await cancelled(4),'namesakes must never share a read');
  await reply(5);
  await card('b').waitFor();
  await reply(4);
  await reply(2);
  await page.waitForTimeout(200);
  assert.equal(await card('a').count(),0);
  await card('b').click();
  const details=screen.locator('#msheet');
  assert.match(await details.textContent(),/紙花/);
  assert.doesNotMatch(await details.textContent(),/書籤/);
  assert.equal(await counts(),6);
  assert.deepEqual(errors,[]);
  console.log('✓ Memory history with canvas='+canvas+', redraw, resume, retry and late responses across namesakes');
} finally {await browser.close(); srv.close();}
