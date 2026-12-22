// Requires a disposable local Supabase (Auth, REST, Realtime and Postgres).
// No production messages, accounts, simulated turns or synthetic game RPCs.
import assert from 'node:assert/strict';
import {running} from '../link-test/isolated.mjs';
import {rev,api,wait,shot,offer,friends} from './pair-fixture.mjs';

async function farm(a,b,game){
  const changes='**/rest/v1/rpc/warmth_link_play_act';
  let lost;
  await a.p.route(changes,async route=>{
    const response=await route.fetch();
    if(!response.ok())return route.fulfill({response});
    lost=await response.json();await route.abort('failed');
  },{times:1});
  await shot(a,'farm');
  await a.step('pick',2);
  await Promise.all([rev(a,3),rev(b,3)]);
  await a.el('#pending').waitFor({state:'hidden'});
  assert.equal(lost.rev,3);
  assert(a.requests.includes('play_lookup'));
  assert.equal(a.requests.filter(s=>s==='play_act').length,1);
  assert.deepEqual((await api(b,game)).board.basket,[0,1,0]);
  await b.tap('pause');await rev(a,4);
  assert.equal(await a.el('.bed:enabled').count(),0);
  await a.tap('resume');await rev(b,5);
  // Lose the socket, then return via the lobby. The game stays on the server.
  await a.p.evaluate(()=>window.disconnectFriends());
  await a.tap('rooms');await a.tap('open',game);await rev(a,5);
  console.log('Invitation from private chat, accept, interrupted receipt, pause, resume and socket loss.');
  let g=await api(a,game);
  while(g.phase==='active'&&g.moves<30){
    const {cells,goal,basket}=g.board;
    const seed=goal.findIndex((n,i)=>n>basket[i]+cells.filter(v=>v===i+1||v===i+4).length)+1;
    const u=g.turn===1?a:b;
    await rev(u,g.rev);
    if(seed&&cells.includes(0)){
      await u.tap('seed',seed);await u.step('sow',cells.indexOf(0),seed);
    }else if(cells.some(n=>n>=4))await u.step('pick',cells.findIndex(n=>n>=4));
    else await u.step('water',cells.findIndex(n=>n>=1));
    const next=await api(u,game);
    assert.equal(next.rev,g.rev+1);g=next;
  }
  assert.equal(g.phase,'won');
  await Promise.all([rev(a,g.rev),rev(b,g.rev)]);
  await a.tap('replay');
  await a.tap('advance');await a.tap('rewind');
  assert.equal(await a.el('#seek').inputValue(),'0');
  await a.el('#seek').focus();await a.p.keyboard.press('End');
  await wait(async()=>Number(await a.el('#seek').inputValue())===g.rev-2,'end of replay');
  await shot(a,'replay');
  await a.tap('dismiss');
  await a.tap('export');
  const expected=await a.el('dialog pre').textContent();
  assert.doesNotMatch(expected,/橙花|百里香|PRIVATE|@/);
  await a.tap('save');await a.button('app','Files').waitFor();
  const file=await a.p.evaluate(async()=>{
    const item=(await (await fetch('/api/core/files')).json()).items[0];
    return (await fetch('/api/core/files/'+item.id)).json();
  });
  assert.equal(file.kind,'text');assert.equal(file.body,expected);
  await a.tap('app','Files');
  const files=a.p.frameLocator('iframe[src*="Files.html"]').first();
  await files.getByText(file.title,{exact:true}).first().waitFor({timeout:8500});
  await a.el('.match').waitFor({state:'detached'});
  await a.p.evaluate(()=>WarmthOS.back());
  await rev(a,g.rev);
  assert.equal(await a.el('dialog[open]').count(),0);
  console.log('Farm cleared, replay to end, reviewed file in SQLite with no chat or player names. Switched apps and returned.');
}
async function bake(a,b,game){
  const read=()=>api(a,game);
  const {tickets}= (await read()).board;
  const submitted=revNo=>Promise.all([rev(a,revNo),rev(b,revNo)]);
  // A wrong ingredient must not advance the board.
  await a.step('add',0,tickets[0].recipe[1]);
  assert.equal((await read()).rev,2);
  await a.el('#toast.error').waitFor();
  await shot(a,'recipe');
  // First two trays can be prepared in parallel with either arrival order.
  await Promise.all([a.step('add',0,tickets[0].recipe[0]),b.step('add',1,tickets[1].recipe[0])]);
  await submitted(4);
  await Promise.all([a.step('add',0,tickets[0].recipe[1]),b.step('add',1,tickets[1].recipe[1])]);
  await submitted(6);
  await Promise.all([b.step('bake',0),a.step('bake',1)]);
  await submitted(8);
  assert(await a.el('[data-act=step][data-op=serve][data-id="1"]').isDisabled());
  await a.step('add',2,tickets[2].recipe[0]);
  await a.step('add',2,tickets[2].recipe[1]);
  await rev(b,10);await b.step('bake',2);await submitted(11);
  await shot(a,'bake');
  await Promise.all([b.step('serve',0),a.step('serve',1)]);
  await submitted(13);
  await b.step('serve',2);
  await submitted(14);
  const end=await read();
  assert.equal(end.phase,'won');assert.equal(end.moves,12);
  console.log('Recipe error, simultaneous prep, synchronized ovens, three trays served.');
}
async function canal(a,b,game){
  const read=()=>api(a,game);
  let g=await read();
  const goal=[10,12,6,12,6,9,5,5,5,6,13,5,3,9,1,3];
  const left=m=>((m>>1)|(m<<3))&15;
  const right=m=>((m<<1)|(m>>3))&15;
  await shot(a,'canal');
  for(let i=15;i>=0;i--){
    let n=0;
    while(g.phase==='active'&&g.board.pipes[i]!==goal[i]){
      assert(++n<=2);
      const u=g.turn===1?a:b,start=g.board.pipes[i],turn=left(start)===goal[i]?-1:1;
      await rev(u,g.rev);
      await u.tap('dir',turn);
      await u.step('turn',i,turn);
      const next=await read();
      assert.equal(next.rev,g.rev+1);
      assert.equal(next.board.pipes[i],turn===1?right(start):left(start));
      g=next;
    }
  }
  await Promise.all([rev(a,g.rev),rev(b,g.rev)]);
  assert.equal(g.phase,'won');assert(g.board.flowers.every(f=>g.board.wet.includes(f)));
  assert(g.board.wet.includes(15));assert(g.board.pipes[15]&2);
  await shot(a,'won');
  // Cold reload a second device. The only source of the played boards
  // and their replay is the database, not the old iframe or a local file.
  await b.p.reload();
  await b.p.waitForFunction(()=>window.WarmthOS&&window.__yuwenLocal&&window.YowenID?.session()?.id);
  await b.p.waitForSelector('iframe[src*="Home.dc.html"]');
  await b.p.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await b.p.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await b.p.evaluate(()=>WarmthOS.nav('Play.html',{}));
  await b.tap('rooms');await b.tap('connect');await b.tap('scope','won');
  await b.el('.lobby .row').nth(2).waitFor();
  await b.tap('open',game);await b.tap('replay');
  await a.rpc('block',{p_user:b.me.id});
  await b.el('dialog').waitFor({state:'hidden',timeout:16500});
  await a.el('.lobby').waitFor({state:'hidden'});
  for(const u of [a,b]){
    await u.el('.match').waitFor({state:'hidden',timeout:16000});
    assert.equal(await u.el('.pipe,dialog[open],.replay').count(),0);
    await u.rpc('play_history',{p_game:game},/LINK_PLAY_ACCESS/);
  }
  console.log('Canal rotates both ways, three wins, blocking clears both screens and replay.');
}
let current=[];
try{
  const [a,b]=await friends(current);
  await farm(a,b,await offer(a,b,'farm',0,true));
  await bake(a,b,await offer(a,b,'bake',1));
  await canal(a,b,await offer(a,b,'canal',2));
  assert.equal(a.errors+b.errors,0);
  assert.ok(a.pulses>0&&b.pulses>0&&a.joins>0&&b.joins>0);
  console.log('Realtime messages',a.pulses,b.pulses);
}catch(err){
  for(const u of current){
    if(!u.p||u.p.isClosed())continue;
    const report=await u.p.evaluate(()=>[...document.querySelectorAll('.wos-win.top iframe')].map(f=>{
      const d=f.contentDocument;
      return {page:f.closest('.wos-win').dataset.page,
        msg:d?.querySelector('#notice:not([hidden]),#toast:not([hidden])')?.textContent,
        name:d?.querySelector('dialog[open] h2')?.textContent,
        rev:d?.querySelector('.match')?.dataset.rev,phase:d?.querySelector('.match')?.dataset.phase};
    })).catch(()=>[]);
    console.error('Current frame',report,'last calls',u.requests?.slice(-6));
  }
  throw err;
}finally{for(const browser of running)await browser.close();}
