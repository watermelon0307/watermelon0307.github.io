// Local scene and production CSS. Exercise real first paint and a motion
// preference change during the fallback fade, with no user data or API.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:740},[],{
  serve(_req,res,path){
    if(path!=='stage.html')return;
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'});
    res.end('<!doctype html><link rel="stylesheet" href="/os/bridge.css"><main></main>');
    return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(base+'/stage.html');
  await page.evaluate(async()=>{
    localStorage.setItem('warmth.3d.quality','low');
    await import('/os/memory-3d.js');
  });
  for(const mode of ['still','cancel','normal']){
    const result=await page.evaluate(async mode=>{
      const main=document.querySelector('main'), el=document.createElement('div');
      el.className='mm-stage';
      el.style.cssText='position:relative;width:248px;height:250px;';
      const fallback=document.createElement('div');
      fallback.className='mm-fallback';
      fallback.style.cssText='position:absolute;inset:0;background:#737373;';
      el.append(fallback);
      main.replaceChildren(el);
      const html=document.documentElement;
      html.toggleAttribute('data-fluid-still',mode==='still');
      const frames=()=>new Promise(r=>requestAnimationFrame(r));
      await frames();
      MM3D.mount(el,'core',{nodes:[],edges:[]});
      const limit=performance.now()+40000;
      while(!el.querySelector('.mm3d-host.on')&&MM3D.backend!=='lite'&&performance.now()<limit)await frames();
      const rt=MM3D.rt;
      if(!rt?.host.classList.contains('on'))return {bad:MM3D.backend};
      const atReady=fallback.isConnected;
      if(mode==='cancel')html.setAttribute('data-fluid-still','');
      const until=performance.now()+4000;
      while(fallback.isConnected&&performance.now()<until)await frames();
      const cleaned=!fallback.isConnected,ready=rt.stage.canvas.isConnected&&rt.stage.canvas.style.visibility!=='hidden';
      MM3D.unmount();
      return {atReady,ready,cleaned,parked:!rt.host.isConnected};
    },mode);
    console.log(mode,result);
    assert.deepEqual(result,{atReady:mode!=='still',ready:true,cleaned:true,parked:true});
  }
  // A modal editor pauses the scene without recreating its camera. Test
  // both renderers with their real canvas, including an interrupted flick.
  const scene=await page.evaluate(async()=>{
    const sheet=document.createElement('div');
    sheet.id='msheet'; sheet.hidden=true;
    document.body.appendChild(sheet);
    const set=open=>{sheet.hidden=!open;document.dispatchEvent(new Event('mm:sheet'));};
    const el=document.querySelector('.mm-stage'),g={nodes:[],edges:[]};
    const frames=async n=>{for(let i=0;i<n;i++)await new Promise(r=>requestAnimationFrame(r));};
    async function advance(value) {
      const until=performance.now()+10000, last=value();
      do { await frames(1); } while (value()===last && performance.now()<until);
      return value()>last;
    }
    let flicks=0;
    const cb={flick:()=>flicks++};
    const gesture=(target,mode)=>{
      const fire=(action,x)=>target.dispatchEvent(new PointerEvent(action,{pointerId:5,isPrimary:true,bubbles:true,
        pointerType:'touch',button:0,clientX:x,clientY:110}));
      fire('pointerdown',200); fire('pointermove',48);
      if(mode==='cover')set(true);
      else if(mode)fire(mode,48);
      fire('pointerup',48);
    };
    async function verify(dom,value) {
      const started=await advance(value);
      gesture(dom,'pointercancel');
      gesture(dom,'lostpointercapture');
      gesture(dom,'cover');
      const at=value();
      await frames(6);
      const idle=value()===at, cancelled=flicks===0;
      set(false);
      const resumed=await advance(value);
      gesture(dom);
      return {started,idle,cancelled,resumed,flicks};
    }
    MM3D.mount(el,'core',g,cb);
    const until=performance.now()+10000;
    while(!el.querySelector('.mm3d-host.on') && performance.now()<until)await frames(1);
    const rt=MM3D.rt;
    const full=await verify(rt.host,()=>rt.stage.frame);
    MM3D.unmount();
    flicks=0;
    const lite=(await import('/os/memory-3d-lite.js')).default;
    let draws=0;
    const proto=WebGL2RenderingContext.prototype, old=proto.drawArrays;
    proto.drawArrays=function(...params){if(el.contains(this.canvas)) draws++;return old.apply(this,params);};
    try {
      if (!lite.mount(el,'core',g,cb))return {full};
      return {full,lite:await verify(el.querySelector('canvas'),()=>draws)};
    } finally {
      lite.unmount();
      proto.drawArrays=old;
    }
  });
  console.log('editor',scene);
  const expected={started:true,idle:true,cancelled:true,resumed:true,flicks:1};
  assert.deepEqual(scene,{full:expected,lite:expected});
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
