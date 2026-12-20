import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {create,normalize,frame,layerFormat} from '../../os/quill/reel-model.mjs';
import {allowed,projection,now} from '../../os/quill/joint-model.mjs';
import {selection,current,revise,stamp} from '../../os/quill/joint-live.mjs';

const desk={id:randomUUID(),phase:'open',tick:12};
const sound={kind:'audio',hash:'5'.repeat(64),bytes:2000,ticks:500};
const layer={media:sound,track:0,start:0,from:1,to:11,volume:80,fadeIn:0,fadeOut:2};
const plan=normalize({...create('晚風'),format:layerFormat,clips:[frame(null,'第一'),frame(sound,'第二')],
  music:{media:sound,start:8,offset:0,volume:22},layers:[layer,{...layer,start:20}]});
const base={id:desk.id,v:1,tick:desk.tick,token:randomUUID(),own:true,peer:true,version:1,
  until:new Date(Date.now()+60000).toISOString(),now:new Date().toISOString(),mine:null,plan,proposal:null,
  coediting:true,layers:true,mine_tracks:true,peer_tracks:true};
const session={mine:true,by_me:null,id:randomUUID(),work:plan,stamps:{},start:10};
const project=(live,old=null,extra={})=>projection({...base,token:randomUUID(),live,...extra},desk,old,now());
const active=project(session);
const clipValues={caption:'我的字幕',to:'3',fade:'0'};
const other={...session,by_me:false,last:'clip/0',stamps:{'clip/0':11},
  work:{...plan,clips:[{...plan.clips[0],caption:'更新',to:65},plan.clips[1]]}};

test('legacy grants do not imply consent and a live draft cannot silently update the approved copy',()=>{
  const legacy={...base};delete legacy.coediting;
  const d=projection(legacy,desk,null,now());
  assert(!allowed(d,'pair'));assert(!allowed(d,'patch'));
  assert(allowed(project(null),'pair'));assert(allowed(project({mine:false,by_me:null}),'pair'));
  assert(!allowed(project({mine:true,by_me:null}),'pair'));
  assert(allowed(active,'patch'));assert(allowed(active,'dissolve'));assert(allowed(active,'revoke'));
  for(const op of ['tracks','pair','submit','approve','finish'])assert(!allowed(active,op));
  assert(allowed(project(other,active),'finish'));
  assert.throws(()=>projection({...legacy,live:session},desk,null,now()),/NET/);
  assert.throws(()=>project(session,null,{coediting:false}),/NET/);
  assert.throws(()=>project(session,null,{proposal:plan,mine:true}),/NET/);
  assert.throws(()=>project(session,null,{mine_tracks:false}),/NET/);
  const compact=projection({id:desk.id,tick:12,v:1,now:base.now,until:base.until,layers:true,coediting:true,
    token:active.token,same:true},desk,active,now());
  assert.deepEqual(compact.live,active.live);
});

test('reject malformed or retrograde edits and any media replacement',()=>{
  const now0=project(other,active);
  for(const l of [{...other,id:'bad'},{...other,mine:0},{...other,start:15},{...other,last:'layer/1'},
    {...other,last:'clip/01'},{...other,by_me:1},{...other,stamps:{'clip/0':-1}},
    {...other,stamps:{'clip/0':11,'clip/20':12}},{...other,stamps:{'clip/0':11,music:11}},
    {...other,stamps:{'clip/0':13}},{...other,work:{...other.work,title:'未標記'}},
    {...other,work:{...other.work,clips:other.work.clips.toReversed()}},
    {...other,work:{...other.work,clips:[{...other.work.clips[0],to:80},plan.clips[1]]}},
    {...other,last:'clip/0',stamps:{'clip/0':12},work:{...other.work,music:{...plan.music,media:{...sound,hash:'4'.repeat(64)}}}},
    session,{mine:true,work:plan,by_me:null}]){
    assert.throws(()=>project(l,now0),/NET/);
  }
  assert.throws(()=>project(other,now0,{version:2}),/NET/);
});

test('reconciling a changed block preserves newer values the author did not edit',()=>{
  const s=selection(active.live);
  const newer=project(other,active);
  assert(current(active.live,s));assert(!current(newer.live,s));
  const next=revise(newer.live,s,clipValues);
  assert(next.stale);assert(!next.identical);
  assert.equal(next.payload.slot,'clip/0');assert.equal(next.payload.stamp,11);
  assert.equal(next.payload.value.to,65);
  assert.equal(next.payload.value.caption,'我的字幕');
  assert(!Object.hasOwn(next.payload.value,'media'));
  assert.equal(plan.clips[0].caption,'第一');
  assert.equal(newer.live.work.clips[0].caption,'更新');
  assert(revise(newer.live,s,{...clipValues,caption:'第一'}).identical);
  assert.throws(()=>revise({...newer.live,id:randomUUID()},s,clipValues),/CHANGED/);
  assert.throws(()=>selection(active.live,'layer/3'),/CHANGED/);
});

test('disjoint block edits preserve timeline, cannot replace sources or overlap other work',()=>{
  const s=selection(active.live,'layer/1'),q=project(other,active);
  const input={start:'1.5',track:'0',volume:'22',from:'1',to:'2',fadeIn:'0',fadeOut:'0.5',media:{}};
  const r=revise(q.live,s,input);
  assert(current(q.live,s)&&!r.stale);
  assert.equal(stamp(q.live,s.slot),10);
  assert.equal(r.doc.clips[0].to,65);
  assert.equal(r.payload.value.start,15);
  assert.doesNotMatch(JSON.stringify(r.payload),/hash|media|bytes|字幕/);
  assert.throws(()=>revise(q.live,s,{...input,start:'.4'}),/CUT_OVERLAP/);
  const music=revise(q.live,selection(q.live,'music'),{start:'1.2',offset:'1.3',volume:'5'});
  assert.deepEqual(music.payload.value,{volume:5,start:12,offset:13});
  const title=revise(q.live,selection(q.live,'settings'),{title:'一起',canvas:'square',palette:'rose'});
  assert.equal(title.payload.value.title,'一起');assert.equal(Object.keys(title.payload.value).length,3);
});
