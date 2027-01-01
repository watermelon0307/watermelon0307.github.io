// A cold module download must not use up the rule execution budget.
// No production profile, model, browser-wide stubs or external requests.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const engine=await readFile(new URL('../../os/world-engine.js',import.meta.url),'utf8');
let mode='import', loads=0;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const {page,browser,srv,base}=await localBrowser(undefined,[],{
  async serve(_req,res,path,type){
    if(path==='check.html'){
      res.writeHead(200,{'content-type':type}).end('<!doctype html><title>世界書測試</title>');
      return true;
    }
    if(path==='os/vecmem.js'&&mode==='vectors')await pause(1050);
    if(path!=='os/world-engine.js')return false;
    const action=mode;
    loads++;
    if(action==='cold')await pause(1050);
    if(action==='bootTimeout')await pause(4500);
    // Simulate a worker that started but cannot finish. Never run a
    // deliberately expensive expression on a real user thread.
    const code=action==='blocked'?engine.replace(
      'self.postMessage(evaluateTurn(data,ctx,state,seed))',
      'await new Promise(()=>{})'
    ):engine;
    res.writeHead(200,{'content-type':type,'cache-control':'no-store'}).end(code);
    return true;
  }
});
try{
  await page.goto(base+'/check.html');
  await page.evaluate(async()=>{
    const {prepareTurn}=await import('/os/world-engine.js');
    const count=window.count={started:0,stopped:0,posted:0};
    window.Worker=class extends Worker{
      constructor(...args){super(...args);count.started++}
      postMessage(...args){count.posted++;return super.postMessage(...args)}
      terminate(){count.stopped++;super.terminate()}
    };
    window.run=async mode=>{
      const plan=prepareTurn({budget:2048,books:[{enabled:true,entries:[
        {id:'port',title:'港口',enabled:true,regex:true,keys:'星港',content:'搭船'},
        {id:'foreign',character:'else',enabled:true,constant:true,content:'另一個角色'},
        ...(mode==='vectors'?[{id:'meaning',enabled:true,semantic:true,keys:'午餐',content:'午休'}]:[])
      ]}]},{character:'role',conversation:'room'});
      const ac=new AbortController();
      if(mode==='pre')ac.abort();
      const start=performance.now();
      let out;
      try{
        const p=plan.evaluate([{source:'使用者',text:'星港'}],3,ac.signal);
        if(mode==='cancel')ac.abort();
        const result=await p;
        out={ids:result.active.map(r=>r.id)};
      }catch(e){out={error:e.name,detail:e.message}}
      return {...out,...count,ms:Math.round(performance.now()-start)};
    };
  });
  const run=async action=>{
    mode=action;
    const r=await page.evaluate(action=>run(action),action);
    assert.equal(r.started,r.stopped,action+' must dispose its worker once');
    assert.equal(r.started,r.posted,action+' must post the scoped input exactly once');
    console.log(action,r.ms+' ms',r.error||r.ids);
    return r;
  };
  for(const action of ['cold','vectors']){
    const before=loads;
    const r=await run(action);
    assert.deepEqual(r.ids,['port'],action+' missed rule '+(r.detail||''));
    assert.equal(loads,before+1);
    assert.ok(r.ms>=950,'fixture must be slower than the expression watchdog');
  }
  const pending=await run('cancel');
  assert.equal(pending.error,'AbortError');
  const aborted=await run('pre');
  assert.equal(aborted.error,'AbortError');
  assert.equal(aborted.started,pending.started);
  const blocked=await run('blocked');
  assert.match(blocked.detail,/正則運算逾時/);
  assert.ok(blocked.ms>=750);
  assert.match((await run('bootTimeout')).detail,/啟動逾時/);
  assert.deepEqual((await run('retry')).ids,['port']);
  // WebViews without a MessageChannel must still isolate regular expressions.
  await page.evaluate(()=>{window.MessageChannel=undefined});
  assert.deepEqual((await run('legacy')).ids,['port']);
}finally{
  await browser.close();
  srv.close();srv.closeAllConnections();
}
