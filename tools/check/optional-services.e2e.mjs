// Public service code may be shared. The original account and request may not.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

const seen={stage:0,sdk:0,extensions:0};
let releaseStage,releaseKit;
const stage=new Promise(resolve=>{releaseStage=resolve;});
const kit=new Promise(resolve=>{releaseKit=resolve;});
await withAngel(async page=>{
  assert.deepEqual(seen,{stage:0,sdk:0,extensions:0});
  const active=await page.evaluate(async()=>{
    sim.now=Date.now()-86400000;
    angelAdd('harbor',{proactiveOff:true});
    const a=(await api('core/stage/actors')).find(row=>row.id==='harbor');
    await api('core/stage');
    window.doc={
      title:'岸邊',id:crypto.randomUUID(),version:0,rev:0,
      script:{format:'warmth.stage/1',roles:[{id:'r',name:'燈塔',part:'指路'}],
        scenes:[{id:'fog',title:'海霧',set:'coast',exit:'end',choices:[],
          lines:[{role:'r',text:'遠處有艘小船。',feeling:'happy'}]}]},
      cast:[{role:'r',cid:a.id,name:a.name,actorKey:a.actorKey,created:a.createdAt,look:''}]
    };
    return [!!window.YWStage,!!window.YWDevKit,!!window.YWExtensions];
  });
  assert.deepEqual(active,[false,false,false]);
  assert.deepEqual(seen,{stage:0,sdk:0,extensions:0});
  // Drop one response. Concurrent opens share even a failed attempt.
  const ext=()=>page.evaluate(async()=>Promise.all([1,2,3].map(async()=>{
    const r=await fetch('/api/core/extensions/log');
    return [r.status,await r.json()];
  })));
  assert.deepEqual(await ext(),Array(3).fill([503,{error:'unavailable'}]));
  assert.deepEqual(seen,{stage:0,sdk:1,extensions:1});
  await page.waitForFunction(()=>!!window.YWDevKit);
  const onKit=page.waitForRequest(/yw-extensions\.js/);
  const pending=ext();
  await onKit;
  const prev=await page.evaluate(()=>{
    const value=localStorage.getItem('yowen_session');
    localStorage.setItem('yowen_session',JSON.stringify({id:'different'}));
    return value;
  });
  releaseKit();
  assert.deepEqual(await pending,Array(3).fill([409,{error:'profile_changed'}]));
  await page.evaluate(value=>localStorage.setItem('yowen_session',value),prev);
  assert.deepEqual(await ext(),Array(3).fill([200,{rows:[],next:null}]));
  // An interrupted POST must not leave a new document in the database.
  const onStage=page.waitForRequest(/yw-stage\.js/);
  await page.evaluate(()=>{
    window.cancelStage=new AbortController();
    window.saveStage=fetch('/api/core/stage',{method:'POST',body:JSON.stringify(doc),
      signal:cancelStage.signal,headers:{'Content-Type':'application/json'}})
      .then(async r=>[r.status,await r.json()],e=>[0,e.name]);
  });
  await onStage;
  await page.evaluate(()=>cancelStage.abort());
  releaseStage();
  const reply=await page.evaluate(()=>saveStage);
  assert.ok(reply[0]===0 ? reply[1]==='AbortError' : reply[0]===409 && reply[1].error==='cancelled');
  const check=await page.evaluate(async()=>{
    const saved=()=>YWVecMemApp.db.all('SELECT doc FROM os_stage WHERE doc=?',doc.id).length;
    const before=saved();
    const row=await api('core/stage',doc);
    const read=await api('core/stage/'+doc.id);
    return {before,after:saved(),title:read.title,rev:row.rev,calls:sim.calls};
  });
  assert.deepEqual(check,{before:0,after:1,title:'岸邊',rev:1,calls:0});
  assert.deepEqual(seen,{stage:1,sdk:1,extensions:2});
},undefined,async page=>{
  await page.route(/\/yw-(stage|sdk|extensions)\.js(?:[?#].*)?$/,async route=>{
    const key=new URL(route.request().url()).pathname.split('yw-').pop().split('.')[0];
    seen[key]++;
    if(key==='extensions' && seen[key]===1)
      return route.fulfill({status:503,contentType:'text/plain',body:'try later',headers:{'Cache-Control':'no-store'}});
    if(key==='stage')await stage;
    if(key==='extensions')await kit;
    await route.continue();
  });
});
console.log('Optional services • cold start, partial retry, scope, abort and save passed');
