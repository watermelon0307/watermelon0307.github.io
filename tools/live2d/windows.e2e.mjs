// Two independent documents share only the browser's own cache and
// Web Locks. No request or scheduler mocks. No image or model is rendered.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const hits=new Map(),errors=[],blocked=new Map();
let open;
function deferred(){
  let resolve;
  const promise=new Promise(done=>{resolve=done;});
  return {promise,resolve};
}
function hold() {
  open=deferred();
}
const {browser,page,context,srv,base}=await localBrowser(undefined,[],{
  async serve(req,res,path) {
    if(path==='stage-window.html'){
      res.writeHead(200,{'content-type':'text/html;charset=utf-8'})
        .end('<!DOCTYPE html><script src="/os/l2d.js"></script>');
      return true;
    }
    if(!path.startsWith('window-'))return false;
    hits.set(path,(hits.get(path)||0)+1);
    if(path.endsWith('/profile.json')){
      const profile={version:'1',model:'scene.json',moc:{path:'shape.moc3'},
        files:[{path:'scene.json',bytes:2},{path:'shape.moc3',bytes:4},{path:'texture.webp',bytes:3}],
        textures:{default:'std',tiers:{std:{files:['texture.webp']}}}};
      res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(profile));
    }else if(path.endsWith('/scene.json')){
      res.writeHead(200,{'content-type':'application/json'}).end('{}');
    }else if(path.endsWith('/shape.moc3')){
      const body=deferred();
      const status=deferred();
      blocked.set(path,body);
      res.on('close',()=>status.resolve(res.writableEnded));
      res.writeHead(200,{'content-type':'application/octet-stream','content-length':4});
      res.write('12');
      open.resolve(status);
      const write=await body.promise;
      if(write&&!res.destroyed)res.end('34');
    }else if(path.endsWith('/texture.webp')){
      res.writeHead(200,{'content-type':'application/octet-stream'}).end('abc');
    }else res.writeHead(404).end();
    return true;
  }
});
async function bounded(work){
  let timer;
  const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('stalled asset transfer')),12000);});
  try{return await Promise.race([work,limit]);}finally{clearTimeout(timer);}
}
try {
  const other=await context.newPage();
  for(const p of [page,other]){
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(base+'/stage-window.html');
    assert.equal(await p.evaluate(()=>!!navigator.locks?.request&&!!crypto.subtle),true);
    await p.evaluate(()=>{
      window.start=name=>{
        window.stage={type:'live2d',model:'./window-'+name+'/scene.json'};
        window.ctrl=new AbortController();
        window.last='';
        window.result=YWLive2D.preload(stage,{signal:ctrl.signal,onProgress:r=>{last=r.file;}})
          .then(()=>'ready',e=>e.name);
      };
    });
  }
  for(const k of ['both','cancel-waiter']){
    hold();
    const dir='window-'+k+'/';
    const key=dir+'shape.moc3';
    await page.evaluate(name=>start(name),k);
    const source=await bounded(open.promise);
    await other.evaluate(name=>start(name),k);
    // Wait for actual contention. Expose the number only, never a
    // character path or a file id to the cross-window coordinator.
    await other.waitForFunction(()=>window.last==='scene.json');
    await bounded(other.evaluate(async()=>{
      for(let i=0;i<120;i++){
        const state=await navigator.locks.query();
        if(state.pending.some(row=>row.name.startsWith('warmth-l2d-v1:part:'))){
          if([...state.pending,...state.held].some(row=>row.name.includes('window-')))throw Error('name exposed');
          return;
        }
        await new Promise(r=>setTimeout(r,20));
      }
      throw Error('no shared lock');
    }));
    if(k==='cancel-waiter'){
      await other.evaluate(()=>ctrl.abort());
      assert.equal(await bounded(other.evaluate(()=>result)),'AbortError');
    }
    blocked.get(key).resolve(true);
    assert.equal(await bounded(source.promise),true);
    assert.equal(await bounded(page.evaluate(()=>result)),'ready');
    if(k==='both')assert.equal(await bounded(other.evaluate(()=>result)),'ready');
    // A subsequent preload can also reuse the installed bytes.
    await other.evaluate(()=>YWLive2D.preload(stage));
    assert.deepEqual(['scene.json','shape.moc3','texture.webp'].map(p=>hits.get(dir+p)),[1,1,1]);
    assert.equal(await other.evaluate(async()=>(await YWLive2D.cache.usage(stage)).files),4);
  }
  assert.deepEqual(errors,[]);
  console.log('✓ two local app windows, one request per model file, cancelled waiter leaves the owner intact');
}finally{
  for(const value of blocked.values())value.resolve(false);
  await browser.close();
  srv.closeAllConnections();srv.close();
}
