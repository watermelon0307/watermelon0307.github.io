// An empty local profile, a single place marker, an unfurnished living room.
// Exercise the real React routes, GLTF data and WebGL2 renderer. No public APIs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {localBrowser} from '../check/browser-fixture.mjs';
import {lifecycle} from './scene-lifecycle.mjs';
import * as runtimeModule from '../../os/scenes/runtime.mjs';
const read=name=>readFile(new URL('../../'+name,import.meta.url),'utf8');
const main=await read('index.app.js');
const shell=await read('os/classic/shell.mjs');
const engine='vendor/three/warmth-r186.mjs';
const paths=[engine,'os/scenes/views.mjs','os/scenes/coin.mjs','os/scenes/runtime.mjs'];
const runtime=await read(paths[3]);
assert.equal(typeof runtimeModule.renderWhileVisible,'function');
// Isolate visibility APIs from other checks in the same Node process.
lifecycle(new Function('document','window','IntersectionObserver',
  runtime.replaceAll('export ','')+'\nreturn [observeSurface,renderWhileVisible]'),assert.ok);
assert.ok(!main.includes('data:model/gltf-binary;base64,'));
assert.ok(!main.includes('Multiple instances of Three.js being imported'));
assert.ok(!main.includes('OrbitControls:'));
assert.ok(!/data:model\/gltf-binary;base64,|Multiple instances of Three\.js being imported|OrbitControls:/.test(shell));
// Measure only the entry script. The on-demand bytes are reported separately.
const sizes=async (name,content)=>[name,Buffer.byteLength(content),gzipSync(content,{level:6}).length];
console.log('入口與延遲載入的場景（檔案、原始、gzip 位元組）',JSON.stringify([
  await sizes('index.app.js',main),...await Promise.all(paths.map(async path=>sizes(path,await read(path))))
]));

const emptyProfile=()=>{
  if(window!==top)return;
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
  sessionStorage.setItem('warmth.intro.session','1');
  for(const [k,v] of Object.entries({
    'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
    'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.home.duo':'1',
    'warmth.ost':'{"on":false}','warmth.lowpower':'1',
    'warmth.home.widgets':JSON.stringify({v:1,seq:2,list:[{id:'w1',k:'clock',sz:'s',p:0}]}),
    yowen_session:JSON.stringify({id:'u_scene_checks',login:'local',nick:'測試'})
  }))localStorage.setItem(k,v);
};
const {page,browser,srv,base}=await localBrowser({width:390,height:844},
  ['--use-gl=swiftshader','--enable-unsafe-swiftshader'],{
    async serve(req,res,path,type){
      if(path==='os/classic/shell.mjs'){
        res.writeHead(200,{'content-type':type});
        res.end(shell.replace('return TWA;', 'return Object.assign(TWA,{deferredScene,zI});'));
        return true;
      }
      if(path!=='index.app.js')return false;
      // Add test exports to the original page module. The production entry
      // exposes no React or GL globals for the test to attach to.
      res.writeHead(200,{'content-type':type});
      res.end(main+'\nexport {M,ywGetRenderer,wjA,ywGetViews};\n');
      return true;
    }
  });
