// Local HTTP only. Cold app script and stylesheet 502/503/504, including
// the real versioned Connect script. No model or external service required.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {localBrowser,waitForPageState,goOffline,disconnectOrigin as disconnect} from './browser-fixture.mjs';
const root=new URL('../../',import.meta.url);
const src=await readFile(new URL('sw.js',root),'utf8');
const build=src.match(/^const VERSION = "([^"]+)"/m)[1];
const example=(await readFile(new URL('os/Connect.html',root),'utf8')).match(/src="(connect\.js\?v=[a-zA-Z0-9._-]+)"/)[1];
const connect='os/'+example;
const shell='yw-shell-'+build;
const control=process.env.ASSET_CONTROL==='1';

const paths=['os/chat-live.css','yw-tutorial.js',connect];
const codes=[502,504,503];
const calls=[],errors=[];
const initial=()=>({ok:false,style:false,ran:false});
const report={build,control,disconnect,calls,errors};
const content=await readFile(new URL('os/connect.js',root));
const actual=createHash('sha256').update(content).digest('hex');
const {page,context,browser,base,srv}=await localBrowser(undefined,[],{serviceWorkers:'allow',persistentWebKit:disconnect,
  async serve(req,res,path,type){
    if(path==='check.html'){
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>local</title>');
      return true;
    }
    const key=req.url.slice(1);
    const i=paths.indexOf(key);
    if(i<0)return false;
    const seen=calls.filter(x=>x.key===key).length;
    const status=seen?200:codes[i];
    calls.push({key,status,method:req.method,cookie:!!req.headers.cookie});
    if(!seen){res.writeHead(status,{'Content-Type':'text/plain'}).end('temporary failure');return true;}
    const body=i===0?'body{--recovered:1}':i===1?'window.__recovered=(window.__recovered||0)+1;':content;
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'public,max-age=600',ETag:'"known-good"'}).end(body);
    return true;
  }
});
report.browser=browser.version();
if(!process.env.CHECK_WEBKIT)report.chromium=report.browser;
page.on('pageerror',error=>errors.push(error.message.slice(0,128)));
try{
  await page.goto(base+'/check.html');
  await page.evaluate(async()=>{
    document.cookie='fixture=local; SameSite=Lax; path=/';
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const outcome=report.online=await page.evaluate(async paths=>{
    const css=document.createElement('link');css.rel='stylesheet';css.href=paths[0];
    const js=document.createElement('script');js.src=paths[1];
    function append(el){return new Promise(resolve=>{el.onload=()=>resolve(true);el.onerror=()=>resolve(false);document.head.append(el);});}
    const [style,ran,r]=await Promise.all([append(css),append(js),fetch(paths[2])]);
    const sum=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
    return {style:style&&getComputedStyle(document.body).getPropertyValue('--recovered').trim()==='1',
      ran:ran&&window.__recovered===1,ok:r.ok,status:r.status,
      sha:Array.from(new Uint8Array(sum),v=>v.toString(16).padStart(2,'0')).join('')};
  },paths);
  for(const [i,name] of paths.entries()){
    const subset=calls.filter(c=>c.key===name);
    assert.deepEqual(subset.map(c=>c.status),control?[codes[i]]:[codes[i],200]);
    assert.equal(subset[0].cookie,true);
    if(!control)assert.equal(subset[1].cookie,false);
    assert.ok(subset.every(c=>c.method==='GET'));
  }
  if(control){
    assert.deepEqual({style:outcome.style,ran:outcome.ran,ok:outcome.ok},initial());
    assert.equal(outcome.status,503);
  }else{
    assert.deepEqual(outcome,{style:true,ran:true,ok:true,status:200,sha:actual});
    await waitForPageState(page,async({paths,shell})=>{
      const c=await caches.open(shell);
      for(const p of paths)if(!(await c.match('/'+p))?.ok)return false;
      return true;
    },{paths,shell});
    await goOffline({page,context,srv});
    const offline=report.offline=await page.evaluate(async({paths,disconnect})=>{
      const output=[];
      for(const p of paths){
        const r=await fetch('/'+p,disconnect?{cache:'reload'}:{});
        const sum=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
        output.push({status:r.status,sha:Array.from(new Uint8Array(sum),v=>v.toString(16).padStart(2,'0')).join('')});
      }
      return output;
    },{paths,disconnect});
    assert.equal(offline.length,paths.length);
    assert.ok(offline.every(item=>item.status===200));
    const digest=body=>createHash('sha256').update(body).digest('hex');
    assert.deepEqual(offline.map(r=>r.sha),[
      digest('body{--recovered:1}'),digest('window.__recovered=(window.__recovered||0)+1;'),actual
    ]);
    assert.equal(calls.length,6);
  }
  assert.deepEqual(errors,[]);
  console.log('✓',control?'reproduced three temporary failures':'style applied, script ran once, exact Connect script available offline');
}finally{
  if(process.env.ASSET_OUT)await writeFile(process.env.ASSET_OUT,JSON.stringify(report,null,2)+'\n');
  await browser.close();
  if(srv.listening)srv.close();
}
