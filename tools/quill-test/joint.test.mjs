import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {projection,remaining,compare,allowed,identical,now,multitrack,eligible} from '../../os/quill/joint-model.mjs';
import {create,formEdit,frame,normalize,addSound,editSound} from '../../os/quill/reel-model.mjs';
import {Quill} from '../../os/quill/session.mjs';
const id=randomUUID(),token=randomUUID(),doc={id,tick:3,phase:'open'};
const start=Date.parse('2026-12-20T00:00:00.000Z'),iso=ms=>new Date(start+ms).toISOString();
const src={kind:'video',bytes:2500,hash:'d'.repeat(64),ticks:25};
const plan=normalize({...create('起點'),clips:[frame(src,'站牌'),frame(null,'下雨了')]});
const raw={v:1,id,token,tick:3,now:iso(0),until:iso(8000),own:true,peer:true,version:1,plan,proposal:null,mine:null};

test('reject invalid, cross-project or overlong projections, even if the client knows a previous grant',()=>{
  const current=projection(raw,doc,null,now());
  const invalid=[
    {v:0},{id:randomUUID()},{token:'invalid'},{token:null},{own:false},{peer:false},{tick:4},{version:0},
    {version:-1},{version:null},{proposal:{}},{proposal:plan},{mine:false},{same:true},
    {now:iso(8800)},{until:iso(86400001)},{plan:{...plan,title:'x '}},{plan:{...plan,path:'raw'}},{plan:null}
  ];
  for(const bad of invalid)assert.throws(()=>projection({...raw,...bad},doc,current,now()),/NET/);
  assert.throws(()=>projection({...raw,plan:undefined,proposal:undefined,same:true,token:randomUUID()},doc,current,now()),/NET/);
  const none=projection({id,token:null,v:1,tick:3,now:iso(0)},doc,current,now());
  assert.equal(none.plan,null);assert(!allowed(none,'save'));assert(allowed(none,'grant'));
});
test('neither repeated short replies nor changes to one clock can keep the approval alive',()=>{
  const at={elapsed:400,wall:1000};
  const d=projection(raw,doc,null,at),v={v:1,id,tick:4,token,now:iso(2000),until:raw.until,same:true};
  const after=projection(v,{...doc,tick:4},d,{elapsed:3000,wall:4000});
  assert.equal(remaining(after,at),8000);
  assert.equal(remaining(after,{elapsed:99999,wall:0})<=0,true);
  assert.equal(remaining(after,{elapsed:400,wall:9010})<=0,true);
  assert.equal(after.tick,4);assert.deepEqual(after.plan,plan);
});
test('both parties must opt in and only the recipient can approve or decline',()=>{
  const a=projection({...raw,proposal:plan,mine:true},doc,null,now());
  assert(allowed(a,'withdraw'));assert(!allowed(a,'approve'));assert(!allowed(a,'submit'));
  const b={...a,mine:false};
  assert(allowed(b,'approve'));assert(allowed(b,'reject'));assert(!allowed(b,'withdraw'));
  assert(!allowed({...a,peer:false},'save'));assert(!allowed({...a,own:false},'submit'));
  assert(!allowed({...b,due:{elapsed:0,wall:0}},'approve'));
});
test('the same cut clock drives captions, shot offsets, sound and title-card review',()=>{
  const copy=formEdit(plan,0,'clip',{caption:'起風了',from:'0.3',to:'1.8',volume:'60',fade:'.4',fit:'cover'});
  assert.deepEqual(copy.clips[0],{media:src,from:3,to:18,fade:4,volume:60,fit:'cover',caption:'起風了'});
  const diff=compare(plan,copy);
  assert.deepEqual(diff.map(x=>x.n),[1,2]);
  assert.equal(diff[1].left.start,25);assert.equal(diff[1].right.start,15);
  const split=formEdit(copy,0,'split',{at:'.8'});
  assert.deepEqual(split.clips.map(c=>[c.from,c.to,c.fade]),[[3,11,0],[11,18,0],[0,30,0]]);
  assert.throws(()=>formEdit(copy,0,'split',{at:'.2'}),/CUT_SPLIT/);
  const tail=formEdit(split,0,'title',{caption:'到了',to:'.5'});
  assert(!identical(tail,plan));assert.deepEqual(compare(tail,normalize(tail)),[]);
  assert.deepEqual(compare(tail,split).map(x=>x.n),[4]);
  assert.equal(compare(plan,formEdit(plan,0,'settings',{title:'另一端',canvas:'tall',palette:'night'}))[0].type,'spec');
});
test('a lost response never retains a cut body for automatic submission',async()=>{
  const actor=randomUUID(),log=[];
  const q=new Quill({session:()=>({id:actor}),rpc:async name=>{log.push(name);throw Error('network');}},()=>true,()=>{},null);
  q.enabled=true;q.me=actor;
  await assert.rejects(q.send('cut',{p_id:id,p_tick:3,p_token:token,p_op:'submit',p_body:plan}),/network/);
  assert.deepEqual(Object.keys(q.pending),['nonce']);
  assert.deepEqual(log,['studio_cut']);
  q.pause();assert.deepEqual(Object.keys(q.pending),['nonce']);q.close();
});

