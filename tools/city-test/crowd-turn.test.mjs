import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../../vendor/three/three.min.js';
import {library} from '../../os/city/miniature.mjs';
import {crowd,visitor} from '../../os/city/commuter.mjs';
import {traits} from '../../os/city/engine.mjs';

function visitors(n){
  return Array.from({length:n},(_,i)=>({
    face:traits.map((limit,j)=>(i+j)%limit),
    x:165+(i-7)*Math.cos(.43*i),z:126-(i-4)*Math.sin(.4*i),
    gesture:i%3?undefined:0
  }));
}

function fixture(t){
  const lib=library(T),scene=new T.Group(),reference=lib.layer(new T.Group(),true);
  const draw=crowd(scene,lib);
  t.after(()=>lib.dispose());
  const meshes=()=>scene.children[0]?.children||[];
  const versions=()=>meshes().map(m=>[m.instanceColor.version,m.instanceMatrix.version]);
  function compare(peers,angle){
    draw(peers,angle);
    reference.put((peers||[]).map(p=>visitor(p,angle)));
    const actual=meshes().filter(m=>m.count);
    const target=reference.group.children.filter(m=>m.count);
    assert.equal(actual.length,target.length);
    for(const expected of target){
      const m=actual.find(v=>v.geometry===expected.geometry&&v.material===expected.material);
      assert(m&&m.count===expected.count);
      assert.deepEqual(m.instanceColor.array.subarray(0,3*m.count),
        expected.instanceColor.array.subarray(0,3*m.count));
      const a=m.instanceMatrix.array,b=expected.instanceMatrix.array;
      for(let i=0;i<16*m.count;i++){
        // One Float32 step near the most distant platforms. Local
        // orientation and scale stay within a fraction of a pixel.
        const tol=i%16===12||i%16===14?1.6e-5:1.2e-7;
        if(!(Math.abs(a[i]-b[i])<=tol))assert.fail('matrix '+i+' at '+angle+': '+a[i]+' != '+b[i]);
      }
    }
  }
  return {compare,draw,meshes,versions,reference,scene};
}

test('the same geometry, colours and transforms as full dressing at every heading',t=>{
  const {compare,meshes,scene}=fixture(t);
  compare(undefined,0);
  assert.equal(scene.children.length,0,'no empty guest layer for solo explorers');
  for(const n of [1,7,15,8,2,0,15,1,0]){
    const people=visitors(n);
    for(const angle of [0,-.47,Math.PI/2,Math.PI,1.77,-41,17,.21])compare(people,angle);
    if(!n)assert(meshes().every(m=>m.count===0));
    assert(scene.children.length<=1,'one layer after leaving and rejoining');
  }
});

test('no cumulative drift, stale gestures or uploads for unchanged projections',t=>{
  const {compare,draw,versions,meshes}=fixture(t);
  const people=visitors(15);
  compare(people,-.47);
  const before=versions(),arrays=meshes().map(m=>m.instanceMatrix.array.slice());
  draw(people,-.47);
  compare(people.map(p=>({...p,face:p.face.slice(),relay:true})),-.47);
  people[0].gesture=2;
  compare(people,-.47);
  assert.deepEqual(versions(),before,'an identical pose does not upload again');
  for(let i=1;i<=600;i++)draw(people,i/8);
  compare(people,-.47);
  assert.deepEqual(meshes().map(m=>m.instanceMatrix.array),arrays);
  people[8].x=2.435;people[9].z=19.875;
  compare(people,-.47);
  assert.deepEqual(versions(),before.map(([c,m])=>[c,m+602]),'only matrices change for the orbit and walk');
  people[0].gesture=undefined;
  compare(people,-.47);
  people[1].gesture=0;
  compare(people,-.47);
  people[3].face[9]=7;
  compare(people,-.47);
  people[2].face[8]=1;
  compare(people,-.47);
  compare(people.reverse(),-.47);
  const total=meshes().length;
  let released=0;
  for(const mesh of meshes())mesh.addEventListener('dispose',()=>released++);
  compare(null,-.47);
  draw([],0);
  assert.equal(released,total,'the last departure frees each guest buffer once');
  assert.equal(meshes().length,0);
  compare(people,-.47);
});

if(process.env.CROWD_BENCH==='1')test('compare CPU time for visitor transforms only',t=>{
  const {compare,draw,reference}=fixture(t);
  const peers=visitors(15);
  const prior=angle=>reference.put(peers.map(p=>visitor(p,angle)));
  const current=angle=>draw(peers,angle);
  compare(peers,0);
  function measure(fn,frames){
    const start=process.cpuUsage();
    for(let i=1;i<=frames;i++)fn(i*.011);
    const {user,system}=process.cpuUsage(start);
    return (user+system)/frames;
  }
  for(const fn of [prior,current])measure(fn,120);
  const old=[],now=[];
  for(let i=0;i<9;i++){
    const pair=[[prior,old],[current,now]];
    for(const [fn,samples] of i%2?pair.reverse():pair)samples.push(measure(fn,200));
  }
  compare(peers,.111);
  const median=xs=>xs.toSorted((a,b)=>a-b)[4];
  console.log({visitors:peers.length,framesPerRound:200,rounds:9,
    cpuMicrosBefore:median(old),cpuMicrosNow:median(now)});
});
