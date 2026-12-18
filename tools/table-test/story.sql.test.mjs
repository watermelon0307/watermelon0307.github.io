import {launch,modules} from './db.mjs';
import assert from 'node:assert/strict';
await launch(async({pg,login})=>{
  const gm=await login('gm');
  assert.ok(gm.pid);
  const story=async data=>(await pg.query('select warmth_table_private.validate_story($1) as start',[data])).rows[0].start;
  for(const m of modules.LIST){
    const data=modules.clean(m).mod;
    assert.equal(await story(data),data.scenes[0].id);
    console.log('PASS accepted original module',m.id);
  }
  for(const mutate of [
    m=>m.scenes[0].spots[0].text={secret:'private'},
    m=>m.npcs[0].name=['hidden'],
    m=>m.scenes[0].spots[0].clue='missing',
    m=>m.scenes[0].spots[1].check.full.hp=52,
    m=>m.scenes[0].spots[0].at=[1001,9],
    m=>m.scenes[1].id=m.scenes[0].id,
    m=>m.scenes[0].exits=[],
    m=>m.scenes[0].exits[0].to='unknown',
    m=>m.scenes[0].exits[0].need=['unknown'],
    m=>m.scenes[0].spots[1].check.attr='bad',
    m=>m.scenes[0].npcs=['unknown'],
    m=>m.title='',
    m=>m.truth='長'.repeat(67000)
  ]){
    const m=modules.clean(modules.LIST[0]).mod;
    mutate(m);
    await assert.rejects(story(m),/LINK_TABLE_(STORY|INPUT)/);
  }
  console.log('PASS malformed or unreachable story input denied');
});
