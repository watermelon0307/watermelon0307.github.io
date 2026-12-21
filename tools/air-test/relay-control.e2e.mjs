// Negative tests exercise the actual API, settings, model selection and SQL
// transaction boundaries. No remote model or user profile is involved.
import {withAngel} from '../check/angel-fixture.mjs';
import {prepare,preview,turn} from './relay-fixture.mjs';
import assert from 'node:assert/strict';

async function context(page){
  const f=await prepare(page);
  const send=(body,url=f.path)=>page.evaluate(([url,body])=>api(url,body),[url,body]);
  const code=(body,url=f.path)=>page.evaluate(async([url,body])=>
    (await fetch('/api/'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).status,
    [url,body]);
  const mode=x=>page.evaluate(x=>{window.alter=x;},x);
  const log=()=>page.evaluate(()=>airLog);
  const status=()=>send(undefined,f.base+'/fm');
  return {f,send,code,mode,log,status};
}
await withAngel(async page=>{
  const {f,send,code,mode,log,status}=await context(page);
  const plan=preview(f,3),[a,b,c]=f.cast;
  for(const invalid of [
    {cast:[b,a,c]},{cast:[a,a,b]},{cast:[a,b]},{tracks:['rain','paper','rain']},
    {title:' '},{title:'x'.repeat(37)},{title:'a\nb'},{title:'https://invalid.example/'},{v:2},
    {stationAt:f.stationAt+1},{preview:true},{op:'send'},{auto:true},{history:true},{tracks:['paper','gift','rain']}
  ])assert.equal(await code({...plan,...invalid}),400,JSON.stringify(invalid));
  assert.equal(await code({...plan,cast:[a,'foreign',c]}),409);
  await send({dayCap:2},'an/fm/cfg');
  assert.equal(await code(plan),409);
  await send({dayCap:6},'an/fm/cfg');
  const first=await send(plan);
  assert.equal(await code({...turn(first),confirm:false}),400);
  assert.equal(await code({...turn(first),system:'extra'}),400);
  assert.equal(await code(turn(first,'save')),400);
  const other=await send({kind:'radio',host:a,title:'另一台'},'an/rooms');
  assert.equal(await code(turn(first),'an/rooms/'+other.id+'/fm/relay'),409);
  await send(turn(first,'discard'));assert.equal(await code(turn(first)),409);
  const model=await send(plan);await mode('change');assert.equal(await code(turn(model)),409);await mode('');
  const before=await send(plan);await send({dayCap:5},'an/fm/cfg');
  assert.equal(await code(turn(before)),409);
  await send({dayCap:6},'an/fm/cfg');
  const expired=await send(plan);
  await page.evaluate(()=>{window.realNow=Date.now;Date.now=()=>realNow()+16*60000;});
  assert.equal(await code(turn(expired)),409);
  await page.evaluate(()=>{Date.now=realNow;});
  assert.equal((await log()).length,0);
  const active=await send(plan),stale=await send(plan);
  const both=await Promise.all([code(turn(active)),code(turn(active))]);
  assert.deepEqual(both.sort(),[200,409]);
  assert.equal(await code(turn(stale)),409);
  assert.equal((await log()).length,1);
  const stats=await status();
  assert.equal(stats.calls,1);assert.equal(stats.count,0);
  console.log('Relay validates consent, ownership, profile changes, budget, single-use, expiry and duplicate submits.');
});
await withAngel(async page=>{
  const {f,send,code,mode,log,status}=await context(page);
  let value=await send(preview(f));
  await mode('reject');
  value=await send(turn(value));
  assert(value.reason);assert.deepEqual(value.lines,[]);
  assert.doesNotMatch(JSON.stringify(value),/invalid\.example/);
  assert.equal((await log()).length,1);
  await mode('');
  value=await send(turn(value));
  assert.deepEqual(value.lines,f.examples.slice(0,1));
  await mode('duplicate');
  value=await send(turn(value));
  assert(value.reason);assert.deepEqual(value.lines,f.examples.slice(0,1));
  await mode('');
  value=await send(turn(value));
  assert.deepEqual(value.lines,f.examples.slice(0,2));
  assert.equal((await status()).count,0);
  assert.deepEqual((await log()).map(x=>x.id),[f.cast[0],f.cast[0],f.cast[1],f.cast[1]]);
  await page.evaluate(who=>YWVecMemApp.db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES(?,'block',?)",who,sim.now),f.cast[1]);
  assert.equal(await code(turn(value,'save')),409);
  const stats=await status();
  assert.equal(stats.count,0);assert.equal(stats.calls,4);
  console.log('Relay rejects contacts and repeated captions, retries just that host, rechecks final permission.');
});
await withAngel(async page=>{
  const {f,send,code,mode,log,status}=await context(page);
  let value=await send(preview(f,3));
  await mode('fault');
  value=await send(turn(value));
  assert.match(value.reason,/失敗/);
  assert.doesNotMatch(JSON.stringify(value),/private failure/);
  await mode('hold');
  const pending=code(turn(value));
  await page.waitForFunction(()=>typeof window.resumeLine==='function');
  assert.equal(await code(turn(value)),409);
  await page.evaluate(who=>{
    const db=YWVecMemApp.db;
    db.run("UPDATE characters SET created_at=created_at+1 WHERE id=?",who);
    window.resumeLine();
  },f.cast[1]);
  assert.equal(await pending,409);
  const stats=await status();
  assert.equal(stats.count,0);assert.equal(stats.day.used,2);
  assert.equal((await log()).length,2);
  console.log('Relay drops late output when another member is replaced while a host is writing.');
});

for(const budget of [6,2])await withAngel(async page=>{
  const {f,send,code,mode,log,status}=await context(page);
  await send({dayCap:budget},'an/fm/cfg');
  let value=await send(preview(f));
  await mode('reject');
  if(budget===6){
    for(let i=1;i<=2;i++){
      value=await send(turn(value));
      assert.equal(value.day.used,i);
      assert(value.reason&&value.next?.i===0);
    }
  }
  assert.equal(await code(turn(value)),409);
  assert.equal(await code(turn(value)),409);
  const charged=budget===6?3:1;
  const state=await status();
  assert.equal(state.day.used,charged);
  assert.equal(state.count,0);
  assert.equal((await log()).length,charged);
  console.log('Relay stops when',budget===6?'both retries are spent':'one call cannot finish two hosts');
});
await withAngel(async page=>{
  const {f,send,code,log,status}=await context(page);
  const revise=(draft,text)=>({...turn(draft,'revise'),text});
  const first=await send(preview(f));
  const phrase='風從山頂繞回來，手上的風車轉得好快。';
  assert.equal(await code(revise(first,phrase)),400);
  const second=await send(turn(first));
  for(const invalid of ['','風車','歡迎寄信至 abc@example.com','鏡頭朝著風車。\n換個方向。','{"line":"這不是字幕，是物件。"}','風車轉呀'.repeat(26),{line:phrase}])
    assert.equal(await code(revise(second,invalid)),400);
  assert.equal(await code({...revise(second,phrase),i:2}),400);
  assert.equal(await code({...revise(second,phrase),confirm:false}),400);
  const corrected=await send(revise(second,phrase));
  assert.deepEqual(corrected.lines,[phrase]);
  assert.deepEqual(corrected.edits,[0]);
  assert.equal(await code(turn(second)),409);
  assert.equal(await code(revise(second,phrase)),409);
  assert.equal((await log()).length,1);
  assert.equal((await status()).count,0);
  const full=await send(turn(corrected));
  assert.equal(await code(revise(full,phrase)),400);
  assert.equal(await code({...turn(full,'save'),text:phrase}),400);
  await page.evaluate(who=>YWVecMemApp.db.run("UPDATE characters SET created_at=created_at+1 WHERE id=?",who),f.cast[0]);
  assert.equal(await code(revise(full,'今晚再聽一次風車的聲音。')),409);
  assert.equal(await code(turn(full,'save')),409);
  assert.equal((await log()).length,2);
  assert.equal((await status()).count,0);
  console.log('Relay edits re-issue approval and cannot override a prior handoff, privacy, or identity change.');
});
