// Requires a throwaway loopback Auth/PostgREST/Realtime stack. Setting
// LOCAL_GENERATION=1 adds the real local Edge and CPU model to the test.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {openPeer,account,sleep,running} from './isolated.mjs';
import {until} from '../casebook-test/web.mjs';
import {verifyPair,pairPhoto} from './paired-view.mjs';
import {withLocalEdge} from '../casebook-test/loopback.mjs';

const base=process.env.LOCAL_SUPABASE_URL;
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
const dir=process.env.FRIEND_SHOTS, width=Number(process.env.DIRECT_WIDTH||390);
const key='twins-88',name='阿澄',samePeople=width!==390;
const makeRoom=async()=>{
  const writer=await account('小禾'),a=await account('小文'),b=await account(samePeople?'小文':'青葉');
  for(const u of [a,b]){
    await writer.rpc('request',{p_code:u.me.code});
    const list=await u.rpc('requests');
    await u.rpc('respond',{p_id:list.incoming[0].id,p_accept:true});
  }
  const {room}=await writer.rpc('group_create',{p_name:'社團小書房',p_ids:[a.me.id,b.me.id]});
  const invite=u=>u.rpc('guest_set',{p_room:room,p_name:name,p_key:key});
  await invite(a);await invite(b);
  let {epoch}=await writer.rpc('ai',{p_room:room});
  if(process.env.LINK_BOOK==='1'){
    const book=await writer.rpc('book_save',{p_room:room,p_expected:epoch,p_book:'週六在美術室。',p_topics:[
      {keys:['社團','聚會'],body:'這次會帶藍色的紙。'},
      {keys:['園藝社','花盆'],body:'向日葵每週澆水。'}
    ]});
    assert(book.changed&&!book.enabled);
    epoch=book.epoch;
  }
  for(const u of [writer,a,b])await u.rpc('ai',{p_room:room,p_consent:true,p_expected:epoch});
  return {writer,a,b,room,epoch};
};
async function run(lab){
  const {writer,a,b,room,epoch}=await makeRoom();
  const order=(await writer.rpc('room',{p_room:room})).members.filter(m=>!m.me);
  assert.equal(order.length,2);
  const whoA=samePeople&&order[1].id===a.me.id?'小文（成員2）':'小文';
  const whoB=samePeople?(order[1].id===b.me.id?'小文（成員2）':'小文'):'青葉';
  assert.notEqual(whoA,whoB);
  if(lab)for(const [u,persona] of [[a,'在園藝社照顧盆栽，最愛仙人掌。'],[b,'手作社社員，最愛摺紙船。習慣用繁體中文，話少。']]){
    const args={p_room:room,p_key:key,p_owner:u.me.id};
    const {version}=await u.rpc('guest_review',{...args,p_op:'read'});
    await u.rpc('guest_review',{...args,p_op:'share',p_persona:persona,p_expected:version,p_every:true});
  }
  // Only in the parallel integration scenario, seed a real public question
  // addressed to A. A different sender owns it, so this browser must
  // neither claim that turn nor carry its content into B's model request.
  const parallel=!!lab&&process.env.LINK_PARALLEL==='1';
  const side=parallel?await a.rpc('direct_guest',{p_room:room,p_owner:a.me.id,p_key:key,
    p_body:'仙人掌開花了，園藝社怎麼照顧？',p_client_id:randomUUID(),p_epoch:epoch}):null;
  const p=await openPeer(writer,width,{exactViewport:true});
  const calls=[],wire=[];
  p.on('request',r=>{
    if (r.method()!=='POST')return;
    if (r.url().endsWith('/link/away'))calls.push(r.postDataJSON());
    if (/\/rpc\/warmth_link_(?:direct_guest|send)$/.test(r.url()))wire.push(r.postDataJSON());
  });
  const shot=async label=>{
    // A tap may cause WebKit to pan the unscaled document even
    // though the inner root itself has no visual overflow.
    const box=await q('#lkroot').boundingBox();
    assert(box&&box.x>=-1&&box.y>=-1&&box.x+box.width<=width+1&&box.y+box.height<=845,
      label+' moved outside the viewport '+JSON.stringify(box));
    if(!dir)return;
    await mkdir(dir,{recursive:true});
    await p.screenshot({animations:'disabled',path:join(dir,'direct-'+width+'-'+label+'.png')});
  };
  const read=async()=>(await a.rpc('messages',{p_room:room})).messages.filter(m=>m.kind==='text'||m.kind==='bot');
  const frame=p.frameLocator('iframe[src*="Link.html"]').last(),q=s=>frame.locator(s);
  const select=u=>q('.lk-guest[data-owner="'+u.me.id+'"]');
  const chip=q('[data-a=cancel-direct]'),text=q('#lk-in'),send=q('#lkroot [data-a=send]');
  const choose=async (u,who,save=false)=>{
    assert.equal(await select(u).locator('small').innerText(),'由 '+who+' 帶來');
    await select(u).tap();
    const card=q('#lksheet.on');
    assert.match(await card.locator('.lk-who-card').innerText(),new RegExp(who));
    if(save)await shot('choose');
    await card.locator('[data-f=directGuest]').tap();
    await chip.waitFor();
    assert((await chip.innerText()).includes(who));
    assert((await chip.innerText()).includes('全群可見'));
  };
  const enter=async()=>{
    await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
    await q('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor();
    assert.equal(await q('.lk-guest[data-k="'+key+'"]').count(),2);
  };
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}));
  await enter();
  await choose(a,whoA);
  await text.fill('這週社團想一起做什麼？');
  await chip.tap();
  assert.equal(await text.inputValue(),'這週社團想一起做什麼？');
  await choose(b,whoB,true);
  await q('#lk-chead button[data-a=back]').tap();
  await enter();
  await chip.filter({hasText:whoB}).waitFor();
  assert.equal(await text.inputValue(),'這週社團想一起做什麼？');
  assert((await chip.boundingBox()).width<=width);
  await shot('draft');
  const endpoint=base+'/rest/v1/rpc/warmth_link_direct_guest';
  let dropped=0;
  // Drop one ACK after the real database has committed. The app can
  // recover via realtime or by replaying the same idempotent request.
  await p.route(endpoint,async r=>{
    if(dropped||r.request().method()!=='POST')return r.continue();
    const result=await r.fetch();
    assert.equal(result.status(),200);
    ++dropped;
    await r.abort('failed');
  });
  await send.tap();
  await chip.waitFor({state:'hidden'});
  await q('.lk-msg.me:not(.pending) .lk-directed').filter({hasText:whoB}).waitFor();
  await sleep(1550);
  assert.equal(dropped,1);
  assert.equal(await q('.lk-msg.me').count(),1);
  assert(wire.length>=1&&wire.length<=2);
  assert(wire.every(x=>x.p_owner===b.me.id&&x.p_key===key&&x.p_client_id===wire[0].p_client_id&&x.p_epoch===epoch));
  const messages=await read();
  if(side)assert.equal(messages[0].id,side.id);
  const m=messages[Number(parallel)];
  assert.equal(m.body,'這週社團想一起做什麼？');
  assert.deepEqual(m.meta.to_guest,{name,key,owner:b.me.id});
  assert.equal(await text.inputValue(),'');
  await shot('posted');
  if(lab){
    await until(async()=>(await read()).some(x=>x.kind==='bot'),68000);
    const [,answer,...more]=(await read()).slice(Number(parallel));
    assert.equal(more.length,0);
    assert.equal(answer.meta.answered,m.id);
    assert.equal(answer.sender,b.me.id);
    assert.match(answer.body,/[摺折紙纸船]/u);
    assert.doesNotMatch(answer.body,/仙人掌|盆栽|園藝社/);
    await q('.lk-msg.bot .lk-quote').filter({hasText:'回覆這次點名'}).waitFor();
    await shot('answer');
    await pairPhoto(p,frame,'away');
    await verifyPair(frame,m,answer);
    if(side)assert.equal(await q('.lk-msg[data-id="'+side.id+'"] button.lk-directed').count(),0);
    const context=JSON.stringify(lab.requests);
    assert(context.includes('手作社社員'));
    if(process.env.LINK_BOOK==='1'){
      assert(context.includes('週六在美術室。'));
      assert(context.includes('這次會帶藍色的紙。'));
      assert(!context.includes('向日葵'));
      console.log('✓ 使用群世界書的共同內容與命中話題，排除未命中段落');
    }
    assert.equal(context.includes('略過其他角色的點名問答'),parallel);
    if(parallel)assert(!context.includes('園藝社'));
    for (const secret of [key,epoch,room,a.me.id,b.me.id,writer.me.id,'仙人掌'])assert(!context.includes(secret));
    await sleep(2200);
    assert.equal(calls.length,1);
    assert.equal(lab.requests.length,1);
    assert.equal(calls[0].owner,b.me.id);
    assert.equal((await read()).length,2+Number(parallel));
    // Only the isolated fixture can read these test meters. No token
    // leaves this process or appears in the screenshot.
    const local=process.env.LOCAL_SERVICE;
    assert(local);
    for(const u of [writer,a,b]){
      const r=await fetch(base+'/rest/v1/warmth_charges?select=cost&cat=eq.chat&user_id=eq.'+u.session.user.id,
        {redirect:'error',headers:{apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+local}});
      assert.equal(r.status,200);
      assert.deepEqual((await r.json()).map(x=>x.cost),u===writer?[1]:[]);
    }
    console.log('✓ One selected cloud AI answered on the real model, one matching receipt',answer.body.slice(0,60));
  }else{
    assert.equal(calls.length,0);
    await p.unroute(endpoint);
    const before=wire.length;
    await p.route(endpoint,r=>r.request().method()==='POST'?
      r.fulfill({status:404,headers:{'access-control-allow-origin':'*'},json:{code:'PGRST202',message:'Unavailable'}}):r.continue());
    await choose(a,whoA);
    await text.fill('這句在舊伺服器不能發出。');
    await send.tap();
    await q('.lk-msg.failed').filter({hasText:'沒有改用一般訊息'}).waitFor();
    assert.equal(wire.length,before+1);
    assert.equal((await read()).length,1);
    await q('[data-a=drop-msg]').tap();
    await p.unroute(endpoint);
    await choose(b,whoB);
    await text.fill('不要轉給其他角色。');
    await b.rpc('guest_remove',{p_room:room});
    await q('#lk-chead button[data-a=back]').tap();
    await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
    await chip.filter({hasText:'請重新選擇角色'}).waitFor();
    await send.tap();
    assert.equal(await text.inputValue(),'不要轉給其他角色。');
    await shot('stale');
    assert.equal(wire.length,before+1);
    await chip.tap();
    assert.equal(await text.inputValue(),'不要轉給其他角色。');
    await text.fill('這句是普通群聊。');
    await send.tap();
    await until(async()=>(await read()).length===2);
    const normal=(await read()).at(-1);
    assert.equal(normal.body,'這句是普通群聊。');
    assert.deepEqual(normal.meta,{});
  }
  assert.equal(writer.errors,0);
  assert(writer.joins>0);
  assert.equal(await q('#lkroot').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
  console.log('✓ Same key and name, correct owner, restored draft, lost receipt, confirmed public message',width);
}
try {
  if(process.env.LOCAL_GENERATION==='1')await withLocalEdge(run);
  else await run();
}finally{
  await Promise.all(running.map(b=>b.close()));
}
