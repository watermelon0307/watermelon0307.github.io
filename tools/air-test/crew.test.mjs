import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crewPairs,crewCurrent,regulars,crewIntent,mayWrite} from '../../os/air/session.mjs';
import {deskChoice,crewDecision,crewList} from '../../os/air/views.mjs';
const time=Date.parse('2027-05-01T10:00:00Z');
const active={id:'peer-a',name:'同名',active:true,mine:true,ticket:'ticket',until:new Date(time+60000).toISOString()};
const base={id:'s',room:'room',owner:'host',me:'peer-a',name:'書屋',presenter:'主持',title:'午後',
  phase:'live',scope:'scope',host:false,duet:{v:1,seat:active},crew:{v:1,eligible:true,pairs:[]}};
const entry={id:'peer-a',name:'同名',key:'code',agreed:false,source:'s',owner:'host'};
const atShow=show=>({show,target:show.id,me:{id:show.me},time:()=>time});
const host={...base,host:true,me:'host',duet:{v:1,seat:{...active,mine:false}},crew:{v:1,pairs:[entry]}};
test('Consent is tied to current confirmed seat, profile, group, identity and display name',()=>{
  const s=atShow(base);
  const plan=crewIntent(s,'ask','ticket');
  assert.deepEqual(plan.request,{p_op:'ask',p_show:'s',p_me:base.me,p_peer:base.me,p_key:'ticket'});
  assert(crewCurrent(s,plan));
  assert(!crewCurrent({...s,time:()=>time+60000},plan));
  for(const patch of [{phase:'ended'},{me:'peer-b'},{name:'新群名'},{presenter:'陌生人'},
    {owner:'other'},{muted:true},{crew:null},{crew:{v:1,eligible:false}},{duet:{v:1}},
    {duet:{v:1,seat:{...active,active:false}}},{duet:{v:1,seat:{...active,ticket:'other'}}}]){
    assert(!crewCurrent(atShow({...base,...patch}),plan));
  }
  assert.equal(crewIntent(s,'keep','code'),undefined);
  const h=atShow(host),approval=crewIntent(h,'keep','code');
  assert(crewCurrent(h,approval));
  assert(!crewCurrent(atShow({...host,crew:{v:1,pairs:[{...entry,key:'new'}]}}),approval));
  assert(!crewCurrent(atShow({...host,crew:{v:1,pairs:[{...entry,agreed:true}]}}),approval));
  assert(!crewCurrent(atShow({...host,duet:{v:1}}),approval));
  assert.match(crewDecision(approval).html,/同名/);
});
test('An approved pair is a shortlist only. Checked people come first, even with the same display name',()=>{
  const agreed={...entry,agreed:true};
  const guest={...base,crew:{v:1,pairs:[agreed]},duet:{v:1}};
  assert(!mayWrite(guest,guest,time));
  assert.deepEqual(crewPairs({...guest,me:'other'}),[]);
  assert.deepEqual(crewPairs({...guest,owner:'new'}),[]);
  const list={...host,crew:{v:1,pairs:[agreed]},duet:{v:1,tried:[]},
    roster:[{id:'peer-b',name:'同名'},{id:'peer-a',name:'同名'}]};
  const html=deskChoice(list).html;
  assert(html.indexOf('peer-a')<html.indexOf('peer-b'));
  assert.match(html,/固定班底/);
  assert.doesNotMatch(deskChoice({...list,duet:{v:1,tried:['peer-a']}}).html,/peer-a|固定班底/);
  assert(!crewIntent(atShow(list),'keep','code'));
  assert(crewIntent(atShow(guest),'drop','code'));
});
test('The lobby can revoke between shows, but never acknowledge a pending or foreign request',()=>{
  const retained={...entry,agreed:true,name:'<img>&'};
  const lobby={rooms:[{id:'room',name:'書屋',host:true,crew:[entry,retained]},
    {id:'other-room',name:'島',host:true,crew:[{...retained,key:'else'}]}]};
  const session={lobby,me:{id:'host'},room:'room'};
  assert.equal(regulars(session).length,1);
  assert.equal(regulars({...session,room:null}).length,2);
  assert.deepEqual(regulars({...session,me:{id:'other'}}),[]);
  assert.equal(crewIntent(session,'keep','code'),undefined);
  const remove=crewIntent(session,'drop','code');
  assert(crewCurrent(session,remove));
  assert(!crewCurrent({...session,room:'other-room'},remove));
  assert(!crewCurrent({...session,lobby:{rooms:[]}},remove));
  assert.doesNotMatch(crewList(session).html,/<img>/);
  assert.match(crewList(session).html,/&lt;img&gt;&amp;/);
});
