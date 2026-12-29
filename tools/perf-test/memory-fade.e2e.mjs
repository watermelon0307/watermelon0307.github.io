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
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
