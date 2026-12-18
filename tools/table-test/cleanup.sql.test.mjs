import assert from 'node:assert/strict';
import {launch,modules,uuid} from './db.mjs';

await launch(async({query,login,friend,upgrade})=>{
  const host=await login('host'),first=await login('first'),last=await login('last');
  const {game}=await host.rpc('create',uuid(),'旅途','beacon',modules.clean(modules.LIST[1]).mod);
  let revision=1;
  const change=async(actor,op,data={})=>{
    const saved=await actor.rpc('change',game,revision,uuid(),op,data);
    assert.equal(saved.rev,++revision);
  };
  for(const [player,name] of [[first,'一'],[last,'二']]){
    await friend(host,player);
    await change(host,'invite',{pid:player.pid});
    await change(player,'join');
    await change(player,'card',{name,title:'旅人',attrs:{body:0,heart:0,grace:0,wit:0},ai:false});
  }
  for(const player of [first,last,host]) await change(player,'consent',{on:true});
  await change(host,'start');
  await change(first,'move',{seat:1,x:0,y:1});
  const before=await host.rpc('state',game,null);
  assert.equal(before.readyAI,true);
  assert.equal(before.turn,1);
  const sid=uuid();
  await host.rpc('voice',game,'enter',sid);
  await upgrade();
  const remove=p=>query('delete from public.warmth_link_profiles where id=$1',[p.pid]);
  await remove(first);
  const next=await host.rpc('state',game,revision);
  assert.equal(next.rev,++revision);
  assert.equal(next.turn,2);
  assert.equal(next.readyAI,false);
  assert.equal(next.consent,false);
  assert.equal(next.cards.length,1);
  assert.equal(next.history.at(-1).op,'leave');
  await assert.rejects(host.rpc('voice',game,'sync',sid),/LINK_TABLE_VOICE/);
  await change(last,'pass',{seat:2});
  await remove(last);
  const paused=await host.rpc('state',game,revision);
  assert.equal(paused.rev,++revision);
  assert.equal(paused.phase,'paused');
  assert.equal(paused.turn,null);
  assert.equal(paused.cards.length,0);
  await change(host,'card',{name:'三',title:'旅人',attrs:{body:0,heart:0,grace:0,wit:0},ai:false});
  await change(host,'resume');
  assert.equal((await host.rpc('state',game,null)).turn,1);
  await remove(host);
  assert.equal((await query('select * from warmth_table_private.games')).length,0);
  assert.equal((await query('select * from warmth_table_private.ledger')).length,0);
  console.log('PASS account removal retires turn, voice, consent and cast, auto-pauses an empty table, GM deletion cleans up');
});
