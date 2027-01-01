// Exercise the production worker on loopback, using the site's public
// cache policy, real local files and an artificially old first response.
// Counts describe these eight files only, not a site's overall speed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
const paths=['index.app.css','warmth-os.css','os/bridge.css','os/desk.js',
  'os/bridge.js','os/adapters.js','os/icons.js','os/statusbar.js'];
const get=path=>readFile(new URL('../../'+path,import.meta.url));
const files=new Map(await Promise.all(paths.map(async path=>{
  const body=await get(path), hash=createHash('sha256').update(body).digest('hex');
  return [path,{body,hash,tag:'"'+hash+'"'}];
})));
const sw=await get('sw.js'), shell='yw-shell-'+sw.toString().match(/const VERSION = "([^"]+)"/)[1];
let seed=true;
const history=[];
const {page,browser,srv,base,context}=await localBrowser(undefined,[],{serviceWorkers:'allow',
  async serve(req,res,path){
    if(path==='sw.js'){
      res.writeHead(200,{'content-type':'text/javascript','Cache-Control':'no-cache'}).end(sw);
      return true;
    }
    if(path==='empty.html'||path==='offline.html'){
      res.writeHead(200,{'content-type':'text/html','Cache-Control':'no-cache'})
        .end('<!doctype html><link rel="icon" href="data:,"><title>Offline check</title>');
      return true;
    }
    const data=files.get(path);
    if(!data){res.writeHead(404).end();return true;}
    const match=req.headers['if-none-match']===data.tag;
    const code=match?304:200;
    const headers={'Cache-Control':'max-age=600','Age':'0','Vary':'Accept-Encoding',
      ETag:data.tag,Date:new Date(Date.now()-(seed?7200000:0)).toUTCString()};
    if(!match)headers['Content-Type']=path.endsWith('css')?'text/css':'application/javascript';
    res.writeHead(code,headers).end(match?null:data.body);
    if(!seed)history.push({path,code});
    return true;
  }
});
async function round(cache='default'){
  const start=history.length;
  const hashes=await page.evaluate(async({paths,cache})=>Promise.all(paths.map(async path=>{
    const res=await fetch('/'+path,{cache});
    if(!res.ok)throw Error('offline fixture '+res.status);
    const hash=await crypto.subtle.digest('SHA-256',await res.arrayBuffer());
    return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
  })),{paths,cache});
  assert.deepEqual(hashes,paths.map(path=>files.get(path).hash));
  return history.slice(start);
}
try{
  // Do not let a routing hook turn a default GET into a forced reload.
  await context.unrouteAll({behavior:'wait'});
  await page.goto(base+'/empty.html');
  await page.evaluate(async({paths,shell})=>{
    await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
    await navigator.serviceWorker.ready;
    const cache=await caches.open(shell);
    await cache.addAll(paths.map(path=>'/'+path));
  },{paths,shell});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  seed=false;
  const rounds=[];
  for(let i=0;i<4;i++)rounds.push(await round());
  console.log('Conditional requests for eight public files over four reads:',rounds.map(r=>r.length));
  assert.deepEqual(rounds[0].map(item=>item.path).sort(),[...paths].sort());
  assert.ok(rounds[0].every(item=>item.code===304));
  for(const other of rounds.slice(1))assert.deepEqual(other,[]);
  const refreshed=await round('reload');
  assert.deepEqual(refreshed.map(item=>item.path).sort(),[...paths].sort());
  console.log('Every response matched the file on disk. Manual reload requested all eight files.');
}finally{
  await browser.close();
  srv.closeAllConnections();
  srv.close();
}
