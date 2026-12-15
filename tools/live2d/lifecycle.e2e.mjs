// Run the real lifecycle up to first-use consent. No model data or SDK
// is served. The profile response is deliberately held during suspension.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},['--use-angle=swiftshader','--enable-unsafe-swiftshader']);
const external=[],errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith(base+'/'))external.push(r.url());});
  await page.route(base+'/__life.html',r=>r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset="UTF-8"><body></body>'}));
  await page.route('**/poster.webp',r=>r.fulfill({status:404}));
  await page.goto(base+'/__life.html');
  await page.addScriptTag({url:base+'/os/l2d.js'});
  const report=await page.evaluate(async()=>{
    const L=window.YWLive2D;
    if (!L.supported()) throw Error('WebGL unavailable');
    const log=[],req=[],gates=new Map(),signals=new Map();
    window.fetch=async (url,options={})=>{
      const path=new URL(url,location.href).pathname;
      req.push(path);
      if (!path.endsWith('/profile.json')) throw Error('Unexpected request '+path);
      if (path.includes('/pending/') || path.includes('/solo/')) {
        const key=path.includes('/pending/')?'pending':'solo';
        signals.set(key,options.signal);
        await new Promise(ok=>gates.set(key,ok));
      }
      return Response.json({name:'測試',model:'qa.json',moc:{path:'qa.moc'},textures:{default:'std',tiers:{std:{files:[]}}},files:[]});
    };
    const mount=(id,group=id,ui=false)=>{
      const host=document.createElement('main');
      host.style.cssText='height:300px;width:180px;';
      document.body.appendChild(host);
      return L.mount(host,{ui,characterId:id,stage:{type:'live2d',model:'./'+group+'/qa.json'},
        onState(d){log.push([id,d.state]);}});
    };
    const wait=async predicate=>{
      const start=performance.now();
      while(!predicate()){
        if(performance.now()-start>4500)throw Error('Timeout '+predicate+' '+JSON.stringify(log));
        await new Promise(r=>setTimeout(r,15));
      }
    };
    const idle=()=>new Promise(ok=>setTimeout(ok,70));
    const toggle=(name,on)=>{
      document.documentElement.classList.toggle('wos-'+name,on);
      const evt=name==='covered'?(on?'covered':'uncovered'):(on?'hidden':'shown');
      document.dispatchEvent(new Event('wos:'+evt));
    };
    document.documentElement.classList.add('wos-covered','wos-parked');
    const hidden=mount('background');
    await idle();
    const cold={reads:req.length,visible:hidden._visible,consents:log.filter(x=>x[1]==='consent').length};
    toggle('parked',false);
    await idle();
    const covered=req.length;
    toggle('covered',false);
    await wait(()=>hidden.state==='consent');
    const active={reads:req.length,visible:hidden._visible};
    hidden.destroy();
    const stale=mount('paused','pending'),peer=mount('peer','pending');
    await wait(()=>gates.has('pending'));
    stale.pause();
    gates.get('pending')();
    await wait(()=>peer.state==='consent');
    await idle();
    const pause={prompts:log.filter(([id,state])=>id==='paused'&&state==='consent').length,
      peer:peer.state,reads:req.filter(x=>x.includes('/pending/')).length};
    peer.destroy();
    toggle('parked',true);
    stale.resume();
    await idle();
    const stillHidden=log.filter(([id,state])=>id==='paused'&&state==='consent').length;
    toggle('parked',false);
    await wait(()=>stale.state==='consent');
    const visibleAgain=log.filter(([id,state])=>id==='paused'&&state==='consent').length;
    stale.destroy();
    const solo=mount('solo');
    await wait(()=>gates.has('solo'));
    solo.destroy();
    gates.get('solo')();
    await idle();
    const abort={solo:!!signals.get('solo')?.aborted,shared:!!signals.get('pending')?.aborted};
    const profile=i=>L.profile({type:'live2d',model:'./p'+i+'/qa.json'});
    const sample=await profile(0);
    sample.name='變更本份副本';
    const isolated=(await profile(0)).name==='測試';
    for(let i=1;i<=16;i++)await profile(i);
    await profile(0);
    const rereads=req.filter(path=>path.includes('/p0/')).length;
    const restored=mount('restore','restore',true);
    await wait(()=>!!restored.el.querySelector('.l2d-consent'));
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    const cache={sheets:restored.el.querySelectorAll('.l2d-consent').length,visible:restored._visible};
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    await wait(()=>!!restored.el.querySelector('.l2d-consent'));
    const afterRestore={sheets:restored.el.querySelectorAll('.l2d-consent').length,visible:restored._visible};
    window.dispatchEvent(new Event('wos:discard'));
    const discard=[L.instances().length,restored.state,restored.el.childElementCount];
    restored.destroy();
    const owner=mount('owner');
    await wait(()=>owner.state==='consent');
    document.dispatchEvent(new Event('yw:owner-leaving'));
    const ownerExit=[L.instances().length,owner.state,owner.el.childElementCount];
    owner.destroy();
    await profile(0);
    const ownerReads=req.filter(path=>path.includes('/p0/')).length;
    const gone=mount('gone');
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}));
    await idle();
    const removed=[L.instances().length,gone.state,gone.el.childElementCount];
    gone.destroy();
    return {cold,covered,active,pause,stillHidden,visibleAgain,abort,isolated,rereads,ownerReads,cache,afterRestore,discard,ownerExit,removed,granted:L.consent.given()};
  });
  const data={report,errors,external};
  console.log(JSON.stringify(data));
  if(process.env.L2D_REPORT)writeFileSync(process.env.L2D_REPORT,JSON.stringify(data,null,2)+'\n');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(report.granted,false);
  if(process.env.L2D_BASELINE!=='1')assert.deepEqual(report,{
    cold:{reads:0,visible:false,consents:0},covered:0,active:{reads:1,visible:true},
    pause:{prompts:0,peer:'consent',reads:1},stillHidden:0,visibleAgain:1,
    abort:{solo:true,shared:false},isolated:true,rereads:2,ownerReads:3,
    cache:{sheets:0,visible:false},afterRestore:{sheets:1,visible:true},
    discard:[0,'destroyed',0],ownerExit:[0,'destroyed',0],removed:[0,'destroyed',0],granted:false
  });
} finally {await context.close();await browser.close();srv.close();}
