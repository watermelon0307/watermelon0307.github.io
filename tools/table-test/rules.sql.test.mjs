import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {launch,modules,uuid} from './db.mjs';
const R=createRequire(import.meta.url)('../../os/trpg-rules.js');
await launch(async({query,login})=>{
  const warmth=await query(`select a,b,x,warmth_table_private.judge('warmth',x,a,b) r
    from generate_series(1,6) a cross join generate_series(1,6) b cross join generate_series(-1,2) x`);
  for (const {a,b,x,r} of warmth) {
    const next=[a,b];
    const want=R.check({attr:x},()=>(next.shift()-.5)/6);
    for(const field of ['dice','total','band','crit','fumble'])assert.deepEqual(r[field],want[field]);
    assert.equal(r.bonus,x);
  }
  const beacon=await query(`select a,x,warmth_table_private.judge('beacon',x,a,null) r
    from generate_series(1,20) a cross join generate_series(-1,2) x`);
  for (const {a,x,r} of beacon) {
    assert.equal(r.total,a+x*2);
    assert.deepEqual(r.dice,[a]);
    assert.equal(r.crit,a===20);assert.equal(r.fumble,a===1);
    assert.equal(r.band,a===20?'full':a===1?'miss':a+2*x>=15?'full':a+2*x>=9?'cost':'miss');
  }
  console.log('PASS',warmth.length+beacon.length,'rule outcomes, all attributes and all faces');
  const gm=await login('director');
  for(const rules of ['warmth','beacon']){
    const story=modules.clean(modules.LIST[0]).mod;
    const [start,dest]=story.scenes;
    start.exits=[{label:'進入庭院',to:dest.id,need:[story.clues[0].id]}];
    dest.finale=[{label:'結束旅程',ending:story.endings[0].id,need:[story.clues[1].id]}];
    const spot=start.spots[1];
    for(const k of ['full','cost','miss']){
      spot.check[k].hp=-5;spot.check[k].mind=3;delete spot.check[k].clue;
    }
    const {game}=await gm.rpc('create',uuid(),'紙上城市',rules,story);
    let rev=1;
    const read=()=>gm.rpc('state',game,null);
    const play=async (act,v={})=>{
      const result=await gm.rpc('change',game,rev,uuid(),act,v);
      assert.equal(result.rev,++rev);
      return read();
    };
    await play('card',{name:'晶石',title:'寫作者',attrs:{body:-1,heart:1,grace:1,wit:2},ai:false});
    await play('start');
    await assert.rejects(play('travel',{i:0}),/LINK_TABLE_RULE/);
    const n=await play('npc',{i:0,text:'打擾一下。'});
    assert.equal(n.history.at(-1).entry.name,n.scene.npcs[0].name);
    const r=await play('spot',{i:1,seat:1});
    assert.equal(r.cards[0].hp,0);
    assert.equal(r.cards[0].mind,8);
    const {entry}=r.history.at(-1);
    assert.equal(entry.hp,-4);assert.equal(entry.mind,0);
    assert.equal(entry.text,spot.check[entry.roll.band].text);
    assert.equal(entry.roll.dice.length,rules==='warmth'?2:1);
    const recover=await play('rest',{seat:1});
    assert.equal(recover.cards[0].hp,2);
    await assert.rejects(play('rest',{seat:1}),/LINK_TABLE_RULE/);
    await assert.rejects(play('check',{seat:1,attr:'body',total:9}),/LINK_TABLE_INPUT/);
    await assert.rejects(play('check',{seat:1,attr:'hp'}),/LINK_TABLE_RULE/);
    await assert.rejects(play('dice',{count:9,sides:20}),/LINK_TABLE_INPUT/);
    await assert.rejects(play('dice',{count:1,sides:11}),/LINK_TABLE_RULE/);
    const manual=await play('dice',{count:3,sides:10});
    const dice=manual.history.at(-1).entry;
    assert.equal(dice.dice.length,3);
    assert.equal(dice.dice.reduce((a,b)=>a+b),dice.total);
    const withKey=await play('spot',{seat:1,i:0});
    assert.equal(withKey.scene.exits[0].ready,true);
    const jump=await play('travel',{i:0});
    assert.equal(jump.scene.name,dest.name);assert.equal(jump.chapter,2);
    assert.equal(jump.scene.finales[0].ready,false);
    await assert.rejects(play('finale',{i:0}),/LINK_TABLE_RULE/);
    await play('reveal',{i:1});
    const snap=await play('checkpoint',{text:'旅程中段'});
    await play('pause');await play('resume');
    for(let i=0;i<20;i++)await play('pass',{seat:1});
    const final=await play('finale',{i:0});
    assert.equal(final.phase,'finished');
    assert.deepEqual(final.ending,{name:story.endings[0].name,text:story.endings[0].text});
    const mid=await gm.rpc('save',game,snap.rev);
    assert.equal(mid.data.ending,null);assert.equal(mid.data.scene.name,dest.name);
    const timeline=final.history;
    assert.equal(timeline.length,32);
    const prev=await gm.rpc('history',game,timeline[0].rev);
    assert.deepEqual(prev.history.concat(timeline).map(x=>x.rev),Array.from({length:rev},(_,i)=>i+1));
    console.log('PASS',rules,'authoritative stats, route locks, NPC dialogue, checkpoints, history pages, ending and save');
  }
});
