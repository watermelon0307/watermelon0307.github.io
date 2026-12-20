import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as uuid} from 'node:crypto';
import {script} from '../festival-test/story.mjs';
import {takeLink,merge,Quill,fault} from '../../os/quill/session.mjs';
import * as m from '../../os/quill/document.mjs';
import * as v from '../../os/quill/views.mjs';
import '../../yw-stage.js';

const user=uuid(),me=uuid(),key=uuid(),friend={id:uuid(),name:'小樹',remark:'山茶'};
const digest='f'.repeat(64);
const now=new Date().toISOString();
const doc={id:key,seq:'34554553141239355',title:'觀測站',body:script(),phase:'open',peer:friend.name,host:false,kind:'stage',
  tick:4,revision:2,at:now,until:now,changes:[],digest};
const ack={id:key,tick:5,revision:2,duplicate:false};
function storage(){
  const data=new Map();
  return {data,getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
async function setup(t,rpc,db=storage()){
  let valid=true,protect=0,listening=0,identity=user;
  const events=[],calls=[];
  const s=new Quill({
    session:()=>({id:identity}),ready:async()=>({state:'ok',me:{id:me}}),
    protectedMode:()=>true,protect:async()=>{protect++;},listen:fn=>{listening++;s.pulse=fn;return ()=>{listening--;};},
    rpc:async(name,args)=>{calls.push([name,args]);return rpc(name,args);}
  },()=>valid,type=>events.push(type),db);
  t.after(()=>s.close());s.resume();await s.connect();
  return {s,events,db,calls,valid:()=>valid=false,owner:()=>identity=uuid(),metrics:()=>[protect,listening]};
}
test('only fresh links matching the account or local profile can select a destination',()=>{
  const db=storage(),put=v=>db.setItem('warmth.quill.open',JSON.stringify({at:Date.now(),...v}));
  put({user,friend:friend.id,p_confirm:true,body:'unsafe'});
  assert.deepEqual(takeLink(db,user,'A'),{friend:friend.id});
  assert.equal(takeLink(db,user,'A'),undefined);
  put({owner:'A',file:key});
  assert.equal(takeLink(db,user,'B'),undefined);
  put({owner:'A',file:key});
  assert.deepEqual(takeLink(db,user,'A'),{file:key});
  for(const d of [{desk:key,user:uuid()},{desk:key,user,at:Date.now()-90100},{user,desk:'../../'}]){
    put(d);assert.equal(takeLink(db,user,'A'),undefined);
  }
});
test('projected text and script exclude local metadata and private IDs',()=>{
  const x={id:key,rev:3,title:'原稿',kind:'text',body:'一\r\n\r\n二',parent:'PRIVATE',history:[{secret:'PRIVATE'}]};
  const y=m.source(x);
  assert.deepEqual(y.body.lines,['一','','二']);
  assert.doesNotMatch(JSON.stringify(m.invitation(y,friend,y.title)),/PRIVATE|history|parent/);
  for(const body of ['','  ','一\t二','文'.repeat(801),('a\n').repeat(120),'a\n \n']){
    assert.throws(()=>m.source({...x,body}),/TEXT/);
  }
  assert.equal(m.source({...x,body:'🌿'.repeat(800)}).body.lines.length,1);
  assert.throws(()=>m.source({...x,kind:'table'}),/DOCUMENT/);
  const a=script();
  a.roles[0].part='PRIVATE';
  assert.throws(()=>m.source({...x,kind:'stage',script:a}),/DOCUMENT/);
  const out=m.source({...x,kind:'stage',script:YWStage.projection(a)});
  assert.doesNotMatch(JSON.stringify(out),/PRIVATE/);
  assert.deepEqual(Object.keys(m.invitation(out,friend,'夏天')).sort(),['p_body','p_friend','p_kind','p_title']);
});
test('catalogue is explicit, supports blank lines and narrator, escapes all user text',()=>{
  const fs=m.fields(doc);
  assert(!fs.has('part.0')&&!fs.has('__proto__'));
  const f=fs.get('role.0.1');
  assert.equal(m.proposal(doc,f,'').p_new,'');
  assert.throws(()=>m.proposal(doc,f,'r9'),/FIELD/);
  assert.throws(()=>m.proposal(doc,fs.get('line.0.1'),'a'.repeat(601)),/FIELD/);
  assert.throws(()=>m.proposal(doc,{...f,value:''},'r1'),/CONFLICT/);
  const txt=m.source({id:key,rev:1,title:'書名',kind:'text',body:'花\n月亮'});
  assert.equal(m.proposal({...txt,revision:2},m.fields(txt).get('text.1'),'').p_new,'');
  const unsafe='<img src=x onerror="alert()">';
  assert.doesNotMatch(v.invitation({...txt,title:unsafe,body:{...txt.body,lines:[unsafe]}},{...friend,remark:unsafe}).html,/<img/);
  assert.match(v.preview({...txt,title:unsafe},true).html,/&lt;img/);
});
test('same tick is valid only with an open, matching projection. Closed work drops all content',()=>{
  const {body,changes,digest,...meta}=doc;
  assert.equal(merge(doc,{...meta,same:true},key).body,body);
  for(const [old,d,who] of [[null,{...meta,same:true},key],[doc,{...meta,tick:7,same:true},key],
    [doc,doc,uuid()],[doc,{...doc,tick:1},key],[doc,{...doc,phase:'expired'},key],[doc,{...doc,changes:[{}]},key]])
    assert.throws(()=>merge(old,d,who),/NET/);
  const end=merge(doc,{...meta,title:'',phase:'expired'},key);
  assert(!end.body&&!end.changes&&!end.digest);
});
test('revalidate title, contents, source version and intended friend before sending',async t=>{
  const {s,calls}=await setup(t,()=>({v:1,people:[friend]}));
  const row={id:key,title:'車站',rev:1,kind:'stage',script:script()},old=m.source(row);
  for(const changed of [{rev:2},{title:'其他'}, {script:{...script(),roles:[{...script().roles[0],name:'新來的'}]}}]){
    const W={api:async()=>({...row,...changed})};
    await assert.rejects(s.send('offer',m.invitation(old,friend,old.title),()=>m.recheck(W,s,old,friend)),/file_changed/);
    assert(!s.pending);
  }
  await assert.rejects(m.recheck(null,s,old,{...friend,remark:'changed'}),/FRIEND/);
  assert(!calls.find(([k])=>k==='studio_offer'));
});
test('a lost receipt never causes an implicit second offer, including after reload',async t=>{
  const db=storage(),rpc=async method=>{
    if(method==='studio_lookup')return {...ack,received:true};
    throw fault('NET');
  };
  const {s,calls}=await setup(t,rpc,db);
  await assert.rejects(s.send('offer',{p_title:'PRIVATE',p_body:script()}),/NET/);
  assert(!JSON.stringify([...db.data]).includes('PRIVATE'));
  assert(s.pending);
  const b=await setup(t,rpc,db);
  assert.equal(b.calls.length,0);assert(!b.s.pending.args);
  assert.equal((await b.s.retry()).id,key);
  assert.equal(b.calls.length,1);assert.equal(db.data.size,0);
  assert.equal((await s.retry()).id,key);
  assert.equal(calls.filter(([k])=>k==='studio_offer').length,1);
});
test('a lost media acknowledgement leaves a nonce only, even before suspension',async t=>{
  let found=false;
  const {s,calls,db}=await setup(t,async name=>{
    if(name==='studio_lookup')return found?{...ack,received:true}:{received:false};
    throw fault('NET');
  });
  await assert.rejects(s.send('sample',{p_id:key,p_op:'post',p_bytes:'PRIVATE_CLIP'}),/NET/);
  const nonce=calls[0][1].p_nonce;
  assert.deepEqual(s.pending,{nonce});
  assert(!JSON.stringify([...db.data]).includes('PRIVATE'));
  await assert.rejects(s.retry(),/NO_RECEIPT/);
  assert.deepEqual(s.pending,{nonce});
  found=true;
  assert.equal((await s.lookup()).id,key);
  assert.equal(calls.filter(([k])=>k==='studio_sample').length,1);
  assert.equal(db.data.size,0);
});
test('suspend discards media and an obsolete result cannot reopen a preview',async t=>{
  let release;
  const {s,calls}=await setup(t,()=>new Promise(r=>{release=r;}));
  const wait=s.send('sample',{p_id:key,p_bytes:'PRIVATE_CLIP'});
  assert.equal(s.pending.args.p_bytes,'PRIVATE_CLIP');
  s.pause();
  assert.deepEqual(s.pending,{nonce:calls[0][1].p_nonce});
  release(ack);
  await assert.rejects(wait,/RETIRED/);
  assert.equal(s.data,null);
  assert(!s.pending.args);
});
test('a retry checks for completion and keeps the original confirmed command',async t=>{
  let attempts=0;
  const {s,calls}=await setup(t,async name=>{
    if(name==='studio_lookup')return {received:false};
    if(attempts++===0)throw fault('NET');
    return ack;
  });
  const args={p_body:script()};
  await assert.rejects(s.send('offer',args),/NET/);
  args.p_body.roles[0].part='PRIVATE';
  await assert.rejects(s.send('offer',args),/PENDING/);
  assert.equal((await s.retry()).id,key);
  assert.deepEqual(calls[0][1],calls[2][1]);
  assert.equal(calls[2][1].p_body.roles[0].part,'');
  assert.equal(calls[2][1].p_me,me);
});
test('pause clears projections, cancels reads and avoids duplicate listener registrations',async t=>{
  let finish,slow=false;
  const {s,metrics,owner}=await setup(t,async()=>slow?new Promise(r=>{finish=r;}):doc);
  await s.open({id:key});assert.deepEqual(metrics(),[1,1]);
  slow=true;
  const pull=s.refresh();s.pulse('studio');s.pulse('room');
  s.pause();finish(doc);
  await assert.rejects(pull,/RETIRED/);
  assert.equal(s.data,null);assert.equal(s.log,null);assert.deepEqual(metrics(),[1,0]);
  s.resume();s.resume();assert.deepEqual(metrics(),[1,1]);
  const p=s.refresh();owner();finish(doc);
  await assert.rejects(p,/AUTH/);
  assert(!s.alive&&!s.data&&!s.pending);assert.deepEqual(metrics(),[1,0]);
});
test('fresh server acknowledgement required before creating a personal copy',async t=>{
  let n=0;
  const {s}=await setup(t,async()=>{
    if(!n++)return doc;
    if(n===2)return {...doc,tick:8};
    throw fault('LINK_STUDIO_ACCESS');
  });
  await s.open({id:key});
  const W={api:()=>assert.fail('unexpected file write')};
  await assert.rejects(m.save(W,s,doc,uuid(),'測試'),/CHANGED/);
  await assert.rejects(m.save(W,s,doc,uuid(),'測試'),/ACCESS/);
  assert(!s.data&&!s.pending);
});

test('shared direction controls are enumerated, require a fresh opt-in, and never negotiate a silent downgrade',async t=>{
  const {s}=await setup(t,()=>({v:1,people:[friend]}));
  const stage=script(),row={kind:'stage',id:key,rev:1,title:'城市',script:stage};
  const body=YWStage.production(stage,[{...YWStage.visual('s1'),air:'leaves',sound:'surf'}]);
  const calls=[];
  const W={api:async url=>{calls.push(url);return url.endsWith('?cues=1')?{...row,script:body}:row;}};
  const plain=await m.read(W,key),directed=await m.read(W,key,true);
  const all=m.fields(directed);
  assert.equal([...all.keys()].filter(k=>/^(cue|figure)\./.test(k)).length,18);
  assert(!m.fields(plain).has('cue.0.sound'));
  assert.equal(m.proposal(directed,all.get('cue.0.sound'),'breeze').p_new,'breeze');
  assert.equal(m.proposal(directed,all.get('figure.0.0'),'bell').p_old,'none');
  assert.throws(()=>m.proposal(directed,all.get('cue.0.air'),'snow;url(data:...)'),/FIELD/);
  assert.deepEqual(m.invitation(directed,friend,row.title).p_body,body);
  await m.recheck(W,s,directed,friend);
  assert.deepEqual(calls,[m.sourceBase+'/'+key,m.sourceBase+'/'+key+'?cues=1',m.sourceBase+'/'+key+'?cues=1']);
  body.cues.s1.sound='chimes';
  await assert.rejects(m.recheck(W,s,directed,friend),/file_changed/);
  await assert.rejects(m.read({api:async()=>row},key,true),/file_changed/);
  await assert.rejects(m.read({api:async()=>({...row,script:body})},key),/file_changed/);
});
