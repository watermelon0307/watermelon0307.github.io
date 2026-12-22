import test from 'node:test';
import assert from 'node:assert/strict';
import {initial as mainland,good as original,advance as onLand} from '../../os/city/engine.mjs';
import * as charts from '../../os/city/tide-grid.mjs';
import * as tides from '../../os/city/tide-engine.mjs';
import * as work from '../../os/city/tide-work.mjs';
import {frame,travel} from '../../os/city/view.mjs';

test('island atlas has 24 unique sites, all walkable cells form a single connected component and all ferries use water',()=>{
  const {pins,width,depth,walkable,free,near,routes,trace,trees,lots,land,SEA,FLAT}=charts;
  assert.equal(pins.length,24);
  assert.equal(new Set(pins.map(p=>p.code)).size,24);
  assert.equal(lots.filter(f=>f.pin!=null).length,24);
  const total=land.reduce((s,t,i)=>s+Number(free(i)),0);
  assert.equal(total,7036);
  for(let n=0;n<width*depth;n++){
    const {x,z}=charts.point(n);
    assert.equal(free(n),walkable(x,z));
    if([SEA,FLAT].includes(land[n]))assert(!free(n));
  }
  for(const l of lots){
    for(let x=l.x-((l.w-1)/2);x<=l.x+((l.w-1)/2);x++)
      for(let z=l.z-((l.d-1)/2);z<=l.z+((l.d-1)/2);z++)assert(!walkable(x,z));
  }
  for(const t of trees)assert(!walkable(t.x,t.z));
  for(const p of pins){
    assert.equal(near(p.at),p);
    assert.equal(charts.location(p.at),p.area);
    const r=routes(p.at);
    assert.equal(r.count,total);
    for(const dest of pins){
      const path=r.path(dest.at);
      assert.equal(path.length,r.distance[dest.at]);
      if(dest!==p)assert.equal(trace(p.at,path).at(-1),dest.at);
      else assert.equal(path,'');
    }
  }
  for(let a=0;a<3;a++)for(let b=0;b<3;b++){
    const path=charts.sailing(a,b);
    if(a===b){assert.equal(path,null);continue;}
    assert.deepEqual(path[0],charts.point(charts.pier(a).at));
    assert.deepEqual(path.at(-1),charts.point(charts.pier(b).at));
    for(const {x,z} of path.slice(2,-2))assert.equal(land[charts.key(x,z)],SEA);
  }
});

function solutions(job){
  const attempts=[work.begin(job)];
  if(job.k===0){
    const result=[];
    for(let a=0;a<27;a++){
      const guess=[a%3,Math.floor(a/3)%3,Math.floor(a/9)];
      if(work.correct(job,guess))result.push(guess);
    }
    return result;
  }
  if(job.k===1){
    for(const path of attempts)for(let n=0;n<16;n++)if(work.allowed(work.chart(job),path,n))attempts.push([...path,n]);
    return attempts.filter(a=>work.correct(job,a));
  }
  // Explore the board using only player moves.
  const known=new Set();
  for(const a of attempts)for(let i=0;i<4;i++){
    const next=work.rotate(a,i);
    if(known.has(String(next)))continue;
    known.add(String(next));attempts.push(next);
  }
  return attempts.filter(a=>work.correct(job,a));
}

test('all occupation boards have reachable answers and reject invalid answers',()=>{
  assert.deepEqual(work.jobs.map(j=>solutions(j).length),[1,2,1,1,1,1,1,1,1]);
  for(const j of work.jobs){
    assert.equal(work.projects[j.id],j.name);
    assert.equal(work.correct(j,work.begin(j)),false);
    for(const a of [null,[0],{},'0',Array(19).fill(1),[12,13,9,11,6,3],new Array(4)]){
      assert.equal(work.correct(j,a),false);
    }
  }
});

test('time changes use the simulated clock even over midnight, with no real-world waiting',()=>{
  for(let clock=0;clock<8640;clock++){
    for(let phase=0;phase<4;phase++){
      const d=tides.until(clock,phase);
      assert(d>=0&&d<4320);
      assert.equal(tides.tide(clock+d).phase,phase);
      if(d)assert.notEqual(tides.tide(clock+d-1).phase,phase);
    }
    for(let at=0;at<3;at++){
      const x=tides.timetable(clock,at,(at+1)%3);
      assert.equal(tides.stamp(clock+x.ticks).time,x.arrive);
      assert.equal(Number(x.depart.slice(3))%15,at*5);
    }
  }
  assert.equal(tides.tide(5759).next,'00:00');
  assert.equal(tides.stamp(5760).day,2);
});