try {
  const errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{
    const path=new URL(req.url()).pathname.slice(1);
    if(paths.includes(path))requests.push(path);
  });
  page.setDefaultTimeout(45000);
  await page.addInitScript(emptyProfile);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  // Surface a broken test export at module link time instead of waiting for a home timeout.
  await page.evaluate(async()=>{await import('/index.app.js');});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible);
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
  const capable=await page.evaluate(()=>{
    const c=document.createElement('canvas'),g=c.getContext('webgl2');
    g?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!g;
  });
  if(!capable)assert.equal(process.env.CHECK_WEBKIT,'1','Chromium should exercise real GL');
  await page.evaluate(async ()=>{
    const {M,ywGetRenderer,wjA,ywGetViews}=await import('/index.app.js');
    const [OIA,{deferredScene,zI}]=await Promise.all([ywGetRenderer(),ywGetViews()]);
    // The city route is now lazy. Use its production factory without pulling
    // the full city UI and profile data into the isolated WebGL fixture.
    const City=deferredScene('city'), Room=deferredScene('home');
    const host=document.createElement('div');
    host.id='sceneMount';
    document.body.append(host);
    const style=document.createElement('style');
    style.textContent='#sceneMount{position:fixed;inset:0;z-index:2147483645}'+
      '#sceneMount .city3d,#sceneMount .r3d,#sceneMount .r3d-canvas{position:relative!important;display:block;width:230px!important;height:230px!important}';
    document.head.append(style);
    const draws=new WeakMap();
    if(window.WebGL2RenderingContext){
      for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
        const proto=WebGL2RenderingContext.prototype,draw=proto[k];
        proto[k]=function(...args){
          draws.set(this.canvas,(draws.get(this.canvas)||0)+1);
          return draw.apply(this,args);
        };
      }
    }
    const root=OIA.createRoot(host),h=M.createElement,noop=()=>{};
    const view={name:'測試',districts:[],places:[{id:'lamp',type:'life',x:345,y:315,open:true}],characters:[]};
    const house={grid:{rows:10,cols:10,maxPerRoom:15},roomSize:{width:6,depth:6},
      catalog:{},rooms:[{name:'客廳',id:'living',furniture:[]}],wall:[],storage:[]};
    document.documentElement.dataset.fx='lite';
    window.probe3D={
      draws:()=>draws.get(host.querySelector('canvas'))||0,
      show(which){
        const node=which==='city'?h(City,{view,onPick:noop}):
          which==='home'?h(Room,{characterId:'only-locally',name:'測試',house,room:'living',onRoomChange:noop,onHouse:noop}):
          which==='coin'?h('div',null,h(zI,{kind:'free',size:64}),h(zI,{kind:'paid',size:64,still:true})):null;
        root.render(h(wjA,null,node));
      },
      dispose(){root.unmount();host.remove();style.remove()}
    };
  });
  const show=name=>page.evaluate(name=>probe3D.show(name),name);
  // The same real components start with a flat coin and a manual
  // room entry. In a low power session neither may prefetch Three.js.
  const host = page.locator('#sceneMount');
  const light = host.locator('.r3d-preview button');
  const flat = host.locator('.coin3d-flat');
  const frames = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))));
  await show('coin');
  await flat.first().waitFor();
  await frames();
  assert.equal(await flat.count(),2);
  await show('home');
  await light.waitFor();
  await frames();
  assert.deepEqual(requests,[]);
  if(capable){
    await show('city');
    await page.waitForFunction(()=>probe3D.draws()>0);
    assert.deepEqual([...requests].sort(),[engine,paths[1],paths[3]].sort());
    // Software WebGL can take more than half a second to finish the first
    // frame. Start the freeze check when the browser reports the canvas hidden.
    await page.evaluate(()=>{
      const host=document.querySelector('#sceneMount');
      const observer=new IntersectionObserver(entries=>{
        if(entries.at(-1).isIntersecting)return;
        observer.disconnect();
        probe3D.hidden=true;
      });
      observer.observe(host.querySelector('canvas'));
      host.style.display='none';
    });
    await page.waitForFunction(()=>probe3D.hidden);
    const frozen=await page.evaluate(()=>probe3D.draws());
    await page.waitForTimeout(320);
    assert.equal(await page.evaluate(()=>probe3D.draws()),frozen);
    await page.evaluate(()=>document.querySelector('#sceneMount').style.display='');
    await page.waitForFunction(before=>probe3D.draws()>before,frozen);
    await show('home');
    await light.click();
    await page.waitForFunction(()=>document.querySelector('#sceneMount .r3d-canvas')&&probe3D.draws()>0);
    assert.equal(requests.length,3);
    const mode = value => page.evaluate(value=>{
      if(!YWPreferences.setLow(false)||!WarmthFluid.save(value))throw Error('preference write failed');
    },value);
    await mode({mode:'ultra',saveData:true});
    await frames();
    // A change in power budget must not unmount an open room.
    assert.equal(await host.locator('.r3d-canvas').count(),1);
    await show('coin');
    await flat.first().waitFor();
    await frames();
    assert.equal(requests.length,3);
    await mode({mode:'ultra'});
    await page.waitForFunction(()=>{
      const list=[...document.querySelectorAll('#sceneMount .coin3d canvas')];
      return list.length===2&&list.every(c=>{
        const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height);
        for(let j=3;j<data.length;j+=4)if(data[j]>128)return true;
        return false;
      });
    });
    assert.deepEqual([...requests].sort(),[...paths].sort());
    await mode({mode:'ultra',lowMemory:true});
    await flat.first().waitFor();
    await frames();
    assert.equal(await flat.count(),2);
    await show('home');
    await light.waitFor();
    await mode({mode:'ultra'});
    await page.waitForFunction(()=>document.querySelector('#sceneMount .r3d-canvas')&&probe3D.draws()>0);
    assert.deepEqual([...requests].sort(),[...paths].sort());
  } else {
    await show('coin');
    await page.waitForSelector('#sceneMount .coin3d-flat');
    assert.deepEqual(requests,[]);
  }
  await page.evaluate(()=>probe3D.dispose());
  assert.deepEqual(errors,[]);
  console.log('✓ 首頁沒有請求場景，'+(capable?'城市實際繪圖、隱藏與恢復、客廳與兩枚模型共用一個引擎':'無 WebGL 仍可看到圖示'));
} catch (error) {
  console.error(await page.evaluate(()=>document.querySelector('#sceneMount')?.innerText?.slice(0,200)).catch(()=>null));
  throw error;
} finally {
  await browser.close();
  srv.close();
}
