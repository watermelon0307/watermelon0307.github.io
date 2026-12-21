import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {peers}=createRequire(import.meta.url)('../../yw-taphone.js');
const a={id:'first|second',name:'夏禾',createdAt:9},b={id:'__proto__',name:'夏禾',createdAt:12};
const rule={roundsMin:2,roundsMax:4,maxLineChars:40};
const packed={A1:'雨停了嗎？',B1:'還在下。',A2:'那先畫屋簷吧。',B2:'我來畫雨聲。'};

test('identity is unordered, delimited and includes each role generation',()=>{
  assert.equal(peers.key(a,b),peers.key(b,a));
  assert.notEqual(peers.key(a,b),peers.key({...a,createdAt:89},b));
  assert.equal(peers.key(a,a),'');
  assert.equal(peers.key(a,{...b,id:''}),'');
  assert.equal(peers.key({...a,createdAt:null},b),'');
});
test('a revoked or invalid grant never falls back to a default',()=>{
  const allow={v:1,on:true,version:'pl_added1',proof:'session'};
  assert.equal(peers.grant(null,'relation'),'direct');
  assert.equal(peers.grant(null,'friend'),'direct');
  assert.equal(peers.grant(null,'meeting','session'),'');
  assert.equal(peers.grant(allow,'meeting','session'),allow.version);
  assert.equal(peers.grant(allow,'meeting','next'),'');
  assert.equal(peers.grant(allow,'friend'),'');
  for(const bad of [undefined,{},false,[],{...allow,on:false},{...allow,v:2},{...allow,version:'direct'}]){
    assert.equal(peers.grant(bad,'meeting','session'),'');
    assert.equal(peers.grant(bad,'relation'),'');
  }
});
test('both forms of structured output require bounded, alternating dialogue',()=>{
  const lines=peers.parse(packed,a,b,rule);
  assert.deepEqual(lines.map(l=>l.speaker),[a.id,b.id,a.id,b.id]);
  assert.deepEqual(lines.map(l=>l.text),Object.values(packed));
  const legacy=Object.values(packed).map((text,i)=>({speaker:i%2?'B':'A',text}));
  assert.deepEqual(peers.parse({lines:legacy},a,b,rule),lines);
  for(const bad of [
    null,{},'台詞',[],{...packed,tool:'outside'},{...packed,A1:'  '},{...packed,B2:'A：冒名'},
    {...packed,A2:'…'},{...packed,B2:'字'.repeat(41)},{...packed,A1:1},
    legacy.slice(1),legacy.concat(legacy,legacy),legacy.map(l=>({...l,speaker:'A'})),
    legacy.map(l=>({...l,speaker:l.speaker==='A'?a.name:b.name})),
    [{speaker:a.id,text:'自行指派身份'},...legacy.slice(1)]
  ])assert.equal(peers.parse(bad,a,b,rule),null);
});
test('history is re-projected independently for each reader and each permission version',()=>{
  const key=peers.key(a,b),grant='pl_window',view={a:a.id,b:b.id,key,grant,source:'meeting',born:12};
  const lines=peers.parse(packed,a,b,rule);
  const row={a:b.id,b:a.id,created_at:20,lines:JSON.stringify(lines)};
  assert.equal(peers.transcript(row,view),null);
  assert.equal(peers.transcript(row,{...view,source:'relation',grant:'direct'}).length,4);
  assert.equal(peers.transcript(row,{...view,source:'friend',born:30,grant:'direct'}),null);
  lines[0].link={key,grant,v:1};
  const marked={...row,lines:JSON.stringify(lines)};
  const direct=peers.transcript(marked,view);
  const peer=peers.transcript(marked,{...view,a:b.id,b:a.id});
  assert.deepEqual(direct.map(x=>x.self),[true,false,true,false]);
  assert.deepEqual(peer.map(x=>x.self),[false,true,false,true]);
  assert.deepEqual(Object.keys(direct[0]).sort(),['self','text']);
  for(const bad of [undefined,{...view,grant:''},{...view,grant:'direct'},{...view,key:'different'}])
    assert.equal(peers.transcript(marked,bad),null);
  for(const bad of ['[',JSON.stringify([...lines,null]),JSON.stringify([{...lines[0],src:'template'}]),
      JSON.stringify([...lines,{speaker:'someone else',text:'x',src:'ai'}])]){
    assert.equal(peers.transcript({...row,lines:bad},view),null);
  }
});
test('a shared participant serializes work, even if the provider fails',async()=>{
  const db={},failed=peers.run(db,'a','b',async()=>{throw Error('offline');});
  const errors=[];
  const overlap=['a','b'].map(id=>peers.run(db,'c',id,()=>errors.push(id)));
  const other=peers.run(db,'d','e',async()=>42);
  await assert.rejects(failed,/offline/);
  assert.deepEqual(await Promise.all(overlap),[false,false]);
  assert.deepEqual(errors,[]);
  assert.equal(await other,42);
  assert.equal(await peers.run(db,'b','a',async()=>89),89);
});

test('a shared outing needs both a current phone link and the exact visible occurrence',()=>{
  const key=peers.key(a,b),grant='pl_abcdef',view={a:a.id,b:b.id,key,grant,source:'meeting',born:12};
  const lines=peers.parse(packed,a,b,rule);
  const row=link=>({a:a.id,b:b.id,created_at:22,lines:JSON.stringify([{...lines[0],link},...lines.slice(1)])});
  const mark={v:2,key,grant,scene:'current'}, ok=v=>v==='current';
  for(const permit of [undefined,null,()=>false,()=>1,()=>({})])assert.equal(peers.transcript(row(mark),view,permit),null);
  for(const bad of [{v:1},{v:3},{key:'x'},{grant:'direct'},{scene:'new'},{scene:null},{scene:true}])
    assert.equal(peers.transcript(row({...mark,...bad}),view,ok),null);
  const direct=peers.transcript(row(mark),view,ok);
  assert.deepEqual(Object.keys(direct[0]).sort(),['self','text']);
  assert.deepEqual(direct.map(l=>l.text),Object.values(packed));
  assert.deepEqual(peers.transcript(row(mark),{...view,a:b.id,b:a.id},ok).map(l=>l.self),[false,true,false,true]);
});
