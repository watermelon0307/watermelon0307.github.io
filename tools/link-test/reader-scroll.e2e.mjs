// A real off-device message and a delayed HTTP receipt must respect a local
// reader's scroll position. Disposable loopback Auth, Postgres and Realtime.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {account,openPeer,running} from './isolated.mjs';
import {until} from './until.mjs';
const base=process.env.LOCAL_SUPABASE_URL;
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
const width=Number(process.env.DIRECT_WIDTH||390);

async function scenario(){
  const writer=await account('晴光'),reader=await account('讀者'),peer=await account('編輯');
  for(const other of [reader,peer]){
    await writer.rpc('request',{p_code:other.me.code});
    const {incoming}=await other.rpc('requests');
    await other.rpc('respond',{p_id:incoming[0].id,p_accept:true});
  }
  const {room}=await writer.rpc('group_create',{p_name:'攝影與閱讀',p_ids:[reader.me.id,peer.me.id]});
  const post=(u,body,kind='text',meta={})=>u.rpc('send',{p_room:room,p_body:body,p_kind:kind,p_meta:meta,p_client_id:randomUUID()});
  const ids=[];
  for(let i=1;i<=48;i++)ids.push((await post(i%2?writer:peer,'第 '+i+' 頁，'+(i%5?'核對照片說明。':'這一段有兩張照片，請留意兩張照片的排列順序。'))).id);
  const page=await openPeer(reader,width,{exactViewport:true});
  const reads=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{
    if(req.method()==='POST'&&req.url()===base+'/rest/v1/rpc/warmth_link_read'){
      const body=req.postDataJSON();
      if(body.p_room===room)reads.push(body.p_upto);
    }
  });
  const body='下一組我會整理好。';
  let held=false,release,receipt;
  const wait=new Promise(r=>release=r);
  await page.route(base+'/rest/v1/rpc/warmth_link_send',async route=>{
    const req=route.request();
    if(req.method()!=='POST'||req.postDataJSON().p_body!==body)return route.continue();
    held=true;
    await wait;
    const res=await route.fetch({maxRedirects:0});
    receipt=(await res.json()).id;
    await route.fulfill({response:res});
  });
  try{
    await page.evaluate(()=>WarmthOS.nav('Link.html',{}));
    const f=page.frameLocator('iframe[src*="Link.html"]').last();
    const q=s=>f.locator(s),list=q('#lk-msgs'),pill=q('.lk-pill');
    const row=id=>q('#lk-msgs .lk-msg[data-id="'+id+'"]');
    const state=()=>list.evaluate(b=>({top:b.scrollTop,gap:b.scrollHeight-b.scrollTop-b.clientHeight}));
    const settle=()=>list.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    const up=async n=>{
      await list.evaluate((b,n)=>b.scrollTop=b.scrollHeight-b.clientHeight-n,n);
      await settle();
      const s=await state();
      assert.ok(Math.abs(s.gap-n)<=1,JSON.stringify(s));
      return s.top;
    };
    await q('#lk-home .lk-row.room[data-id="'+room+'"]').click({timeout:30000});
    await row(ids.at(-1)).waitFor({timeout:26000});
    await until(()=>reads.includes(ids.at(-1)));
    await settle();
    const top=await up(28);
    const next=await post(writer,'有一張照片的說明改了。');
    await row(next.id).waitFor({timeout:28000});
    await settle();
    const after=await state(),moved=Math.round(after.top-top);
    const autoRead=reads.includes(next.id),unread=await pill.isVisible();
    console.log('short pan',JSON.stringify({moved,gap:after.gap,autoRead,unread}));
    if(unread)await pill.click();
    await until(()=>reads.includes(next.id));
    await q('#lk-in').fill(body);
    await q('.lk-send').click();
    await until(()=>held);
    await settle();
    const before=await up(241);
    release();
    await until(()=>!!receipt);
    await row(receipt).waitFor();
    await settle();
    const delivered=await state();
    console.log('late receipt',JSON.stringify({moved:Math.round(delivered.top-before),gap:delivered.gap,read:reads.includes(receipt)}));
    assert.ok(Math.abs(moved)<=1 && !autoRead && unread,'short pan stolen or unread receipt sent');
    assert.ok(Math.abs(delivered.top-before)<=1 && !reads.includes(receipt),'slow acknowledgement stole focus');
    assert.equal(await row(receipt).count(),1);
    const end=await post(peer,'上一頁的說明也核對過了。');
    await row(end.id).waitFor({timeout:28000});
    await pill.waitFor();
    assert.ok(!reads.includes(end.id));
    assert.match(await pill.textContent(),/1 則/);
    await pill.click();
    await until(()=>reads.includes(end.id));
    assert.ok((await state()).gap<=1);
    assert.equal(reads.filter(id=>id===end.id).length,1);
    // Measure the first fully visible bubble relative to the list, not the
    // document. Older rows, headings, themes and the soft keyboard may move.
    const spot=()=>list.evaluate(b=>{
      const bounds=b.getBoundingClientRect();
      const m=[...b.querySelectorAll('.lk-msg[data-id]')].find(el=>{
        const r=el.getBoundingClientRect();
        return r.top>=bounds.top && r.bottom<=bounds.bottom;
      });
      return {id:Number(m.dataset.id),top:b.scrollTop,offset:(m.getBoundingClientRect().top-bounds.top)/(bounds.height/b.offsetHeight||1)};
    });
    const check=async(tag,from)=>{
      await settle();
      const to=await spot();
      console.log(tag,'same bubble',from.id===to.id,'offset',Math.round(to.offset-from.offset));
      assert.equal(to.id,from.id,tag);
      assert.ok(Math.abs(to.offset-from.offset)<=1.15,tag);
    };
    await up(520);
    const here=await spot();
    const replacement='調整照片說明，這次加上一段比較詳細的採訪紀錄。'.repeat(8);
    await writer.rpc('manage',{p_id:ids[12],p_action:'edit',p_body:replacement});
    await row(ids[12]).filter({hasText:replacement}).waitFor({timeout:30000});
    await check('edit above',here);
    await q('[data-a="info"]').first().click();
    await q('.v-info').waitFor();
    const off=await post(peer,'等你回到對話再讀。');
    await q('.v-info [data-a="back"]').first().click();
    await row(off.id).waitFor({timeout:26000});
    await check('room details and back',here);
    assert.ok(!reads.includes(off.id));
    assert.match(await pill.textContent(),/1 則/);
    let fault=true,requests=0;
    await page.route(base+'/rest/v1/rpc/warmth_link_messages',route=>{
      const r=route.request();
      if(r.method()==='POST' && r.postDataJSON().p_before>0) {
        requests++;
        if(fault)return route.abort('connectionfailed');
      }
      return route.continue();
    });
    const beforePage=await list.evaluate(b=>{
      b.scrollTop=25;
      const box=b.getBoundingClientRect();
      const m=[...b.querySelectorAll('.lk-msg[data-id]')].find(n=>n.getBoundingClientRect().top>=box.top);
      return {id:Number(m.dataset.id),offset:(m.getBoundingClientRect().top-box.top)/(box.height/b.offsetHeight||1)};
    });
    const retry=q('[data-a="retry-older"]');
    await retry.waitFor({timeout:24000});
    await check('history read failure',beforePage);
    const attempts=requests;
    await list.evaluate(b=>{for(let i=0;i<12;i++)b.dispatchEvent(new Event('scroll'));});
    await settle();
    assert.equal(requests,attempts,'scroll events must not retry a failed history request');
    fault=false;
    await retry.click();
    await row(ids[0]).waitFor({timeout:22000});
    assert.equal(requests,attempts+1);
    await retry.waitFor({state:'hidden'});
    await check('prepend history',beforePage);
    assert.ok(!reads.includes(off.id));
    await pill.click();
    await until(()=>reads.includes(off.id));
    const height=page.viewportSize().height;
    await page.setViewportSize({width,height:height-180});
    await settle();
    await until(async()=>Math.abs((await state()).gap)<=1);
    const text='以免我忘記，先記下來。';
    await q('#lk-in').fill(text.repeat(10));
    await settle();
    await until(async()=>Math.abs((await state()).gap)<=1);
    await up(140);
    const beforeResize=await spot();
    await page.setViewportSize({width,height:height-218});
    await check('viewport height',beforeResize);
    assert.ok(Math.abs((await state()).top-beforeResize.top)<=1,'a scaled desktop should preserve local scrollTop');
    assert.equal(await q('#lk-in').inputValue(),text.repeat(10));
    assert.deepEqual(errors,[]);
    console.log('✓ 28 px pan, delayed receipt, fresh count, explicit jump and one read',width);
  }finally{release();}
}
try{await scenario();}finally{await Promise.all(running.map(b=>b.close()));}
