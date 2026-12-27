// Real local Auth, PostgREST and Realtime. Hold completed reads, never
// manufacture messages, authorization or edit versions in the browser.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {account,openPeer,running,sleep} from './isolated.mjs';
import {until} from './until.mjs';

const mode=process.env.PRACTICE_MODE||'revOrder';
const width=Number(process.env.DIRECT_WIDTH||390);
const lock=()=>{
  let release;
  const ready=new Promise(done=>{release=done;});
  return {ready,release};
};

async function measure({p,room,viewer,row,first,other,tail,list,edit}){
  let n=0,busy=0,peak=0,ts;
  const data=[];
  await p.route('**/rpc/warmth_link_changes',async route=>{
    const req=route.request();
    if(req.method()!=='POST'||req.postDataJSON()?.p_room!==room)return route.continue();
    n++;
    if(!ts)ts=performance.now();
    busy++;peak=Math.max(peak,busy);
    const result=await route.fetch();
    assert(result.ok());
    await sleep(300);
    await route.fulfill({response:result});
    busy--;
  });
  for(let i=0;i<5;i++){
    const body='第 '+(i+2)+' 次，改在禮堂嗎？';
    ts=null;n=0;peak=0;
    const before=await row(other).elementHandle();
    const end=await row(tail).elementHandle();
    await list.evaluate((list,body)=>{
      window.quoteDone=new Promise((resolve,reject)=>{
        const t=setTimeout(()=>{o.disconnect();reject(new Error('quote timed out'));},18000);
        const o=new MutationObserver(()=>{
          if(list.querySelector('.lk-quote')?.textContent.includes(body)){
            o.disconnect();clearTimeout(t);resolve();
          }
        });
        o.observe(list,{subtree:true,childList:true,characterData:true});
      });
    },body);
    const start=performance.now();
    await edit(body);
    await list.evaluate(()=>window.quoteDone);
    const elapsed=Math.round(performance.now()-ts);
    const overall=Math.round(performance.now()-start);
    assert.equal(await row(first).innerText(),body);
    await until(()=>busy===0&&n>=2);
    const refs=await Promise.all([before,end].map(h=>h.evaluate(el=>el.isConnected)));
    data.push({elapsed,overall,n,peak,refs});
    await sleep(180);
  }
  assert.equal(viewer.errors,0);
  for(const score of data)console.log('MEASURED',JSON.stringify(score));
}

