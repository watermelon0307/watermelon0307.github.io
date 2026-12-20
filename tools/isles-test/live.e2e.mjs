// Run only against an isolated GoTrue, PostgreSQL, Realtime and PostgREST.
// Lost responses still reach the real server. No seeded rooms or chat history.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {openPeer,account,running,sleep} from '../link-test/isolated.mjs';

const dir=process.env.ISLES_SHOTS,prefix=process.env.TABLE_WEBKIT?'wk-':'c-';
const until=async(fn,msg,deadline=18000)=>{
  const end=Date.now()+deadline;
  while(Date.now()<end){if(await fn())return;await sleep(96);}
  throw Error(msg);
};
async function open(u,width,room){
  const p=await openPeer(u,width);
  u.requests=[];u.audio=[];
  p.on('request',r=>{
    if(r.method()==='POST'&&r.url().includes('warmth_link_air_'))u.audio.push(r.url().split('_').pop());
  });
  p.on('request',r=>{
    const op=r.url().match(/\/rpc\/warmth_link_(isles_\w+)$/)?.[1];
    if(op&&r.method()==='POST')u.requests.push([op,r.postDataJSON()]);
  });
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}));
  const chat=u.chat=p.frameLocator('iframe[src*="Link.html"]').last();
  const row=chat.locator('#lk-home .lk-row.room[data-id="'+room+'"]');
  await row.tap();
  const input=chat.locator('#lk-in');
  try{await input.waitFor({timeout:5000});}catch(e){
    if(e.name!=='TimeoutError'||!await row.isVisible()||!await p.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw e;
    await row.tap();await input.waitFor();
  }
  await input.fill('PRIVATE_UNSENT');
  const more=chat.locator('#lkroot [data-p=plus]');
  await more.tap();
  // The first-launch announcement can take over a touch between press and
  // release. Only reopen the local panel after verifying it is still closed.
  try{await chat.locator('#lk-panel:not([hidden])').waitFor({timeout:3800});}
  catch(e){
    if(e.name!=='TimeoutError'||await more.getAttribute('aria-expanded')!=='false'||
        !await p.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw e;
    await more.tap();
  }
  assert.equal(await input.inputValue(),'PRIVATE_UNSENT');
  await chat.locator('[data-a=group-isles]').tap();
  const f=u.frame=p.frameLocator('iframe[src*="Isles.html"]').last();
  u.el=s=>f.locator(s);
  u.button=(a,id)=>u.el((['jump','leave'].includes(a)?'#sheet ':'')+'[data-act="'+a+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  u.ready=()=>u.el('#isles[aria-busy=false]').waitFor({timeout:13500});
  u.tap=async(a,id)=>{await u.ready();await u.button(a,id).tap({timeout:12800});await u.ready();};
  u.screen=screen=>u.el('#isles[data-page='+screen+']').waitFor({timeout:16000});
  await u.button('connect').waitFor();
  assert.equal(u.requests.length,0);
  await u.tap('connect');await u.screen('lobby');
  await u.el('.channel.focus').waitFor({timeout:14000});
  assert.ok(!(await u.el('#main').textContent()).includes('PRIVATE_UNSENT'));
  assert.equal((await u.rpc('isles_list')).rooms[0].space,undefined);
  assert.ok(u.requests.every(([k])=>k==='isles_list'));
  u.seat=()=>u.requests.filter(([op])=>op==='isles_enter').at(-1)[1];
  u.state=async()=>{
    const {p_map,p_sid}=u.seat();
    return u.rpc('isles_state',{p_map,p_sid});
  };
}
async function shot(u,key){
  const over=await u.el('#isles').evaluate(el=>[el,...el.querySelectorAll('#main,#scroll,.channel,.row,.member,.summary,dialog[open],.dockrow')]
    .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>[n.className||n.id,n.scrollWidth,n.clientWidth]));
  assert.deepEqual(over,[],key);
  if(dir)await u.p.screenshot({path:join(dir,prefix+'live-'+key+'.png'),scale:'css'});
}
async function lose(u,name){
  let done;
  await u.ctx.route('**/rest/v1/rpc/warmth_link_isles_'+name,async route=>{
    const response=await route.fetch();
    if(!response.ok())return route.fulfill({response});
    done=await response.json();await route.abort('failed');
  },{times:1});
  return ()=>done;
}
async function confirm(u,op,room,drop=false){
  await u.tap(op,room);await u.button('confirm').waitFor();
  await shot(u,op);
  const last=u.requests.length;
  const lost=drop?await lose(u,op):null;
  await u.tap('confirm');
  if(drop){
    await u.button('retry').waitFor({timeout:5000});
    assert.ok(lost());
    await u.tap('retry');
    const batch=u.requests.slice(last).filter(([k])=>k==='isles_'+op);
    assert.equal(batch.length,2);assert.deepEqual(batch[1],batch[0]);
  }
}
const both=[];
try{
  const a=await account('晴羽'),b=await account('汐夏');
  both.push(a,b);
  await b.rpc('request',{p_code:a.me.code});
  const from=(await a.rpc('requests')).incoming[0];
  await a.rpc('respond',{p_id:from.id,p_accept:true});
  const {room}=await a.rpc('group_create',{p_name:'海岸星光社',p_ids:[b.me.id]});
  await Promise.all([open(a,1024,room),open(b,390,room)]);
  console.log('Group hint is opt-in with original draft kept private');
  assert.equal(await b.button('create').count(),0);
  await confirm(a,'create',room,true);
  const lobby=await b.rpc('isles_list');
  assert.ok(lobby.rooms[0].space?.id);
  assert.equal(lobby.rooms[0].space.inside,false);
  assert.equal(lobby.rooms[0].space.people,undefined);
  await a.button('enter').waitFor();
  await b.button('enter').waitFor();
  await confirm(a,'enter',room);
  await a.screen('group');
  await confirm(b,'enter',room,true);
  await b.screen('group');
  await Promise.all(both.map(u=>u.el('#world canvas').waitFor()));
  await until(async()=>(await a.button('crew').textContent()).includes('2'),'Both travelers visible');
  await shot(b,'joined');
  assert.equal((await b.state()).people.length,2);
  assert.ok(a.joins&&b.joins);
  console.log('One shared map after lost creation and entry responses');
  const lost=await lose(b,'act');
  await b.tap('dest');await b.tap('jump',0);
  assert.equal(lost()?.people.find(p=>p.id===b.me.id)?.z,3);
  await b.button('light',0).waitFor({timeout:8000});
  assert.equal(b.requests.filter(([k,p])=>k==='isles_act'&&p.p_op==='move').length,1);
  await b.tap('light',0);
  await until(async()=>await a.el('.progress i.on').count()===1,'Host sees first light');
  await a.tap('wave');await a.tap('signal',1);
  await b.el('.markers .signal').waitFor({timeout:5500});
  await b.tap('crew');await shot(b,'crew');
  const names=await b.el('.members').textContent();
  assert.ok(names.includes(a.me.nickname)&&names.includes(b.me.nickname));
  await b.tap('dismiss');
  const show=await a.rpc('air_create',{p_room:room,p_nonce:randomUUID(),p_title:'渡星 FM',p_mode:'radio'});
  const control=async(p_act,p_body={})=>a.rpc('air_action',{p_show:show.id,p_nonce:randomUUID(),p_act,p_body,
    p_edition:(await a.rpc('air_state',{p_show:show.id})).edition});
  await control('open');
  await control('note',{text:'NOT_FOR_ISLES'});
  await control('play',{track:'paper'});
  assert.equal(await b.el('#musicbar:not([hidden])').count(),0);
  assert.equal(b.requests.some(([n])=>n==='isles_music'),false);
  await b.tap('crew');await b.tap('music');
  assert.doesNotMatch(await b.el('dialog').textContent(),/NOT_FOR_ISLES/);
  await b.tap('tune',show.id);
  await b.el('#musicbar').getByText('紙飛機').waitFor({timeout:6500});
  await until(async()=>Number.parseInt(await b.el('.song span').textContent(),10)>0,'Audio clock');
  await shot(b,'music');
  await control('stop');await b.el('#musicbar').getByText('等待主持人播放').waitFor({timeout:10400});
  await control('play',{track:'signal'});
  await b.el('#musicbar').getByText('海岸訊號').waitFor({timeout:10400});
  assert.deepEqual(b.audio,[]);
  console.log('FM tracks synced without media, feed or voice RPCs');
  await b.p.evaluate(()=>disconnectFriends());
  await a.tap('dest');await a.tap('jump',1);await a.tap('light',1);
  await until(async()=>await b.el('.progress i.on').count()===2,'Reconnect to new progress');
  await b.ctx.setOffline(true);
  await b.p.evaluate(()=>dispatchEvent(new Event('offline')));
  await b.el('#world').waitFor({state:'detached',timeout:5000});
  assert.doesNotMatch(await b.el('#main').textContent(),/晴羽|海岸訊號/);
  await b.ctx.setOffline(false);
  await b.p.evaluate(()=>dispatchEvent(new Event('online')));
  await b.el('#world canvas').waitFor({timeout:19000});
  assert.equal(await b.el('#musicbar:not([hidden])').count(),0);
  await control('end');
  console.log('Movement recovered from authority, gesture, WebSocket closure and offline pause OK');
  for(const [i,u] of [[2,a],[3,b],[4,a]]){
    await u.tap('dest');await u.tap('jump',i);await u.tap('light',i);
    await until(async()=>(await u.state()).lit===(2<<i)-1,'Cooperative light '+i);
  }
  await b.button('show').waitFor({timeout:16000});
  await b.tap('show');await b.tap('card',0);
  const card=await b.el('dialog pre').textContent();
  assert.doesNotMatch(card,/晴羽|汐夏|海岸星光社|PRIVATE_UNSENT/);
  await b.tap('save');
  await until(async()=>b.p.evaluate(async()=>!!(await (await fetch('/api/core/files')).json()).items.find(o=>o.title.endsWith('.txt'))),'Saved card');
  assert.equal((await b.p.evaluate(async()=>await (await fetch('/api/core/isles')).json())).lit,0);
  await a.tap('crew');await a.tap('leave');
  await a.screen('lobby');await until(async()=>(await b.state()).people.length===1,'Leave clears stale presence');
  await confirm(a,'close',room,true);
  await b.screen('lobby');
  await b.el('#world').waitFor({state:'detached'});
  await a.button('create').waitFor();
  await confirm(a,'create',room);
  await b.button('enter').waitFor();
  await confirm(b,'enter',room);
  await b.screen('group');await b.tap('crew');
  await a.rpc('remove',{p_room:room,p_user:b.me.id});
  await b.screen('lobby');
  assert.equal(await b.el('dialog[open],#world').count(),0);
  assert.equal((await b.rpc('isles_list')).rooms.length,0);
  assert.ok(a.pulses>0&&b.pulses>0);
  assert.equal(a.errors+b.errors,0);
  console.log('Five lights, file, close receipt, membership revoked. Realtime pulses',a.pulses,b.pulses);
}catch(e){
  for(const [i,u] of both.entries()){
    if(!u.frame){
      if(u.p&&dir)await u.p.screenshot({path:join(dir,prefix+'fail-start'+i+'.png'),scale:'css'}).catch(()=>{});
      continue;
    }
    console.log(i,'RPC',u.requests.map(([n])=>n).slice(-9).join(','),'screen',
      (await u.el('body').innerText({timeout:1000}).catch(()=>'' )).slice(-300));
    if(dir)await u.p.screenshot({path:join(dir,prefix+'fail-live'+i+'.png'),scale:'css'}).catch(()=>{});
  }
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
