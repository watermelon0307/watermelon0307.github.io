import assert from 'node:assert/strict';
import {layout} from './screens.mjs';
import {pair,shot,until} from './web.mjs';

await pair({group:true,story:2},async(a,b,id)=>{
  await a.tap('inspect',0);await b.rev(4);
  assert.equal(await b.el('.clue').count(),0);
  await a.tap('publish',0);
  assert.equal((await b.state()).view.board.evidence.length,0);
  await a.tap('confirm');await b.rev(5);
  assert.equal(await b.el('.clue').count(),1);
  await shot(a,'opened');
  await b.tap('inspect',1);await a.rev(6);
  const at=n=>Promise.all([a.rev(n),b.rev(n)]);
  await a.p.route('**/rest/v1/rpc/warmth_link_casebook_act',async r=>{
    const response=await r.fetch();assert(response.ok());await r.abort('failed');
  },{times:1});
  await a.tap('inspect',2);await a.el('#uncertain').waitFor();await b.rev(7);
  const saved=await a.p.evaluate(()=>JSON.parse(sessionStorage.getItem('warmth.casebook.receipt')));
  assert.deepEqual(Object.keys(saved).sort(),['at','me','nonce']);
  await a.tap('lookup');await at(7);
  assert.equal(a.calls.filter(([op,x])=>op==='act'&&x.p_value==='2').length,1);
  await a.p.evaluate(()=>window.disconnectFriends());
  await b.tap('inspect',3);await at(8);
  await a.tap('inspect',4);await at(9);await b.tap('inspect',5);await at(10);
  assert.equal(await a.el('.clue').count(),3);
  assert.equal(await b.el('.clue').count(),4);
  await b.tap('sort');
  const clues=await Promise.all([a,b].map(u=>u.el('.clue').evaluateAll(els=>els.map(x=>[
    x.querySelector('time').innerText,x.querySelector('b').innerText
  ]))));
  const all=new Map(clues.flat());assert.equal(all.size,6);
  const times=[...all.keys()].sort();
  const pin=[0,2,4,1,3,5].map(i=>all.get(times[i])).join('');
  assert.match(pin,/^\d{6}$/);
  await shot(b,'desk');await layout(a,'pin');
  await a.el('[name=pin]').fill('111111');await a.submit('code');await at(11);
  assert.equal((await b.state()).game.phase,'search');
  await b.el('[name=pin]').fill(pin);await b.submit('code');await at(12);
  assert.equal((await a.state()).game.phase,'radio');
  let rev=12;
  for(const i of [0,1,2,6,7,8]){
    await (i%2?b:a).tap('ask',i);await at(++rev);
  }
  await shot(a,'radio');await layout(a,'radio');
  const answer=async i=>(await a.el('.questions > *').nth(i).locator('b').textContent())==='是';
  const site=Number(await answer(0))+Number(await answer(1))*2+Number(await answer(2))*4;
  const reason=(await Promise.all([6,7,8].map(answer))).indexOf(true);
  assert.ok(reason>=0);
  async function ballot(u,r){
    await u.tap('choose-place',site);await u.tap('choose-reason',r);
    await u.tap('vote');await u.tap('confirm');await at(++rev);
  }
  await a.tap('tab','map');await b.tap('tab','map');
  await layout(a,'map');
  assert.equal(await b.el('.location:not(.unlikely)').count(),1);
  await ballot(a,reason);
  assert.equal((await b.state()).view.ownVote,undefined);
  assert.equal(await b.el('[aria-pressed=true]').count(),0);
  await shot(b,'map');
  await ballot(b,(reason+1)%3);
  await a.el('.flag').waitFor();assert.match(await a.el('.flag').textContent(),/意見不同/);
  await ballot(b,reason);await ballot(a,reason);
  await a.el('.ending').waitFor();await b.el('.ending').waitFor();
  await shot(a,'end');await layout(a,'solved');
  await a.tap('history');await a.el('.log').waitFor();
  assert(!((await a.el('.log').textContent()).includes(pin)));
  await a.tap('read');await a.tap('save');
  const body=await a.el('#sheet pre').textContent();
  assert(!body.includes('銀鈴')&&!body.includes('岬光')&&!body.includes(pin));
  const title='花房筆記';
  await a.el('[name=title]').fill(title);await a.submit('copy');
  await a.el('#sheet').waitFor({state:'hidden'});
  const file=async()=>(await a.api('files')).items.find(x=>x.title===title);
  const first=await file();assert.equal((await a.api('files/'+first.id)).body,body);
  await a.tap('save');await a.el('[name=title]').fill(title);await a.submit('copy');
  await a.el('#warning').waitFor();
  assert.equal((await file()).id,first.id);
  assert.equal((await a.api('files/'+first.id)).rev,first.rev);
  await a.tap('dismiss');await a.tap('back');
  await a.tap('open',id);await a.el('.ending').waitFor();
  await b.tap('save');await b.el('#sheet pre').waitFor();
  await a.rpc('block',{p_user:b.me.id});
  for(const u of [a,b]){
    await u.el('[data-phase]').waitFor({state:'hidden',timeout:23100});
    await until(async()=>await u.el('#sheet pre,.ending,.clue').count()===0);
  }
  console.log('Solved through group chat, separate sealed cards, lost real reply, reconnect, PIN, interviews, divided vote, history, local copy, denial and hidden projections.');
});
