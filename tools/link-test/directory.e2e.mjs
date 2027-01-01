// Real friendship, room, read and membership RPCs on a disposable loopback stack.
// Only hold or abort a request to exercise slow connections. Never synthesize data.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {account,openPeer,running} from './isolated.mjs';
import {until} from './until.mjs';

const base=process.env.LOCAL_SUPABASE_URL;
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
const width=Number(process.env.DIRECT_WIDTH||390);
const mode=process.env.PRACTICE_MODE||'normal';

async function attach(me,nick) {
  const peer=await account(nick);
  await peer.rpc('request',{p_code:me.me.code});
  const {incoming}=await me.rpc('requests');
  const invite=incoming.find(r=>r.from.id===peer.me.id);
  assert.ok(invite);
  await me.rpc('respond',{p_id:invite.id,p_accept:true});
  return peer;
}
function gate(){
  let release;
  const wait=new Promise(ok=>release=ok);
  return {release,wait};
}
async function scenario(){
  const me=await account('清風');
  const people=[];
  const large=mode==='normal';
  const total=large?88:3;
  for(let i=0;i<total;i++){
    people.push(await attach(me,'讀者'+String(i+1).padStart(3,'0')));
  }
  const groups=[];
  for(let i=0;i<(large?152:2);i++) {
    const host=people[i%2];
    const {room}=await host.rpc('group_create',{p_name:'影像組 '+i,p_ids:[me.me.id]});
    groups.push({host,room});
  }
  console.log('seeded',total,groups.length);
  const post=async(i,body)=>groups[i].host.rpc('send',{p_room:groups[i].room,p_kind:'text',p_body:body,p_meta:{},p_client_id:randomUUID()});
  const page=await openPeer(me,width,{exactViewport:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const first=gate();
  let attempts=0,held=false;
  const path=name=>base+'/rest/v1/rpc/warmth_link_'+name;
  let failRooms=!large,roomReads=0,reconnecting;
  // Realtime may have triggered its own recovery while Playwright scrolls
  // the button into view. Hold that response until the manual click lands.
  async function retryAfterReconnect(button){
    const gateOpen=reconnecting=gate();
    failRooms=false;
    try{await button.click()}
    finally{reconnecting=null;gateOpen.release()}
  }
  if(!large)await page.route(path('rooms'),async route=>{
    const req=route.request();
    if(req.method()!=='POST'||!req.frame().url().includes('/Link.html'))return route.continue();
    roomReads++;
    if(reconnecting)await reconnecting.wait;
    return failRooms?route.abort('connectionfailed'):route.continue();
  });
  await page.route(path('friends'),async route=>{
    const req=route.request();
    if(req.method()!=='POST'||!req.frame().url().includes('/Link.html'))return route.continue();
    attempts++;
    if(attempts!==1)return route.continue();
    const response=await route.fetch({maxRedirects:0});
    assert.ok(response.ok());
    held=true;
    await first.wait;
    if(!large)return route.abort('connectionfailed');
    await route.fulfill({response});
  });
  try{
    await page.evaluate(()=>WarmthOS.nav('Link.html',{}));
    const f=page.frameLocator('iframe[src*="Link.html"]').last(),q=s=>f.locator(s);
    const box=q('#lk-home'),rooms=q('#lk-home .lk-row.room');
    const friends=q('#lk-home [data-a=friend]'),tab=async key=>q('#lk-tab-'+key).click();
    const waitFrames=(n=2)=>box.evaluate((_,n)=>new Promise(ok=>{
      const next=()=>n-- ? requestAnimationFrame(next) : ok();
      next();
    }),n);
    const roll=async fraction=>{
      await box.evaluate((b,n)=>b.scrollTop=(b.scrollHeight-b.clientHeight)*n,fraction);
      await waitFrames();
    };
    const spot=()=>box.evaluate(b=>{
      const edge=b.getBoundingClientRect(),scale=edge.height/b.offsetHeight||1;
      const row=[...b.querySelectorAll('.lk-row[data-id]')].find(n=>{
        const r=n.getBoundingClientRect();
        return r.top>=edge.top && r.bottom<=edge.bottom;
      });
      if(!row)throw Error('No visible row at '+b.scrollTop+' / '+b.scrollHeight);
      return {key:row.dataset.id,offset:Math.round((row.getBoundingClientRect().top-edge.top)/scale),top:b.scrollTop};
    });
    const at=key=>q('#lk-home .lk-row[data-id="'+key+'"]');
    const check=async(tag,from)=>{
      await waitFrames();
      const to=await spot();
      console.log('ANCHOR',tag,from.key===to.key,Math.round(to.offset-from.offset),Math.round(to.top-from.top));
      assert.equal(to.key,from.key,tag);
      assert.ok(Math.abs(to.offset-from.offset)<=1,tag);
    };
    if(!large){
      const retryRooms=q('#lk-home [data-a=retry-rooms]');
      await retryRooms.waitFor();
      assert.equal(await rooms.count(),0);
      await retryAfterReconnect(retryRooms);
      await retryRooms.waitFor({state:'hidden'});
    }
    await rooms.first().waitFor({timeout:38000});
    await until(()=>held);
    await waitFrames(4);
    const roomCount=await rooms.count();
    console.log('BEFORE',JSON.stringify({roomCount,attempts,width}));
    first.release();
    if(!large){
      assert.ok(roomReads>=2);
      await tab('friends');
      const retry=q('#lk-home [data-a=retry-friends]');
      await retry.waitFor();
      assert.equal(attempts,1);
      await retry.click();
      await until(async()=>await friends.count()===total);
      assert.equal(attempts,2);
      await retry.waitFor({state:'hidden'});
      const other=await attach(me,'今天來的新同學');
      await at(other.me.id).waitFor({timeout:30000});
      assert.equal(await friends.count(),total+1);
      const friend=people[1],id=friend.me.id;
      await at(id).click();
      await q('#lksheet [data-f=remark]').click();
      const inp=q('#lksheet input').first();
      await inp.fill('攝影同好');
      await q('#lksheet [data-f=ok]').click();
      await at(id).filter({hasText:'攝影同好'}).waitFor();
      assert.equal((await me.rpc('friends')).friends.find(x=>x.id===id).remark,'攝影同好');
      await tab('msgs');
      await until(async()=>await rooms.count()===groups.length+people.length+1);
      const before=await rooms.count();
      failRooms=true;
      await post(0,'重新連線後才顯示這一則');
      const again=q('#lk-home [data-a=retry-rooms]');
      await again.waitFor({timeout:32000});
      assert.equal(await rooms.count(),before,'a partial read must not clear the list');
      await retryAfterReconnect(again);
      await at(groups[0].room).filter({hasText:'重新連線後才顯示'}).waitFor();
      await again.waitFor({state:'hidden'});
      console.log('✓ delayed failure, retry, membership and changed remark',attempts);
    }else{
      await roll(.43);
      const anchor=await spot();
      await at(anchor.key).evaluate(n=>{n.focus({preventScroll:true});window.activeLinkRow=n;});
      const lastGroup=groups[0];
      // An update much further down the list moves that room to the top.
      const text='讀書會的活動時間變更了';
      await post(0,text);
      await until(async()=>await q('#lk-tab-msgs .lk-dot').count()===1,34000);
      await check('reorder',anchor);
      const retained=await at(anchor.key).evaluate(n=>n===window.activeLinkRow && n===document.activeElement);
      console.log('RETAINED',retained);
      await at(anchor.key).click();
      await q('.v-chat #lk-in').waitFor();
      await q('.v-chat [data-a=back]').first().click();
      await rooms.first().waitFor();
      await check('chat back',anchor);
      await tab('friends');
      await q('.lk-sec .lk-h').filter({hasText:'好友'}).waitFor();
      await roll(1);
      await friends.last().waitFor();
      const tail=await spot();
      const nodes=await box.locator('.lk-row[data-id]').count();
      await tab('msgs');
      await check('switch to rooms',anchor);
      await roll(0);
      assert.match(await at(lastGroup.room).textContent(),/活動時間變更/);
      await tab('friends');
      await check('switch to friends',tail);
      await q('#lk-home [data-a=newgroup]').click();
      const pick=q('#lksheet .lk-list.pick'),choice=pick.locator('[role=checkbox]');
      await choice.first().waitFor();
      const options=await choice.count();
      console.log('WINDOW',JSON.stringify({roomCount,nodes,options,attempts,total,groups:groups.length}));
      assert.ok(roomCount>0 && roomCount<35);
      assert.ok(nodes>0 && nodes<35);
      assert.ok(options>0 && options<20);
      assert.ok(retained);
      assert.equal(attempts,1);
      const firstId=await choice.first().getAttribute('data-id');
      await choice.first().click();
      await choice.first().focus();
      await page.keyboard.press('End');
      await until(async()=>await pick.evaluate(b=>b.scrollHeight-b.scrollTop-b.clientHeight<=1));
      const last=pick.locator('.lk-row:focus');
      const lastId=await last.getAttribute('data-id');
      assert.ok(lastId&&firstId!==lastId);
      await last.click();
      await pick.locator('[data-id="'+lastId+'"]').press('Home');
      await until(async()=>await pick.evaluate(b=>b.scrollTop<=1));
      assert.equal(await pick.locator(':focus').getAttribute('data-id'),firstId);
      assert.equal(await pick.locator(':focus').getAttribute('aria-checked'),'true');
      await q('#lk-gname').fill('暗房');
      await q('#lksheet [data-f=ok]').click();
      await q('.v-chat #lk-in').waitFor();
      const {rooms:all}=await me.rpc('rooms');
      const fresh=all.find(r=>r.name==='暗房');
      assert.ok(fresh && fresh.n===3);
      const selected=await me.rpc('room',{p_room:fresh.id});
      assert.deepEqual(selected.members.map(u=>u.id).sort(),[me.me.id,firstId,lastId].sort());
      console.log('✓ directory, keyboard, restoration and persisted selection',width);
    }
    assert.deepEqual(errors,[]);
  }finally{first.release();}
}
try{await scenario();}finally{await Promise.allSettled(running.map(b=>b.close()));}
