// Upgrades of disposable packs must leave an offline copy during failures.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,base,srv}=await localBrowser(undefined,[],{serve(req,res,path){
  if(path==='storage.html'){
    res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Stage cache</title>');
    return true;
  }
}});
const errors=[];
async function host(backend){
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/storage.html');
  await p.evaluate(kind=>{
    if(kind==='idb')Object.defineProperty(window,'caches',{value:undefined});
    window.indexKey='warmth.l2d.cache';
    window.stage=path=>({type:'live2d',model:location.origin+path+'map.json'});
    window.main=stage('/model/');

    window.spec={version:'1',model:'map.json',moc:{path:'shape.moc3'},files:[
      {path:'map.json',bytes:2},{path:'shape.moc3',bytes:1},{path:'art/texture.webp',bytes:3}
    ],textures:{default:'std',tiers:{std:{files:['art/texture.webp']}}}};
    window.offline=false;
    window.fetch=async path=>{
      if(offline)throw Error('offline');
      const file=new URL(path).pathname.split('/').at(-1);
      if(file==='profile.json' && window.damage)return new Response(damage);
      if(file==='profile.json')return Response.json(spec);
      if(file==='map.json')return new Response('{}');
      if(file==='shape.moc3')return new Response('m');
      if(file==='texture.webp'){
        if(window.lost)throw Error('disconnected');
        if(window.pause)await new Promise(resolve=>{window.resume=resolve;});
        return new Response('abc');
      }
      throw Error('unexpected file');
    };
  },backend);
  await p.addScriptTag({url:base+'/os/l2d.js'});
  await p.evaluate(()=>{
    window.L=YWLive2D;
    window.prefix=location.origin+'/model/';
    window.saved=async()=>JSON.parse(await (await L._store.get(prefix+'profile.json')).text()).version;
    window.deactivate=()=>document.dispatchEvent(new Event('yw:owner-leaving'));
    window.load=async version=>{
      deactivate();
      if(version)spec.version=version;
      return L.preload(main).then(()=>'ok',e=>e.reason||'error');
    };
  });
  return p;
}
try{
  for(const kind of ['cache','idb']){
    const a=await host(kind);
    assert.equal(await a.evaluate(()=>load('10')),'ok');
    const failure=await a.evaluate(async()=>{
      lost=true;
      const partial=await load('2');
      const old=await saved();
      offline=true;
      const retry=await L.preload(main).then(()=>'ok',()=>'error');
      const version=(await L.profile(main)).version;
      return {partial,old,retry,version};
    });
    assert.notEqual(failure.partial,'ok');
    assert.deepEqual([failure.old,failure.retry,failure.version],['10','ok','10'],kind+' interrupt and retry offline');
    // A restart must also resolve the old version from storage.
    const b=await host(kind);
    const recovery=await b.evaluate(async()=>{
      offline=true;
      const restart=await load();
      offline=false;
      const malformed=[];
      for(const body of ['{','[]','{}','null','{"version":7,"moc":{}}']){
        window.damage=body;
        malformed.push(await load());
      }
      delete window.damage;
      const old=await saved();
      const v=await load('1');
      return {restart,malformed,old,v,now:await saved(),former:!!await L._store.get(prefix+'map.json?v=10')};
    });
    assert.deepEqual(recovery,{restart:'ok',malformed:Array(5).fill('ok'),old:'10',v:'ok',now:'1',former:false});
    const quota=await b.evaluate(async()=>{
      const store=L._store,put=store.put;
      store.put=function(url,...rest){
        if(url===prefix+'profile.json')return Promise.resolve(false);
        return put.call(store,url,...rest);
      };
      let status;
      try{status=await load('3');}finally{store.put=put;}
      offline=true;
      const recover=await load();
      return {status,recover,current:await saved()};
    });
    assert.deepEqual(quota,{status:'cache',recover:'ok',current:'1'});
    // Tab A sees v4, B installs v5 before v4 material arrives.
    await a.evaluate(()=>{
      offline=false;lost=false;window.pause=true;
      window.upgrade=load('4');
    });
    await a.waitForFunction(()=>window.resume!==undefined);
    assert.equal(await b.evaluate(()=>{offline=false;return load('5');}),'ok');
    const after=await a.evaluate(async()=>{
      resume();
      const result=await upgrade;
      offline=true;
      const ready=await load();
      return {result,ready,current:await saved()};
    });
    assert.deepEqual(after,{result:'cache',ready:'ok',current:'5'});
    const completeness=await b.evaluate(async()=>{
      let requests=0;
      const send=window.fetch;
      window.fetch=async(...args)=>{requests++;return send(...args);};
      const check=async()=>{deactivate();return L.cache.has(main);};
      const all=await check();
      const tile=prefix+'art/texture.webp?v=5';
      await L._store.del([tile]);
      const missing=await check();
      await L._store.put(tile,new Blob(['x']),prefix);
      const damaged=await check();
      await L._store.put(tile,new Blob(['abc']),prefix);
      const repaired=await check();
      await L.cache.clear();
      const empty=await check();
      return {all,missing,damaged,repaired,empty,requests,files:(await L.cache.usage()).files};
    });
    assert.deepEqual(completeness,{all:true,missing:false,damaged:false,repaired:true,empty:false,requests:0,files:0});
    await b.close();
    await a.close();
    console.log(kind,'retained offline version after interrupted, invalid, refused and out-of-order updates');
  }
  assert.deepEqual(errors,[]);
}finally{await context.close();await browser.close();srv.close();}
