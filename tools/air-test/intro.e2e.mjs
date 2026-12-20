// Disposable loopback Auth, Edge, database, and optional real local generation.
// Never connect to a public account, microphone, payment service or music host.
import {running,account} from '../link-test/isolated.mjs';
import {usage as readMeter} from '../festival-test/meter.mjs';
import {withLocalEdge} from '../casebook-test/loopback.mjs';
import {peers,open,friend,inspect} from './desk-web.mjs';
import assert from 'node:assert/strict';

const usage=auth=>readMeter({auth});
const seen=(u,where,text)=>u.q(where).filter({hasText:text}).first().waitFor({timeout:18000});
const privateWords=/PRIVATE|白舟|紙雨|月光燈|橋下音樂盒|笑語|朋友名單|觀眾人數|雨巷散步/;
async function localCard(u){
  await u.p.evaluate(async()=>{
    const r=await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({name:'嵐',data:{age:25,persona:'一位觀察海星與潮汐的自然筆記作家。語氣俐落。習慣用海洋意象，說繁體中文。',relation:'PRIVATE relation'}})});
    if(!r.ok)throw Error(String(r.status));
  });
}
async function draft(u,source){
  await u.tap(source);
  await u.tap('intro','pool');
  await seen(u,'#caption','角色串場');
  await seen(u,'#body','潮池倒影');
  assert.equal(await u.q('#body [name=method]').count(),0);
  const menu=u.q('#body [name=actor]');
  await menu.selectOption(await menu.locator('option').filter({hasText:' · 嵐'}).getAttribute('value'));
  await u.tap('sample','pool');
  await u.b('sample','pool').filter({hasText:'停止試聽'}).waitFor();
  await u.submit();
  await seen(u,'#body','緩慢浮起的小調和弦');
  assert.equal(await u.q('[name=theme]').inputValue(),'');
  assert.equal(await u.q('[name=style]').inputValue(),'');
  await u.tap('excerpt');
  assert.match(await u.q('[name=style]').inputValue(),/海星/);
  await inspect(u,'intro-'+source);
  await u.submit();
  const summary=await u.q('.introReview').innerText();
  assert.match(summary,/嵐 · 潮池倒影/);assert.match(summary,/海星/);
  assert.doesNotMatch(summary,privateWords);
  await u.q('dialog details summary').tap();
  const copy=await u.q('pre').innerText();
  await u.q('dialog details summary').tap();
  assert.doesNotMatch(copy,privateWords);
  const [system,prompt]=copy.split('\n\n'),data=JSON.parse(prompt);
  assert.deepEqual(Object.keys(data).sort(),['presenter','style','theme','track']);
  assert.equal(data.theme,'');
  assert.deepEqual(data.track,{title:'潮池倒影',sound:'緩慢浮起的小調和弦'});
  await inspect(u,'intro-review');
  return {system,prompt};
}

