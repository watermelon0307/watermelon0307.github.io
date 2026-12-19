// Use a disposable local Supabase (Auth, REST, Realtime and Postgres) only.
// WebRTC packets use Chromium's synthetic microphone. No production accounts.
import assert from 'node:assert/strict';
import {chooseRelay,assertRelay} from '../voice-route-test/check.mjs';
import {join} from 'node:path';
import {openPeer,running,sleep,account} from '../link-test/isolated.mjs';

const ready=a=>a.el('#air[aria-busy="false"]').waitFor();
async function screen(a,name){
  const result=await a.el('#air').evaluate(el=>{
    const bits=['#air','#paper','#comment','dialog[open]'].map(q=>document.querySelector(q)).filter(Boolean);
    return bits.map(n=>[n.id,n.clientWidth,n.scrollWidth]);
  });
  console.log('Layout',name,JSON.stringify(result));
  if (process.env.FRIEND_SHOTS)await a.p.screenshot({path:join(process.env.FRIEND_SHOTS,name+'.png')});
  assert.ok(result.every(([,w,width])=>width<=w+2));
}
const local=async(a,path)=>a.p.evaluate(async p=>(await fetch('/api/'+p)).json(),path);
async function open(a,width,room,origin){
  const p=await openPeer(a,width);
  if (origin==='angel'){
    const characters=await p.evaluate(async()=>{
      const add=async(path,body)=>(await fetch('/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})).json();
      const arr=[];
      for(const name of ['星原','木棉']){
        const r=await add('characters',{name,data:{age:25,persona:'主持天文節目，用短句。',relation:'PRIVATE_RELATION'}});
        arr.push(r.character.id);
      }
      const group=await add('conversations',{title:'PRIVATE_MEMBERS',members:arr});
      return group.error||arr;
    });
    assert.equal(characters.length,2);
    await p.evaluate(()=>WarmthOS.nav('Angel.html'));
    const f=p.frameLocator('iframe[src*="Angel.html"]');
    await f.locator('#annav [data-tab=live]').tap();
    const enter=f.locator('[data-a=group-fm]');
    await enter.waitFor();
    assert.ok((await enter.boundingBox()).height>=44);
    await enter.tap();
  }else{
    await p.evaluate(()=>WarmthOS.nav('Link.html'));
    const f=p.frameLocator('iframe[src*="Link.html"]');
    // Deliberately press "+" before the first real room response arrives.
    let release;
    const pending=new Promise(resolve=>{release=resolve;});
    await a.ctx.route('**/rpc/warmth_link_room',async route=>{
      await pending;
      await route.continue();
    },{times:1});
    try {
      await f.locator('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
      await f.locator('#lk-in').fill('PRIVATE_UNSENT');
      await f.locator('#lkroot [data-p=plus]').tap();
      await f.locator('#lk-panel [role=status]').waitFor();
    } finally {release();}
    await f.locator('[data-a=group-fm]').waitFor();
    assert.equal(await f.locator('#lk-in').inputValue(),'PRIVATE_UNSENT');
    await f.locator('[data-a=group-fm]').tap();
  }
  const app=a.app=p.frameLocator('iframe[src*="Air.html"]');
  a.el=selector=>app.locator(selector);
  a.act=(name,id)=>a.el('[data-act="'+name+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  a.tap=async(name,id)=>{await ready(a);await a.act(name,id).tap();await ready(a);};
  a.ok=async()=>{await a.el('dialog[open] [type=submit]').tap();await ready(a);};
  await a.el('#room').waitFor();
  if(origin!=='angel')assert.equal(await a.el('#room').inputValue(),room);
  a.frame=p.frames().find(f=>f.url().includes('/Air.html'));
  await a.frame.evaluate(()=>{
    window.mics=[];window.peers=[];
    if (!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return;
    const open=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia=async opts=>{
      const stream=await open(opts);
      window.mics.push(stream);
      return stream;
    };
    window.RTCPeerConnection=class extends RTCPeerConnection {
      constructor(...args){super(...args);window.peers.push(this);}
    };
  });
  a.comment=async(kind,words)=>{
    await a.el('#comment select').selectOption(kind);
    await a.el('#comment textarea').fill(words);
    await a.el('#comment button').tap();
    await ready(a);
  };
}
async function wait(check,why,ms=24000){
  const start=Date.now();
  while(Date.now()-start<ms){if(await check())return;await sleep(127);}
  throw Error('Timed out: '+why);
}
const stats=async a=>a.frame.evaluate(async()=>{
  const got={in:0,out:0,capture:window.mics.length,active:window.mics.filter(m=>m.active).length};
  for(const pc of window.peers.filter(p=>p.connectionState==='connected')){
    for(const row of (await pc.getStats()).values()){
      if(row.type==='inbound-rtp')got.in+=row.bytesReceived||0;
      if(row.type==='outbound-rtp')got.out+=row.bytesSent||0;
    }
  }
  return got;
});
// Replace just the local model provider. The role APIs, prompt review,
// FM episode and both publishing/visibility checks run through the app.
async function script(a,b,current) {
  const actors=await local(a,'core/stage/actors');
  const actor=actors.find(v=>v.name==='星原');
  assert.ok(actor);
  await a.p.evaluate(id=>{
    const model=YWVecMemApp.llm;
    const real=model.get.bind(model);
    window.written=[];
    model.get=opts=>opts?.characterId===id ? {
      name:'air-test',model:'script-1',
      async stream(req) {
        if(req.system.includes('radio introduction')){
          written.push([req.system,req.messages[0].content]);
          return '今天白晝短，月光早了一步。';
        }
        if(req.system.includes('segs')||JSON.stringify(req.messages).includes('segs'))return JSON.stringify({
          title:'回聲',segs:[{text:'換個位置，能看到河對岸的燈塔。'},{text:'像春天一樣的旋律，送給每一位聽眾。'}]
        });
        return '';
      }
    } : real(opts);
  },actor.id);
  const choose=async method=>{
    await a.tap('cast');
    const pos=actors.findIndex(r=>r.id===actor.id);
    const choices=a.el('dialog [name=actor]');
    const ix=await choices.locator('option').filter({hasText:'星原'}).getAttribute('value');
    assert.equal(ix,String(pos));
    await choices.selectOption(ix);
    await a.el('dialog [name=method]').selectOption(method);
    await a.ok();
  };
  await choose('draft');
  await a.el('[name=theme]').fill('月亮的形狀');
  assert.equal(await a.el('[name=style]').inputValue(),'');
  await a.tap('excerpt');
  await a.ok();
  const preview=await a.el('#body pre').textContent();
  assert.match(preview,/月亮的形狀/);
  assert.match(preview,/天文/);
  assert.doesNotMatch(preview,/星野|在海邊散步|下一首|PRIVATE|明音|把燈調暗/);
  assert.deepEqual(await a.p.evaluate(()=>written),[]);
  await a.tap('generate');
  const [call]=await a.p.evaluate(()=>written);
  assert.equal(call.join('\n\n'),preview);
  const field=a.el('dialog textarea[name=line]');
  assert.equal(await field.inputValue(),'今天白晝短，月光早了一步。');
  assert.equal((await current()).feed.filter(e=>e.kind==='cast').length,0);
  const edited='今晚，月光比我們早到一步。';
  await field.fill(edited);await a.ok();
  await b.el('#feed').getByText(edited).waitFor();
  assert.equal(await a.p.evaluate(()=>written.length),1);
  const items=(await current()).feed.filter(e=>e.kind==='cast');
  assert.deepEqual(items.map(e=>[e.artist,e.text]),[['星原',edited]]);
  const show=await a.p.evaluate(async host=>{
    const post=async (path,body)=>(await fetch('/api/an/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})).json();
    await post('tick',{sync:true,syncOnly:true});
    const radio=await post('rooms',{kind:'radio',title:'燈塔',host,topic:'風景'});
    if(!radio.id)return {failed:radio.error||radio.why||'rooms'};
    const result=await post('rooms/'+radio.id+'/fm',{});
    return {made:!!result.show,why:result.why};
  },actor.id);
  assert.ok(show.made,JSON.stringify(show));
  await choose('station');await a.tap('station','0');await a.tap('excerptChoice','0');
  assert.match(await field.inputValue(),/燈塔/);
  await a.tap('close');
  assert.equal((await current()).feed.filter(e=>e.kind==='cast').length,1);
  assert.equal(await a.p.evaluate(()=>written.length),1);
  console.log('One previewed model request, edited broadcast and private local FM excerpt cancelled');
}
async function recover(b,current) {
  const body='未送出的提問。';
  await b.el('#comment select').selectOption('question');
  await b.el('#comment textarea').fill(body);
  await b.frame.evaluate(()=>dispatchEvent(new Event('wos:cover')));
  await b.el('#comment').waitFor({state:'detached'});
  assert.equal((await b.el('#paper').textContent()).trim(),'');
  await b.frame.evaluate(()=>dispatchEvent(new Event('wos:uncover')));
  await b.el('#comment').waitFor();
  assert.equal(await b.el('#comment textarea').inputValue(),body);
  assert.equal(await b.el('#comment select').inputValue(),'question');
  assert.equal((await current()).feed.some(e=>e.text===body),false);
  await b.el('#comment textarea').fill('');
  console.log('Draft survives a hidden frame only after a fresh permission check. Nothing auto-sent.');
}
const all=[];
try{
  const a=await account('明音'),b=await account('星野');
  all.push(a,b);
  await b.rpc('request',{p_code:a.me.code});
  const from=(await a.rpc('requests')).incoming[0];
  await a.rpc('respond',{p_id:from.id,p_accept:true});
  const {room}=await a.rpc('group_create',{p_name:'晚風合奏社',p_ids:[b.me.id]});
  await Promise.all([open(a,1024,room,'angel'),open(b,390,room,'link')]);
  await screen(a,'host-lobby');await screen(b,'listen-lobby');
  assert.equal(await b.act('create').count(),0);
  console.log('Joined from ANGEL.NET and group chat');
  await a.tap('create');
  const title='月光下的電波';
  await a.el('[name=title]').fill(title);
  await screen(a,'announce');
  await a.ok();
  await a.act('open').waitFor();
  await b.el('.slot').filter({hasText:title}).tap();
  await b.act('calendar').waitFor();
  for(let i=0;i<2;i++){await b.tap('calendar');await b.ok();}
  const reminders=(await local(b,'todos')).todos.filter(r=>r.title.includes(title));
  assert.equal(reminders.length,1);
  assert.ok((await local(b,'life/calendar?src=todo')).items.find(i=>i.title.includes(title)));
  console.log('One real calendar copy after two taps');
  await a.tap('open');await a.tap('yes');
  await b.el('#comment').waitFor();
  const shows=(await b.rpc('air_list')).shows;
  const current=()=>a.rpc('air_state',{p_show:shows[0].id});
  assert.equal(shows[0].phase,'live');
  await b.tap('tracks');await b.el('dialog [name=text]').fill('在海邊散步');await b.ok();
  await a.el('.song').filter({hasText:'在海邊散步'}).first().waitFor();
  await Promise.all([a.tap('tune'),b.tap('tune')]);
  await a.tap('tracks');await a.tap('play','paper');
  await b.el('#elapsed').waitFor();
  const progress=async a=>a.el('#elapsed').evaluate(p=>p.value);
  await wait(async()=>await progress(b)>0,'music clock');
  const clocks=await Promise.all([progress(a),progress(b)]);
  assert.ok(Math.abs(clocks[0]-clocks[1])<=1);
  console.log('Score running, two player clock readings (s)',...clocks);
  await a.comment('note','把燈調暗，等月亮出來。');
  await b.el('#feed .note').waitFor();
  let lost=0;
  await b.ctx.route('**/rpc/warmth_link_air_action',async route=>{
    if (route.request().postDataJSON().p_act==='question'&&!lost){
      ++lost;
      const ack=await route.fetch();assert.ok(ack.ok());
      await route.abort('failed');return;
    }
    await route.continue();
  });
  const q='下一首是什麼？';
  await b.comment('question',q);await b.tap('retry');
  await b.el('#uncertain').waitFor({state:'hidden'});
  await a.el('.entry.question [data-act=inspect]').first().tap();
  await a.tap('pin');await b.el('#pin').getByText(q).waitFor();
  assert.equal((await current()).feed.filter(e=>e.text===q).length,1);
  await screen(a,'host-live');await screen(b,'listener-live');
  await b.p.setViewportSize({width:320,height:640});
  await screen(b,'small-live');
  await b.p.setViewportSize({width:390,height:844});
  await a.tap('stop');
  await b.el('#elapsed').waitFor({state:'detached'});
  assert.equal((await stats(a)).capture+(await stats(b)).capture,0);
  console.log('Lost acknowledgement retried once, pinned question reached both screens');
  assert.equal(await b.el('#notice').isVisible(),false);
  await recover(b,current);
  await script(a,b,current);
  if (process.env.TEST_ROUTE==='off') {
    for (const [who,act] of [[a,'speak'],[b,'listen']]) {
      await who.tap(act);
      await who.el('#body [data-voice-relay]').check();
      await who.tap('yes');
      await who.el('#notice').filter({hasText:'中繼目前無法使用'}).waitFor();
      assert.equal((await stats(who)).capture,0);
      assert.equal(await who.frame.evaluate(()=>window.peers.length),0);
      assert.equal(await who.act('leave').count(),0);
    }
    console.log('Unconfigured broker blocked relay-only speaker and audience before capture or connection');
  } else if (!process.env.TABLE_WEBKIT) {
    await b.tap('listen');await chooseRelay(b.el('#body'));await b.tap('yes');await b.act('leave').waitFor();
    await a.tap('speak');await chooseRelay(a.el('#body'));await a.tap('yes');
    await wait(async()=>(await stats(b)).in>0,'listen-only RTP');
    assert.equal((await stats(b)).capture,0);
    assert.equal((await stats(b)).out,0);
    for(const u of [a,b])await assertRelay(u.el('#onmic'),'peers');
    await b.tap('hand');await b.tap('yes');
    await a.tap('roster');await a.tap('grant',b.me.id);
    await b.act('leave').waitFor({state:'detached'});
    await b.tap('speak');await chooseRelay(b.el('#body'));await b.tap('yes');
    await wait(async()=>(await stats(b)).in>0&&(await stats(a)).in>0,'duet RTP');
    for(const u of [a,b])await assertRelay(u.el('#onmic'),'peers');
    await a.tap('roster');await a.tap('remove',b.me.id);
    await wait(async()=>(await stats(b)).active===0,'guest audio revoked');
    console.log('One-way RTP, no capture as listener, granted duet, revoked live microphone');
  }
  await a.tap('end');await a.tap('yes');
  await b.act('replay').waitFor();
  await wait(async()=>(await stats(a)).active===0,'host audio stopped');
  await b.tap('replay');await b.tap('advance');await b.tap('close');
  await b.tap('save');await screen(b,'save');
  await b.ok();
  const row=(await local(b,'core/files')).items.find(e=>e.title.includes(title));
  const doc=await local(b,'core/files/'+row.id);
  assert.match(doc.body,/把燈調暗/);assert.doesNotMatch(doc.body,/星野|在海邊散步|下一首是什麼|PRIVATE/);
  assert.ok(a.pulses>0&&b.pulses>0);
  assert.equal(a.errors+b.errors,0);
  console.log('Replay and text file verified. No audience details saved. Realtime events',a.pulses,b.pulses);
} catch(err){
  for(const a of all){
    if(!a.p)continue;
    try {
      if(process.env.FRIEND_SHOTS)await a.p.screenshot({path:join(process.env.FRIEND_SHOTS,'failed-'+all.indexOf(a)+'.png')});
      console.log('Frames',a.p.frames().map(f=>f.url().split('?')[0].split('/').pop()).filter(Boolean).slice(-6));
      if (a.frame)console.log('Visible',(await a.frame.locator('body').innerText({timeout:700})).slice(-420),
        await a.frame.evaluate(()=>window.peers.map(p=>[p.connectionState,p.signalingState,p.iceConnectionState])));
    }catch{}
  }
  throw err;
} finally {await Promise.allSettled(running.map(b=>b.close()));}
