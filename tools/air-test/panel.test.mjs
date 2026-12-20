import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AirSession,canInvite,guestWriter,mayWrite,seatFor} from '../../os/air/session.mjs';
import * as views from '../../os/air/views.mjs';

const time=Date.parse('2027-01-01T06:00:00Z'),until=new Date(time+45000).toISOString();
const show={id:'show',now:new Date(time).toISOString(),phase:'live',me:'writer',owner:'owner',
  scope:'in',name:'同好會',presenter:'主持',title:'日出',feed:[],edition:32};
const own={id:'writer',name:'<搭檔>',active:true,mine:true,ticket:'hidden-grant',until};
const other={id:'listener',name:'<搭檔>',active:true,mine:false,until};
const panel=(...seats)=>({...show,duet:{v:2,seats}});
const first=panel(own,other),second=panel(other,own);
const roster=[own,other,{id:'third',name:'新朋友'}];
const host=(d={})=>({...show,me:'owner',host:true,roster,duet:{v:1,panelMax:3,tried:[],...d}});
const one=host({v:2,seats:[{...own,mine:false}],tried:['writer']});
test('an exclusive invitation cannot be expanded by another session or old client',()=>{
  const old=host({panelMax:null});
  assert(canInvite(old));assert(!canInvite(old,true));
  assert(canInvite(host()));assert(canInvite(host(),true));
  for(const d of [{seat:own},{v:2,seats:roster},{full:true},{v:8}]){
    assert(!canInvite(host(d)));assert(!canInvite(host(d),true));
  }
  assert(!canInvite(one));assert(canInvite(one,true));
  assert(!canInvite(first,true));
  const cards=views.story(first).html;
  assert.equal(cards.match(/data-act="desk-close"/g)?.length,1);
  assert.match(cards,/data-act="desk-close" data-id="writer"/);
  assert.doesNotMatch(cards,/<搭檔>|hidden-grant|data-act="(?:roster|play|end|panel|desk)"/);
  assert.doesNotMatch(views.deskChoice(one,true).html,/data-id="writer"/);
  assert.match(views.deskChoice(one,true).html,/data-id="third"/);
  assert.equal(views.story(one).html.match(/data-act="panel"/g)?.length,1);
  assert.doesNotMatch(views.story(old).html,/data-act="panel"/);
  assert.match(views.story(panel({...own,active:false})).html,/三位搭檔/);
});
test('guest writing follows identity and ticket rather than the order of returned seats',()=>{
  assert(mayWrite(second,first,time));
  assert(mayWrite(panel(own),second,time));
  assert(!mayWrite(panel(other),second,time));
  assert(!mayWrite({...show,duet:{v:1,seat:own}},first,time));
  for(const change of [{active:false},{ticket:'replaced'},{id:'unknown'},{mine:false},{until:'bad'}]){
    assert(!mayWrite(panel(other,{...own,...change}),first,time));
  }
  assert.equal(guestWriter(first,time+45000),false);
  assert.equal(seatFor(first,'writer'),own);
  assert.match(views.composer(second).html,/value="note"/);
  assert.doesNotMatch(views.composer(panel(other)).html,/value="note"/);
});
test('simultaneous text contribution still checks live grant, edition and owner',async()=>{
  const user='current',s=new AirSession({session:()=>({id:user})},()=>true,()=>{});
  s.me={id:first.me};s.enabled=true;
  s.time=()=>time;
  const requests=[];
  s.send=async(op,data)=>{requests.push({op,data});};
  s.show={...second,edition:first.edition+8};
  await s.change('note',{text:'雨聲'},first);
  assert.equal(requests.length,1);
  assert.equal(requests[0].data.p_ticket,own.ticket);
  assert.equal(requests[0].data.p_edition,first.edition);
  await assert.rejects(s.desk('close',other.id,first),/LINK_AIR_DESK/);
  await assert.rejects(s.desk('accept',own.id,first),/LINK_AIR_DESK/);
  s.show={...second,edition:first.edition+9};
  await assert.rejects(s.change('note',{text:'舊稿'},first),/LINK_AIR_STALE/);
  await s.desk('close',own.id,first);
  assert.equal(requests[1].data.p_op,'close');
  s.show=panel(other);
  await assert.rejects(s.change('note',{text:'過期'},first),/LINK_AIR_DESK/);
  assert.equal(requests.length,2);
  s.close();
});
