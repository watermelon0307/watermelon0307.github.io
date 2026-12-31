// Only a local origin and a fresh browser profile. No sign-in, model request
// or media download. Use an actual storage event and an actual worker.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const problems=[],files=[];
let muted=true,hold;
const slow=new Promise(resolve=>{hold=resolve;});
const {base,page,context,srv,browser}=await localBrowser({width:390,height:844},[],{
  mobileTouch:true,persistentWebKit:true,serviceWorkers:'allow',
  async serve(req,res,path) {
    path='/'+path;
    if(req.method!=='GET'||/\.(mp3|mp4|aac|ogg|wav|m4a)$/i.test(path)) {
      problems.push('unexpected request '+path);
      res.writeHead(404).end();return true;
    }
    if(path==='/observer.html') {
      res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Local settings</title>');
      return true;
    }
    if(path==='/sw.js')files.push('registration');
    if(!muted && path!=='/sw.js' && path!=='/offline.html'){
      files.push(path);
      await slow;
    }
    return false;
  }
});
try {
  page.on('pageerror',e=>problems.push(e.message));
  await page.addInitScript(()=>{
    const post=ServiceWorker.prototype.postMessage;
    window.warmPosts=[];
    ServiceWorker.prototype.postMessage=function(data,...rest){
      if(data?.type?.startsWith('yw-warm'))warmPosts.push(data.type);
      return post.call(this,data,...rest);
    };
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({saveData:true}));
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({
      v:3,theme:'abyss',quality:'low',intro:'full',reduce:false,sound:false
    }));
    Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined});
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      return /webgl/i.test(kind)?null:get.call(this,kind,...args);
    };
  });
  const other=await context.newPage();
  await other.goto(base+'/observer.html');
  await page.bringToFront();
  await page.goto(base+'/intro/index.html',{waitUntil:'load',timeout:60000});
  await page.waitForFunction(()=>window.__ready && document.querySelector('#app').dataset.state==='gate');
  await page.locator('#gateQuiet').tap();
  await page.waitForFunction(()=>window.__ywOpeningSilent || document.querySelector('#app').dataset.state==='intro');
  await page.evaluate(()=>window.WarmthIntro.skip());
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='auth');
  const posts=()=>page.evaluate(()=>warmPosts);
  const setSaver=value=>other.evaluate(v=>localStorage.setItem('warmth.fluid.v1',JSON.stringify({saveData:v})),value);
  await page.waitForTimeout(2000);
  assert.deepEqual(files,[],'login page started speculative work on a metered connection');
  assert.deepEqual(await posts(),[]);
  muted=false;
  await setSaver(false);
  await page.waitForFunction(()=>warmPosts.length===1,null,{timeout:55000});
  assert.deepEqual(await posts(),['yw-warm']);
  assert.ok(files.includes('registration'));
  await setSaver(true);
  await page.waitForFunction(()=>warmPosts.length===2);
  assert.deepEqual(await posts(),['yw-warm','yw-warm-pause']);
  await setSaver(true);
  await page.waitForTimeout(300);
  assert.deepEqual(await posts(),['yw-warm','yw-warm-pause']);
  assert.deepEqual(problems,[]);
  console.log('Login, quiet entry and cross-tab data saving',await posts());
} finally {
  hold();
  await (process.env.CHECK_WEBKIT==='1'?context:browser).close();
  srv.close();
}
