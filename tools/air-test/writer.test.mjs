import assert from 'node:assert/strict';
import {test} from 'node:test';
import {guestWriter,mayWrite} from '../../os/air/session.mjs';
import {hostCopy,write} from '../../os/air/program.mjs';
import * as v from '../../os/air/views.mjs';

const at=Date.parse('2027-01-01T12:00:00Z'),until=new Date(at+45000).toISOString();
const seat={id:'writer',mine:true,active:true,ticket:'ticket',name:'<Guest>',until};
const show={id:'id',name:'Room',me:'writer',host:false,owner:'owner',scope:'room',cursor:'c0',edition:5,
  now:new Date(at).toISOString(),phase:'live',feed:[],duet:{v:1,seat}};
const withSeat=changes=>({...show,duet:{v:1,seat:{...seat,...changes}}});

test('a new or expired seat does not inherit a draft',()=>{
  assert(guestWriter(show,at));assert(mayWrite(show,show,at+44999));
  assert(!mayWrite(show,show,at+45000));
  for(const changes of [{active:false},{id:'other'},{mine:false},{ticket:''},{ticket:'new'},{until:'bad'}]){
    assert(!mayWrite(withSeat(changes),show,at));
  }
  for(const changes of [{muted:true},{owner:'other'},{scope:'other'},{host:true},{me:'other'},{phase:'ended'},{duet:null}]){
    assert(!mayWrite({...show,...changes},show,at));
  }
  const old={...show,duet:undefined};
  assert.doesNotMatch(v.story(old).html,/data-act="(?:desk|cast)/);
  assert.doesNotMatch(v.composer(old).html,/value="note"/);
  assert.match(v.story({...old,host:true}).html,/開發中/);
  const card=v.story(show).html;
  assert.match(card,/&lt;Guest&gt;/);
  assert.doesNotMatch(card,/ticket|data-act="(?:end|roster|play|desk-offer)"/);
  assert.match(v.composer(show).html,/value="note"/);
  assert.doesNotMatch(v.composer(withSeat({active:false})).html,/value="note"/);
});

test('stale live notifications cannot expose a late script after revocation',async()=>{
  const actor={cid:'star',name:'Star',created:7},route={mode:'own',provider:'test',model:'demo'};
  const content=hostCopy(actor,'Tonight','','en');
  const preview={route,excerpt:'private'};
  let reads=0,calls=0,refresh=0,answer;
  const W={api:async path=>{
    if(path.startsWith('/api/core/stage/actors/'))return {id:'star',name:'Star',createdAt:7,excerpt:'private'};
    assert.equal(path,'/api/ai/design');
    calls++;
    return {route,text:'clear sky'};
  }};
  const same={same:true,id:show.id,cursor:show.cursor};
  const s={show,time:()=>at,plan:delay=>{assert.equal(delay,0);refresh++;},call:async(name,args)=>{
    assert.equal(name,'state');assert.deepEqual(args,{p_show:show.id,p_known:show.cursor});
    return ++reads%2?{...show,cursor:'c1'}:answer;
  }};
  const run=()=>write({W,s,show,actor,preview,content,signal:new AbortController().signal,current:()=>true});
  for(answer of [{...show,duet:{v:1}},{...show,scope:'other'},withSeat({ticket:'new'}),
    {...show,edition:8},{...same,id:'other'},{...same,cursor:'other'}]){
    await assert.rejects(run(),/CHANGED/);
  }
  assert.equal(refresh,6);
  answer=same;
  assert.equal((await run()).text,'clear sky');
  assert.equal(reads,14);assert.equal(calls,7);
});
