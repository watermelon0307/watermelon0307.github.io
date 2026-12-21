// Two local broadcasts, separately confirmed text seats and a private list.
// No microphone, tool or external notification channel is involved.
import assert from 'node:assert/strict';
import {running,account} from '../link-test/isolated.mjs';
import {peers,open,friend,inspect,note} from './desk-web.mjs';

async function run(){
  const width=Number(process.env.AIR_WIDTH||390);
  const h=await account('梨樹'),a=await account('遠山'),other=await account('遠山');
  for(const u of [other,a])await friend(h,u);
  const {room}=await h.rpc('group_create',{p_name:'採聲社',p_ids:[other.me.id,a.me.id]});
  const show=name=>h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:name,p_mode:'radio'});
  const first=await show('聲音旅行一'),second=await show('聲音旅行二');
  const state=(u,p=first)=>u.rpc('air_state',{p_show:p.id});
  await open(h,width);await open(a,width===390?320:390);await open(other,780);
  const choose=async n=>{
    for(const u of peers)await u.q('.slot').filter({hasText:'聲音旅行'+n}).tap();
    await h.tap('open');await h.tap('yes');
    for(const u of peers)await u.q('#comment').waitFor();
  };
  const back=async()=>{
    for(const u of peers){
      await u.b('replay').waitFor();
      await u.tap('back');
      await u.q('#room').waitFor();
    }
  };
  const confirm=async (u,button,id)=>{
    await u.tap(button,id);
    assert((await u.q('#body').textContent()).includes((u===a?h:a).me.id.slice(-6)));
    await u.tap('yes');
  };
  await choose('一');
  await h.tap('panel');await confirm(h,'desk-offer',a.me.id);
  await a.b('desk-accept').waitFor();
  assert.equal(await a.b('crewAsk').count(),0);
  await a.tap('desk-accept');await a.tap('yes');
  await a.b('crewAsk').waitFor();
  await other.q('.duet').waitFor();
  const who=await state(other);
  const draft='只留在這次輸入框的文字';
  await a.q('#comment textarea').fill(draft);
  const reviews=[];
  await a.ctx.route('**/rpc/warmth_link_air_crew',async route=>{
    reviews.push(route.request().postDataJSON());
    if(reviews.length===1){
      const response=await route.fetch();
      assert(response.ok());
      await route.abort();
    }else await route.continue();
  });
  await a.tap('crewAsk');
  await inspect(a,'crew-request-'+width);
  assert.match(await a.q('#body').innerText(),/每場仍要重新邀請和接受/);
  await a.tap('yes');
  await a.b('retry').waitFor();
  await a.tap('retry');
  assert.equal(reviews.length,2);assert.deepEqual(reviews[1],reviews[0]);
  assert(!JSON.stringify(reviews).includes(draft));
  await h.b('crewKeep').waitFor();
  await a.b('crewDrop').waitFor();
  assert.equal(await a.q('#comment textarea').inputValue(),draft);
  assert.equal(await other.b('crewKeep').count(),0);
  assert.equal(await other.b('crewDrop').count(),0);
  assert.equal((await state(other)).cursor,who.cursor);
  await inspect(h,'crew-keep-'+width);
  await confirm(h,'crewKeep');
  await a.q('.crewPrompts').filter({hasText:'固定班底'}).waitFor();
  await h.q('.crewPrompts').filter({hasText:'固定班底'}).waitFor();
  assert.deepEqual((await state(other)).crew.pairs,[]);
  assert.equal((await state(other)).cursor,who.cursor);
  assert.equal(await a.q('#comment textarea').inputValue(),draft);
  await a.q('#comment textarea').fill('');
  await h.tap('end');await h.tap('yes');
  await back();
  await a.b('crewList').waitFor();
  await a.tap('crewList');
  assert.match(await a.q('#body').innerText(),/梨樹[\s\S]*採聲社/);
  await inspect(a,'crew-lobby-'+width);
  await a.tap('close');
  assert.equal(await other.b('crewList').count(),0);
  await choose('二');
  assert.equal(await a.q('.duet').count(),0);
  assert.equal(await a.q('#comment option[value=note]').count(),0);
  await h.tap('desk');
  const row=h.q('#body .member');
  assert.equal(await row.count(),2);
  assert.equal(await row.first().locator('button').getAttribute('data-id'),a.me.id);
  assert.equal(await row.last().locator('button').getAttribute('data-id'),other.me.id);
  assert.equal(await row.first().locator('.crewBadge').count(),1);
  assert.equal(await row.last().locator('.crewBadge').count(),0);
  await inspect(h,'crew-next-'+width);
  await confirm(h,'desk-offer',a.me.id);
  await a.b('desk-accept').waitFor();
  assert.equal((await state(a,second)).duet.seat.active,false);
  await a.tap('desk-accept');await a.tap('yes');
  await a.b('crewDrop').waitFor();
  await a.tap('crewDrop');
  await a.tap('close');
  assert.equal((await state(a,second)).crew.pairs.length,1);
  await note(a,'第二場需要重新接受邀請。');
  await other.q('#feed').filter({hasText:'第二場需要重新接受邀請。'}).waitFor();
  await h.tap('end');await h.tap('yes');
  await back();
  await h.tap('crewList');await a.tap('crewList');
  await a.tap('crewDrop');await a.b('yes').waitFor();
  await confirm(h,'crewDrop');
  await h.b('crewList').waitFor({state:'detached',timeout:24000});
  await a.b('yes').waitFor({state:'detached',timeout:24000});
  await a.b('crewList').waitFor({state:'detached',timeout:24000});
  assert.deepEqual((await a.rpc('air_list',{})).rooms.find(r=>r.id===room).crew,[]);
  assert(peers.every(u=>!u.errors));
  console.log('Bilateral opt-in and retry, same names, private draft, two unique seats and lobby revocation',width);
}
try{await run();}
catch(e){
  for(const u of peers)console.log('Last view',await u.q?.('#air').innerText({timeout:1400}).then(x=>x.slice(-400)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