test('nine restoration projects, twelve sightings, return journey and continuing a mainland commission',()=>{
  const c=mainland(),s=tides.initial();
  let writes=0;
  const act=(op,p)=>{
    tides.advance(c,s,'tide-'+op,p);writes++;
    assert(original(c));assert(tides.good(s,c.clock));
  };
  const walk=p=>{
    const moves=charts.routes(s.at).path(p.at);
    if(moves)act('walk',{moves});
  };
  const wait=phase=>{if(tides.tide(c.clock).phase!==phase)act('wait',{phase});};
  const start=c.at;
  onLand(c,'accept',{id:0});
  act('embark',{confirm:true});
  act('ride',{area:2});act('ride',{area:1});
  assert.equal(s.sails,2);
  for(const job of work.jobs){
    const id=job.id;
    act('accept',{id});
    assert.equal(work.nextPlace(s),job.source);
    walk(job.source);
    act('start',{id});
    assert.equal(work.nextPlace(s),job.target);
    walk(job.target);wait(job.phase);
    act('complete',{id,answer:solutions(job)[0]});
    assert(work.installed(s,job.target));
  }
  for(const note of tides.watch){
    walk(note.pin);wait(note.phase);
    act('note',{id:note.id,confirm:true});
  }
  walk(charts.pier(2));
  act('return',{confirm:true});
  assert.equal(c.at,start);assert.equal(c.task.id,0);
  assert.equal(s.done.length,9);assert.equal(s.notes.length,12);
  for(let i=0;i<3;i++)assert.equal(work.progress(s,i),3);
  assert(JSON.stringify(s).length<8192);
  assert(writes>79);
  act('embark',{confirm:true});
  assert.equal(s.at,charts.pier(2).at);
});

test('wrong dock, tide, person, answer, command order and unknown records are refused',()=>{
  const c=mainland(),s=tides.initial();
  const act=(op,p)=>tides.advance(c,s,'tide-'+op,p);
  const fail=(op,p,err)=>{
    const before=JSON.stringify([c,s]);
    assert.throws(()=>act(op,p),err);
    assert.equal(JSON.stringify([c,s]),before);
  };
  fail('embark',{confirm:false},/invalid/);
  fail('embark',{confirm:true,at:1},/invalid/);
  fail('walk',{moves:'N'},/version_changed/);
  act('embark',{confirm:true});
  fail('embark',{confirm:true},/version_changed/);
  fail('ride',{area:0},/city_platform/);
  fail('walk',{moves:'SSSSSSS'},/city_route/);
  fail('walk',{moves:'N'.repeat(513)},/city_route/);
  fail('note',{id:0,confirm:true},/tide_watch/);
  fail('complete',{id:0,answer:[2,0,1]},/city_task/);
  act('accept',{id:0});
  fail('start',{id:0},/city_task/);
  act('drop',{id:0});
  act('accept',{id:0});
  const go=p=>act('walk',{moves:charts.routes(s.at).path(p.at)});
  go(work.jobs[0].source);
  fail('return',{confirm:true},/city_platform/);fail('ride',{area:2},/city_platform/);
  act('start',{id:0});go(work.jobs[0].target);
  fail('complete',{id:0,answer:[2,0,1]},/tide_time/);
  act('wait',{phase:0});
  fail('complete',{id:0,answer:[2,2,0]},/city_answer/);
  act('note',{id:0,confirm:true});
  fail('note',{id:0,confirm:true},/tide_watch/);
  act('complete',{id:0,answer:[2,0,1]});
  fail('accept',{id:0},/city_task/);
  for(const patch of [{v:2},{at:-1},{away:false},{done:[s.done[0],s.done[0]]},{notes:[{id:8,at:0}]},
    {task:{id:0,started:false}},{seen:[0,999]},{payment:true},{sails:NaN}]){
    assert.equal(tides.good({...s,...patch},c.clock),false);
  }
});

test('six crossings clear land and all six buoys without a heading jump or a frame outside the channel',()=>{
  const {areas,pier,key,land,SEA}=charts;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const departure={at:pier(i).at};
    const motion=travel(departure,'ride',{area:j},charts);
    if(i===j){assert.equal(motion,null);continue;}
    const reverse=travel({at:pier(j).at},'ride',{area:i},charts);
    assert.deepEqual(motion.path,reverse.path.slice().reverse());
    const pose=progress=>frame(motion,progress);
    assert.equal(pose(0).x,areas[i].x);
    assert.equal(pose(1).x,areas[j].x);
    let prev=0;
    for(let n=0;n<=360;n++){
      const {x,z,ride}=pose(n/360);
      const a=ride.angle,s=Math.sin(a),c=Math.cos(a);
      assert(Math.abs(a-prev)<.09);prev=a;
      assert(z>=68&&z<=72);
      // Approximate the hull with a slightly larger enclosing rectangle.
      for(const u of [-3.28,0,3.28])for(const v of [-1.16,0,1.16]){
        const px=Math.round(x+u*c+v*s),pz=Math.round(z-u*s+v*c);
        assert.equal(land[key(px,pz)],SEA,'land at '+px+','+pz);
      }
      for(const p of areas)for(const side of [-1,1]){
        const dx=p.x+side*4.3-x,dz=68.8-z;
        const du=Math.max(0,Math.abs(dx*c-dz*s)-3.28);
        const dv=Math.max(0,Math.abs(dx*s+dz*c)-1.16);
        assert(Math.hypot(du,dv)>.38,'buoy at '+x+','+z);
      }
    }
  }
});
