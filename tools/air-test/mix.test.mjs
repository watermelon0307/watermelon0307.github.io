import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AirSession} from '../../os/air/session.mjs';
import {deckAt,lengthMs as span,timeline,scores} from '../../os/air/music.mjs';
import {library,setlist,mixer,song,inspect} from '../../os/air/views.mjs';
import {archive} from '../../os/air/program.mjs';

const now=Date.parse('2027-02-12T22:00:00Z'),stamp=dt=>new Date(now+dt).toISOString();
const run={seq:8,cue:stamp(0),tracks:['rain','garden','paper']};
const show={id:'evening',number:1,title:'一晚',me:'one',owner:'one',host:true,phase:'live',started:stamp(-15000),
  edition:11,scope:'local',mix:{v:1,run,queue:[]},music:{track:'rain',cue:run.cue,seq:8}};
test('one anchored sequence follows exact slot boundaries, no polling or background model',()=>{
  const slots=[[-2000,0],[0,0],[span-1,0],[span,1],[span*2+1,2],[span*3-1,2],[span*3,-1]];
  for(const [dt,i] of slots){
    const d=deckAt(show,now+dt);
    assert.equal(d.index,i);
    if(i<0){assert(!d.cue);assert.deepEqual(d.queue,[]);continue;}
    assert.equal(d.cue.track,run.tracks[i]);
    assert.equal(d.cue.cue,stamp(i*span));
    assert.equal(d.cue.seq,'8-'+i);
    assert.deepEqual(d.queue,run.tracks.slice(i+1));
  }
  const last={...show,started:stamp(-10800000+1245)};
  assert.equal(deckAt(last,now).cue.lengthMs,1245);
  assert.equal(deckAt(last,now+1245).cue,null);
  for(const phase of ['planned','cancelled','ended']){
    assert.equal(deckAt({...show,phase},now).cue,null);
  }
  const paused={...show,mix:{v:1,run:null,queue:['paper']}};
  assert.deepEqual(deckAt(paused,now),{index:-1,cue:null,queue:['paper']});
});
test('old server keeps a single timed song, three choices, no queue controls',()=>{
  const old={...show,mix:null,music:{...show.music,track:'paper'}};
  const d=deckAt(old,now);
  assert.equal(d.cue.track,'paper');
  assert(!deckAt(old,now+span).cue);
  assert.equal((library(true,old,d).html.match(/data-act="play"/g)||[]).length,3);
  assert.doesNotMatch(library(true,old,d).html+mixer(old,{on:false},true,d).html,/data-act="(queue|append|front)"/);
});
test('request, host controls and queue limit align with the projected role',()=>{
  const d=deckAt(show,now);
  const all={...d,queue:Object.keys(scores).slice(1)};
  assert.equal((library(true,show,d).html.match(/data-act="append"/g)||[]).length,9);
  assert.doesNotMatch(library(true,show,all).html,/data-act="append"/);
  const g={...show,me:'two',host:false};
  const ask={kind:'song',seq:9,track:'kite',text:'<input>',at:stamp(3)};
  assert.match(inspect(show,ask).html,/data-act="front"/);
  assert.doesNotMatch(inspect(g,ask).html+setlist(g,d).html+library(false,g,d).html,
     /<input>|data-act="(?:front|play|songUp|songDrop|songDown|advanceSong|stop|append)"/);
  assert.match(inspect(g,ask).html,/&lt;input&gt;/);
  assert.equal((setlist(show,all).html.match(/data-act="songDown"/g)||[]).length,7);
  assert.equal((setlist(show,all).html.match(/data-act="songDrop"/g)||[]).length,8);
});
test('a delayed control cannot reorder a new queue or follow a user switch',async()=>{
  const send=[],L={session:()=>({id:'same'})};
  const s=new AirSession(L,()=>true,()=>{});
  let clock=now;
  Object.assign(s,{me:{id:'one'},enabled:true,show,time:()=>clock,plan:()=>{},send:(name,p)=>send.push([name,p])});
  const move=(source=show,index=0)=>s.mix('drop',{slot:0},source,index);
  await move();
  assert.deepEqual(send[0],['mix',{p_show:'evening',p_me:'one',p_op:'drop',p_body:{slot:0},p_edition:11,p_index:0}]);
  clock+=span;
  await assert.rejects(move(),{code:'LINK_AIR_STALE'});
  await assert.rejects(move({...show,edition:10},1),{code:'LINK_AIR_STALE'});
  await assert.rejects(move({...show,scope:'wrong'},1),{code:'LINK_AIR_ACCESS'});
  s.show={...show,host:false};
  await assert.rejects(move(s.show,1),{code:'LINK_AIR_HOST'});
  await s.mix('ask',{track:'pool'},s.show,null);
  assert.equal(send[1][1].p_index,null);
  assert.equal(send[1][1].p_edition,null);
  s.show={...show,muted:true};
  await assert.rejects(s.mix('ask',{track:'pool'},s.show,null),{code:'LINK_AIR_MUTED'});
  s.me.id='someone-else';
  await assert.rejects(move(),{code:'LINK_AIR_ACCESS'});
  assert.equal(send.length,2);
});
test('replay interleaves public text, omits cancelled music, clips and exports only reached tracks',()=>{
  const music={kind:'play',seq:8,author:'one',at:stamp(-2000),cue:stamp(0),track:'rain',
    played:{ms:span+1689,tracks:run.tracks}};
  const data=[music,{kind:'note',author:'one',seq:9,text:'現在聽見了',at:stamp(40000)},
    {kind:'song',author:'two',seq:10,text:'PRIVATE',at:stamp(49000),track:'kite'},
    {...music,seq:11,track:'midnight',at:stamp(49689),cue:stamp(51689),played:{ms:0,tracks:[]}}];
  const entries=timeline(data);
  assert.deepEqual(entries.map(x=>x.seq),['8-0',9,'8-1',10]);
  assert.equal(entries[2].lengthMs,1689);
  assert.equal(data[0].played.tracks.length,3);
  const copy=archive({...show,phase:'ended',entries},{track:song,date:'本週'}).text;
  assert.match(copy,/雨巷散步[\s\S]+現在聽見了[\s\S]+植物睡前/);
  assert.doesNotMatch(copy,/紙飛機|午夜|PRIVATE|風箏/);
});

test('the script permission and viewer scope must survive confirmation and the song boundary',async()=>{
  const calls=[],s=new AirSession({session:()=>({id:'host'})},()=>true,()=>{});
  const accepted={...show,mix:{...show.mix,script:1}};
  Object.assign(s,{me:{id:'one'},enabled:true,show:accepted,time:()=>now+span,
    plan:()=>{},send:(name,args)=>calls.push([name,args])});
  const send=(src,index=1)=>s.broadcast('一段話','rain',src,index);
  for(const source of [null,show,{...accepted,scope:'changed'}])await assert.rejects(send(source),{code:'LINK_AIR_HOST'});
  await assert.rejects(send({...accepted,edition:10}),{code:'LINK_AIR_STALE'});
  await assert.rejects(send(accepted,0),{code:'LINK_AIR_STALE'});
  assert.deepEqual(calls,[]);
  await send(accepted);
  assert.deepEqual(calls,[['script',{p_show:'evening',p_me:'one',p_scope:'local',p_edition:11,p_index:1,p_text:'一段話',p_track:'rain'}]]);
});
