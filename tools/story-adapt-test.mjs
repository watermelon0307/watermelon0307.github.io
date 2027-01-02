import test from 'node:test';
import assert from 'node:assert/strict';
import '../yw-stage.js';
import {append,emptyStory,fork} from '../os/stage/turns.mjs';
import {adapt} from '../os/stage/adapt.mjs';

const state={set:'library',title:'書屋',time:'16:00',feeling:'happy',player:'星',role:'映',part:'private role',notes:'private note'};
const line=(text,patch={})=>({kind:'actor',who:'映',text,state,choices:['private suggestion'],...patch});
test('exports the active path, with visible roles and no notes or unplayed endings',()=>{
  const log=emptyStory();
  append(log,line('',{kind:'setup'}));
  append(log,line('看看？',{kind:'player',who:'星'}));
  append(log,line('好啊。private ending'));
  fork(log,2,3);
  append(log,line('出發',{state:{...state,title:'車站',set:'station',time:'19:00'}}));
  const copy=JSON.stringify(log);
  const script=adapt(log,'短篇');
  assert.deepEqual(script.roles,[{id:'player',name:'星',part:''},{id:'actor',name:'映',part:''}]);
  assert.equal(script.scenes[0].lines[0].feeling,'neutral');
  assert.equal(script.scenes[0].lines[1].text,'好啊。');
  assert.equal(script.scenes[1].lines[0].feeling,'happy');
  assert.equal(script.scenes[1].set,'station');
  assert.deepEqual(script.scenes.map(s=>s.exit),['next','end']);
  assert.equal(JSON.stringify(log),copy);
  assert.ok(!JSON.stringify(script).includes('private'));
  assert.equal(YWStage.ready(script),null);
});
test('retains all multilingual prose, even at cue and stage-size boundaries',()=>{
  const log=emptyStory();
  const text='星'.repeat(599)+'🐬'+'花'.repeat(581)+'！\n'+'魚'.repeat(357);
  append(log,line(text));
  for(let i=0;i<48;i++)append(log,line('嗯'));
  const script=adapt(log);
  assert.equal(script.scenes.length,2);
  assert.equal(script.scenes[0].lines.length,48);
  const pieces=script.scenes.flatMap(s=>s.lines.map(l=>l.text));
  assert.ok(pieces.every(x=>x.length<=600&&x.isWellFormed()));
  assert.equal(pieces.join(''),text+'嗯'.repeat(48));
});
test('keeps narration and disambiguates actor, player and truncated names',()=>{
  const log=emptyStory();
  append(log,line('場景',{who:'旁白'}));
  for(const kind of ['actor','player'])append(log,line('對白',{kind,who:'A'.repeat(36)}));
  append(log,line('對白',{who:'A'.repeat(36)+'B'}));
  const script=adapt(log);
  assert.equal(script.scenes[0].lines[0].role,'');
  assert.equal(new Set(script.roles.map(r=>r.name)).size,3);
});
test('refuses empty logs and overflow instead of silently truncating dialogue',()=>{
  const log=emptyStory();
  assert.throws(()=>adapt(log),/empty_scene/);
  for(let i=0;i<241;i++)append(log,line('嗯'));
  assert.throws(()=>adapt(log),/too_large/);
});
