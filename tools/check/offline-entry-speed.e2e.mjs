// Real worker and production HTML. Scripts are deliberately disabled by
// the local response so this measures document delivery, not UI readiness.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';

const src=await readFile(new URL('../../sw.js',import.meta.url),'utf8');
const key='yw-shell-'+src.match(/const VERSION = "([^"]+)"/)[1];
const paths=['index.html','os/Home.dc.html','os/Main.dc.html'];
const html=new Map(await Promise.all(paths.map(async path=>[path,await readFile(new URL('../../'+path,import.meta.url))])));
const network=[];
let priming='',active=false;
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',
  async serve(req,res,path){
    if(path==='ready.html'){res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>準備</title>');return true;}
    if(!html.has(path))return false;
    const data=Buffer.from(html.get(path));
    const headers={'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'",
      'Cache-Control':'max-age=600',Vary:'Accept-Encoding',ETag:'"entry-1"'};
    if(active && !priming){
      network.push(path);
      if(req.headers['if-none-match']==='"entry-1"'){
        await new Promise(resolve=>setTimeout(resolve,230));
        res.writeHead(304,headers).end();return true;
      }
    }
    if(priming==='expired')headers.Age='90';
    if(priming==='old-date')headers.Date=new Date(Date.now()-90000).toUTCString();
    if(priming==='no-cache')headers['Cache-Control']='no-cache, max-age=600';
    if(priming==='variant')headers.Vary='Accept-Language';
    if(priming==='modified')data[data.length-1]^=1; // same byte count and ETag, different content
    res.writeHead(200,headers).end(data);return true;
  }
});
try{
  // Browser request routing forces cache:reload on every Chromium navigation.
  // These local HTML documents disallow all subresources via CSP.
  await context.unrouteAll();
  await page.goto(base+'/ready.html');
  await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});
  await page.goto(base+'/ready.html?active');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const prime=async(mode,files=paths)=>{
    priming=mode;
    await page.evaluate(async({key,files})=>{
      const bucket=await caches.open(key);
      for(const file of files){
        const url='/'+file;
        const res=await fetch(url,{cache:'no-store'});
        if(!res.ok)throw Error('missing fixture file');
        await bucket.put(url,res);
      }
    },{key,files});
    priming='';
  };
  await prime('fresh');active=true;
  const tab=await context.newPage();
  let n=0;
  const visit=async(path,reload=false)=>{
    const start=performance.now();
    const res=await (reload?tab.reload({waitUntil:'domcontentloaded'}):tab.goto(base+'/'+path+'?from=intro&round='+(++n),{waitUntil:'domcontentloaded'}));
    const ms=Math.round(performance.now()-start);
    assert.equal(res.status(),200);assert.equal(res.fromServiceWorker(),true);
    return ms;
  };
  const samples=[];
  for(let i=0;i<2;i++)for(const path of paths)samples.push(await visit(path));
  console.log(JSON.stringify({engine:browser.browserType().name(),samples,checks:network.length}));
  assert.deepEqual(network,[],'same-build fresh documents do not wait on repeated validators');
  await visit(paths.at(-1),true);
  assert.deepEqual(network,[paths.at(-1)],'reload is always revalidated');
  for(const reason of ['expired','old-date','no-cache','variant','modified']){
    await prime(reason);
    network.length=0;
    for(const path of paths)await visit(path);
    assert.deepEqual(network,paths,reason+': require validation');
  }
  console.log('✓ reload, origin age, date, cache directives, variants and altered HTML');
}finally{await browser.close();srv.close();}
