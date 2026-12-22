import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../../os/city/grid.mjs';
import {jobs,correct,challenge} from '../../os/city/jobs.mjs';
import * as city from '../../os/city/engine.mjs';

test('one continuous city with all 48 landmarks and no unreachable streets',()=>{
  const visited=new Set();
  assert.equal(g.lots.length,216);
  assert.equal(g.lots.filter(x=>x.pin).length,48);
  for(const block of g.lots){
    for(const {x,z,w,d} of block.buildings){
      for(let i=x-(w-1)/2;i<=x+(w-1)/2;i++)for(let j=z-(d-1)/2;j<=z+(d-1)/2;j++)
        assert.equal(g.walkable(i,j),false);
    }
    for(const t of block.trees)assert.equal(g.walkable(t.x,t.z),false);
    if(block.pin?.kind===4){
      for(const u of [5,6])for(const v of [5,6])assert(!g.walkable(block.x+u,block.z+v));
      for(const u of [3,8])for(let v=4;v<=7;v++)assert(!g.walkable(block.x+u,block.z+v));
    }
  }
  let count=0;
  for(let i=0;i<g.cells;i++){
    const {x,z}=g.point(i);
    assert.equal(g.key(x,z),i);
    assert.equal(g.free(i),g.walkable(x,z));
    if(g.water(x,z))assert(!g.free(i));
    if(g.free(i))count++;
  }
  assert.equal(count,17812-g.piers.length);
  for(const p of g.piers)assert(!g.walkable(p.x,p.z));
  for(const a of g.pins){
    assert(!visited.has(a.at));visited.add(a.at);
    assert.equal(g.near(a.at),a);
    assert.equal(g.zone(a.x,a.z),a.area);
    const tree=g.routes(a.at);
    assert.equal(tree.count,count);
    for(const b of g.pins){
      const steps=tree.path(b.at);
      assert.equal(tree.distance[b.at],steps.length);
      if(a===b)assert.equal(steps,'');
      else assert.equal(g.trace(a.at,steps).at(-1),b.at);
    }
    assert(Math.max(...tree.distance)<512);
  }
});
test('no row wrap, walking through water or scenery, fabricated destinations or off-platform rides',()=>{
  for(const [at,d] of [[0,'W'],[0,'N'],[197,'E'],[g.key(25,63),'S'],[g.key(0,125),'S']])
    assert.equal(g.trace(at,d),null);
  for(const s of ['',0,'e','n','xx',{},['W'],'NS'.repeat(257)])assert.equal(g.trace(0,s),null);
  assert.equal(g.routes(0).path(g.key(20,65)),null);
  const state=city.initial();
  for(const [op,body] of [['walk',{moves:'W'.repeat(200)}],['walk',{to:10}],['ride',{area:0}],
    ['district',{area:0,confirm:true}],['set',{seen:g.pins.map(x=>x.id)}],['style',{face:[]}],
    ['rest',{hour:25}],['accept',{id:18}],['pickup',{id:4}],['deliver',{id:4,answer:1}]])
    assert.throws(()=>city.advance(state,op,body));
  assert.deepEqual(state,city.initial());
  city.advance(state,'walk',{moves:'WWWW'});
  assert.throws(()=>city.advance(state,'ride',{area:1}),/platform/);
  const bad=structuredClone(state);
  bad.seen=[0,0];assert(!city.good(bad));
  bad.seen=[0];bad.task={id:1,picked:true};assert(!city.good(bad));
});
test('tram takes shortest connected route. Local rest advances to the next chosen hour',()=>{
  for(const a of g.loop)for(const b of g.loop){
    if(a===b)continue;
    const path=g.service(a,b);
    assert.equal(path[0],a);assert.equal(path.at(-1),b);
    assert(path.length<=4);
    for(let i=1;i<path.length;i++)
      assert([1,5].includes(Math.abs(g.loop.indexOf(path[i])-g.loop.indexOf(path[i-1]))));
    const state=city.initial();
    if(a!==0)city.advance(state,'ride',{area:a});
    const prev=state.clock;
    city.advance(state,'ride',{area:b});
    assert.equal(g.near(state.at).area,b);assert.equal(state.clock-prev,(path.length-1)*54);
  }
  const s=city.initial();
  for(const hour of [21,7,7,12,17]){
    const t=s.clock;city.advance(s,'rest',{hour});
    assert.equal(city.light(s).h,hour);
    assert(s.clock>t);
  }
  assert.equal(city.light(s).day,3);
});
function allOrders(left){return left.length?left.flatMap(x=>allOrders(left.filter(y=>x!==y)).map(p=>[x,...p])):[[]];}
const values=[allOrders([0,1,2,3]),Array.from({length:49},(_,i)=>[i%7,Math.floor(i/7)]),Array.from({length:64},(_,i)=>i)];
const walk=(s,at)=>{const moves=g.routes(s.at).path(at);if(moves)city.advance(s,'walk',{moves});};
test('all 18 jobs have a unique solution, verified at the actual collection point and recipient',()=>{
  const s=city.initial(),puzzles=new Set();
  for(const job of jobs){
    const {id}=job,answers=values[job.k].filter(x=>correct(job,x));
    assert.equal(answers.length,1);
    puzzles.add(JSON.stringify(challenge(job)));
    city.advance(s,'accept',{id});
    city.advance(s,'cancel',{id});
    city.advance(s,'accept',{id});
    assert.throws(()=>city.advance(s,'pickup',{id}),/city_task/);
    walk(s,job.source.at);
    city.advance(s,'pickup',{id});
    assert.throws(()=>city.advance(s,'pickup',{id}),/city_task/);
    assert.throws(()=>city.advance(s,'deliver',{id,answer:answers[0]}),/city_task/);
    walk(s,job.target.at);
    assert.throws(()=>city.advance(s,'deliver',{id,answer:[]}),/city_answer/);
    city.advance(s,'deliver',{id,answer:answers[0]});
    assert.throws(()=>city.advance(s,'accept',{id}),/city_task/);
    assert(city.good(s));
  }
  assert.equal(new Set(s.done).size,18);assert.equal(puzzles.size,18);
  for(const p of g.pins)walk(s,p.at);
  assert.equal(s.seen.length,48);
  for(const area of g.loop){
    walk(s,g.pins[area*8].at);
    assert.throws(()=>city.advance(s,'district',{area,confirm:false}));
    const x=city.advance(s,'district',{area,confirm:true});
    assert.equal(x.code,'city-'+g.areas[area].key);
  }
});