test('legacy consent has no tracks, each party must opt in before a layered view is accepted',()=>{
  const mixed=addSound(plan,{...src,kind:'audio',hash:'e'.repeat(64)},4);
  const old=projection(raw,doc,null,now());
  assert(!multitrack(old));assert(!allowed(old,'tracks'));assert(!eligible(old,mixed));assert(eligible(old,plan));
  const flags={layers:true,mine_tracks:false,peer_tracks:false};
  const half={...flags,mine_tracks:true},both={...half,peer_tracks:true};
  for(const invalid of [
    {layers:true},{...flags,layers:undefined},{...flags,mine_tracks:1},{...flags,peer_tracks:'true'},
    {...flags,proposal:mixed,mine:true},{...half,plan:mixed},{plan:mixed},
    {...both,own:false,version:0,plan:null},{...both,token:null,version:0,plan:null,own:false,peer:false,until:null}
  ])assert.throws(()=>projection({...raw,...invalid},doc,null,now()),/NET/);
  const current=projection({...raw,...flags},doc,null,now());
  assert(allowed(current,'tracks'));assert(!multitrack(current));
  assert(!allowed({...current,proposal:plan},'tracks'));
  assert(!allowed({...current,peer:false},'tracks'));
  assert(!allowed(projection({...raw,...half},doc,null,now()),'tracks'));
  const full=projection({...raw,...both,proposal:mixed,mine:false},doc,null,now());
  assert(!allowed(full,'tracks'));assert(allowed(full,'approve'));
  assert(multitrack(full));assert(eligible(full,mixed));
  const same={v:1,layers:true,id,tick:4,token,now:iso(2000),until:raw.until,same:true};
  assert(multitrack(projection(same,{...doc,tick:4},full,now())));
  assert.throws(()=>projection({...same,layers:undefined},{...doc,tick:4},full,now()),/NET/);
  assert.throws(()=>projection({...same,peer_tracks:false},{...doc,tick:4},full,now()),/NET/);
  const edited=editSound(mixed,'set',0,{track:1,start:7,from:3,to:18,volume:34,fadeIn:2,fadeOut:3});
  assert.deepEqual(compare(plan,mixed),[{type:'layer',n:1,left:undefined,right:mixed.layers[0]}]);
  assert.deepEqual(compare(mixed,edited),[{type:'layer',n:1,left:mixed.layers[0],right:edited.layers[0]}]);
  assert.deepEqual(compare(edited,plan),[{type:'layer',n:1,left:edited.layers[0],right:undefined}]);
});
