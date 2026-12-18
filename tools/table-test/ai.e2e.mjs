import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

// Intercept the provider boundary only. No third-party requests or charges.
await withAngel(async page=>{
  const result=await page.evaluate(async()=>{
    angelAdd('reader',{persona:'喜歡散步',secrets:[{text:'PRIVATE_MARKER'}]});
    const ai=await import('/os/table/performer.mjs');
    const log=[];
    const W={live:true,async api(path,{body}={}){
      const response=await fetch(path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});
      const data=await response.json();
      if(!response.ok)throw Object.assign(new Error(data.why||'error'),{status:response.status});
      return data;
    }};
    const status=fn=>fn().then(()=>'resolved',e=>e.code||e.status||e.message);
    const mock=await status(()=>ai.route(W,'reader'));
    sim.model={name:'test-provider',model:'bound-1',stream:async req=>{
      log.push({message:req.messages[0].content,system:req.system});
      return 'test-only';
    }};
    const actor=(await ai.actors(W)).find(r=>r.id==='reader');
    const context={
      perspective:'player',seat:1,state:{rev:3,phase:'active',turn:1,scene:{name:'車站',read:'有一陣風',spots:[],npcs:[]},clues:[]},
      cast:[{name:'reader',ai:true,seat:1,hp:5,mind:7}],history:[{op:'act',entry:{seat:2,text:'風從那邊吹過來。'}}]
    };
    const session={enabled:true,game:{game:'campaign-id',readyAI:true,rev:3},check(){},
      async call(method,{p_seat}) {
        if (method!=='context') throw Error('No other operation is allowed');
        if (p_seat===0) return {...context,perspective:'gm',guide:{truth:'DIRECTOR_ONLY',characters:[]}};
        return context;
      }};
    const expectedRoute=await ai.route(W,'reader');
    const opts={W,actor,cid:'reader',session,seat:1,rev:3,style:actor.excerpt,expectedRoute,locale:'zh-Hant',signal:new AbortController().signal};
    await ai.draft(opts);
    await ai.draft({...opts,seat:0,cid:'',actor:null,expectedRoute:await ai.route(W,'')});
    sim.model.model='unexpected-change';
    const changed=await status(()=>ai.draft(opts));
    sim.model.model='bound-1';
    await api('characters/reader',{data:{persona:'不一樣的角色'}},'PUT');
    const recast=await status(()=>ai.draft(opts));
    await api('characters/reader/block',{on:true});
    const blocked=await status(()=>W.api('/api/ai/design',{body:{expectedRoute,characterId:'reader',prompt:'no request'}}));
    return {mock,log,changed,recast,blocked};
  });
  assert.equal(result.mock,'AI_OFF');
  assert.equal(result.log.length,2);
  assert.doesNotMatch(JSON.stringify(result.log),/PRIVATE_MARKER/);
  assert.match(result.log[0].message,/喜歡散步/);
  assert.doesNotMatch(result.log[0].message,/DIRECTOR_ONLY/);
  assert.match(result.log[1].message,/DIRECTOR_ONLY/);
  assert.equal(result.changed,409);
  assert.equal(result.recast,'AI_GONE');
  assert.equal(result.blocked,409);
  console.log('PASS TABLE consent projection reaches the existing service. No demo, changed route, recast, blocked or unintended provider call.');
});
