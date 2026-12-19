import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  const fixture=await page.evaluate(async()=>{
    const cast=[],roles=[];
    for(let i=0;i<8;i++){
      const cid='actor'+i;
      angelAdd(cid,{persona:'設定'.repeat(150)});
      cast.push({cid,role:'r'+i,name:cid,created:sim.now,look:''});
      roles.push({id:'r'+i,name:'演員'+(i+1),part:'船員'});
    }
    const script={format:'warmth.stage/1',roles,scenes:Array.from({length:10},(_,i)=>({
      id:'scene'+i,title:'月台'+i,exit:'next',choices:[],set:['coast','sky','twilight'][i%3],
      lines:Array.from({length:24},(_,j)=>({role:'r'+(j%8),feeling:'happy',text:'第'+i+'幕・台詞'+j+'　'+'我們一起步行到港口的車站。'.repeat(9)}))
    }))};
    const id=crypto.randomUUID(),size=new TextEncoder().encode(JSON.stringify(script)).length;
    const row=await api('core/stage',{script,id,cast,title:'長篇演出',rev:0,version:0});
    await api('core/permissions',{source:'stage',on:true,revision:(await api('core/events')).policy.revision},'PUT');
    return {id,size,rev:row.rev};
  });
  assert.ok(fixture.size>=98000);
  const result=await page.evaluate(async({id,rev})=>{
    const times=[];
    const path='core/stage/'+id+'/step';
    for(let i=0;i<=240;i++){
      const b={rev,version:i,action:i===0?'start':'next',key:crypto.randomUUID()};
      const start=performance.now();
      const data=await api(path,b);
      times.push(performance.now()-start);
      if (data.cast.length!==8||data.position.version!==i+1)throw Error('lost position');
      // Simulate one lost reply per scene.
      if(i%24===0 && !(await api(path,b)).duplicate)throw Error('replayed step');
    }
    const receipt=await api('core/events?source=stage');
    const story=await api('core/stage/'+id);
    await api('core/files',{op:'trash',rev,id});
    const hidden=await api('core/events?source=stage');
    await api('core/files',{op:'restore',rev:rev+1,id});
    const restored=await api('core/stage/'+id);
    const perm=await api('core/permissions',{source:'stage',on:false,revision:receipt.policy.revision},'PUT');
    const cleared=await api('core/events?source=stage');
    times.sort((a,b)=>a-b);
    return {receipt,hidden,position:story.position,restored:restored.position,policy:perm.allowed.stage,
      cleared:cleared.items.length,p50:times[120],p95:times[228],worst:times.at(-1),calls:sim.calls};
  },fixture);
  assert.equal(result.receipt.items.length,1);
  assert.equal(result.receipt.items[0].topic,'stage.finished');
  assert.doesNotMatch(JSON.stringify(result.receipt),/月台|船員|長篇演出|車站/);
  assert.equal(result.hidden.items.length,0);
  assert.equal(result.policy,false);
  assert.equal(result.cleared,0);
  assert.equal(result.calls,0);
  assert.equal(result.position.finished,true);
  assert.deepEqual(result.restored,result.position);
  assert.deepEqual(result.position.endings,[9]);
  console.log('PASS Stage local API, 240 cues, 8 roles, 11 duplicate requests, bytes',fixture.size,
    'latency ms (device-specific, excludes rendering)',JSON.stringify({p50:result.p50,p95:result.p95,max:result.worst}));
});
