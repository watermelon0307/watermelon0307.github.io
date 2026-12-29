// Exercise the current device route, worker and local weather data on loopback.
// No real location, notification, inbox account, device grant or external request.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const groups=JSON.parse(await readFile(new URL('../../native/scripts/offline-assets.json',import.meta.url),'utf8'));
const core='os/weather-bottle/wb-core.js',driver='os/weather-bottle/wb.js';
const bottle=process.env.OFFLINE_DEVICE==='bottle';
const worker='os/weather-bottle/wb-tile-worker.js';
const weather=bottle?[...new Set([...groups.weather,worker])]:['os/weather-bottle/home-widget.js',core];
const required=[...groups.common,...groups.device,...groups.shortcuts,...weather,'yw-idn.js'];
const paths=required.map(p=>'/'+p);
export const interrupted=['os/shortcuts-page.js',...(bottle?['os/weather-bottle/wb-shapes.js',worker]:[core])];

async function home(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  return active(page,'Home');
}
async function active(page,name){
  const doc=page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe');
  const frame=await (await doc.elementHandle({timeout:18000})).contentFrame();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  return frame;
}
async function openShortcuts(page){
  await page.evaluate(()=>WarmthOS.nav('Device.html'));
  const settings=await active(page,'Device');
  await settings.locator('[data-pause]').waitFor({timeout:15000});
  await settings.locator('.dv-link[data-act="shortcuts"]').click({timeout:10000});
  const frame=await active(page,'Shortcuts');
  await frame.locator('.sc-hero').waitFor({timeout:12000});
  assert.equal(await frame.locator('[data-act="pull"]').isDisabled(),true,'no online inbox in this profile');
  await home(page);
}
async function localWeather(frame){
  await frame.waitForFunction(()=>!!window.WBCore && [...document.querySelectorAll('.wwx')].some(w=>
    w.querySelector('.wxct')?.textContent==='測試市'&&w.querySelector('.wxn')?.textContent==='21°'),null,{timeout:15000});
  const result=await frame.evaluate(()=>{
    const city=JSON.parse(localStorage.getItem(WBCore.CFG_KEY)).city;
    const cached=JSON.parse(localStorage.getItem(WBCore.WX_KEY))[WBCore.locKey(city)];
    const v=WBCore.view(cached,Date.now(),1800000);
    return {status:v.status,temp:v.snap?.temp,offline:!navigator.onLine};
  });
  assert.equal(result.status,'offline');
  assert.equal(result.temp,21);
  return result;
}
async function loadBottle(frame){
  if(!bottle)return;
  await frame.locator('.wbt[data-wb]').first().waitFor({state:'attached',timeout:12000});
  await frame.waitForFunction(()=>!!window.WeatherBottle,null,{timeout:12000});
  assert.equal(await frame.evaluate(async()=>{
    await WeatherBottle.ready();
    return !!(window.WBCore&&window.WBShapes);
  }),true);
  await frame.waitForFunction(()=>{
    const cv=document.querySelector('.wbt[data-wb] canvas.wb-canvas');
    if (!cv || cv.width<8 || cv.height<8) return false;
    const pixels=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
    let ink=0;
    for (let i=3;i<pixels.length;i+=4) if(pixels[i]>20)++ink;
    return ink>cv.width*cv.height*.02;
  },null,{timeout:40000,polling:180});
  console.log('✓ 以實際畫布確認'+(await frame.evaluate(()=>navigator.onLine)?'連線':'離線')+'天氣瓶完成繪圖');
}

export async function profile(page){
  // A manually added tile survives filtering of the old w3 default.
  // Never seed cache entries. Use the existing text widget otherwise.
  await page.evaluate(hasBottle=>{
    localStorage.setItem('warmth.home.duo','1');
    localStorage.setItem('warmth.bottle.home1','1');
    const list=[{id:'w1',k:'wx',sz:'s',p:0}];
    if(hasBottle)list.push({id:'w5',k:'bottle',sz:'s',p:0});
    localStorage.setItem('warmth.home.widgets',JSON.stringify({v:1,seq:6,list}));
  },bottle);
}

