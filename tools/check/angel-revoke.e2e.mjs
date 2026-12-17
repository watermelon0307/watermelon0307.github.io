import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
await withAngel(async page=>{
  const saved=await page.evaluate(async ()=>{
    const app=YWVecMemApp, db=app.db;
    // Single member, no residents or discussion slots. An optimistic model ignores abort.
    db.setSetting('social:roster',{off:[],npc:[]});
    angelAdd('only',{age:24},'練團','create');
    await api('an/tick',{sync:true,syncOnly:true});
    const report=[];
    await api('an/cfg',{soul:true,freq:'high',ai:true});
    async function run(mode) {
      let begin,finish;
      const started=new Promise(ok=>{begin=ok;});
      sim.model={name:'fixture',stream(q){
        sim.calls++;
        begin(q);
        return new Promise(ok=>{finish=()=>ok(JSON.stringify({s1:[{who:'only',text:'琴聲從第一個和弦開始。'}]}));});
      }};
      const job=api('an/tick',{force:true});
      const q=await Promise.race([started,job.then(x=>{throw Error('expected generation '+JSON.stringify(x));})]);
      if(mode==='share') {
        await api('characters/only',{data:{autoOff:{share:true}}},'PUT');
        await api('characters/only',{data:{autoOff:{}}},'PUT');
      }
      if(mode==='permission') {
        await api('proactive',{mode:'none'},'PUT');
        await api('proactive',{mode:'all'},'PUT');
      }
      if(mode==='soul') {
        await api('an/cfg',{soul:false});
        await api('an/cfg',{soul:true});
      }
      const revoked=q.signal.aborted;
      finish();
      const done=await job;
      report.push({mode,revoked,ai:done.ai,calls:sim.calls,leak:q.system.includes('PRIVATE_'),category:q.system.includes('音樂練習')});
    }
    for (const mode of ['share','permission','soul','allow']) await run(mode);
    return {report,posts:db.all("SELECT author,text FROM an_posts WHERE gen='ai'")};
  });
  assert.deepEqual(saved.report,['share','permission','soul','allow'].map((mode,i)=>({mode,revoked:i<3,ai:i===3?1:0,calls:i+1,leak:false,category:true})));
  assert.deepEqual(saved.posts,[{author:'only',text:'琴聲從第一個和弦開始。'}]);
  console.log('✓ 角色分享、主動權限及 ANGEL.NET 開關先關再開，舊請求立即中止。只有獲准的新請求可發布。');
});
