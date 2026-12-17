// Interrupt Connect's real background probe between initialization and discovery.
// Only the loopback server is reachable. Credentials and session ids are synthetic.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const source=await readFile(new URL('../../os/mcp.js',import.meta.url),'utf8');
const observer=`
(() => {
  const watch=WMCP.watchServer;
  window.probeFinished=false;
  WMCP.watchServer=(service)=>{
    const probe=watch(service);
    if(!probe)return probe;
    const close=probe.close;
    probe.close=()=>{close();window.probeFinished=true;};
    return probe;
  };
})();`;
const errors=[];
let gate;
const world=await localBrowser(undefined,[],{async serve(req,res,path){
  if(path==='os/mcp.js'){
    res.writeHead(200,{'content-type':'text/javascript'}).end(source+observer);
    return true;
  }
  if(path==='probe'){
    res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>local probe</title>');
    return true;
  }
  if(path!=='fixture-service')return false;
  const current=gate;
  try{
    let body='';
    for await(const chunk of req)body+=chunk;
    const {method,id}=JSON.parse(body);
    current.methods.push(method);
    assert.ok(req.headers.authorization==='Bearer fixture-probe');
    if(method==='initialize'){
      current.start.resolve();
      await current.release.promise;
    }
    if(current.fail){res.writeHead(503).end();return true;}
    const result=method==='tools/list'?{tools:[{name:'books',inputSchema:{type:'object'}}]}:
      {capabilities:{tools:{}},protocolVersion:'2025-03-26',serverInfo:{name:'fixture'}};
    res.writeHead(200,{'content-type':'application/json','mcp-session-id':'fixture-next'})
      .end(JSON.stringify({jsonrpc:'2.0',id,result}));
  }catch(e){errors.push(e);res.writeHead(503).end();}
  return true;
}});
const {base,page,context}=world;
async function prepare(p){
  await p.goto(base+'/probe');
  for(const name of ['mcp-vault','mcp'])await p.addScriptTag({url:base+'/os/'+name+'.js'});
  await p.evaluate(()=>WMCPVault.ready);
}
try{
  const peer=await context.newPage();
  for(const p of [page,peer])p.on('pageerror',e=>errors.push(e));
  await prepare(peer);
  const initial=await peer.evaluate(async()=>{
    const row=await WMCP.saveSecure({id:'test',name:'本機模擬',via:'direct',transport:'http',
      protocol:'legacy',url:location.origin+'/fixture-service',authType:'bearer',on:true,
      auth:'fixture-probe',session:'fixture-previous',tools:[]});
    return row.vaultRef;
  });
  for(const mode of ['stop','peer','service','write','failure','success']){
    gate={start:Promise.withResolvers(),release:Promise.withResolvers(),methods:[],fail:mode==='failure'};
    await page.goto(base+'/os/Connect.html#mcp');
    let timer;
    try{
      await Promise.race([gate.start.promise,new Promise((_,no)=>{
        timer=setTimeout(()=>no(Error('no probe for '+mode)),6500);
      })]);
    }finally{clearTimeout(timer);}
    if(mode==='peer'||mode==='stop'){
      const target=mode==='peer'?peer:page;
      await target.evaluate(()=>{WMCP.stop(true);WMCP.stop(false);});
    }else if(mode==='service'){
      await page.evaluate(()=>{
        const s=WMCP.server('test');
        WMCP.putServer({...s,on:false});
        WMCP.putServer({...s,on:true});
      });
    }else if(mode==='write'){
      const states=await page.evaluate(()=>{
        const write=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          if(k.includes('mcp-stopped.'))throw new DOMException('full','QuotaExceededError');
          return write.call(this,k,v);
        };
        const results=[WMCP.stop(true),WMCP.stopped(),WMCP.stop(false),WMCP.stopped()];
        Storage.prototype.setItem=write;
        return [...results,WMCP.stop(false),WMCP.stopped()];
      });
      assert.deepEqual(states,[false,true,false,true,true,false]);
    }
    if(!['success','failure'].includes(mode))await page.waitForFunction(()=>window.probeFinished);
    gate.release.resolve();
    await page.waitForFunction(()=>window.probeFinished);
    const state=await page.evaluate(initial=>{
      const s=WMCP.server('test');
      return {unchanged:s.vaultRef===initial,previous:s.session==='fixture-previous',failed:!!s.err,
        discovered:s.tools.some(t=>t.name==='books'),ready:s.on && !s.locked && !WMCP.stopped()};
    },initial);
    if(mode==='success'){
      assert.deepEqual(gate.methods,['initialize','notifications/initialized','tools/list']);
      assert.deepEqual(state,{unchanged:false,previous:false,failed:false,discovered:true,ready:true});
    }else{
      assert.deepEqual(gate.methods,['initialize']);
      assert.deepEqual(state,{unchanged:true,previous:true,failed:mode==='failure',discovered:false,ready:true});
    }
    console.log('✓',mode,gate.methods.join(' → '));
    await page.goto(base+'/probe');
  }
  assert.deepEqual(errors,[]);
}finally{
  gate?.release.resolve();
  await world.browser.close();
  world.srv.close();
}