export async function prepare(page,old){
  const names=['yw-shell-'+old,'yw-pages-'+old];
  const cached=files=>page.evaluate(async({names,files})=>{
    const keys=[];
    for(const p of files)for(const cacheName of names){
      if((await caches.match('/'+p,{cacheName}))?.ok){keys.push(p);break;}
    }
    return keys;
  },{names,files});
  assert.deepEqual(await cached(groups.shortcuts),[],'unused apps must not be preloaded');
  const frame=await home(page);
  await frame.waitForFunction(()=>!!window.WBCore,null,{timeout:15000});
  await page.evaluate(({config,key,loc})=>{
    const city={name:'測試市',lat:0,lon:0};
    const fixture={at:Date.now()-45*60000,err:'offline',data:{
      cur:{code:1,temp:21,isDay:true,wind:2,precip:0},hourly:[],daily:[],off:0
    }};
    localStorage.setItem(config,JSON.stringify({src:'real',city,refresh:30}));
    localStorage.setItem(key,JSON.stringify({[loc]:fixture}));
  },await frame.evaluate(()=>({config:WBCore.CFG_KEY,key:WBCore.WX_KEY,loc:WBCore.locKey({name:'測試市',lat:0,lon:0})})));
  const sample=await localWeather(frame);
  assert.equal(sample.offline,false);
  await loadBottle(frame);
  await openShortcuts(page);
  // Home requests the active island stylesheet on idle. A late response
  // can otherwise grow the old cache *during* the interruption check.
  // Let the old version finish its own request, without priming the cache.
  await page.waitForFunction(async cacheName=>{
    const skins=window.WarmthIslandSkins;
    if(!skins || !window.WarmthIsland?.enabled())return true;
    const {id}=skins.current();
    if(!id)return true;
    if(!skins.ready(id))return false;
    const hit=await caches.match('/os/island-skins/'+id+'.css',{cacheName});
    return !!hit?.ok;
  },names[0],{timeout:20000});
  // Older versions ran the tile in the page and did not ship a worker.
  const previousPaths=paths.filter(path=>path!=='/'+worker);
  await page.waitForFunction(async({names,paths})=>{
    for(const path of paths){
      const hits=await Promise.all(names.map(cacheName=>caches.match(path,{cacheName})));
      if(!hits.some(r=>r?.ok))return false;
    }
    return true;
  },{names,paths:previousPaths},{timeout:12000});
  if(!bottle)assert.deepEqual(await cached([driver,worker]),[]);
  return {bottle,sample,files:previousPaths.length};
}

export async function verify(page,build,auditCache,disconnect=false){
  const frame=await home(page);
  const sample=await localWeather(frame);
  // The socket-drop fixture deliberately keeps navigator.onLine true.
  // Both modes must show offline weather from the saved snapshot and
  // transfer zero bytes through the end of checkChat().
  assert.equal(sample.offline,!disconnect);
  console.log('✓ 裝置離線狀態符合測試情境',disconnect?'連線中斷，瀏覽器仍顯示在線':'瀏覽器離線');
  await loadBottle(frame);
  const check=await auditCache(paths);
  assert.deepEqual(check.absent,[]);
  assert.deepEqual(check.skipped,[]);
  assert.equal(Object.keys(check.hashes).length,paths.length);
  if(!bottle)assert.deepEqual((await auditCache(['/'+driver,'/'+worker])).absent.sort(),['/'+driver,'/'+worker].sort());
  await openShortcuts(page);
  // A lost file must make the worker report unavailable, even if a different
  // cache still contains a copy. Restore exactly the original test response.
  const availability=await page.evaluate(async build=>{
    const ask=()=>new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timeout=setTimeout(()=>{channel.port1.close();reject(Error('Worker timeout'));},3000);
      channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data);};
      navigator.serviceWorker.controller.postMessage({type:'yw-shortcuts-ready'},[channel.port2]);
    });
    const file='/os/shortcuts-page.js';
    const shell=await caches.open('yw-shell-'+build);
    const saved=await shell.match(file);
    if(!saved?.ok)throw Error('No installed shortcut module');
    const spare=await caches.open('test-unrelated');
    const result=[await ask()];
    try{
      await spare.put(file,saved.clone());
      await shell.delete(file);
      result.push(await ask());
    }finally{
      await shell.put(file,saved);
      await caches.delete('test-unrelated');
    }
    result.push(await ask());
    return result;
  },build);
  assert.deepEqual(availability,[true,false,true]);
  return {bottle,sample,hashes:check.hashes,availability};
}
