// WINDOW_COUNT=4|5 WINDOW_LOOPS=8 WINDOW_OUT=out.json node tools/perf-test/window-load.e2e.mjs
// WINDOW_BASELINE=1 records a missing fifth window without weakening the current build.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const baseline=process.env.WINDOW_BASELINE==='1';
const count=Number(process.env.WINDOW_COUNT||5);
const loops=Number(process.env.WINDOW_LOOPS||8);
assert.ok([4,5].includes(count)&&Number.isInteger(loops)&&loops>0&&loops<=120);
const {page,srv,base,browser}=await localBrowser({width:1440,height:960});
page.setDefaultTimeout(30000);
const result={engine:browser.version(),requested:count,loops,errors:[]};
page.on('pageerror',e=>result.errors.push(e.message.slice(0,130)));
function summary(vals) {
  const s=vals.toSorted((a,b)=>a-b);
  const at=p=>s[Math.ceil(p*s.length)-1];
  return {n:s.length,p50:at(.5),p95:at(.95),p99:at(.99),max:s.at(-1)};
}
try{
  await page.addInitScript(()=>{
    if(window!==top||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
    for(const [k,v] of Object.entries({
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.intro.settings':JSON.stringify({v:3,theme:'gothic'}),
      'warmth.fluid.v1':JSON.stringify({mode:'fast',preload:false}),
      yowen_session:JSON.stringify({id:'layout_test',login:'test_layout',nick:'測試'})
    }))localStorage.setItem(k,v);
    sessionStorage.setItem('warmth.intro.session','1');
    const set=Storage.prototype.setItem, style=CSSStyleDeclaration.prototype.setProperty;
    const probe=window.layoutTrace={styles:new WeakMap(),writes:[],box:{},other:0,moves:0,frames:[],times:[],active:false};
    Storage.prototype.setItem=function(key,v) {
      if(probe.active&&(key==='warmth.os.geometry.v1'||key.startsWith('warmth.os.resume.v1.')))
        probe.writes.push({kind:key.includes('geometry')?'geometry':'desktop',moving:!!probe.pressed});
      return set.apply(this,arguments);
    };
    CSSStyleDeclaration.prototype.setProperty=function(key) {
      if(probe.active&&key.startsWith('--tile-')){
        const name=probe.styles.get(this);
        if(name===probe.target)probe.box[key]=(probe.box[key]||0)+1;
        else probe.other++;
      }
      return style.apply(this,arguments);
    };
    addEventListener('pointerdown',e=>{
      if(e.target.matches('.wos-drag,.wos-grip'))probe.pressed=e.pointerId;
    },true);
    for(const action of ['pointerup','pointercancel','lostpointercapture'])addEventListener(action,e=>{
      if(probe.pressed===e.pointerId)probe.pressed=0;
    },true);
    addEventListener('pointermove',e=>{
      if(!probe.active||probe.pressed!==e.pointerId)return;
      probe.moves++;
      requestAnimationFrame(()=>probe.times.push(+(performance.now()-e.timeStamp).toFixed(2)));
    },true);
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && document.querySelector('.wos-win.ready'));
  const menu=page.locator('.wos-win.top .wos-tile-button');
  // Exercise the actual five desktop shortcuts. Legacy standalone Notes
  // workspaces are still covered separately in windows.e2e.mjs.
  const names=['Main',baseline?'Notes':'Chizu','WorldBook','Album','Clock'].slice(0,count);
  for(const name of names){
    if(name==='Main'||name==='Clock'&&baseline)await page.evaluate(name=>WarmthOS.nav(name+'.dc.html'),name);
    else{
      await menu.click();
      await page.locator('[data-open="'+name+'"]').click();
    }
    await page.locator('.wos-win.top.ready[data-page="'+name+'"]').waitFor();
    await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
    if(name==='Main')await page.evaluate(()=>window.mainDocument=document.querySelector('[data-page=Main] iframe').contentDocument);
  }
  await menu.click();
  await page.locator('[data-layout=free]').click();
  const all=page.locator('.wos-free');
  const front=page.locator('.wos-free.top');
  await front.waitFor();
  result.loaded=await all.count();
  const verify=async(expected)=>{
    await page.waitForFunction(expected=>document.querySelectorAll('.wos-free.ready:not(.hid)').length===expected,expected);
    const states=await all.evaluateAll(nodes=>nodes.map(node=>{
      const name=node.dataset.page,frame=node.querySelector('iframe');
      const d=frame.contentDocument,r=node.getBoundingClientRect();
      const spot=document.elementFromPoint(r.left+25,r.top+20);
      return {name,body:!!d?.body?.childElementCount,
        visible:!!spot&&spot.closest('.wos-win')===node&&getComputedStyle(frame).pointerEvents==='auto',
        inside:r.left>=0&&r.top>=0&&r.right<=innerWidth+.1&&r.bottom<=innerHeight+.1};
    }));
    return states;
  };
  result.states=await verify(result.loaded);
  result.sameChat=await page.evaluate(()=>window.mainDocument===document.querySelector('[data-page=Main] iframe')?.contentDocument);
  console.log('visible windows',result.states,'chat held',result.sameChat);
  if(!baseline||count===4){
    assert.equal(result.loaded,count);
    assert.ok(result.states.every(x=>x.body&&x.visible&&x.inside));
    assert.ok(result.sameChat);
  }
  const target=names.at(-1);
  assert.equal(await front.getAttribute('data-page'),target);
  await menu.click();
  await page.locator('[data-remember-boxes]').click();
  const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.os.geometry.v1')));
  const original=await stored();
  const initial=await front.boundingBox();
  const drag=front.locator('.wos-drag'),grip=front.locator('.wos-grip');
  const docs=await page.evaluateHandle(()=>Array.from(document.querySelectorAll('.wos-free iframe'),n=>n.contentDocument));
  await page.evaluate(target=>{
    const p=window.layoutTrace;
    p.target=target;
    for(const n of document.querySelectorAll('.wos-free'))p.styles.set(n.style,n.dataset.page);
    p.active=true;
    p.start=performance.now();
    let prior=0;
    function sample(t){
      if(!p.active)return;
      if(prior)p.frames.push(+(t-prior).toFixed(1));
      prior=t;
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  },target);
  async function gesture(handle,dx,dy,resize){
    const before=await front.boundingBox();
    const cursor=await handle.boundingBox();
    const x=cursor.x+cursor.width/2,y=cursor.y+cursor.height/2;
    const previous=await stored();
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:18});
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    const live=await front.boundingBox();
    assert.deepEqual(await stored(),previous);
    const expected={...before};
    if(resize){expected.width+=dx;expected.height+=dy;}
    else{expected.x+=dx;expected.y+=dy;}
    for(const key of Object.keys(live))assert.ok(Math.abs(live[key]-expected[key])<1.1,JSON.stringify({live,expected}));
    await page.mouse.up();
    const final=await front.boundingBox();
    for(const k in live)assert.ok(Math.abs(live[k]-final[k])<1.1);
    const box=(await stored())[target];
    for(const [index,key]of ['x','y','width','height'].entries())
      assert.ok(Math.abs(box[index]-final[key])<1.1,key+' not committed');
  }
  for(let n=0;n<loops;n++){
    await gesture(drag,80,34,false);
    await gesture(grip,72,36,true);
    await gesture(drag,-80,-34,false);
    await gesture(grip,-72,-36,true);
  }
  const metrics=await page.evaluate(async()=>{
    await new Promise(requestAnimationFrame);
    const p=layoutTrace;
    p.active=false;
    return {elapsedMs:Math.round(performance.now()-p.start),frames:p.frames,events:p.moves,
      writes:p.writes,box:p.box,other:p.other,times:p.times};
  });
  const {frames,writes,times,events}=metrics;
  const stopped=await front.boundingBox();
  for(const key in initial)assert.ok(Math.abs(stopped[key]-initial[key])<.1);
  const current=await stored();
  for(const k of Object.keys(original))if(k!==target)assert.deepEqual(current[k],original[k]);
  assert.equal(writes.filter(x=>x.moving).length,0);
  assert.equal(writes.filter(x=>x.kind==='geometry').length,loops*4);
  assert.ok(events>0&&frames.length>0&&times.length>0);
  if(!baseline)assert.equal(metrics.other,0);
  result.performance={frame:summary(frames),eventToFrame:summary(times),writes:writes.length,
    over33:frames.filter(v=>v>33.5).length,events,elapsedMs:metrics.elapsedMs,box:metrics.box,other:metrics.other};
  console.log(result.performance);
  result.samples={frames,times};
  result.unchangedDocuments=await docs.evaluate(arr=>arr.every((doc,i)=>doc===document.querySelectorAll('.wos-free iframe')[i].contentDocument));
  await docs.dispose();
  assert.ok(result.unchangedDocuments);
  if(!baseline) {
    const cursor=await drag.boundingBox();
    const x=cursor.x+100,y=cursor.y+18;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+33,y+22,{steps:4});
    await page.keyboard.press('Escape');
    await page.mouse.up();
    assert.deepEqual(await front.boundingBox(),stopped);
    assert.deepEqual(await stored(),current);
    result.escaped=true;
    await menu.click();
    await page.locator('[data-min-window]').click();
    await page.locator('.wos-free.wos-min.hid[data-page="'+target+'"]').waitFor({state:'attached'});
    const sleeping=page.locator('.wos-win[data-page="'+target+'"] iframe');
    const held=await sleeping.evaluateHandle(node=>{
      const probe={n:0};
      node.contentWindow.requestAnimationFrame(()=>probe.n++);
      return probe;
    });
    await page.evaluate(async()=>{for(let n=0;n<6;n++)await new Promise(requestAnimationFrame);});
    assert.equal(await held.evaluate(p=>p.n),0);
    await menu.click();
    await page.locator('[data-recent="'+target+'"]').click();
    await page.waitForFunction(p=>p.n===1,held);
    await held.dispose();
    result.resumed=true;
    await menu.click();
    await page.locator('.wos-tile-dialog summary').click();
    await page.locator('[data-resume-desktop]').click();
    await page.waitForFunction(count=>JSON.parse(localStorage.getItem('warmth.os.resume.v1.layout_test')||'null')?.items?.length===count,count);
    // Match the existing signed-in reload fixture. Without that UI marker
    // the entrance correctly redirects to sign-in instead of opening a desktop.
    await page.evaluate(()=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({refresh_token:'offline-test-only'})));
    await page.reload();
    assert.equal(new URL(page.url()).pathname,'/index.html');
    await page.locator('.wos-free.top.ready[data-page="'+target+'"]').waitFor({timeout:60000});
    result.restored=await verify(count);
    assert.ok(result.restored.every(x=>x.visible&&x.inside&&x.body));
    assert.equal(result.restored.length,count);
    await page.setViewportSize({width:680,height:480});
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.wos-free')).every(el=>{
      const r=el.getBoundingClientRect();
      return r.right<=680.1&&r.bottom<=480.1&&r.width>=320&&r.height>=340;
    }));
    assert.equal(await all.count(),count);
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>!document.querySelector('.wos-free'));
    result.mobile=await page.locator('.wos-win.ready.top:not(.hid)').count();
    assert.equal(result.mobile,1);
  }
  assert.deepEqual(result.errors,[]);
  if(process.env.WINDOW_OUT)writeFileSync(process.env.WINDOW_OUT,JSON.stringify(result,null,2)+'\n');
  console.log('✓ dragged, resized, persisted and checked documents',count,loops);
}finally{
  await browser.close();
  srv.close();
}
