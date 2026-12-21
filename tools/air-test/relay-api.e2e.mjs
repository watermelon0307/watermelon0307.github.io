import {withAngel} from '../check/angel-fixture.mjs';
import {prepare,preview,turn} from './relay-fixture.mjs';
import assert from 'node:assert/strict';

const run=lab=>withAngel(async page=>{
  const f=await prepare(page,lab);
  const send=(body,url=f.path)=>page.evaluate(([path,body])=>api(path,body),[url,body]);
  const get=async url=>send(undefined,url);
  const n=+(process.env.AIR_CAST||4);
  const info=await get(f.path);
  assert.equal(info.day.used,0);
  assert.equal(info.members.length,4);
  assert.equal(info.why,'');
  const next=preview(f,n);
  const log=()=>page.evaluate(()=>airLog);
  let value=await send(next);
  const started=Date.now();
  for(let i=0;i<n;i++){
    assert.equal(value.next?.i,i,JSON.stringify(value).slice(0,289));
    assert(value.token);
    assert(!value.reason);
    const input=value.next.message;
    const instructions=value.next.system;
    assert(!instructions.includes(f.title));
    assert(!instructions.includes(f.topics[i]));
    assert(input.includes(f.title));
    assert.equal(value.day.used,i);
    assert.equal(value.lines.length,i);
    assert.match(input,new RegExp(f.topics[i]));
    if(i)assert(input.includes(value.lines[i-1]));
    for(let j=0;j+1<i;j++)assert(!input.includes(value.lines[j]));
    for(const name of f.cast.filter(x=>x!==f.cast[i]))assert(!input.includes(name));
    assert.doesNotMatch(JSON.stringify(value),/NEVER_TRANSFER|PRIVATE|私人電台名稱|行程機密|私人收藏|機密內容/);
    const ticket=turn(value);
    value=await send(ticket);
    if(lab){
      assert.equal(lab.requests.length,i+1);
      const messages=JSON.stringify(lab.requests[i].messages);
      assert.doesNotMatch(messages,/NEVER_TRANSFER|PRIVATE|私人電台名稱|行程機密|私人收藏|機密內容/);
      assert.match(messages,new RegExp(f.topics[i]));
      console.log('Local inference',Date.now()-started,'ms',lab.answers.at(-1)?.slice(0,156));
    }else{
      const sent=await log();
      assert.equal(sent.length,i+1);assert.equal(sent[i].id,f.cast[i]);
      assert.equal(sent[i].limit,360);
      assert.equal(sent[i].system,instructions);
      assert.deepEqual(sent[i].msg,[{role:'user',content:input}]);
      assert.equal(sent[i].tag,'angel_fm');
      assert(sent[i].k);
    }
    assert.equal(value.reason,'',JSON.stringify(value).slice(0,512));
    assert.equal(value.lines.length,i+1);
    assert.equal((await get(f.base+'/fm')).count,0);
  }
  assert.equal(value.next,undefined);
  if(!lab)assert.deepEqual(value.lines,f.examples.slice(0,n));
  const confirm=turn(value,'save');
  const first=await send(confirm);
  assert.equal(first.made,1);
  assert.equal(first.repeated,false);
  const again=await send(confirm);
  assert.equal(again.repeated,true);assert.equal(first.show.id,again.show.id);
  const saved=(await get(f.base+'/fm'));
  assert.equal(saved.count,1);
  assert.equal(saved.day.used,n);
  assert.equal(saved.calls,n);
  const show=saved.shows[0];
  assert.equal(show.kind,'special');
  assert.equal(show.playedAt,null);
  assert.deepEqual(show.segs.map(x=>x.who),next.cast);
  assert.deepEqual(show.segs.map(x=>x.song.score),next.tracks);
  assert.deepEqual(show.segs.map(x=>x.text),value.lines.map((s,i)=>f.cast[i]+' · '+s));
  const data=await page.evaluate(id=>YWVecMemApp.db.get('SELECT * FROM an_shows WHERE id=?',id),show.id);
  assert.doesNotMatch(JSON.stringify(data),/NEVER_TRANSFER|PRIVATE|私人電台名稱|行程機密|私人收藏|配樂室|ttl|token|系統提示詞/);
  assert.doesNotMatch(data.basis,/素描|錄音|陶藝|天文/);
  assert.equal(data.route,null);assert.equal(data.ask,null);
  console.log('Radio relay',n,'own models, approved prompt, one prior line only, no partial show, save recovery.',show.title);
});
if(process.env.KNOWLEDGE_MODEL_FILE){
  const {withInference}=await import('../knowledge-test/inference.mjs');
  await withInference(run,{maxTokens:360});
}else await run();
