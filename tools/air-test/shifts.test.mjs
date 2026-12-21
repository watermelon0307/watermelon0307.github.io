import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shiftIntent,shiftPairs,shiftCurrent,mayWrite,booked} from '../../os/air/session.mjs';
import {deskChoice,shiftDecision,shifts,story,lobby} from '../../os/air/views.mjs';
const time=Date.parse('2027-03-02T17:00:00Z');
const due=new Date(time+60000).toISOString();
const pair={id:'peer-a',name:'<同名>',key:'first',stage:'free'};
const show={id:'sh',name:'群組',room:'group',owner:'owner1',presenter:'梨樹',scope:'original',
  me:'owner1',host:true,phase:'planned',title:'午後電台',due,now:new Date(time).toISOString(),shifts:{v:1,pairs:[pair]}};
const session=(a=show,now=time)=>({show:a,target:a.id,me:{id:a.me},time:()=>now});
const withPairs=(...pairs)=>({...show,shifts:{v:1,pairs}});
const asked={...pair,stage:'asked',key:'ticket'};
const ready={...pair,stage:'ready',key:'accepted'};
const closed={...pair,stage:'closed',key:null};
const guest=(...pairs)=>({...withPairs(...pairs),host:false,me:pair.id});
test('Only the host can ask. Recheck group, time, identity, edition of consent and programme before submitting',()=>{
  const s=session(),plan=shiftIntent(s,'ask',pair.key);
  assert.deepEqual(plan.request,{p_show:'sh',p_me:'owner1',p_peer:'peer-a',p_op:'ask',p_due:due,p_key:'first'});
  assert(shiftCurrent(s,plan));
  assert.match(shiftDecision(plan).html,/&lt;同名&gt;[\s\S]*peer-a/);
  for(const op of ['yes','no','withdraw','cancel','other'])assert(!shiftIntent(s,op,pair.key));
  for(const change of [{owner:'new'},{name:'new'},{room:'new'},{title:'new'},{due:'2027-03-02T17:02:00Z'},
    {phase:'live'},{scope:'new'},{muted:true},{me:'other'},{shifts:null},{shifts:{v:2,pairs:[pair]}},
    withPairs({...pair,name:'新名'}),withPairs({...pair,key:'fresh'}),withPairs(asked),withPairs(ready),withPairs(closed)]){
    assert(!shiftCurrent(session({...show,...change}),plan));
  }
  assert(!shiftCurrent({...s,target:'other'},plan));
  assert(!shiftCurrent({...s,me:{id:'new'}},plan));
  assert(!shiftCurrent(session(show,time+60000),plan));
  assert(!shiftCurrent(session(guest(pair)),plan));
  assert.doesNotMatch(story(show,time+60000).html,/data-act="shifts"/);
  assert.match(story(show,time).html,/data-act="shifts"/);
});
test('Only the named partner can answer or withdraw. No access to other replies',()=>{
  const g=guest(asked,{...ready,id:'peer-b',name:'another'});
  const s=session(g);
  assert.deepEqual(shiftPairs(g),[asked]);
  assert.deepEqual(shiftPairs(guest(pair,closed)),[]);
  assert(!shiftIntent(s,'yes',ready.key));
  const html=shifts(g,shiftPairs(g)).html;
  assert.match(html,/shift-yes[\s\S]*shift-no/);
  assert.doesNotMatch(html,/another|shift-ask|shift-cancel|\/ 3/);
  const list=lobby({...s,lobby:{rooms:[],shows:[{...g,me:undefined}]}}).html;
  assert.match(list,/排班待回覆/);
  for(const op of ['ask','withdraw','cancel','other'])assert(!shiftIntent(s,op,asked.key));
  for(const op of ['yes','no']){
    const response=shiftIntent(s,op,asked.key);
    assert(shiftCurrent(s,response));
    assert(!shiftCurrent(session(g,time+60000),response));
    assert(!shiftCurrent(session(guest(ready)),response));
    assert(!shiftCurrent(session(withPairs(asked)),response));
  }
  for(const now of [time,time+61000]){
    assert(shiftIntent(session(guest(ready),now),'withdraw',ready.key));
    assert(shiftIntent(session(withPairs(ready),now),'cancel',ready.key));
    assert(!shiftIntent(session(guest(ready),now),'no',ready.key));
  }
  assert(!shiftIntent(session(withPairs(asked),time+61000),'cancel',asked.key));
});
test('Full and closed requests cannot be reissued. An agreed time can sort offers but cannot grant a seat',()=>{
  const picked=[asked,{...ready,id:'peer-b'},{...asked,id:'peer-c',key:'third'}];
  const full=withPairs(...picked,{...pair,id:'peer-d'},{...closed,id:'peer-e'});
  assert.equal(booked(shiftPairs(full)),3);
  assert(!shiftIntent(session(full),'ask','first'));
  assert.doesNotMatch(shifts(full,shiftPairs(full)).html,/shift-ask/);
  const consent=id=>({id,name:'同名',owner:show.owner,key:id,source:'old',agreed:true});
  const roster=['peer-d','peer-c','peer-b','peer-a'].map(id=>({id,name:'同名'}));
  const live={...withPairs({...ready,key:null}),phase:'live',duet:{v:1},roster,
    crew:{v:1,pairs:['peer-a','peer-b'].map(consent)}};
  const html=deskChoice(live,true).html;
  assert(html.indexOf('peer-a')<html.indexOf('peer-b')&&html.indexOf('peer-b')<html.indexOf('peer-d'));
  assert.match(html,/已答應排班/);
  assert.doesNotMatch(deskChoice({...live,duet:{v:1,tried:['peer-a']}}).html,/已答應排班|peer-a/);
  const unseated={...live,host:false,me:'peer-a'};
  assert(!mayWrite(unseated,unseated,time));
  assert(!shiftIntent(session(unseated),'withdraw',ready.key));
});
