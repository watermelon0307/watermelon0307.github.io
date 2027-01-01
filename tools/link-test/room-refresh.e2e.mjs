// Real Auth, PostgreSQL, PostgREST and Realtime on loopback. Delay a real
// successful response until after a newer database signal reaches the UI.
// No injected deck, message, identity, timer, model or Realtime event.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {account,openPeer,running} from './isolated.mjs';
import {until} from './until.mjs';
const base=process.env.LOCAL_SUPABASE_URL;
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
const width=Number(process.env.DIRECT_WIDTH||390);

async function scenario(){
  const reader=await account('讀者'),writer=await account('主筆'),peer=await account('編輯');
  for(const other of [writer,peer]){
    await reader.rpc('request',{p_code:other.me.code});
    const {incoming}=await other.rpc('requests');
    await other.rpc('respond',{p_id:incoming[0].id,p_accept:true});
  }
  const {room}=await reader.rpc('group_create',{p_name:'校刊編輯室',p_ids:[writer.me.id,peer.me.id]});
  const post=body=>writer.rpc('send',{p_room:room,p_body:body,p_kind:'text',p_client_id:randomUUID()});
  const start=await post('今天一起校稿。');
  const page=await openPeer(reader,width,{exactViewport:true});
  const reads=[],errors=[];
  let armed=true,held=false,release,finished=false;
  const barrier=new Promise(resolve=>{release=resolve;});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/rest/v1/rpc/warmth_link_messages',async route=>{
    const req=route.request();
    if(req.method()!=='POST')return route.continue();
    const query=req.postDataJSON();
    if(query.p_room!==room||!Number.isSafeInteger(query.p_after))return route.continue();
    reads.push(query.p_after);
    if(!armed||query.p_after!==start.id)return route.continue();
    armed=false;
    try{
      const old=await route.fetch({maxRedirects:0});
      assert.equal(old.status(),200);
      assert.deepEqual((await old.json()).messages,[]);
      held=true;
      await barrier;
      // Chromium may discard a route that was aborted in the page.
      await route.fulfill({response:old}).catch(()=>{});
    }catch(e){
      errors.push(e.message);
      await route.abort().catch(()=>{});
    }finally{finished=true;}
  });
  try{
    await page.evaluate(()=>WarmthOS.nav('Link.html',{}));
    const frame=page.frameLocator('iframe[src*="Link.html"]').last();
    const home=frame.locator('#lk-home .lk-row.room[data-id="'+room+'"]');
    const row=m=>frame.locator('.lk-msg[data-id="'+m.id+'"] .lk-bub');
    await home.waitFor();
    await until(()=>reader.joins>0,24000);
    await home.tap();
    await row(start).waitFor();
    await until(()=>held,25000);
    assert.deepEqual(errors,[]);
    const pulses=reader.pulses;
    const at=Date.now(),second=await post('第二頁的標題換好了。');
    await until(()=>reader.pulses>pulses,14000);
    await row(second).waitFor({timeout:12000});
    const elapsed=Date.now()-at;
    assert.deepEqual(reads.filter(n=>n===start.id),[start.id,start.id]);
    assert.equal(await row(second).innerText(),second.body);
    release();
    await until(()=>finished);
    const third=await post('第三頁也好了。');
    await row(third).waitFor({timeout:14000});
    assert(reads.includes(second.id),'read the next page from the newest confirmed id');
    for(const m of [start,second,third]){
      assert.equal(await row(m).count(),1);
      assert.equal(await row(m).innerText(),m.body);
    }
    assert.deepEqual(errors,[]);
    // A live room can be left in the multitasking stack. Keep the real
    // membership, push connection and input while another app covers it.
    const field=frame.locator('#lk-in');
    const draft='還有一件事，等下再送。';
    await field.fill(draft);
    await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
    await frame.locator('html.wos-covered, html.wos-parked').waitFor({state:'attached'});
    const count=reads.length,before=reader.pulses;
    const fourth=await post('我把錯字改好了。');
    await until(()=>reader.pulses>before,16000);
    const fifth=await post('最後再對一下日期。');
    await until(()=>reader.pulses>before+1,16000);
    assert.equal(await row(fourth).count(),0);
    assert.equal(reads.length,count);
    await page.evaluate(()=>WarmthOS.back());
    await row(fifth).waitFor({timeout:18000});
    assert.equal(await row(fourth).count(),1);
    assert.equal(await row(fifth).count(),1);
    assert.equal(await field.inputValue(),draft);
    assert.equal(reads[count],third.id,'resume from last confirmed message');
    assert.deepEqual(errors,[]);
    console.log('✓ Two real messages waited behind Notes. Restored the input and replayed the gap once.');
    console.log('✓ Realtime arrived during a held room read. Recovered both rows once without advancing past the gap.',width,elapsed+'ms');
  }finally{release();}
}
try{await scenario();}finally{await Promise.all(running.map(b=>b.close()));}
