// Requires a throwaway loopback Auth/PostgREST/Realtime stack. Setting
// LOCAL_GENERATION=1 adds the real local Edge and CPU model to the test.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {openPeer,account,sleep,running} from './isolated.mjs';
import {until} from './until.mjs';
import {verifyPair,pairPhoto} from './paired-view.mjs';
import {withLocalEdge} from './loopback.mjs';

const base=process.env.LOCAL_SUPABASE_URL;
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
const stalled=process.env.PRACTICE_MODE==='mentionTimeout';
const mention=stalled||['mention','mentionKeys'].includes(process.env.PRACTICE_MODE);
const dir=(mention && process.env.PRACTICE_SHOTS)||process.env.FRIEND_SHOTS, width=Number(process.env.DIRECT_WIDTH||390);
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
  const access=process.env.PRACTICE_MODE==='mentionAccess';
  let sideRoom;
  if(access){
    sideRoom=(await writer.rpc('direct',{p_friend:a.me.id})).room;
    await a.rpc('send',{p_room:sideRoom,p_kind:'text',p_body:'好友訊息',p_client_id:randomUUID()});
  }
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
  const calls=[],wire=[],statuses=[];
  p.on('response',r=>{
    if(r.request().method()==='POST' && r.url().endsWith('/link/away')) statuses.push(r.status());
  });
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
  const pick=who=>frame.getByRole('button',{name:'點名 '+name+' · '+who+'帶來',exact:true});
  const options=q('#lk-at');
  if(access){
    await text.fill('@阿澄 試著回覆我');
    const initial=await pick(whoB).elementHandle();
    assert(initial,'The role is initially available');
    await b.rpc('ai',{p_room:room,p_consent:false,p_expected:epoch});
    await options.waitFor({state:'hidden'});
    await chip.waitFor({state:'hidden'});
    assert.doesNotMatch(await text.getAttribute('placeholder'),/@/);
    await initial.evaluate(btn=>btn.click());
    assert.equal(await chip.isVisible(),false);
    assert.equal(await text.inputValue(),'@阿澄 試著回覆我');
    assert.equal(await options.locator('button').count(),0);
    await q('#lk-chead button[data-a=back]').tap();
    await q('#lk-home .lk-row.room[data-id="'+sideRoom+'"]').tap();
    await q('#lk-msgs').filter({hasText:'好友訊息'}).waitFor();
    await text.fill('@');
    assert.doesNotMatch(await text.getAttribute('placeholder'),/@/);
    assert.equal(await options.isVisible(),false);
    assert.equal(await chip.isVisible(),false);
    await q('#lk-chead button[data-a=back]').tap();
    await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
    await q('button[data-a=scope]').filter({hasNotText:'AI 已授權'}).waitFor();
    assert.equal(await text.inputValue(),'@阿澄 試著回覆我');
    assert.equal(await options.isVisible(),false);
    await text.fill('@');
    assert.equal(await options.isVisible(),false);
    assert.equal((await read()).length,0);
    assert.equal(wire.length,0);
    assert.equal(calls.length,0);
    assert.equal(writer.errors,0);
    assert(writer.joins>0);
    return console.log('✓ Withdrawing consent dismisses choices and invalidates old taps. No chooser in private chat. Draft intact, no send.');
  }
  if(mention){
    assert.match(await text.getAttribute('placeholder'),/@ 點名/);
    for(const s of ['請寄到 tea@example.org','@不存在','＠＠','阿澄，早安']){
      await text.fill(s);
      assert.equal(await options.isVisible(),false);
    }
    await text.fill('@');
    console.log('Shortcut shown',await options.isVisible());
    assert(await options.isVisible(),'Typing @ must offer authorized guest choices');
    await pick(whoA).waitFor();
    await pick(whoB).waitFor();
    assert.equal(await options.locator('button').count(),2);
    assert.match(await options.innerText(),/全群可見/);
    assert.match(await options.innerText(),/額度/);
    assert.equal(await q('#lkroot').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    await shot('list');
    await text.dispatchEvent('compositionstart');
    await options.waitFor({state:'hidden'});
    await text.dispatchEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
    assert.equal(await text.inputValue(),'@');
    assert.equal(wire.length,0);
    await text.dispatchEvent('compositionend');
    await options.waitFor();
    await text.press('Escape');
    await options.waitFor({state:'hidden'});
    assert.equal(await text.inputValue(),'@');
    await text.fill('@阿');
    await pick(whoA).tap();
    await chip.filter({hasText:whoA}).waitFor();
    assert.doesNotMatch(await text.getAttribute('placeholder'),/@/);
    assert.equal(await text.inputValue(),'');
    assert.equal(await send.getAttribute('aria-disabled'),'true');
    await text.fill('這週社團想一起做什麼？');
    await options.waitFor({state:'hidden'});
  }else{
    await choose(a,whoA);
    await text.fill('這週社團想一起做什麼？');
  }
  await chip.tap();
  assert.equal(await text.inputValue(),'這週社團想一起做什麼？');
  if(mention){
    await text.fill('＠阿澄，這週社團想一起做什麼？');
    await pick(whoB).waitFor();
    await shot('choose');
    if(process.env.PRACTICE_MODE==='mentionKeys'){
      await text.press('ArrowDown');
      const first=await options.evaluate(el=>el.contains(el.ownerDocument.activeElement));
      assert(first,'Down arrow enters the matching choices');
      if(!await pick(whoB).evaluate(b=>b===b.ownerDocument.activeElement))await p.keyboard.press('ArrowRight');
      assert(await pick(whoB).evaluate(b=>b===b.ownerDocument.activeElement));
      await p.keyboard.press('Enter');
    }else await pick(whoB).tap();
    await chip.filter({hasText:whoB}).waitFor();
    await options.waitFor({state:'hidden'});
    assert.equal(await text.inputValue(),'這週社團想一起做什麼？');
    assert.equal(wire.length,0);
    assert.equal(calls.length,0);
    assert.equal((await read()).length,Number(parallel));
    await shot('chosen');
  }else await choose(b,whoB,true);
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
  if(stalled){
    const marker=q('[data-answer-missing]');
    await text.fill('另外一段還在寫');
    await marker.waitFor({timeout:72000});
    assert.deepEqual(statuses,[504]);
    assert.equal(await marker.count(),1);
    assert.equal(await q('.lk-msg.me[data-id="'+m.id+'"] [data-answer-missing]').count(),1);
    assert.equal(await marker.textContent(),'提問已送達，尚未確認 AI 回覆');
    assert.equal(await text.inputValue(),'另外一段還在寫');
    assert.equal(await q('.lk-msg.failed').count(),0);
    assert.deepEqual((await read()).map(x=>x.id),messages.map(x=>x.id));
    assert.equal(lab.hits,1);
    await shot('timeout');
    await checkCharges(writer,a,b,false);
    await writer.rpc('recall',{p_id:m.id});
    await marker.waitFor({state:'hidden'});
    assert.equal(await text.inputValue(),'另外一段還在寫');
    assert.equal(calls.length,1);
    assert.equal(calls[0].owner,b.me.id);
    console.log('✓ 504 on one checked AI invitation. One public question, zero AI replies or retained charges, no automatic retry. Recall cleared only the local note.');
  }else if(lab){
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
    const elapsed=Date.parse(answer.at)-Date.parse(m.at);
    assert(elapsed>0);
    const rate=Math.round(Array.from(answer.body.trim()).length*120000/elapsed)/10;
    const sentBefore=wire.length;
    await q('.lk-msg[data-id="'+answer.id+'"] [data-menu]').first().press('Enter');
    const timing=frame.getByRole('menuitem',{name:'這次回覆用時',exact:true});
    await timing.waitFor();
    await shot('timing-choice');
    await timing.tap();
    const shown=q('#lksheet.on [data-question-pace]');
    await shown.waitFor();
    const label=await shown.innerText();
    assert(label.includes((rate||'<0.1')+' WPM') && label.includes(elapsed<1000?elapsed+' 毫秒':(elapsed/1000).toFixed(2)+' 秒'));
    assert(!label.includes(answer.body) && !label.includes(m.body));
    await shot('timing');
    await q('#lksheet.on [data-a=sheet-close]').tap();
    await shown.waitFor({state:'hidden'});
    assert.equal(wire.length,sentBefore);
    console.log('✓ Checked server reply interval on the asking phone',elapsed,'ms,',rate,'WPM');
    if(side)assert.equal(await q('.lk-msg[data-id="'+side.id+'"] button.lk-directed').count(),0);
    const context=JSON.stringify(lab.requests);
    assert(context.includes('手作社社員'));
    assert(context.includes('提一個你自己想做的點子'));
    assert(context.includes('別排定行程、替人答應'));
    assert(context.includes('別猜行蹤'));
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
    assert.equal(await q('[data-answer-missing]').count(),0);
    await checkCharges(writer,a,b,true);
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
    if(mention){
      await text.fill('@阿澄 不要轉給其他角色。');
      await pick(whoB).tap();
      await chip.filter({hasText:whoB}).waitFor();
      assert.equal(await text.inputValue(),'不要轉給其他角色。');
    }else{
      await choose(b,whoB);
      await text.fill('不要轉給其他角色。');
    }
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
// Only the isolated fixture can read these test meters. No service
// credential goes to the browser or appears in the screenshot.
async function checkCharges(writer,a,b,success){
  const local=process.env.LOCAL_SERVICE;
  assert(local);
  for(const u of [writer,a,b]){
    const r=await fetch(base+'/rest/v1/warmth_charges?select=cost&cat=eq.chat&user_id=eq.'+u.session.user.id,
      {redirect:'error',headers:{apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+local}});
    assert.equal(r.status,200);
    assert.deepEqual((await r.json()).map(x=>x.cost),success&&u===writer?[1]:[]);
  }
}
// Accept a real request but supply no bytes. The deployed handler's
// normal provider deadline must release the claim and refund the caller.
async function withNoResponse(){
  assert.equal(process.env.LOCAL_GENERATION,'1');
  const {createServer}=await import('node:http');
  const {once}=await import('node:events');
  const lab={hits:0};
  const provider=createServer(req=>{
    if(req.method==='POST'&&req.url==='/v1/chat/completions')lab.hits++;
    req.resume();
  });
  provider.listen(27582,'127.0.0.1');
  await once(provider,'listening');
  try { await run(lab); }
  finally { provider.close(); provider.closeAllConnections(); }
}
try {
  if(stalled)await withNoResponse();
  else if(process.env.LOCAL_GENERATION==='1')await withLocalEdge(run);
  else await run();
}finally{
  await Promise.all(running.map(b=>b.close()));
}