async function test(){
  const viewer=await account('小文'),author=await account('小文'),owner=await account('小禾');
  const history=['revHistory','revTheme','revOlder','revLate','revLocal'].includes(mode);
  const longHistory=mode==='revHistory'||mode==='revTheme';
  const extra=history?(longHistory?104:45):0;
  const members=[author,owner];
  if(extra>80)members.push(await account('阿林'));
  for(const u of members){
    await viewer.rpc('request',{p_code:u.me.code});
    const {incoming}=await u.rpc('requests');
    await u.rpc('respond',{p_id:incoming[0].id,p_accept:true});
  }
  const {room}=await viewer.rpc('group_create',{p_name:'排練室',p_ids:members.map(u=>u.me.id)});
  const opts={p_room:room},key='craft',name='小澄';
  await owner.rpc('guest_set',{...opts,p_name:name,p_key:key});
  const {epoch}=await viewer.rpc('ai',opts);
  for(const u of [viewer,...members])await u.rpc('ai',{...opts,p_consent:true,p_expected:epoch});
  const first=await author.rpc('direct_guest',{...opts,p_key:key,p_owner:owner.me.id,p_epoch:epoch,
    p_body:'第一次在教室集合嗎？',p_client_id:randomUUID()});
  const text='我來帶筆記本。';
  const cite=await author.rpc('send',{...opts,p_kind:'text',p_body:text,p_meta:{reply:first.id},p_client_id:randomUUID()});
  assert.equal(cite.reply,first.id);
  const edit=p_body=>author.rpc('manage',{p_id:first.id,p_action:'edit',p_body});
  const read=()=>viewer.rpc('manage',{p_id:first.id,p_action:'get'});
  const other=await owner.rpc('send',{...opts,p_kind:'text',p_body:'保留這一行。',p_client_id:randomUUID()});
  const old='第二次，改在走廊嗎？',latest='第三次，改在禮堂嗎？';
  let tail;
  for(let i=0;i<extra;i++){
    const sender=[viewer,...members][i%(members.length+1)];
    tail=await sender.rpc('send',{...opts,p_kind:'text',p_body:'排練記錄 '+(i+1),p_client_id:randomUUID()});
  }
  const p=await openPeer(viewer,width,{exactViewport:true});
  if(mode==='revTheme')await p.evaluate(()=>localStorage.setItem('warmth.chat.look',
    JSON.stringify({bub:{all:{q:{shape:'pill',mine:'grass',theirs:'lemon'}}}})));
  const frame=p.frameLocator('iframe[src*="Link.html"]').last(),q=s=>frame.locator(s);
  const row=m=>q('.lk-msg[data-id="'+m.id+'"] [data-menu]').first();
  const quote=q('.lk-msg[data-id="'+cite.id+'"] .lk-quote').first();
  const input=q('#lk-in'),chip=q('[data-a=cancel-direct]'),reply=q('[data-a=cancel-reply]');
  const enter=async(expected=first.body)=>{
    await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
    await q('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor();
    await row(first).waitFor();
    await quote.filter({hasText:expected}).waitFor();
  };
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}));
  if(mode==='revFirst'){
    // Fetch a real old page first, then allow the room metadata to see the edit.
    let changed=false;
    const commit=lock();
    await p.route('**/rpc/warmth_link_room',async route=>{
      if(route.request().method()==='POST'&&route.request().postDataJSON()?.p_room===room)await commit.ready;
      await route.continue();
    });
    await p.route('**/rpc/warmth_link_messages',async route=>{
      const req=route.request();
      if(changed||req.method()!=='POST'||req.postDataJSON()?.p_room!==room||req.postDataJSON()?.p_after!=null)
        return route.continue();
      const original=await route.fetch();
      assert(original.ok());
      const page=await original.json();
      assert.equal(page.messages.find(m=>m.id===first.id).body,first.body);
      await edit(latest);
      changed=true;
      commit.release();
      await route.fulfill({response:original});
    });
    await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
    await row(first).filter({hasText:latest}).waitFor({timeout:22000});
    await quote.filter({hasText:latest}).waitFor();
    assert(changed);
    return console.log('✓ Edit between the initial room and message reads caught without reopening');
  }
  if (history) {
    const list=q('#lk-msgs'),rows=q('.lk-msg[data-id]');
    await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
    await q('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor();
    await row(tail).waitFor();
    const lastNode=await row(tail).elementHandle();
    const scroll=()=>list.evaluate(el=>{el.scrollTop=0;el.dispatchEvent(new Event('scroll'));});
    const complete=async()=>{
      await row(first).filter({hasText:latest}).waitFor({timeout:25000});
      await quote.filter({hasText:latest}).waitFor();
      assert.equal(await row(first).innerText(),(await read()).body);
      assert.equal(await rows.count(),3+extra);
      assert(await lastNode.evaluate(el=>el.isConnected));
      assert.equal(viewer.errors,0);
    };
    if(longHistory){
      for (let page=0;page<2;page++){
        const before=await rows.count();
        await scroll();
        await until(async()=>await rows.count()>before&&!(await q('.lk-older').count()));
      }
      await quote.filter({hasText:first.body}).waitFor();
      if(process.env.REVISION_TIMING==='1')return measure({p,room,viewer,row,first,other,tail,list,edit});
      if(mode==='revTheme'){
        const bounds=el=>[!!el.closest('.gk-own'),el.closest('.lk-msg').matches('.g-first'),
          el.closest('.lk-msg').matches('.g-last')];
        assert.deepEqual(await row(first).evaluate(bounds),[true,true,false]);
        assert.deepEqual(await row(cite).evaluate(bounds),[true,false,true]);
        assert.deepEqual(await row(other).evaluate(bounds),[true,true,true]);
      }
      const anchor=await row(other).elementHandle();
      const wrapper=mode==='revTheme'?await anchor.evaluateHandle(el=>el.closest('.gk-own')):null;
      await anchor.evaluate(el=>{
        el.focus({preventScroll:true});
        window.lostFocus=false;
        el.addEventListener('blur',()=>{window.lostFocus=true;},{once:true});
      });
      const visited=[],barrier=lock();
      let reads=0;
      await p.route('**/rpc/warmth_link_changes',async route=>{
        const req=route.request();
        if(req.method()!=='POST'||req.postDataJSON()?.p_room!==room)return route.continue();
        const ids=req.postDataJSON().p_ids;
        visited.push(...ids);
        reads++;
        assert(ids.length<=100);
        const result=await route.fetch();
        assert(result.ok());
        if(reads>=2)barrier.release();
        await barrier.ready;
        return route.fulfill({response:result});
      });
      try{
        await edit(latest);
        await complete();
        assert.equal(reads,2);
        assert.equal(visited.length,new Set(visited).size);
        assert(visited.includes(first.id)&&visited.includes(tail.id));
        assert(await anchor.evaluate(el=>el.isConnected&&el.ownerDocument.activeElement===el&&!window.lostFocus),
          'editing a different row must preserve keyboard focus');
        if(wrapper){
          assert(await anchor.evaluate((el,w)=>w.isConnected&&w===el.closest('.gk-own'),wrapper));
          assert(await row(first).evaluate(el=>el.closest('.lk-msg').matches('.g-first:not(.g-last)')));
          assert(await row(cite).evaluate(el=>el.closest('.lk-msg').matches('.g-last:not(.g-first)')));
          assert.equal(await q('#lk-msgs .gk-own .gk-own').count(),0);
          console.log('✓ Group bubble wrappers, sender grouping and keyboard focus remain stable');
        }
        return console.log('✓ Two concurrent pages, each ID checked once. Unchanged rows kept',visited.length);
      }finally{barrier.release();}
    }
    let held=false,checked=false;
    await list.evaluate((el,original)=>{
      window.staleQuote=false;
      new MutationObserver(()=>{
        if(el.querySelector('.lk-quote')?.textContent.includes(original))window.staleQuote=true;
      }).observe(el,{childList:true,subtree:true});
    },first.body);
    const hold=lock(),done=lock();
    await p.route('**/rpc/warmth_link_messages',async route=>{
      const req=route.request();
      if(held||req.method()!=='POST'||req.postDataJSON()?.p_before==null)return route.continue();
      const page=await route.fetch();
      assert(page.ok());
      assert.equal((await page.json()).messages.find(x=>x.id===first.id).body,first.body);
      held=true;
      await hold.ready;
      try{await route.fulfill({response:page});}finally{done.release();}
    });
    p.on('response',r=>{
      if(r.ok()&&r.url().endsWith('/rpc/warmth_link_changes'))checked=true;
    });
    try{
      await scroll();
      await until(()=>held);
      if(mode==='revLocal'){
        await p.route('**/rpc/warmth_link_messages',async route=>{
          // Do not let the watcher rescue a local clear. Only the receipt
          // can tell this tab that its outstanding page is too old.
          if(route.request().method()==='POST'&&route.request().postDataJSON()?.p_after!=null)return route.abort();
          return route.fallback();
        });
        await q('#lk-chead [data-a=info]').tap();
        await q('[data-a=clear]').tap();
        await q('#lksheet.on [data-f=ok]').tap();
        await q('#lksheet.on').waitFor({state:'hidden'});
        await q('.v-info [data-a=back]').tap();
        await q('#lk-msgs').waitFor();
      }else if(mode==='revOlder'){
        await viewer.rpc('clear',opts);
        await row(tail).waitFor({state:'hidden'});
      }else{
        await edit(latest);
        await until(()=>checked,23500);
      }
      hold.release();
      await done.ready;
      await q('.lk-older').waitFor({state:'hidden'});
      if(mode==='revOlder'||mode==='revLocal'){
        await sleep(600);
        assert.equal(await rows.count(),0);
        assert.equal(await quote.count(),0);
        return console.log('✓ An older page cannot put cleared messages back');
      }
      await complete();
      assert.equal(await list.evaluate(()=>window.staleQuote),false);
      return console.log('✓ Edit and quote caught up on a page older than the current revision');
    }finally{hold.release();}
  }
  await enter();
  const sameNode=await row(other).elementHandle();
  await row(first).press('Enter');
  await frame.getByRole('menuitem',{name:'問同一位角色',exact:true}).tap();
  await q('#lksheet.on [data-f=useQuestion]').tap();
  await chip.waitFor();
  await reply.filter({hasText:first.body}).waitFor();
  const draft='那我帶色紙。';
  await input.fill(draft);
  const seen=[],posts=[],early=lock(),done=lock();
  let held=false,sent=false,drop=false;
  const verifyNode=async()=>{
    assert(await sameNode.evaluate(el=>el.isConnected),'unmodified message was rebuilt');
    assert.equal(await row(other).innerText(),other.body);
  };
  p.on('request',req=>{
    if(req.method()==='POST'&&/\/rpc\/warmth_link_(?:reask|direct_guest|send)$/.test(req.url()))posts.push(req.url());
  });
  if(mode==='revNoGrant'){
    const retry=q('button[data-a=retry-changes]');
    let failed=0;
    await p.route('**/rpc/warmth_link_ai',async route=>{
      const req=route.request();
      if(req.method()!=='POST'||req.postDataJSON()?.p_room!==room)return route.continue();
      assert.deepEqual(req.postDataJSON(),opts);
      const result=await route.fetch();
      assert(result.ok());
      if(!drop){failed++;return route.abort();}
      return route.fulfill({response:result});
    });
    await author.rpc('ai',{...opts,p_consent:false,p_expected:epoch});
    await retry.waitFor();
    await q('button[data-a=scope]').filter({hasText:'AI 授權未確認'}).waitFor();
    assert.equal(failed,3);
    await chip.filter({hasText:'請重新選擇角色'}).waitFor();
    await q('[data-a=send]').tap();
    await sleep(420);
    assert.equal(await input.inputValue(),draft);
    assert.equal(posts.length,0);
    drop=true;
    await retry.tap();
    await q('button[data-a=scope]').filter({hasText:'AI 暫停'}).waitFor();
    assert.equal(await input.inputValue(),draft);
    assert.equal(posts.length,0);
    return console.log('✓ Lost consent checks never leave AI marked as authorized or submit the draft');
  }
  if(mode==='revGrant'){
    await p.route('**/rpc/warmth_link_ai',async route=>{
      const req=route.request();
      if(held||req.method()!=='POST'||req.postDataJSON()?.p_room!==room)return route.continue();
      const result=await route.fetch();
      if(!(await result.json()).enabled)return route.fulfill({response:result});
      held=true;
      await early.ready;
      try{await route.fulfill({response:result});}
      catch{ /* Aborted by newer permission check. */ }
      finally{done.release();}
    });
    try{
      await edit(old);
      await until(()=>held,24000);
      await author.rpc('ai',{...opts,p_consent:false,p_expected:epoch});
      await q('button[data-a=scope]').filter({hasText:'AI 暫停'}).waitFor();
      await chip.filter({hasText:'請重新選擇角色'}).waitFor();
      early.release();
      await done.ready;
      await sleep(650);
      assert.match(await q('button[data-a=scope]').innerText(),/AI 暫停/);
      await q('[data-a=send]').tap();
      await sleep(320);
      assert.equal(await input.inputValue(),draft);
      assert.equal(posts.length,0);
      return console.log('✓ Old scope response cannot restore revoked access');
    }finally{early.release();}
  }
  if(mode==='revReact'){
    const button=q('.lk-msg[data-id="'+first.id+'"] .lk-reactions button');
    await owner.rpc('react',{p_id:first.id,p_emoji:'👍'});
    await button.filter({hasText:'👍'}).waitFor();
    await verifyNode();
    assert.match(await reply.innerText(),/第一次在教室/);
    await owner.rpc('react',{p_id:first.id,p_emoji:null});
    await button.waitFor({state:'hidden'});
    await verifyNode();
    assert.equal(await input.inputValue(),draft);
    assert.equal(posts.length,0);
    return console.log('✓ A reaction and its removal invalidate one message while retaining the draft');
  }
  await p.route('**/rpc/warmth_link_changes',async route=>{
    const req=route.request();
    if(req.method()!=='POST'||req.postDataJSON()?.p_room!==room)return route.continue();
    const result=await route.fetch();
    assert(result.ok());
    const record=(await result.json())[first.id];
    seen.push(record?.body);
    if(mode==='revLimit'&&!drop&&record?.body===latest)return route.abort();
    if(mode==='revRetry'&&!drop&&record?.body===latest){
      drop=true;
      return route.abort();
    }
    if(!held&&record?.body===old){
      held=true;
      await early.ready;
      try{await route.fulfill({response:result});sent=true;}
      catch{ /* Request was superseded. */ }
      finally{done.release();}
      return;
    }
    await route.fulfill({response:result});
  });
  try{
    if(!['revRetry','revLimit'].includes(mode)){
      await edit(old);
      await until(()=>held,24000);
    }
    if(mode==='revClear'){
      await viewer.rpc('clear',opts);
      await row(first).waitFor({state:'hidden'});
      early.release();await done.ready;
      await sleep(650);
      assert.equal(await quote.count(),0);
      assert.equal(await row(first).count(),0);
      assert.equal(await input.inputValue(),draft);
      assert.equal(posts.length,0);
      return console.log('✓ Clearing the room retires the outstanding read');
    }
    if(mode==='revReopen'){
      await q('#lk-chead button[data-a=back]').tap();
      await q('#lk-home .lk-row.room[data-id="'+room+'"]').waitFor();
    }
    await edit(latest);
    if(mode==='revLimit'){
      const retry=q('button[data-a=retry-changes]');
      await retry.waitFor();
      await sleep(700);
      assert.equal(seen.length,3,'two retries at most');
      assert.equal(await input.inputValue(),draft);
      drop=true;
      await retry.tap();
      await retry.waitFor({state:'hidden'});
    }
    if(mode==='revReopen')await enter(latest);
    await row(first).filter({hasText:latest}).waitFor({timeout:26000});
    await quote.filter({hasText:latest}).waitFor();
    await reply.filter({hasText:'引用已變更'}).waitFor();
    if(held){
      early.release();
      await done.ready;
      await sleep(850);
    }
    const stored=(await read()).body,displayed=await row(first).innerText();
    console.log('Read order',JSON.stringify({mode,width,held,sent,drop,seen,stored,displayed}));
    assert.equal(stored,latest);
    assert.equal(displayed,latest);
    assert((await quote.innerText()).includes(latest));
    assert.equal(await input.inputValue(),draft);
    assert.equal(posts.length,0);
    if(mode==='revRetry')assert(drop&&seen.filter(x=>x===latest).length===2);
    if(mode==='revLimit')assert.equal(seen.length,4);
    if(mode!=='revReopen')await verifyNode();
    assert.equal(viewer.errors,0);
    console.log('✓ Current revision, quote, and draft survive delayed or lost reads');
  }finally{early.release();}
}
try{await test();}finally{await Promise.all(running.map(b=>b.close()));}
