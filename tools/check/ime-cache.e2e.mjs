// A real on-demand dictionary, in a clean loopback-only browser profile.
// Only bundled public word data is read. No account or typed text.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {waitForRead} from './wait-for-read.mjs';
import {localBrowser} from './browser-fixture.mjs';

const data=await readFile(new URL('../../os/ime/data/hw.bin',import.meta.url));
const wrong=await readFile(new URL('../../os/ime/data/ja.bin',import.meta.url));
const endpoint='/os/ime/data/hw.bin?v=';
let reply='ok', calls=0;
const {browser,page,srv,base}=await localBrowser(undefined,[],{
  serve(req,res,path){
    if(path==='keyboard-cache.html'){
      res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>dictionary</title>');
      return true;
    }
    if(path!=='os/ime/data/hw.bin')return false;
    calls++;
    res.writeHead(reply==='partial'?206:reply==='down'?503:200,{'content-type':'application/octet-stream','cache-control':'no-store'});
    res.end(reply==='wrong'?wrong:reply==='html'?'<html>error</html>':data);
    return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(base+'/keyboard-cache.html');
  await page.evaluate(async root=>{
    window.dict=await caches.open('yw-ime-data');
    window.url=v=>root+v;
    window.keyList=async()=>(await dict.keys()).map(k=>k.url.split('?v=')[1]).sort();
  },base+endpoint);

  async function load(version,kind='ok',fresh=true){
    reply=kind;
    if(fresh)await page.addScriptTag({url:base+'/os/ime/ime.js'});
    return page.evaluate(async version=>{
      const ime=window.WarmthIME;
      ime.DATA_VER.hw=String(version);
      const results=await Promise.allSettled(Array.from({length:12},()=>ime.fetchData('hw')));
      if(results.every(x=>x.status==='rejected'))return 'failed';
      if(results.every(x=>x.status==='fulfilled'&&x.value===results[0].value&&
        x.value.meta.kind==='hw'&&x.value.s.code.length===9574))return 'ok';
      return 'unexpected data';
    },version);
  }
  async function stored(v){
    await waitForRead(page,async({v,bytes})=>{
      const r=await dict.match(url(v));
      return !!r&&(await r.arrayBuffer()).byteLength===bytes;
    },{v,bytes:data.length});
  }
  const keys=()=>page.evaluate(()=>keyList());
  assert.equal(await load(1),'ok');
  await stored(1);
  assert.equal(calls,1);
  assert.equal(await load(1,'down'),'ok');
  assert.equal(calls,1);
  console.log('PASS single download, second engine reads the same cache');

  for(const kind of ['html','wrong','partial','down']){
    const n=calls;
    assert.equal(await load(2,kind),'failed',kind);
    assert.equal(calls,n+1);
    assert.deepEqual(await keys(),['1']);
  }
  assert.equal(await load(2,'ok',false),'ok');
  await stored(2);
  assert.deepEqual(await keys(),['1','2']);
  console.log('PASS interrupted, wrong and partial downloads leave the previous version readable');

  await page.evaluate(()=>dict.put(url(2),new Response('incomplete')));
  const n=calls;
  assert.equal(await load(2,'down'),'failed');
  assert.equal(calls,n+1);
  assert.equal(await load(2,'ok',false),'ok');
  await stored(2);
  assert.equal(calls,n+2);
  await page.evaluate(()=>dict.put(url(2),new Response('incomplete')));
  assert.equal(await load(2),'ok');
  await stored(2);
  assert.equal(calls,n+3,'12 concurrent readers share one repair');
  console.log('PASS one repair per attempt, including retry after a network error');

  assert.equal(await load(3),'ok');
  await stored(3);
  await waitForRead(page,async()=>(await keyList()).join(',')==='2,3');
  assert.equal(await load(1),'ok');
  await stored(1);
  assert.equal(await load(3,'down'),'ok');
  assert.deepEqual(await keys(),['1','2','3']);
  assert.equal(await load(4),'ok');
  await stored(4);
  await waitForRead(page,async()=>(await keyList()).join(',')==='3,4');
  console.log('PASS one rollback version, an older tab cannot evict a newer dictionary');

  await page.evaluate(()=>{
    Cache.prototype.put=async()=>{throw new DOMException('Full','QuotaExceededError')};
  });
  assert.equal(await load(5),'ok');
  assert.deepEqual(await keys(),['3','4']);
  await page.evaluate(()=>{
    CacheStorage.prototype.open=async()=>{throw new DOMException('Disabled','SecurityError')};
  });
  assert.equal(await load(6),'ok');
  assert.deepEqual(await keys(),['3','4']);
  assert.deepEqual(errors,[]);
  console.log('PASS usable without cache writes or CacheStorage');
}finally{
  await browser.close();
  srv.close();
}