import {View,travel,frame} from '../../os/city/view.mjs';
test('movement frames stay on the same paths as the saved command, including all ring segments',()=>{
  for(const a of g.areas)for(const b of g.areas){
    if(a===b)continue;
    const origin=g.areas.indexOf(a),area=g.areas.indexOf(b),state={at:g.key(a.x,a.z)};
    const tram=travel(state,'ride',{area});
    assert.equal(tram.path.length,g.service(origin,area).length);
    for(let k=0;k<=120;k++){
      const v=frame(tram,k/120);
      assert(Number.isFinite(v.ride.angle));
      const on=(q,j)=>Math.abs(q+g.railInset-j)<1e-7;
      assert(on(v.x,33)||on(v.x,165)||on(v.z,33)||on(v.z,99));
    }
    const dest=frame(tram,1);
    assert.equal(dest.x,b.x-g.railInset);assert.equal(dest.z,b.z-g.railInset);
    const moves=g.routes(state.at).path(g.key(b.x,b.z));
    const walk=travel(state,'walk',{moves});
    assert.deepEqual(walk.trail,g.trace(state.at,moves));
    assert.ok(walk.duration<=5500);
    for(let i=0;i<=moves.length;i++){
      const v=frame(walk,i/moves.length);
      assert.equal(g.key(Math.round(v.x),Math.round(v.z)),walk.trail[i]);
    }
  }
  const key=(angle,k)=>View.prototype.direction.call({mode:'3d',angle},k);
  assert.equal(key(0,'N'),'N');assert.equal(key(Math.PI/2,'N'),'W');
  assert.equal(key(-Math.PI/2,'E'),'S');assert.equal(key(Math.PI,'S'),'N');
});
