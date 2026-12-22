import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AirSession} from '../../os/air/session.mjs';
import {archive} from '../../os/air/program.mjs';
import {summary,view,start,winners,matches,picked} from '../../os/air/poll.mjs';

const open={v:1,round:10,stage:'open',tracks:['rain','pool']};
const show={id:'show',me:'g',owner:'h',host:false,phase:'live',scope:'scope',edition:9,mix:{v:1},
  poll:{...open,choice:'rain',change:3}};
const host={...show,host:true,me:'h',poll:open},deck={queue:[]};
const results={...open,stage:'closed',counts:[1,1]};
test('only live shows with compatible mixers and projections can surface listener polls',()=>{
  for(const page of [{...host,poll:null},{...host,poll:{v:2}},{...host,phase:'ended'},{...host,mix:null}]){
    assert.equal(summary(page).html,'');
    assert.equal(start(page),undefined);
    assert.equal(view(page,deck),undefined);
  }
  assert.equal(start(show),undefined);
  assert.equal(start(host),undefined);
  const page={...host,poll:{v:1,round:0,stage:'idle'}};
  assert.equal((start(page).html.match(/type="checkbox"/g)||[]).length,9);
  assert.equal(summary({...show,poll:page.poll}).html,'');
  assert.deepEqual(picked({'song.pool':'on','song.rain':'on',choice:'ambient','song.opaque':'on'}),['rain','pool']);
  assert(!matches(show,{...show,scope:'different'}));
  assert(!matches(host,{...host,edition:10}));
  assert(!matches(show,{...show,poll:{...show.poll,change:2}}));
  assert(!matches({...host,poll:results},{...host,poll:{...results,queued:'rain'}}));
});
test('moderation and selection limits preserve withdrawal but do not grant a guest host rights',()=>{
  const regular=view(show,deck).html;
  assert.match(regular,/pollBallot/);
  assert.match(regular,/仍可能猜出/);
  assert.doesNotMatch(regular,/pollClose|pollCancel|pollAppend/);
  for(const s of [{...show,muted:true},{...show,poll:{...show.poll,change:20}}]){
    assert.doesNotMatch(view(s,deck).html,/type="radio"/);
    assert.match(view(s,deck).html,/pollWithdraw/);
  }
  assert.match(view(host,deck).html,/pollClose/);
  assert.doesNotMatch(view(host,deck).html,/type="radio"|pollWithdraw/);
  assert.deepEqual(winners(open),[]);
  assert.deepEqual(winners({...results,counts:[0,0]}),[]);
  assert.deepEqual(winners(results),['rain','pool']);
  assert.deepEqual(winners({...results,counts:[8,1]}),['rain']);
  assert.equal(view({...host,poll:results},deck).html.match(/pollAppend/g).length,2);
  assert.doesNotMatch(view({...show,poll:results},deck).html,/pollAppend/);
  assert.doesNotMatch(view({...host,poll:{...results,queued:'rain'}},deck).html,/pollAppend/);
  assert.doesNotMatch(view({...host,poll:results},{queue:Array(8)}).html,/pollAppend/);
  const copy=archive({...show,title:'public show',phase:'ended',entries:[]},{date:'date',track:k=>k});
  assert(!/poll|rain|choice|票數/.test(JSON.stringify(copy)));
});
test('polling fallback, realtime, client identity, revision and per-viewer ballot changes stay independent',async()=>{
  let wake;
  const calls=[];
  const s=new AirSession({session:()=>({id:'same'}),listen:listener=>{wake=listener;}},()=>true,()=>{});
  Object.assign(s,{enabled:true,me:{id:show.me},show,plan:()=>{},send:(action,data)=>calls.push([action,data])});
  s.watch();
  for(const topic of ['sync','fallback']){
    wake(topic);
    await s.submitPoll('vote',{choice:'pool',other:'discard'},show);
    assert.deepEqual(calls.at(-1),['poll',{p_show:show.id,p_me:show.me,p_op:'vote',p_round:10,p_edition:null,
      p_body:{choice:'pool',change:3}}]);
  }
  const denied=(source,code)=>assert.rejects(s.submitPoll('vote',{choice:'pool'},source),{code});
  await denied({...show,scope:'other'},'LINK_AIR_ACCESS');
  await denied({...show,poll:{...show.poll,change:0}},'LINK_AIR_STALE');
  await denied({...show,poll:{...show.poll,round:9}},'LINK_AIR_STALE');
  await assert.rejects(s.submitPoll('close',{},show),{code:'LINK_AIR_HOST'});
  s.show={...show,muted:true};
  await denied(show,'LINK_AIR_MUTED');
  await s.submitPoll('vote',{choice:''},s.show);
  s.me.id='another';
  await denied(show,'LINK_AIR_ACCESS');
  s.me.id=host.me;
  s.show=host;
  await denied(host,'LINK_AIR_HOST');
  await assert.rejects(s.submitPoll('cancel',{},{...host,edition:1}),{code:'LINK_AIR_STALE'});
  await s.submitPoll('close',{},host);
  assert.deepEqual(calls.at(-1),['poll',{p_show:host.id,p_me:host.me,p_op:'close',p_round:10,p_edition:9,p_body:{}}]);
  assert.equal(calls.length,4);
});
