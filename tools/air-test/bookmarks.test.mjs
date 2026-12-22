import {test} from 'node:test';
import assert from 'node:assert/strict';
import {point,request,resolve} from '../../os/air/bookmarks.mjs';
import {ReplayDeck} from '../../os/air/replay.mjs';
import {replay} from '../../os/air/views.mjs';
const show={phase:'ended',me:'me',id:'show',cursor:'frozen',bookmarks:1};
const deck=new ReplayDeck([
  {seq:2,kind:'open'},
  {seq:8,kind:'cast',text:'不外傳的台詞',name:'聽眾',artist:'演出者',author:'author'},
  {seq:'9-0',kind:'play',track:'paper',lengthMs:48000},
  {seq:'9-1',kind:'play',track:'paper',lengthMs:1200},
  {seq:11,kind:'end'}
]);
const note={seq:8,slot:0,ms:0};
const last={seq:9,slot:1,ms:1199};
const valid={v:1,id:show.id,me:show.me,cursor:show.cursor,version:3,used:2,items:[last,note]};
const read=request(show);
test('The request carries a reference, no script, slot text, profile data or audio',()=>{
  assert.deepEqual(read,{p_me:'me',p_show:'show',p_cursor:'frozen',p_op:'read',p_version:null,p_nonce:null,p_target:{}});
  const save=request(show,'put',{version:2},{...deck.entries[1],...note});
  assert.deepEqual(save.p_target,note);
  assert.doesNotMatch(JSON.stringify(save),/artist|台詞|聽眾|演出者|author/);
  assert.equal(save.p_version,2);
  assert.equal(typeof save.p_nonce,'string');
  assert.throws(()=>request(show,'put',null,last),/POSITION/);
  assert.throws(()=>request(show,'read',null,note),/POSITION/);
  assert.throws(()=>request({...show,bookmarks:undefined}),/POSITION/);
  assert.throws(()=>request({...show,phase:'live'}),/POSITION/);
  assert.match(replay({deck,show},.5).html,/replayMarks/);
  assert.doesNotMatch(replay({deck,show:{...show,bookmarks:undefined}},.5).html,/data-act="replayMarks"/);
});
test('Clamp a paused song to its last actual millisecond. System events have no save action',()=>{
  assert.equal(point(deck.entries[0]),null);
  assert.deepEqual(point(deck.entries[1],1500),note);
  assert.deepEqual(point(deck.entries[2],1000.1),{seq:9,slot:0,ms:1000});
  assert.deepEqual(point(deck.entries[3],9999),last);
  assert.deepEqual(point(deck.entries[3],-60),{...last,ms:0});
  for(const seq of ['9-88','9--1','0-0','9-1-2','1.3',0,null]){
    assert.equal(point({...deck.entries[3],seq}),null);
  }
  assert.equal(point({...deck.entries[3],track:'missing'}),null);
});
test('Reconcile current timeline by post and track index. Missing, stale or unrelated rows fail closed',()=>{
  const validRead=resolve(valid,show,deck,read);
  assert.deepEqual(validRead.items.map(i=>i.index),[3,1]);
  assert.deepEqual(resolve({...valid,items:[]},show,deck,read),{version:3,used:2,items:[]});
  for(const patch of [
    {v:2},{me:'else'},{cursor:'stale'},{id:'other'},{used:1},{used:13},{version:null},
    {items:[null]},{items:[note,note]},{items:[{...note,ms:1}]},{items:[{...last,slot:2}]},
    {items:[{...last,ms:1200}]},{items:[{...note,seq:22}]},{items:[{...note,seq:2}]}
  ])assert.throws(()=>resolve({...valid,...patch},show,deck,read),/POSITION/);
  assert.throws(()=>resolve(valid,show,deck,request(show,'clear',{version:4})),/POSITION/);
});
