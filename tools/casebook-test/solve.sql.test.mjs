import {setup,scene,read,act,offer,history,list,context} from './db.mjs';
import assert from 'node:assert/strict';
import {merge} from '../../os/casebook/session.mjs';
import {matches,report,room as render} from '../../os/casebook/views.mjs';
await setup(async({a,b,group,upgrade})=>{
  for(const story of [0,1,2]){
    const {room,players}=story===0?{room:b,players:[a,b]}:await group(story===1?3:6);
    const {id}=await offer(a,room,story);
    const t=scene(id,players,story);
    await t.start();
    const key=await t.investigate(story===1);
    assert.match(key,/^[0-9]{6}$/);
    assert.equal(new Set(key).size,6);
    const bad=await t.go(b,'code','111111');
    assert.equal(bad.result,'locked');
    assert.equal((await t.go(a,'code',key)).result,'opened');
    await assert.rejects(act(b,id,t.rev,'vote',1),/PHASE/);
    const vote=await t.interview(true);
    const before=merge(null,await read(b,id),id);
    for(const tab of ['radio','map','team','evidence']){
      assert.ok(render(before,tab,true,{},null,{id}).html.length>200);
    }
    assert.deepEqual(Array.from({length:8},(_,i)=>i).filter(i=>matches(i,before.view.board.interviews)),[Math.floor(vote/3)]);
    assert.equal(before.view.solution,undefined);
    assert.equal(before.view.board.interviews[11].reply,2);
    await t.go(a,'vote',vote);
    const first=await read(a,id);
    assert.equal(first.view.ownVote,vote);
    assert.equal((await read(b,id)).view.ownVote,undefined);
    await t.go(a,'unvote');
    assert.equal((await read(a,id)).view.ownVote,undefined);
    for(const p of players)await t.go(p,'vote',p===a?(vote+1)%24:vote);
    assert.equal((await read(a,id)).view.result,'split');
    for(const p of players)await t.go(p,'vote',(vote+3)%24);
    assert.equal((await read(a,id)).view.result,'place');
    for(const p of players)await t.go(p,'vote',vote);
    await upgrade();
    assert.equal((await list(a)).items.length,0);
    assert.equal((await list(a,true)).items[0].id,id);
    for(const u of players){
      const doc=merge(null,await read(u,id),id);
      const {game,view}=doc;
      const accountReport=report(doc);
      assert(accountReport.length>90);
      for(const h of view.roster)assert(!accountReport.includes(h.name));
      assert(!accountReport.includes(id)&&!accountReport.includes(key));
      assert.ok(render(doc,'',false,{},null,{id}).html.includes('CASE CLOSED'));
      assert.equal(game.phase,'solved');
      assert.deepEqual(view.solution,{site:Math.floor(vote/3),reason:vote%3});
      assert.equal(view.rounds,3);assert.equal(view.tries,2);
      assert.equal(view.ai,false);
      assert.equal(view.board.evidence.length,story===1?6:0);
      assert.equal(view.private.length,story===1?0:6/players.length);
      const page=await history(u,id);
      const full=page.more?[...page.items,...(await history(u,id,page.items.at(-1).rev)).items]:page.items;
      assert.equal(full.filter(x=>x.op==='ask').length,12);
      assert.ok(full.every(e=>e.op!=='vote'||e.item==null));
      assert.ok(full.every(e=>e.op!=='code'||e.item==null));
      assert.ok(full.every(e=>!e.pid&&!e.nonce&&!e.value&&!e.signature));
      await assert.rejects(context(u,id,t.rev),/CONSENT/);
      await assert.rejects(act(u,id,t.rev,'inspect',0),/PHASE/);
    }
    console.log('Solved from visible observations',story+1,'players',players.length,'revision',t.rev);
  }
});
