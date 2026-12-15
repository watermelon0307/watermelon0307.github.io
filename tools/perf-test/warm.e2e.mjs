// 用實際 service worker、冷快取與本站檔案，計算未壓縮 HTTP 回應內容。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const requests=[];
const baseline=process.env.BASELINE_SW;
const srv=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/probe') return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>SW</title>');
  const file=resolve(root,'.'+path);
  if(!file.startsWith(root)) return res.writeHead(403).end();
  try{
    let data=await readFile(file);
    if(path==='/sw.js'){
      if(baseline) data=await readFile(baseline);
      // 監聽實際 yw-warm 處理器完成，不改動預載清單與快取邏輯。
      data=Buffer.from(data.toString()+'\nself.addEventListener("message",e=>{if(e.data.type==="yw-warm") e.waitUntil(warming.then(()=>e.ports[0].postMessage("done")));});');
    }
    requests.push({path,bytes:data.length});
    res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream','content-length':data.length}).end(data);
  }catch{res.writeHead(404).end()}
});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
try{
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:'+srv.address().port+'/probe');
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  requests.length=0;
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    channel.port1.onmessage=()=>resolve();
    setTimeout(()=>reject(Error('warm timeout')),45000);
    navigator.serviceWorker.controller.postMessage({type:'yw-warm'},[channel.port2]);
  }));
  const manor=requests.filter(r=>r.path.includes('/os/manor/')||r.path.includes('/vendor/three/'));
  console.log({successful:requests.length,bytes:requests.reduce((n,r)=>n+r.bytes,0),manor:manor.length});
  for(const path of ['/index.app.js','/os/Home.dc.html','/os/Main.dc.html','/yw-sqlite.wasm']){
    assert.ok(await page.evaluate(async path=>!!await caches.match(path),path),path);
  }
  if(!baseline) assert.equal(manor.length,0);
  const paths=['/os/manor/houses/ocean-main.bin','/os/manor/houses/ocean-main.webp','/vendor/three/three.min.js'];
  const fetchSizes=()=>page.evaluate(paths=>Promise.all(paths.map(async path=>{
    const response=await fetch(path,{cache:'no-cache'});
    if(!response.ok) throw Error(path);
    return (await response.arrayBuffer()).byteLength;
  })),paths);
  const sizes=await fetchSizes();
  await page.waitForFunction(async paths=>(await Promise.all(paths.map(p=>caches.match(p)))).every(Boolean),paths);
  await context.setOffline(true);
  assert.deepEqual(await fetchSizes(),sizes);
  console.log('✓ core cached, on-demand assets available offline');
}finally{await browser.close();srv.close()}
