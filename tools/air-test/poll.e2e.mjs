// A local Auth + Realtime show. Drop only the response to an actual ballot,
// then check the client's manual retry against the original server nonce.
import {running,account} from '../link-test/isolated.mjs';
import {peers,open,friend,inspect} from './desk-web.mjs';
import assert from 'node:assert/strict';
const see=(u,where,text)=>u.q(where).filter({hasText:text}).first().waitFor({timeout:16000});
const pick=(u,k)=>u.q('input[value="'+k+'"]').locator('..').tap();
const select=(u,k)=>u.q('input[name="song.'+k+'"]').locator('..').tap();
const roomFor=async(u,title,w)=>{
  await open(u,w);
  await u.q('.slot').filter({hasText:title}).tap();
};
async function test(){
  const host=await account('光舟'),a=await account('群星'),b=await account('花葉');
  for(const u of [a,b])await friend(host,u);
  const {room}=await host.rpc('group_create',{p_name:'今晚聽什麼',p_ids:[a.me.id,b.me.id]});
  const title='黃昏的合奏';
  const {id}=await host.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const state=u=>u.rpc('air_state',{p_show:id});
  await roomFor(host,title,390);
  await roomFor(a,title,process.env.TABLE_WEBKIT==='1'?390:320);
  await host.tap('open');await host.tap('yes');
  for(const u of peers)await u.b('queue').waitFor();
  assert.equal(await a.b('pollNew').count(),0);
  await host.tap('pollNew');
  assert.equal(await host.q('.choices label').count(),9);
  await select(host,'rain');await host.submit();
  await see(host,'#feedback','二至四首');
  await select(host,'pool');await select(host,'orbit');
  await see(host,'output','3 / 4');
  await inspect(host,'poll-setup');
  assert(await host.q('#feedback').isHidden());
  await host.submit();
  await see(host,'#poll','投票中');
  await see(a,'#poll','投票中');
  await host.tap('pollView');
  assert.equal(await host.q('#body input').count(),0);
  assert.equal(await host.q('#body .results').count(),0);
  const copy='還沒送出的草稿';
  await a.q('#comment textarea').fill(copy);
  await a.tap('pollView');
  await see(a,'#body','仍可能猜出');
  assert.equal(await a.b('pollClose').count(),0);
  await inspect(a,'poll-listener');
  const attempts=[];
  await a.ctx.route('**/rpc/warmth_link_air_poll',async route=>{
    const body=route.request().postDataJSON();
    assert.equal(body.p_op,'vote');
    assert(!JSON.stringify(body).includes(copy));
    attempts.push(body);
    if(attempts.length===1){
      const res=await route.fetch();
      assert(res.ok());await route.abort();return;
    }
    await route.continue();
  });
  await pick(a,'rain');await a.submit();
  await a.b('retry').waitFor();
  assert.equal((await state(a)).poll.choice,'rain');
  await a.tap('retry');
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[0],attempts[1]);
  await see(a,'#poll','雨巷散步');
  assert.equal((await state(a)).poll.change,1);
  for(const u of [host,b]){
    const p=(await state(u)).poll;
    assert.equal(p.choice,undefined);assert.equal(p.counts,undefined);
  }
  await a.tap('pollView');await a.submit();
  await see(a,'#feedback','已選這首');
  assert.equal(attempts.length,2);
  await pick(a,'orbit');await a.submit();
  await see(a,'#poll','近地軌道');
  await a.tap('pollView');await a.tap('pollWithdraw');
  await see(a,'#poll','投票中');
  assert.equal((await state(a)).poll.choice,undefined);
  await a.tap('pollView');await pick(a,'pool');await a.submit();
  await see(a,'#poll','潮池倒影');
  assert.equal(await a.q('#comment textarea').inputValue(),copy);
  console.log('Mobile choices, draft retained, lost receipt, one-vote semantics, private selection and withdrawal');
  await roomFor(b,title,930);
  await b.tap('pollView');await pick(b,'rain');await b.submit();
  await see(b,'#poll','雨巷散步');
  await b.tap('pollView');
  assert.equal(await host.q('#body .results').count(),0);
  assert(!/我的選擇/.test(await host.q('#body').innerText()));
  await host.tap('pollClose');await host.tap('yes');
  for(const u of peers)await see(u,'#poll','已收票');
  assert.equal(await b.q('dialog[open]').count(),0);
  assert.deepEqual((await state(a)).poll.counts,[1,1,0]);
  for(const u of peers){
    await u.tap('pollView');
    await see(u,'.results','票數 1');
    assert.equal(await u.q('.results [data-act=pollAppend]').count(),u===host?2:0);
    assert.equal(await u.b('pollWithdraw').count(),0);
    await inspect(u,'poll-result-'+(u===a?'mobile':u===host?'host':'wide'));
  }
  await host.tap('pollAppend','pool');
  for(const u of peers)await see(u,'#poll','本輪已採用');
  for(const u of [a,b]){
    // Other devices may still be inspecting the tally. No stale action is allowed.
    if(await u.q('dialog[open]').count())await u.tap('close');
  }
  const queued=await state(a);
  assert.deepEqual(queued.mix.queue,['pool']);
  assert.equal(queued.mix.run,null);
  assert.deepEqual(queued.feed.map(e=>e.kind),['open']);
  await host.tap('pollView');
  assert.equal(await host.b('pollAppend').count(),0);
  await host.tap('pollNew');
  await select(host,'signal');await select(host,'midnight');await host.submit();
  await see(a,'#poll','投票中');
  await a.tap('pollView');await pick(a,'signal');
  await host.tap('pollView');await host.tap('pollCancel');await host.tap('yes');
  await see(a,'#poll','已取消');
  assert.equal(await a.q('dialog[open]').count(),0);
  assert.deepEqual((await state(b)).mix.queue,['pool']);
  assert.equal((await state(b)).poll.counts,undefined);
  await host.tap('queue');await host.tap('advanceSong');await see(a,'.mix strong','潮池倒影');
  await host.tap('end');await host.tap('yes');
  await a.b('replay').waitFor();
  assert.equal((await state(a)).poll,null);
  assert.equal(await a.q('#poll button').count(),0);
  assert.equal(await a.q('#level').count(),0);
  console.log('Tied listeners, host-only choice, queue without autoplay, cancelled round, real cue and ended show');
}
try {await test();}
catch(e){
  for(const u of peers)console.log('Last view',await u.q?.('#air').innerText({timeout:1400}).then(x=>x.slice(-480)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
