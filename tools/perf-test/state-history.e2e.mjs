// Real IndexedDB. No app startup, backend or user data. Exercise the storage
// path in isolation before the browser-level gallery regression.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.route(base+'/state-history',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>History fixture</title>'}));
  await page.goto(base+'/state-history');
  await page.addScriptTag({url:base+'/os/state-engine.js'});
  const baseline=process.env.STATE_BASELINE==='1';
  const result=await page.evaluate(async before=>{
    const ws=WarmthState,id='role',n=4096,step=1200000,first=Date.now()-n*step;
    const checks=[];
    function check(ok,name){if(!ok)throw Error(name);checks.push(name)}
    const database=await new Promise((resolve,reject)=>{
      const q=indexedDB.open('warmth-state',1);
      q.onupgradeneeded=()=>q.result.createObjectStore('snaps',{keyPath:'k'}).createIndex('cid','cid');
      q.onsuccess=()=>resolve(q.result);
      q.onerror=()=>reject(q.error);
    });
    const write=transaction=>new Promise((resolve,reject)=>{
      const t=database.transaction('snaps','readwrite');
      t.oncomplete=resolve;t.onabort=()=>reject(t.error);
      transaction(t.objectStore('snaps'));
    });
    const add=(s,cid,i)=>{
      const at=first+step*i;
      s.put({cid,k:cid+'|'+String(at).padStart(14,'0'),at,v:Array.from({length:24},(_,j)=>(i+j)%101),why:'本機回歸',sv:2});
    };
    await write(store=>{
      for(let i=0;i<n;i++)add(store,id,i);
      add(store,'peer',2);
    });
    const valid=(arr,start,count)=>arr.length===count&&arr.every((s,i)=>s.cid===id&&s.at===first+step*(i+start)&&s.v[0]===(i+start)%101);
    check((await ws.latest(id)).at===first+(n-1)*step,'latest');
    const p=IDBObjectStore.prototype,all=p.getAll,cursor=p.openCursor;
    let callbacks=0,maxRows=0,interrupt=false;
    function watch(q){
      q.addEventListener('success',()=>{
        callbacks++;
        if(Array.isArray(q.result))maxRows=Math.max(maxRows,q.result.length);
        if(interrupt&&callbacks===2)q.transaction.abort();
      });
      return q;
    }
    p.getAll=function(...a){return watch(all.apply(this,a))};
    p.openCursor=function(...a){return watch(cursor.apply(this,a))};
    const samples=[];
    try{
      for(let trial=0;trial<3;trial++){
        callbacks=maxRows=0;
        const t=performance.now(),rows=await ws.history(id,first,first+(n-1)*step);
        const ms=+(performance.now()-t).toFixed(1);
        samples.push({ms,callbacks,maxRows});
        check(valid(rows,0,n),'ordered full range '+trial);
        check(before?callbacks===n+1:callbacks===n/128&&maxRows===128,'bounded batch '+trial);
      }
      for(const length of [1,127,128,129,256,257]){
        const start=21;
        const rows=await ws.history(id,first+start*step,first+(start+length-1)*step);
        check(valid(rows,start,length),'inclusive range '+length);
      }
      check(!(await ws.history('missing')).length,'empty');
      if(!before){
        p.getAll=undefined;
        check(valid(await ws.history(id,first,first+step*4),0,5),'legacy cursor');
        p.getAll=function(...a){return watch(all.apply(this,a))};
        callbacks=0;interrupt=true;
        const stopped=await ws.readHistory(id,first).then(()=>false,()=>true);
        check(stopped&&callbacks===2,'strict read rejects aborted second page');
        callbacks=0;
        check((await ws.history(id,first)).length===0,'chart never returns a partial list');
        interrupt=false;
        await write(store=>{add(store,id+'|2',0);add(store,id+'|x',1)});
        check(valid(await ws.history(id),0,n),'prefix isolation');
        check((await ws.latest(id)).cid===id,'latest owner');
        await ws.event(id,{kind:'chat',capture:false});
        await ws.event('peer',{kind:'chat',capture:false});
        const denied=await ws.clearHistory(id,()=>false).then(()=>false,()=>true);
        check(denied&&valid(await ws.history(id),0,n),'denied');
        const del=p.delete;
        let aborted=false;
        p.delete=function(...a){
          const q=del.apply(this,a);
          if(!aborted){aborted=true;this.transaction.abort()}
          return q;
        };
        let failed;
        try{failed=await ws.clearHistory(id,()=>true).then(()=>false,()=>true)}finally{p.delete=del}
        check(failed&&aborted&&valid(await ws.history(id),0,n)&&ws.events(id).length===1,'failed delete retained all');
        const saved=await ws.clearHistory(id,()=>true);
        check(saved.eventsRemoved&&(await ws.history(id)).length===0&&ws.events(id).length===0,'confirmed delete');
        for(const other of ['peer',id+'|2',id+'|x']){
          check((await ws.history(other)).length===1,'preserved '+other);
        }
        check(ws.events('peer').length===1,'preserved peer events');
      }
    }finally{p.getAll=all;p.openCursor=cursor;database.close()}
    return {n,samples,checks};
  },baseline);
  assert.deepEqual(errors,[]);
  console.log({samples:result.samples,checks:result.checks.length});
  if(process.env.STATE_OUT)writeFileSync(process.env.STATE_OUT,JSON.stringify({engine:browser.version(),baseline,...result,errors},null,2)+'\n');
}finally{await browser.close();srv.close();}
