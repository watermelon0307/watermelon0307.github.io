// Shared auth, independent capabilities. Use only disposable loopback accounts.
import assert from 'node:assert/strict';
import {account,openPeer,running} from './isolated.mjs';
import {friend} from '../air-test/desk-web.mjs';

try{
  const owner=await account('予星',{allowSecondSession:true}),listener=await account('小圓');
  await friend(owner,listener);
  const {room}=await owner.rpc('group_create',{p_name:'海邊小屋',p_ids:[listener.me.id]});
  const other=await owner.signInAgain();
  const key='wind';
  await owner.rpc('guest_set',{p_room:room,p_name:'晨風',p_key:key});
  const args={p_room:room,p_owner:owner.me.id,p_key:key};
  const read={...args,p_op:'read'};
  const first=await owner.rpc('guest_review',read);
  assert.equal(first.away,false);
  const privateCard='不可出現在播出內容或另一部裝置的資料';
  const approval={...args,p_op:'share',p_persona:privateCard,p_expected:first.version,p_every:false};
  const card=await owner.rpc('guest_review',approval);
  assert(card.away&&!JSON.stringify(card).includes(privateCard));
  await listener.rpc('guest_review',read,/LINK_CARD_OWNER/);
  assert.deepEqual(await owner.rpc('guest_review',read,null,other.session.access_token),card);

  const {id}=await owner.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:'來自小屋',p_mode:'radio'});
  const state=(a=owner)=>a.rpc('air_state',{p_show:id});
  const edition=(await state()).edition;
  await owner.rpc('air_action',{p_show:id,p_act:'open',p_nonce:crypto.randomUUID(),p_edition:edition});
  const say=async text=>{
    const s=await state();
    await owner.rpc('air_script',{p_show:id,p_nonce:crypto.randomUUID(),p_me:owner.me.id,
      p_edition:s.edition,p_scope:s.scope,p_index:-1,p_track:'',p_text:text});
    const feed=JSON.stringify(await state(listener));
    assert(feed.includes(text)&&!feed.includes(privateCard));
  };
  await say('第一段。');
  assert.deepEqual(await owner.rpc('guest_review',read),card);

  // Device B only knows the group identity. It never imports the local character.
  const page=await openPeer(other,390);
  const payloads=[];
  page.on('request',req=>{if(req.url().includes('/rpc/warmth_link_guest_review'))payloads.push(req.postDataJSON());});
  await page.evaluate(()=>WarmthOS.nav('Link.html',{}));
  const frame=page.frameLocator('iframe[src*="Link.html"]').last();
  await frame.locator('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
  await frame.locator('#lk-chead .lk-guest').filter({hasText:'晨風'}).tap();
  const sheet=frame.locator('#lksheet.on');
  const status=sheet.locator('[data-card-state]');
  await status.filter({hasText:'伺服器已啟用代答'}).waitFor();
  assert.equal(await sheet.locator('[data-f=cardUpdate],[data-card-preview]').count(),0);
  assert(!(await sheet.innerText()).includes(privateCard));
  await sheet.locator('[data-f=away]').tap();
  await status.filter({hasText:'伺服器已確認關閉代答'}).waitFor();
  assert(payloads.some(x=>x.p_op==='stop')&&payloads.every(x=>!x.p_persona));
  const stopped=await owner.rpc('guest_review',read);
  assert.equal(stopped.away,false);
  await owner.rpc('guest_review',{...approval,p_expected:card.version},/LINK_CARD_STALE/);
  await say('第二段。');
  assert.deepEqual(await owner.rpc('guest_review',read),stopped);
  assert.equal(other.errors,0);
  console.log('Two authenticated owner sessions, two broadcasts, one confirmed withdrawal, no reactivation.');
}finally{
  await Promise.all(running.map(b=>b.close()));
}
