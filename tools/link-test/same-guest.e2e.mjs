// Real Auth, PostgreSQL, PostgREST, Realtime and the mobile Link app.
// Only the loopback guide run enables a local model.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {openPeer,account,sleep,running} from './isolated.mjs';
import {until} from './until.mjs';
import {withLocalEdge} from './loopback.mjs';

const base=process.env.LOCAL_SUPABASE_URL;
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
const width=Number(process.env.DIRECT_WIDTH||390),mode=process.env.PRACTICE_MODE||'reaskDraft';
const guide=mode==='reaskGuide',dir=process.env.PRACTICE_SHOTS;
async function test(lab){
  const mention=mode==='mentionQuote'||mode==='mentionSpace';
  const names=guide||!!dir||mention;
  const writer=await account('小文'),owner=await account(names?'小禾':'小文'),peer=await account(names?'小夏':'小文');
  for(const u of [owner,peer]){
    await writer.rpc('request',{p_code:u.me.code});
    const {incoming}=await u.rpc('requests');
    await u.rpc('respond',{p_id:incoming[0].id,p_accept:true});
  }
  const {room}=await writer.rpc('group_create',{p_name:'社團小書房',p_ids:[owner.me.id,peer.me.id]});
  const key='craft-kit',name=mode==='mentionSpace'?'Mia Lin':'阿澄',args={p_room:room};
  for(const who of [owner,peer])await who.rpc('guest_set',{...args,p_key:key,p_name:name});
  const {epoch}=await writer.rpc('ai',args);
  for(const u of [writer,owner,peer])await u.rpc('ai',{...args,p_consent:true,p_expected:epoch});
  const msg=await peer.rpc('direct_guest',{...args,p_owner:owner.me.id,p_key:key,p_epoch:epoch,
    p_body:'阿澄，你平常怎麼叫我？',p_client_id:randomUUID()});
  let answer;
  if(mode==='reaskAnswer'||mode==='reaskRecallAnswer'){
    const turn=await owner.rpc('begin_turn',{...args,p_key:key,p_epoch:epoch,p_origin:msg.id,p_trigger:msg.id});
    assert(turn.claimed);
    answer=await owner.rpc('send_checked',{...args,p_key:key,p_epoch:epoch,p_origin:msg.id,p_trigger:msg.id,p_seen:msg.id,
      p_body:'文仔。',p_client_id:randomUUID(),p_stamp:turn.stamp});
    assert.equal(answer.meta.answered,msg.id);
  }
  if(guide){
    const card=await owner.rpc('guest_card',{...args,p_key:key,p_persona:'阿澄是手作社社員，會摺紙船。說話乾脆。',p_every:false});
    assert.equal(card.away,true);
    const {members}=await owner.rpc('room',args);
    const ties=members.map(x=>({member:x.id,joined:x.joined_at,
      tie:x.id===writer.me.id?'新同學，叫「阿文」':x.id===peer.me.id?'同桌，叫「夏社長」':'搭檔，叫「禾老師」'}));
    await owner.rpc('guest_profile',{...args,p_key:key,p_epoch:epoch,p_profile:{style:'用繁體中文。',ties}});
    await owner.rpc('guest_alive',{p_rooms:[room],p_off:true});
  }
  const posts=async()=>(await writer.rpc('messages',args)).messages.filter(m=>m.kind==='text'||m.kind==='bot');
  const p=await openPeer(writer,width,{exactViewport:true});
  const frame=p.frameLocator('iframe[src*="Link.html"]').last(),q=s=>frame.locator(s);
  const chip=q('[data-a=cancel-direct]'),reply=q('[data-a=cancel-reply]'),input=q('#lk-in'),send=q('[data-a=send]');
  const row=m=>q('.lk-msg[data-id="'+m.id+'"] [data-menu]').first();
  const choose=label=>frame.getByRole('menuitem',{name:label,exact:true});
  const enter=async()=>{
    await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
    await q('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor();
    await row(msg).waitFor();
  };
  const reopen=async()=>{
    await q('#lk-chead button[data-a=back]').tap();
    await enter();
  };
  const text='那我呢？';
  const direct=async()=>{
    await q('.lk-guest[data-owner="'+owner.me.id+'"]').tap();
    await q('#lksheet.on [data-f=directGuest]').tap();
    await chip.waitFor();
  };
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}));
  await enter();
  if(mention||mode==='reaskBaseline'||mode==='reaskDraft'){
    await row(msg).press('Enter');
    await choose('引用').tap();
    await reply.waitFor();
    if(mention){
      const pick=frame.getByRole('button',{name:'點名 '+name+' · 小禾帶來',exact:true});
      const list=q('#lk-at');
      await input.fill(mode==='mentionSpace'?'　＠Ｍｉ，'+text:'＠阿 '+text);
      await pick.waitFor();
      if(mode==='mentionSpace'){
        await input.fill('@Mia 小心保留這一段');
        await pick.tap();
        assert.equal(await input.inputValue(),'小心保留這一段');
        await chip.tap();
        await input.fill('@Mia Lin：'+text);
      }
      await pick.tap();
      await chip.waitFor();
      assert.equal(await list.isVisible(),false);
      assert.equal(await input.inputValue(),text);
      assert.equal((await posts()).length,1);
    }else{
      await direct();
      await input.fill(text);
    }
    assert((await reply.innerText()).includes(msg.body));
    await reopen();
    await chip.waitFor();
    assert.equal(await input.inputValue(),text);
    assert.equal(await reply.isVisible(),mode!=='reaskBaseline');
    if(mode==='reaskBaseline')return console.log('✓ Old build restored the draft and destination but lost the quote');
    assert((await reply.innerText()).includes(msg.body));
    await send.tap();
    await until(async()=>(await posts()).length===2);
    const last=(await posts()).at(-1);
    assert.equal(last.reply,msg.id);
    assert.equal(last.meta.to_guest.owner,owner.me.id);
    assert.equal(last.body,text);
    return console.log('✓ Manual quote, single guest destination and text survive reopening',mode);
  }
  const wires=[],path=base+'/rest/v1/rpc/warmth_link_reask';
  p.on('request',req=>{
    const u=req.url();
    if(req.method()==='POST'&&(u===path||/\/rpc\/warmth_link_(?:send|direct_guest)$/.test(u)))wires.push({u,data:req.postDataJSON()});
  });
  const shot=async(label,el)=>{
    await el.waitFor();
    // Measure after the parent sheet's slide transition, not its first frame.
    await el.evaluate(async node=>{
      const entry=node.closest('#lksheet')||node;
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      await Promise.all(entry.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming().iterations))
        .map(animation=>animation.finished.catch(()=>{})));
      await node.ownerDocument.fonts.ready;
    });
    const box=await el.boundingBox();
    assert(box&&box.x>=-1&&box.y>=-1&&box.x+box.width<=width+1&&box.y+box.height<=845,
      label+' outside viewport '+JSON.stringify(box));
    if(!dir)return;
    await mkdir(dir,{recursive:true});
    await p.screenshot({path:join(dir,label+'.png'),scale:'css',animations:'disabled'});
  };
  const next=choose('問同一位角色'),button=q('#lksheet.on [data-f=useQuestion]');
  const open=async()=>{
    await row(answer||msg).press('Enter');
    await next.waitFor();
    await shot('menu',next);
    await next.tap();await button.waitFor();
    const dialog=q('#lksheet.on');
    assert.match(await dialog.innerText(),/使用你的對話額度/);
    assert((await dialog.innerText()).includes(msg.body));
    await shot('check',button);
  };
  const quote=async()=>{
    await button.tap();
    await reply.filter({hasText:msg.body}).waitFor();
    await chip.waitFor();
    assert.match(await chip.innerText(),/全群可見/);
    assert.equal(wires.length,0);
  };
  await shot('question',row(msg));
  if(!guide)await input.fill('原稿');
  await open();
  if(mode==='reaskOpen'){
    await peer.rpc('recall',{p_id:msg.id});
    await button.waitFor({state:'hidden',timeout:20000});
    assert.equal(await input.inputValue(),'原稿');
    assert.equal(wires.length,0);
    assert(!await reply.isVisible()&&!await chip.isVisible());
    return console.log('✓ Recall closes the confirmation before it can overwrite a draft');
  }
  if(mode==='reaskCancel'){
    await q('#lksheet.on .lk-acts [data-a=sheet-close]').tap();
    assert.equal(await input.inputValue(),'原稿');
    assert(!await chip.isVisible()&&!await reply.isVisible());
    assert.equal(wires.length,0);
    return console.log('✓ Cancelling keeps the original composer intact');
  }
  await quote();
  assert.equal(await input.inputValue(),guide?'':'原稿');
  await input.fill(text);
  await shot('draft',send);
  await reopen();
  await reply.filter({hasText:msg.body}).waitFor();
  await chip.waitFor();
  assert.equal(await input.inputValue(),text);
  assert.equal(wires.length,0);
  assert.equal((await posts()).length,answer?2:1);
  await shot('resume',reply);
  if(guide)assert.equal(lab.requests.length,0);
  if(['reaskEdit','reaskRecall','reaskRecallAnswer'].includes(mode)){
    if(mode==='reaskEdit')await peer.rpc('manage',{p_id:msg.id,p_action:'edit',p_body:'我改成問集合時間。'});
    else await (answer?owner:peer).rpc('recall',{p_id:(answer||msg).id});
    await reply.filter({hasText:'引用已變更'}).waitFor({timeout:20000});
    assert.equal(await input.inputValue(),text);
    await send.tap();
    await sleep(340);
    assert.equal(wires.length,0);
    assert.equal(await input.inputValue(),text);
    await reply.tap();
    assert.equal(await reply.isVisible(),false);
    assert(await chip.isVisible());
    return console.log('✓ A changed source does not silently send an unquoted question',mode);
  }
  if(mode==='reaskRevoke'){
    await peer.rpc('ai',{...args,p_consent:false,p_expected:epoch});
    await chip.filter({hasText:'請重新選擇角色'}).waitFor({timeout:20000});
    await send.tap();
    await sleep(320);
    assert.equal(wires.length,0);
    assert.equal(await input.inputValue(),text);
    return console.log('✓ Revocation prevents posting on the old destination and keeps the text');
  }
  let dropped=0;
  if(mode==='reaskRace')await p.route(path,async route=>{
    if(route.request().method()!=='POST')return route.continue();
    await peer.rpc('manage',{p_id:msg.id,p_action:'edit',p_body:'現在改問地點。'});
    await route.continue();
  });
  if(mode==='reaskLost')await p.route(path,async route=>{
    if(route.request().method()!=='POST'||dropped)return route.continue();
    const result=await route.fetch();
    assert.equal(result.status(),200);dropped++;
    await route.abort();
  });
  await send.tap();
  if(mode==='reaskOld'||mode==='reaskRace'){
    await q('.lk-st.bad').filter({hasText:mode==='reaskOld'?'尚未支援追問':'原提問或角色已變更'}).waitFor();
    assert.deepEqual(wires.map(x=>x.u),[path]);
    assert.equal((await posts()).length,1);
    const restore=q('[data-a=restore-ask]');
    await restore.waitFor();
    assert.equal(await q('[data-a=retry-msg]').count(),0,'definitive refusals need review, not a blind retry');
    if(mode==='reaskRace')await row(msg).filter({hasText:'現在改問地點'}).waitFor({timeout:20000});
    const rejected=q('.lk-msg.failed');
    assert.match(await rejected.innerText(),/請重新核對引用/);
    assert.doesNotMatch(await rejected.innerText(),/現在改問地點/);
    await shot('recover',restore);
    await input.fill('另一則草稿');
    await restore.tap();
    assert.equal(await input.inputValue(),'另一則草稿');
    await input.fill('');
    await restore.tap();
    assert.equal(await input.inputValue(),text);
    assert.equal(await restore.count(),0);
    await chip.waitFor();
    if(mode==='reaskRace')await reply.filter({hasText:'引用已變更'}).waitFor();
    return console.log('✓ Rejected follow-up never becomes an ordinary group post, recover the draft safely',mode);
  }
  await q('.lk-msg.me:not(.pending) .lk-directed').waitFor();
  if(mode==='reaskLost'){await sleep(1800);assert.equal(dropped,1);}
  const rows=await posts();
  const mine=rows.filter(x=>x.sender===writer.me.id&&x.kind==='text');
  assert.equal(mine.length,1);
  assert.equal(mine[0].reply,msg.id);
  assert.equal(mine[0].body,text);
  assert.deepEqual(mine[0].meta.to_guest,{owner:owner.me.id,key,name});
  assert(wires.length>0&&wires.length<=2);
  for(const w of wires){
    assert.equal(w.u,path);
    assert.deepEqual(w.data,{...args,p_body:text,p_key:key,p_epoch:epoch,p_owner:owner.me.id,
      p_client_id:mine[0].cid,p_reply:msg.id,p_answer:answer?.id??null,p_edited:null});
  }
  assert(!await reply.isVisible()&&!await chip.isVisible());
  assert.equal(await input.inputValue(),'');
  if(guide){
    await until(async()=>(await posts()).some(m=>m.kind==='bot'),100000);
    const bot=(await posts()).filter(m=>m.kind==='bot');
    assert.equal(bot.length,1);
    assert.equal(bot[0].meta.answered,mine[0].id);
    assert.match(bot[0].body,/阿文/);
    assert.equal(lab.requests.length,1);
    const prompt=JSON.stringify(lab.requests[0].messages);
    assert.match(prompt,/只答這個稱呼一次/);
    assert.doesNotMatch(prompt,/禾老師|夏社長/);
    await row(bot[0]).waitFor();
    await shot('answer',row(bot[0]));
    console.log('Local model answer',bot[0].body);
  }
  console.log('✓ Exact original question and single recipient, draft restoration, receipt and one send',mode,width);
}
try{
  if(guide)await withLocalEdge(test);
  else await test();
}finally{await Promise.all(running.map(b=>b.close()));}
