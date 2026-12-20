import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Audition} from '../../os/air/audition.mjs';
import {library,setlist} from '../../os/air/views.mjs';
import {start,view} from '../../os/air/poll.mjs';

function fixture(on=true){
  const history=[];
  const live={on,level:.18,stop(){history.push('interrupt');}};
  const player=new Audition(live,{paint(){},restore(){history.push('live');},failed(){history.push('error');}});
  player.player={
    enable:async()=>true,stop(){history.push('switch');},release(){history.push('release');},
    volume(n){history.push(n);},sync(cue,at){history.push([cue.track,at,cue.lengthMs]);}
  };
  return {history,player};
}
const valid=()=>true;
test('local preview has no side effects on an unenabled station and respects the live volume',async()=>{
  const {player,history}=fixture(false);
  await player.toggle('not-a-track',valid);
  await player.toggle('constructor',valid);
  await player.toggle('rain',()=>false);
  assert.deepEqual(history,[]);
  await player.toggle('rain',valid);
  assert.equal(player.current.playing,true);
  await player.toggle('rain',valid);
  assert.equal(player.current,null);
  assert.deepEqual(history,[18,'interrupt',['rain',6000,14000],'release']);
});
test('a slow browser permission cannot play after dismiss, replacement or loss of scope',async()=>{
  const {player,history}=fixture();
  const starts=[];
  player.player.enable=()=>new Promise(r=>starts.push(r));
  const a=player.toggle('paper',valid);
  const b=player.toggle('rain',valid);
  starts[0](true);await a;
  assert.equal(player.current.track,'rain');
  player.end();
  starts[1](true);await b;
  let allowed=true;
  const c=player.toggle('garden',()=>allowed);
  allowed=false;
  starts[2](true);await c;
  assert.equal(player.current,null);
  assert.deepEqual(history,['release','release','release']);
});
test('switching cuts cannot leak live audio and resumes once if the new audio fails',async()=>{
  const {player,history}=fixture();
  await player.toggle('paper',valid);
  await player.toggle('pool',valid);
  player.player.enable=async()=>{throw Error('blocked');};
  await player.toggle('rain',valid);
  player.end();
  assert.deepEqual(history,[18,'interrupt',['paper',6000,14000],'switch',18,'interrupt',['pool',6000,14000],
    'switch','release','live','error']);
});
test('a revoked show releases all private playback without waking the station',async()=>{
  const {player,history}=fixture();
  await player.toggle('rain',valid);
  player.end(false);
  assert(!history.includes('live'));
  assert.equal(player.current,null);
  assert.equal(history.at(-1),'release');
});
test('every available song has an independent non-submitting preview control',()=>{
  const host={host:true,mix:{v:1},phase:'live',poll:{v:1,stage:'idle'}};
  const deck={cue:null,queue:['pool','pool','signal']};
  const samples=x=>(x.html.match(/type="button" class="sample" data-act="sample"/g)||[]).length;
  assert.equal(samples(library(true,host,deck)),9);
  assert.equal(samples(library(false,host,deck)),1);
  assert.equal(samples(setlist(host,deck)),3);
  assert.equal(samples(start(host)),9);
  for(const stage of ['open','closed'])for(const hosting of [false,true]){
    const poll={v:1,stage,tracks:['pool','rain','kite'],counts:[0,1,1]};
    const body=view({...host,host:hosting,poll},deck);
    assert.equal(samples(body),3);
    assert.doesNotMatch(body.html,/<label>[^<]*(?:<input[^>]*>)?[^<]*<button/);
  }
});
