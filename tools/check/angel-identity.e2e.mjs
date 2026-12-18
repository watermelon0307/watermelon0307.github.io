// Verify real page API role changes abort outstanding generation. No remote model.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
await withAngel(async page=>{
  const outcome=await page.evaluate(async ()=>{
    const db=YWVecMemApp.db;
    db.setSetting('social:roster',{off:[],npc:[]});
    angelAdd('reader',{personality:{humor:92},speech:{length:'short',notes:'PRIVATE_NOTES',callUser:'PRIVATE_CALL'},
      secrets:[{text:'PRIVATE_SECRET',revealed:false}],background:'PRIVATE_STORY'},'練團','create');
    await api('an/tick',{sync:true,syncOnly:true});
    await api('an/cfg',{soul:true,freq:'high',ai:true});
    const answers=[];
    for (const change of ['personality','persona','same']) {
      let begin,end;
      const pending=new Promise(resolve=>{begin=resolve;});
      sim.model={name:'fixture',stream(req){
        ++sim.calls;
        begin(req);
        return new Promise(resolve=>{end=()=>resolve(JSON.stringify({s1:[{who:'reader',text:'小提琴第一段輕輕來。'}]}));});
      }};
      const tick=api('an/tick',{force:true});
      const req=await Promise.race([pending,tick.then(x=>{throw Error('expected prompt '+JSON.stringify(x));})]);
      if(change==='personality')await api('characters/reader',{data:{personality:{humor:10}}},'PUT');
      if(change==='persona')await api('characters/reader',{data:{persona:'新設定小提琴手'}},'PUT');
      end();
      const row=await tick;
      answers.push({stopped:req.signal.aborted,ai:row.ai,text:req.system});
    }
    return {answers,posts:db.all("SELECT author,text FROM an_posts WHERE gen='ai'"),calls:sim.calls};
  });
  assert.deepEqual(outcome.answers.map(x=>[x.stopped,x.ai]),[[true,0],[true,0],[false,1]]);
  assert.match(outcome.answers[0].text,/接梗/);
  assert.match(outcome.answers[1].text,/少玩梗/);
  assert.match(outcome.answers[2].text,/新設定小提琴手/);
  assert.doesNotMatch(JSON.stringify(outcome),/PRIVATE_/);
  assert.deepEqual(outcome.posts,[{author:'reader',text:'小提琴第一段輕輕來。'}]);
  assert.equal(outcome.calls,3);
  console.log('PASS public speaking habits only, old persona stopped, next request used the new card');
});