async function test(ai){
  const h=await account('白舟'),writer=await account('紙雨'),fan=await account('月光燈');
  for(const u of [writer,fan])await friend(h,u);
  const {room}=await h.rpc('group_create',{p_name:'橋下音樂盒',p_ids:[writer.me.id,fan.me.id]});
  const title='笑語';
  const {id}=await h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const state=()=>fan.rpc('air_state',{p_show:id});
  await open(h,820);await open(writer,390);await open(fan,320);
  for(const u of peers)await u.q('.slot').filter({hasText:title}).tap();
  await h.tap('open');await h.tap('yes');
  for(const u of peers)await u.b('queue').waitFor();
  await h.tap('desk');await h.tap('desk-offer',writer.me.id);await h.tap('yes');
  await writer.tap('desk-accept');await writer.tap('yes');await writer.b('cast').waitFor();
  await localCard(h);await localCard(writer);
  await fan.q('#comment textarea').fill('PRIVATE 留言 示範');await fan.q('#comment button').tap();await fan.ready();
  await seen(h,'#feed','PRIVATE');
  await h.tap('pollNew');
  for(const k of ['pool','rain'])await h.q('input[name="song.'+k+'"]').locator('..').tap();
  await h.submit();
  await seen(fan,'#poll','投票中');
  await fan.tap('pollView');
  await fan.q('input[value=pool]').locator('..').tap();await fan.submit();
  await seen(fan,'#poll','潮池倒影');
  await h.tap('pollView');await h.tap('pollClose');await h.tap('yes');
  await seen(h,'#poll','已收票');
  await h.tap('pollView');
  assert.equal(await h.b('intro').count(),0);
  await h.tap('pollAppend','pool');
  for(const u of peers)await seen(u,'#poll','本輪已採用');
  for(const action of ['pollView','queue']){
    await fan.tap(action);
    assert.equal(await fan.b('intro').count(),0);
    await fan.tap('close');
  }
  const before=await state();
  await draft(h,'pollView');await h.tap('close');
  assert.deepEqual((await state()).feed,before.feed);
  const draft1=await draft(writer,'queue');
  assert.equal((await usage(h)).bills,0);
  assert.equal((await usage(writer)).bills,0);
  assert.equal((await usage(fan)).bills,0);
  if(ai){
    assert.equal(ai.requests.length,0);
    const at=performance.now();
    await writer.b('generate').tap();
    await writer.q('#air[aria-busy=false]').waitFor({timeout:56000});
    assert.equal(ai.requests.length,1);
    assert.equal(ai.answers.length,1);
    const {messages}=ai.requests[0];
    assert(messages.some(m=>m.content.includes(draft1.system)));
    assert.equal(messages.at(-1).content,draft1.prompt);
    assert.doesNotMatch(JSON.stringify(ai.requests),privateWords);
    const line=writer.q('dialog [name=line]');
    assert.equal((await line.inputValue()).trim(),ai.answers[0].trim());
    assert.doesNotMatch(ai.answers[0],privateWords);
    assert.deepEqual((await state()).feed,before.feed);
    assert.equal((await usage(writer)).bills,1);
    console.log('Local generation',Math.round(performance.now()-at),'ms',ai.answers[0]);
    await inspect(writer,'intro-draft');
    const changed='海星安靜地伏在礁石上。一起聽《潮池倒影》。';
    await line.fill('嵐：'+'無關的旁白'.repeat(23));
    const hints=await writer.q('#introCheck').textContent();
    assert.match(hints,/核對曲名/);assert.match(hints,/串場稍長/);assert.match(hints,/署名/);
    await line.fill(changed);
    assert.equal(await writer.q('#introCheck').textContent(),changed.length+' / 640');
    await writer.submit();
    await seen(fan,'#feed',changed);
    const last=(await state()).feed.at(-1);
    assert.equal(last.kind,'cast');assert(last.cohost);assert.equal(last.artist,'嵐');
    assert.equal(last.author,writer.me.id);
    assert.equal(ai.requests.length,1);
    assert.equal((await usage(writer)).bills,1);
    assert.equal((await usage(fan)).bills,0);
    assert.equal((await usage(h)).bills,0);
    await draft(writer,'pollView');
    let reached,resume;
    const gate=new Promise(resolve=>{resume=resolve;});
    const waiting=new Promise(resolve=>{reached=resolve;});
    ai.hold(async()=>{reached();await gate;});
    let timer;
    try{
      await writer.b('generate').tap();
      await Promise.race([waiting,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Second draft never reached loopback')),53000);
      })]);
      await h.tap('desk-close');await h.tap('yes');
      await writer.q('dialog[open]').waitFor({state:'hidden'});
    }finally{clearTimeout(timer);resume();}
    await writer.ready();
    assert.equal((await state()).feed.filter(e=>e.kind==='cast').length,1);
    console.log('Only the reviewed edit published. Revoked in-flight draft stayed private.');
  }else{
    await h.tap('desk-close');await h.tap('yes');
    await writer.q('dialog[open]').waitFor({state:'hidden'});
    assert.deepEqual((await state()).feed,before.feed);
    assert.equal((await usage(writer)).bills,0);
  }
  await writer.tap('queue');
  assert.equal(await writer.b('intro').count(),0);
  await writer.tap('close');
  assert.deepEqual((await state()).mix.queue,['pool']);
  await h.tap('end');await h.tap('yes');await fan.b('replay').waitFor();
  assert(peers.every(u=>!u.errors));
  console.log('Intro permissions, opt-in, typed vote, queue, audition and public/private boundary passed.');
}
try{
  if(process.env.LOCAL_GENERATION==='1'){
    assert(process.env.KNOWLEDGE_MODEL_FILE);
    await withLocalEdge(test);
  }else await test();
}catch(e){
  for(const u of peers)console.log('View',await u.q?.('#air').innerText({timeout:1300}).then(x=>x.slice(-350)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
