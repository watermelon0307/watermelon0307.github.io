// Run the production scene bridge without allocating a GPU or contacting a
// model. The parent records bridge calls. Only the child's native frame
// source is driven by the test, including the valid first handle of zero.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const child=`<!doctype html>
<meta charset="UTF-8">
<script>
  const scheduled=new Map();
  let active=0, hidden=false;
  window.requestAnimationFrame=cb=>{const id=active++;scheduled.set(id,cb);return id;};
  window.cancelAnimationFrame=id=>scheduled.delete(id);
  window.pending=()=>scheduled.size;
  window.pulse=t=>{
    const ids=[...scheduled.keys()];
    for(const id of ids){
      const fn=scheduled.get(id);
      scheduled.delete(id);
      fn?.(t);
    }
  };
  Object.defineProperty(document,'hidden',{get:()=>hidden});
  window.hide=value=>{
    hidden=value;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const timers=new Map(),start=setTimeout,stop=clearTimeout;
  window.setTimeout=(fn,delay,...args)=>{
    const id=start(()=>{timers.delete(id);fn(...args)},delay);
    timers.set(id,delay);
    return id;
  };
  window.clearTimeout=id=>{timers.delete(id);stop(id);};
  window.polling=()=>[...timers.values()].some(ms=>ms===60||ms===120);
  HTMLCanvasElement.prototype.getContext=()=>({});
</script>
<script src="/os/abyss-bridge.js"></script>
<div id="app" data-state="gate"><div id="modelPill"></div><div id="welcomeChips"></div></div>
<div id="desktop"></div><canvas id="gl"></canvas>`;

// Drive only the worker boundary, leaving the production lake proxy and
// bridge connected. The canvas belongs to the worker, so the document's
// HTMLCanvasElement.getContext hook can never report a successful draw.
const lakeChild=`<!doctype html>
<html><head>
<script>
  class Renderer {
    constructor(){window.gpu=this;this.frames=0;}
    terminate(){this.stopped=true;}
    postMessage(job){
      if(job.canvas)queueMicrotask(()=>this.onmessage({data:{ready:true}}));
      else this.frames++;
    }
    ack(data={emblem:{},butterfly:{}}){this.onmessage({data});}
  }
  for(const key of ['Worker','OffscreenCanvas','WebGL2RenderingContext'])
    Object.defineProperty(window,key,{value:Renderer,configurable:true});
</script>
<script src="/os/abyss-bridge.js"></script>
<script src="/os/abyss-render.js"></script></head>
<body><canvas id="gl"></canvas>
<script>
  (() => {
    function v9(){}
    /* warmth:lake-end */
    const canvas=document.querySelector('canvas');
    canvas.transferControlToOffscreen=()=>({});
    window.lake=WarmthLake(canvas, {}, ()=>{window.fallback=true;});
    window.render=fade=>{lake.update(0,0,0,{fade});lake.render();};
    window.__ready=true;
  })();
</script></body></html>`;

const {browser,srv,page,base}=await localBrowser({width:390,height:844},[],{
  serve(req,res,path){
    if(!['scene-test.html','frame-test.html','lake-test.html'].includes(path))return;
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
    res.end(path==='lake-test.html'?lakeChild:path==='frame-test.html'?child:'<!doctype html><main class="wos-opening wall"></main>');
    return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(base+'/scene-test.html');
  await page.evaluate(()=>{
    sessionStorage.setItem('warmth.intro.session','1');
    const box=document.querySelector('main');
    window.reads=[];
    window.states=[];
    window.WarmthOS={
      fetch:async path=>{
        reads.push(path);
        const name=reads.length===1?'Local':reads.length===2?'Stale':'Updated';
        if(name==='Stale')await new Promise(resolve=>{window.release=resolve;});
        return new Response(JSON.stringify({provider:{name,model:'Test'}}));
      },
      dream(name){states.push(name);}
    };
    window.mount=(mode,path='frame-test.html')=>new Promise(done=>{
      box.className='wos-opening '+mode;
      const frame=document.createElement('iframe');
      frame.onload=()=>{window.scene=frame.contentWindow;done();};
      frame.src='/'+path;
      box.replaceChildren(frame);
    });
    return mount('wall');
  });
  await page.waitForTimeout(220);
  assert.deepEqual(await page.evaluate(()=>reads),[],'wallpapers never fetch providers or characters');
  assert.equal(await page.evaluate(()=>scene.polling()),false,'no ready polling when GL is unavailable');
  const result=await page.evaluate(async()=>{
    const box=document.querySelector('main');
    const frames=[];
    const schedule=(...labels)=>labels.map(label=>scene.requestAnimationFrame(time=>frames.push([label,time])));
    const changes=async on=>{box.classList.toggle('covered',on);await Promise.resolve();};
    schedule('a','b');
    const pending=[scene.pending()];
    await changes(true);
    pending.push(scene.pending());
    const [id]=schedule('cancelled');
    scene.cancelAnimationFrame(id);
    scene.pulse(50);
    await changes(false);
    pending.push(scene.pending());
    scene.pulse(80);
    const [early]=schedule('early');
    scene.pulse(90);
    scene.cancelAnimationFrame(early);
    pending.push(scene.pending());
    scene.pulse(120);
    schedule('c');
    scene.hide(true);
    pending.push(scene.pending());
    scene.pulse(140);
    scene.hide(false);
    scene.pulse(160);
    const second=scene.requestAnimationFrame(()=>{
      scene.cancelAnimationFrame(last);
      schedule('d');
    });
    const [last]=schedule('deleted');
    scene.pulse(200);
    scene.cancelAnimationFrame(second);
    scene.pulse(240);
    pending.push(scene.pending());
    return {frames,pending};
  });
  assert.deepEqual(result,{
    frames:[['a',80],['b',80],['c',160],['d',240]],
    pending:[1,0,1,0,0,0]
  });
  assert.deepEqual(await page.evaluate(()=>{
    const gl=scene.document.querySelector('#gl');
    gl.getContext('webgl2');
    scene.__ready=true;
    const render=()=>scene.requestAnimationFrame(render);
    render();render();render();
    scene.pulse(300);
    const live=()=>states.filter(s=>s==='live').length;
    const counts=[live()];
    scene.pulse(345);scene.pulse(390);
    counts.push(live());
    scene.pulse(435);
    counts.push(live());
    gl.dispatchEvent(new scene.Event('webglcontextlost'));
    scene.dispatchEvent(new scene.StorageEvent('storage',{key:'warmth.ai.rev'}));
    scene.dispatchEvent(new scene.PageTransitionEvent('pagehide',{persisted:true}));
    const parked=scene.pending();
    scene.dispatchEvent(new scene.PageTransitionEvent('pageshow',{persisted:true}));
    return [counts,states.filter(s=>s==='lost').length,parked,scene.pending(),reads];
  }),[[0,1,1],1,0,1,[]]);
  await page.evaluate(()=>mount('front'));
  assert.deepEqual(await page.evaluate(()=>reads),[],'waiting at the gate does not need a provider');
  await page.evaluate(()=>{scene.document.querySelector('#app').dataset.state='welcome';});
  const label='/api/providers?view=label';
  await page.waitForFunction(()=>scene.document.querySelector('#welcomeChips')?.textContent==='Local · Test');
  assert.deepEqual(await page.evaluate(()=>reads),[label]);
  await page.evaluate(()=>{
    scene.dispatchEvent(new scene.StorageEvent('storage',{key:'warmth.ai.rev'}));
    scene.dispatchEvent(new scene.StorageEvent('storage',{key:'warmth.ai.rev'}));
  });
  await page.waitForFunction(()=>scene.document.querySelector('#welcomeChips')?.textContent==='Updated · Test');
  await page.evaluate(()=>{window.release();});
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(()=>scene.document.querySelector('#welcomeChips').textContent),'Updated · Test');
  await page.evaluate(async()=>{
    document.querySelector('main').className='wos-opening wall';
    await Promise.resolve();
    scene.dispatchEvent(new scene.StorageEvent('storage',{key:'warmth.ai.rev'}));
  });
  assert.deepEqual(await page.evaluate(()=>reads),[label,label,label],'finished intro detaches its data panel');
  const gpu=await page.evaluate(async()=>{
    states.length=0;
    await mount('wall','lake-test.html');
    await scene.lake.warmup();
    const box=document.querySelector('main');
    const {gpu,render}=scene;
    const counts=[states.length]; // warmup
    render(0);gpu.ack();
    counts.push(states.length); // black frame
    render(1);
    render(1); // only one in flight
    box.classList.add('covered');
    await Promise.resolve();
    gpu.ack();
    counts.push(states.length,gpu.frames); // an outstanding response cannot restart drawing
    box.classList.remove('covered');
    await Promise.resolve();
    for(let n=0;n<4;n++){
      render(1);gpu.ack();counts.push(states.length);
    }
    gpu.ack({lost:true});
    gpu.ack({lost:true});
    return {counts,states,stopped:gpu.stopped,fallback:!!scene.fallback};
  });
  assert.deepEqual(gpu,{counts:[0,0,0,2,0,0,1,1],states:['live','lost'],stopped:true,fallback:false});
  assert.deepEqual(errors,[]);
  console.log('✓ scene callbacks grouped, cancelled and parked, ready by frame, no wallpaper profile reads');
}finally{
  await browser.close();srv.close();
}
