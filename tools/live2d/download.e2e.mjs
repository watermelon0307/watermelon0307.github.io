// Local bytes exercise the public preload API, not a model or renderer.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser(undefined,[],{serve(req,res,path){
  if(path!=='assets.html')return false;
  res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end('<!doctype html><title>Asset transfer</title>');
  return true;
}});
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/assets.html');
  await page.addScriptTag({url:base+'/os/l2d.js'});
  await page.evaluate(()=>{
    window.L=YWLive2D;
    window.times={},window.readers={},window.stops={},window.held=new Set();
    window.stage=s=>({type:'live2d',model:location.origin+'/'+s+'/map.json'});
    window.spec={version:'2',model:'map.json',moc:{path:'source.moc3'},
      textures:{default:'std',tiers:{std:{files:['sheet.webp']}}},
      files:[{path:'map.json',bytes:2},{path:'source.moc3',bytes:4},{path:'sheet.webp',bytes:3}]};
    window.fetch=async(input,o)=>{
      const name=new URL(input).pathname.slice(1);
      times[name]=(times[name]||0)+1;
      if(name.endsWith('/profile.json'))return Response.json(spec);
      if(name.endsWith('/map.json'))return new Response('{}');
      if(name.endsWith('/sheet.webp'))return new Response('abc');
      if(!name.endsWith('/source.moc3'))throw Error('unknown file');
      if(!held.has(name))return new Response('1234');
      const body=new ReadableStream({
        start(controller){
          controller.enqueue(Uint8Array.of(1,2));
          const blocked={controller,signal:o.signal};
          (readers[name] ||= []).push(blocked);
        },
        cancel(){stops[name]=(stops[name]||0)+1;}
      });
      return new Response(body);
    };
    window.begin=name=>{
      const key=name+'/source.moc3';
      held.add(key);
      const transactions=[];
      const run=broken=>{
        const controller=new AbortController();
        const row={controller,events:[]};
        transactions.push(row);
        row.result=L.preload(stage(name),{signal:controller.signal,onProgress:ev=>{
          row.events.push([ev.loaded,ev.total,ev.file]);
          if(broken&&ev.file==='source.moc3')throw Error('subscriber left');
        }}).then(()=>'ok',e=>e.name==='AbortError'?'cancel':e.reason||e.message);
        return row;
      };
      const release=extra=>{
        held.delete(key);
        for(const t of readers[key]){
          if(t.signal.aborted&&stops[key])continue;
          t.controller.enqueue(new Uint8Array(extra));
          t.controller.close();
        }
      };
      const results=()=>Promise.all(transactions.map(row=>row.result));
      window.scene={key,run,transactions,release,results};
    };
  });
  const first=async name=>{
    await page.evaluate(name=>{begin(name);scene.run();},name);
    await page.waitForFunction(()=>scene.transactions[0].events.some(([n])=>n===4));
  };
  await first('same');
  await page.evaluate(()=>{scene.run();scene.run(true);scene.run();});
  await page.waitForFunction(()=>scene.transactions.every(r=>r.events.some(([n])=>n===4)));
  const reuse=await page.evaluate(async()=>{
    const {key,transactions:rows,release,results}=scene;
    rows[0].controller.abort();
    const alive=readers[key].some(t=>!t.signal.aborted);
    const prior=rows[0].events.length;
    release(2);
    const outcome=await Promise.race([results(),new Promise(ok=>setTimeout(()=>ok('blocked'),6000))]);
    const valid=rows.filter((_,i)=>i===1||i===3).every(({events:e})=>
      e.at(-1)[0]===9&&e.every(([n,total],i)=>total===9&&n<=total&&(!i||n>=e[i-1][0])));
    return {outcome,alive,valid,quiet:prior===rows[0].events.length,
      counts:Object.values(times),files:(await L.cache.usage(stage('same'))).files};
  });
  assert.deepEqual(reuse,{outcome:['cancel','ok','subscriber left','ok'],alive:true,valid:true,quiet:true,counts:[1,1,1,1],files:4});

  for(const action of ['abort','clear','owner']){
    await first(action);
    const result=await page.evaluate(async name=>{
      const {key,transactions,results}=scene;
      if(name==='abort')transactions[0].controller.abort();
      if(name==='clear')await L.cache.clear(stage(name));
      if(name==='owner')document.dispatchEvent(new Event('yw:owner-leaving'));
      const out=await Promise.race([results(),new Promise(ok=>setTimeout(()=>ok('blocked'),1500))]);
      const lost=readers[key].every(t=>t.signal.aborted);
      if(!lost)scene.release(2);
      await results();
      const count=(await L.cache.usage(stage(name))).files;
      held.delete(key);
      await L.preload(stage(name));
      const after=(await L.cache.usage(stage(name))).files;
      return {out,lost,cancelled:stops[key],count,after,tries:times[key]};
    },action);
    assert.deepEqual(result,{out:['cancel'],lost:true,cancelled:1,count:action==='clear'?0:2,after:4,tries:2});
  }

  await first('oversize');
  const overflow=await page.evaluate(async()=>{
    const {key,results}=scene;
    const source=readers[key][0].controller;
    source.enqueue(Uint8Array.of(3,4,5));
    const out=await Promise.race([results(),new Promise(ok=>setTimeout(()=>ok('blocked'),1500))]);
    if(out==='blocked')source.close();
    held.delete(key);
    const before=await L.cache.has(stage('oversize'));
    await L.preload(stage('oversize'));
    return {out,before,after:await L.cache.has(stage('oversize')),cancelled:stops[key]};
  });
  assert.deepEqual(overflow,{out:['load'],before:false,after:true,cancelled:1});

  const limited=await page.evaluate(async()=>{
    const put=L._store.put;
    try{
      L._store.put=async function(url,...args){
        if(new URL(url).pathname==='/full/sheet.webp')return false;
        return put.call(this,url,...args);
      };
      return await L.preload(stage('full')).then(()=>'ok',e=>e.reason);
    }finally{L._store.put=put;}
  });
  assert.equal(limited,'cache');
  await page.evaluate(async()=>{await L.preload(stage('full'));await L.cache.clear();});
  assert.deepEqual(errors,[]);
  console.log('✓ four callers, one transfer per file, isolated cancellation, owner exit, clear, oversized response and retry');
}finally{await browser.close();srv.close();}
