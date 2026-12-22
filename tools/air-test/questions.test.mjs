import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AirSession} from '../../os/air/session.mjs';
import {heading,inspect} from '../../os/air/views.mjs';
import * as box from '../../os/air/questions.mjs';

const s={inbox:1,id:'episode',cursor:'one',owner:'host',me:'host',host:true,edition:3,rev:28,
  name:'社團',title:'<em>',phase:'live',scope:'safe',feed:[]};
const entry=(seq,note=false)=>({seq,kind:note?'note':'question',author:note?'host':'other',
  mine:note,name:'<b>',at:'2026-12-20T17:00:00Z',text:'<img> & ?'});
const plain={question:entry(4),answer:null};
const done={question:entry(10),answer:entry(16,true)};
const page={v:1,id:s.id,me:s.me,cursor:s.cursor,filter:'all',focus:null,items:[done,plain],more:false};
const failures=(data,policy={})=>assert.throws(()=>box.read(s,policy,{...page,...data}),/NET/);
test('Keep one page of authorized text. Reject another show, member, cursor and malformed or reordered pairs',()=>{
  const answer={...done.answer,token:'not in the projection'};
  const data=box.read(s,{}, {...page,items:[{...done,answer,draft:'not in the projection'},plain]});
  assert.deepEqual(data.items,[done,plain]);
  for(const data of [{id:'other'},{cursor:'old'},{me:'other'},{focus:10},{filter:'open'},{v:2},{more:true},{items:null}])failures(data);
  for(const items of [[plain,done],[done,done],[null],[{question:entry(3)}],[{...plain,answer:entry(3,true)}],
    [{...done,answer:entry(29,true)}],[done,{...plain,answer:done.answer}],[{...done,answer:{...answer,author:'other',mine:false}}],
    [{question:entry(16),answer:null},done]])failures({items});
  for(const patch of [{seq:0},{seq:11.5},{name:''},{at:12},{at:'yesterday'},{author:'host'},
    {text:' '},{text:'a'.repeat(641)},{kind:'chat'},{mine:true}])
    failures({items:[{...plain,question:{...plain.question,...patch}}]});
  failures({filter:'answered'},{filter:'answered'});failures({filter:'mine'},{filter:'mine'});
  failures({filter:'open'},{filter:'open'});failures({focus:4,items:[done]},{focus:4});
  failures({items:[plain]},{stack:[4]});
  const html=box.list(s,data).html;
  assert(!/<(?:em|img)>/.test(html));assert.match(html,/#10</);
  assert.match(html,/&lt;b&gt;/);assert.match(html,/&lt;em&gt;/);
  assert.match(html,/data-reply="16"/);
  assert.equal(html.match(/data-act="qAnswer"/g)?.length,1);
});
test('Walk by sequence and start each filter at its newest page. A focus never doubles as a page cursor',()=>{
  const items=Array.from({length:12},(_,i)=>({question:entry(25-i),answer:null}));
  const request=box.request(s,{focus:10});
  assert.deepEqual(request,{p_show:s.id,p_me:s.me,p_cursor:s.cursor,p_focus:10,p_filter:'all',p_before:null});
  const first=box.read(s,{}, {...page,items,more:true});
  const next=box.move(first,'next');
  assert.deepEqual(next,{filter:'all',stack:[14]});
  assert.equal(box.request(s,next).p_before,14);
  const second=box.read(s,next,page);
  assert.deepEqual(box.move(second,'prev'),{filter:'all',stack:[]});
  assert.deepEqual(box.move(second,'mine'),{filter:'mine'});
  assert.throws(()=>box.move(first,'prev'),/LINK_AIR_INPUT/);
  assert.throws(()=>box.move(second,'next'),/LINK_AIR_INPUT/);
  for(const p of [{focus:10,stack:[11]},{focus:0},{focus:11,filter:'mine'},{filter:'__proto__'},{stack:[9,9]},{stack:[8,9]}])
    assert.throws(()=>box.request(s,p),/LINK_AIR_INPUT/);
});
test('Only an active host can answer after review. Do not expose controls on incompatible servers or archived shows',()=>{
  for(const patch of [{inbox:0},{phase:'planned'},{scope:''}]){
    assert.throws(()=>box.request({...s,...patch}),/LINK_AIR_STALE/);
  }
  assert(!heading({...s,inbox:0}).html.includes('data-act="questions"'));
  assert(!inspect({...s,inbox:0},plain.question).html.includes('data-act="questions"'));
  for(const patch of [{phase:'ended'},{host:false},{muted:true},{me:'other'}]){
    const show={...s,...patch};
    assert.throws(()=>box.prepare(show,plain,'答'),/LINK_AIR_STALE/);
    assert(!box.list(show,box.read(s,{},page)).html.includes('data-act="qAnswer"'));
  }
  assert.throws(()=>box.prepare(s,done,'答'),/LINK_AIR_STALE/);
  for(const text of [null,' \r\n','a\u202e','😄'.repeat(641)])assert.throws(()=>box.prepare(s,plain,text),/LINK_AIR_INPUT/);
  const args=box.prepare(s,plain,'\t答覆\n一　');
  assert.deepEqual(args,{p_show:s.id,p_me:s.me,p_question:4,p_edition:3,p_text:'答覆 一'});
  for(const markup of [box.review(s,plain,'</p><script>'),box.form(plain,'</textarea><script>')])
    assert(!markup.html.includes('<script>'));
});
test('Invalidate a listing on change. Keep only drafts on still visible identical questions with the same host edition',()=>{
  const d={show:s,pair:plain},show={...s,cursor:'two',feed:[plain.question]};
  assert(!box.stillValid(show,{show:s}));
  assert(box.stillValid(show,d));
  for(const patch of [{me:'other'},{phase:'ended'},{id:'x'},{edition:4},{scope:'x'},{host:false},{muted:true},
    {feed:[]},{feed:[{...plain.question,author:'someone'}]},{feed:[{...plain.question,text:'changed'}]}])
    assert(!box.stillValid({...show,...patch},d));
});
test('A response after a profile switch is discarded even when its original RPC succeeded',async()=>{
  let id='member',finish;
  const result=new Promise(resolve=>{finish=resolve;});
  const session=new AirSession({session:()=>({id}),rpc:()=>result},()=>true,()=>{});
  session.resume();
  const read=session.call('questions',box.request(s));
  id='next';finish(page);
  await assert.rejects(read,/AUTH/);
  assert.equal(session.alive,false);assert.equal(session.show,null);assert.equal(session.pending,null);
});

test('Preserve the current page only across a complete, same-scope run of ordinary messages',()=>{
  const d={show:s,page:box.read(s,{},page)};
  const one={seq:29,kind:'chat'},two={seq:30,kind:'song'};
  const next={...s,cursor:'new',rev:30,feed:[one,two]};
  assert(box.stillValid(next,d));
  assert(!box.stillValid(next,{show:s}));
  for(const feed of [[two],[one],[one,{...two,kind:'question'}],[one,{...two,kind:'note'}],[one,one],[two,one]])
    assert(!box.stillValid({...next,feed},d));
  for(const patch of [{rev:31},{edition:4},{muted:true},{scope:'new'}])
    assert(!box.stillValid({...next,...patch},d));
  const typing={show:s,pair:plain};
  assert(box.stillValid({...next,feed:[one,{...two,kind:'question'}]},typing));
  assert(!box.stillValid({...next,feed:[two]},typing));
});

test('A replay jump is available only for one of the authorized pairs on the displayed archived page',()=>{
  const show={...s,phase:'ended'},data=box.read(show,{},page);
  const d={show,page:data,query:{filter:'all'}};
  assert.deepEqual(box.replayPoint(show,d,16),{id:16,kind:'note',row:10,policy:d.query});
  assert.deepEqual(box.replayPoint(show,d,4),{id:4,kind:'question',row:4,policy:d.query});
  assert.throws(()=>box.replayPoint(s,d,16),/POSITION/);
  assert.throws(()=>box.replayPoint(show,d,5),/POSITION/);
  assert.throws(()=>box.replayPoint({...show,cursor:'changed'},d,16),/POSITION/);
  assert.equal(box.list(show,data).html.match(/data-act="qJump"/g)?.length,3);
  assert(!box.list(s,data).html.includes('data-act="qJump"'));
});
