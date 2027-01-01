// Compare identical indexed device-cache snapshots. The cache only
// contains synthetic one-kilobyte entries, never a user model.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const basePath=process.argv[2];
if(!basePath)throw Error('Pass the baseline checkout directory');
const scripts=await Promise.all([resolve(basePath,'os/l2d.js'),new URL('../../os/l2d.js',import.meta.url)].map(p=>readFile(p,'utf8')));
const {browser,page,base,srv}=await localBrowser(undefined,[],{serve(req,res,path){
  if(path!=='count.html')return;
  res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Local asset count</title>');
  return true;
}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.goto(base+'/count.html');
  await page.evaluate(async()=>{
    const cache=await caches.open('warmth-l2d-v1'),ix={};
    const data=new Uint8Array(1024);
    for(let group=1;group<=4;group++){
      const dir=location.origin+'/test-'+group+'/';
      for(let i=0;i<32;i++){
        const url=dir+(i?'asset-'+i+'.bin':'profile.json');
        ix[url]={g:dir,b:data.length};
        await cache.put(url,new Response(data,{headers:{'Content-Length':String(data.length)}}));
      }
    }
    localStorage.setItem('warmth.l2d.cache',JSON.stringify(ix));
    window.rows=[];
  });
  for(const content of scripts){
    await page.addScriptTag({content});
    await page.evaluate(()=>{rows.push(YWLive2D);delete window.YWLive2D;});
  }
  const stats=await page.evaluate(async()=>{
    const original=Cache.prototype.match,raw=[[],[]];
    let n=0;
    Cache.prototype.match=function(...args){n++;return original.apply(this,args);};
    try{
      for(let i=0;i<22;i++){
        for(const k of i%2?[1,0]:[0,1]){
          n=0;
          const then=performance.now();
          const r=await rows[k].cache.usage();
          if(r.bytes!==131072||r.files!==128)throw Error('file or byte count changed');
          if(i>=2)raw[k].push({ms:performance.now()-then,n});
        }
      }
    }finally{Cache.prototype.match=original;}
    return raw;
  });
  for(const [i,set] of stats.entries()){
    const timings=set.map(r=>r.ms).sort((a,b)=>a-b);
    const quantile=f=>Math.round(timings[Math.ceil(f*timings.length)-1]*100)/100;
    console.log(JSON.stringify({variant:i?'candidate':'baseline',runs:set.length,reads:[...new Set(set.map(r=>r.n))],
      p50:quantile(.5),p75:quantile(.75),p95:quantile(.95)}));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
