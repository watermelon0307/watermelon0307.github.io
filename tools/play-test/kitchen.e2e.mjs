// Runs against a disposable Link stack only. No generated actions, test
// server timers, public invites or in-browser stand-ins for game RPCs.
import assert from 'node:assert/strict';
import {routes as route} from './recipes.mjs';
import {running} from '../link-test/isolated.mjs';
import {rev,api,wait,shot,offer,friends} from './pair-fixture.mjs';

const scenario=process.env.PRACTICE_MODE;
const current=[];
const menu=(a,scope='open')=>a.rpc('play_list',{p_filter:'menu:'+scope});
const edition=scenario==='chef'?2:['access','harbor'].includes(scenario)?1:0;
const bothAt=(a,b,n)=>Promise.all([rev(a,n),rev(b,n)]);
const together=(a,b,cmds)=>Promise.all(cmds.map((command,seat)=>{
  const player=seat?b:a;
  return Array.isArray(command)?player.step('pack',...command):player.step('cook',seat,command);
}));
async function legacy(a,b){
  await a.tap('choose','kitchen');
  await a.tap('layout',0);
  await a.el('dialog #notice.error').waitFor();
  assert.match(await a.el('#notice').textContent(),/沒有傳送邀請/);
  assert.equal(await a.button('send').count(),0);
  assert.equal(a.requests.includes('play_offer'),false);
  assert.equal((await b.rpc('play_list')).games.length,0);
  await a.tap('dismiss');
  const game=await offer(a,b,'farm',0,true);
  await b.tap('rooms');
  await b.tap('open',game);
  await rev(b,2);
  assert.equal((await api(b,game)).mode,'farm');
  console.log('✓ original service shows unavailability before sending and still accepts a farm invite');
}
async function revoked(a,b,game){
  await together(a,b,[2,3]);await bothAt(a,b,4);
  await b.tap('pause');await bothAt(a,b,5);
  const frozen=(await api(b,game)).board;
  assert.ok(frozen.frozen>0);
  assert.equal(await a.el('.lunch-row button:enabled').count(),0);
  await shot(b,'pause');
  await a.tap('resume');await bothAt(a,b,6);
  await a.p.evaluate(()=>disconnectFriends());
  await a.tap('rooms');
  await a.tap('open',game);await rev(a,6);
  assert.equal((await api(a,game)).board.frozen,0);
  await b.rpc('block',{p_user:a.me.id});
  for(const u of [a,b]){
    await u.el('.match').waitFor({state:'hidden',timeout:20000});
    assert.equal(await u.el('.pan,.galley,.lunch-list,dialog[open]').count(),0);
    assert.equal((await menu(u)).games.length,0);
    await u.rpc('play_state',{p_game:game},/LINK_PLAY_ACCESS/);
  }
  console.log('✓ paused timers, socket recovery, revoked access removes both boards');
}
async function collide(a,b,game){
  await together(a,b,[1,1]);await bothAt(a,b,4);
  const tile=u=>u.el('[data-op=pack][data-id="0"]:enabled');
  await Promise.all([tile(a).waitFor(),tile(b).waitFor()]);
  const action='**/rest/v1/rpc/warmth_link_play_act';
  let unlock;
  const gate=new Promise(ok=>{unlock=ok;});
  let arrivals=0;
  const sameStart=async request=>{
    if(++arrivals===2)unlock();
    await gate;
    await request.continue();
  };
  for(const u of [a,b])await u.p.route(action,sameStart,{times:1});
  const timeout=setTimeout(unlock,7000);
  try{await together(a,b,[[0,1],[0,1]]);}finally{clearTimeout(timeout);unlock();}
  await bothAt(a,b,5);
  assert.equal(arrivals,2);
  const snap=await api(a,game);
  assert.equal(snap.board.pans[0].portions+snap.board.pans[1].portions,3);
  const [first,other]=snap.board.orders[0].sides[0]===1?[a,b]:[b,a];
  await first.step('pack',1,1);await bothAt(a,b,6);
  await other.el('.pantry').waitFor();
  assert.equal(await other.el('[data-op=cook][data-choice="1"]:enabled').count(),0);
  await other.step('cook',other===a?0:1,3);
  await bothAt(a,b,7);
  assert.equal((await api(b,game)).board.batches,3);
  console.log('✓ competing placements, exact stock, redundant pan replaced, both sides agree');
}
async function serve(a,b,game){
  const count=[3,4,6][edition];
  assert.equal(await a.el('li.lunch-row').count(),count);
  assert.equal((await b.rpc('play_list')).games.length,0);
  assert.equal((await menu(a)).games[0].game,game);
  await a.el('#toast:not([hidden])').waitFor({state:'hidden'});
  await shot(a,'welcome');await shot(b,'wide');
  let lost;
  if(!edition){
    await a.p.route('**/rest/v1/rpc/warmth_link_play_act',async route=>{
      const response=await route.fetch();
      if(!response.ok())return route.fulfill({response});
      lost=await response.json();await route.abort('failed');
    },{times:1});
  }
  let version=2;
  for(const [i,commands] of route[edition].entries()){
    if(i===1){
      await a.el('[data-op=pack][data-id="0"]:enabled').waitFor();
      assert.match(await a.el('.chef-tip').textContent(),/按「裝盒」/);
      await shot(a,'pack');
    }
    await together(a,b,commands);
    version+=2;
    await bothAt(a,b,version);
    if(i===0&&edition===1){
      await b.tap('pause');await bothAt(a,b,++version);
      await a.tap('resume');await bothAt(a,b,++version);
      assert.equal((await api(a,game)).moves,2);
    }
    if(i===0&&!edition){
      await a.el('#pending').waitFor({state:'hidden'});
      assert.equal(lost.game,game);
      assert(a.requests.includes('play_lookup'));
      assert.equal(a.requests.filter(r=>r==='play_act').length,1);
      assert.equal((await api(a,game)).board.batches,2);
    }
    if(i===1){
      await shot(a,'first');
      await a.p.evaluate(()=>disconnectFriends());
      await a.tap('rooms');await a.tap('open',game);
      await rev(a,version);
    }
    const [mine,theirs]=await Promise.all([api(a,game),api(b,game)]);
    assert.equal(mine.rev,version);
    assert.deepEqual(mine.board,theirs.board);
  }
  assert.equal(await a.el('.lunch-row.served').count(),count);
  assert.equal(await b.el('.galley [data-act=step]').count(),0);
  const last=await api(b,game);
  assert.equal(last.phase,'won');
  assert.equal(last.board.batches,edition===2?8:4);
  await shot(a,'end');
  await a.tap('replay');
  assert.equal(await a.el('.replay button:enabled').count(),0);
  await a.tap('advance');
  assert.equal(await a.el('#seek').inputValue(),'1');
  await a.el('#seek').focus();await a.p.keyboard.press('End');
  await wait(async()=>Number(await a.el('#seek').inputValue())===version-2,'end of replay');
  assert.equal(await a.el('.replay .served').count(),count);
  await a.tap('dismiss');await a.tap('export');
  const text=await a.el('dialog pre').textContent();
  for(const secret of [a.me.nickname,b.me.nickname,game,a.me.id,b.me.id,'PRIVATE_UNSENT'])assert(!text.includes(secret));
  assert.match(text,/潮汐食堂/);
  assert.match(text,/裝入/);
  assert.match(text,/備料鍋數/);
  await shot(a,'record');
  await a.tap('save');await a.button('app','Files').waitFor();
  const entry=await a.p.evaluate(async()=>{
    const {items}=await (await fetch('/api/core/files')).json();
    return (await fetch('/api/core/files/'+items[0].id)).json();
  });
  assert.equal(entry.body,text);assert.equal(entry.kind,'text');
  assert.equal((await menu(b,'won')).games[0].game,game);
  assert.equal((await menu(b)).games.length,0);
  await b.tap('rooms');await b.tap('scope','won');await b.tap('open',game);
  await b.tap('replay');await a.rpc('block',{p_user:b.me.id});
  await b.el('dialog[open]').waitFor({state:'hidden',timeout:20000});
  await b.el('.match').waitFor({state:'hidden',timeout:20000});
  assert.equal(await b.el('.replay,.pan').count(),0);
  console.log('✓',count,'orders in parallel, fresh lobby, receipt, reconnect, replay, private OS export, withdrawal');
}
try{
  const [a,b]=await friends(current,Number(process.env.DIRECT_WIDTH||390));
  if(scenario==='legacy')await legacy(a,b);
  else{
    const game=await offer(a,b,'kitchen',edition,true);
    if(scenario==='access')await revoked(a,b,game);
    else if(scenario==='collision')await collide(a,b,game);
    else await serve(a,b,game);
    assert(a.pulses>0&&b.pulses>0&&a.joins>0&&b.joins>0);
  }
  assert.equal(a.errors+b.errors,0);
}catch(err){
  for(const u of current){
    if(!u.p||u.p.isClosed())continue;
    console.error('Last operations',u.requests?.slice(-8),await u.el('.match').evaluateAll(rows=>
      rows.map(el=>[el.dataset.rev,el.dataset.phase,el.querySelectorAll('button:enabled').length])).catch(()=>[]));
  }
  throw err;
}finally{for(const browser of running)await browser.close();}
