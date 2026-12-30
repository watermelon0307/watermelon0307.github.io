// Deterministic input and display clocks, independent of the CI host's load.
// Only the frame schedule is simulated. The solver and filters are production code.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../../os/motion-engine.js',import.meta.url),'utf8');
function engine(hz=0) {
  let clock=0,serial=0,frames=new Map();
  const store=new Map(), policy={motion:true,glass:true,speed:1,hz};
  const scope={
    WarmthFluid:{policy},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    document:{documentElement:{style:{setProperty(){}},toggleAttribute(){}}},
    CSS:{supports:()=>true},matchMedia:()=>({matches:false}),
    addEventListener(){},dispatchEvent(){},CustomEvent:class {},
    performance:{now:()=>clock},
    requestAnimationFrame(f){frames.set(++serial,f);return serial;},
    cancelAnimationFrame(id){frames.delete(id);}
  };
  scope.window=scope;
  runInNewContext(source,scope);
  return {M:scope.WarmthMotion,policy,pending:()=>frames.size,step(ms){
    clock=ms;
    const batch=frames;frames=new Map();
    for (const run of batch.values()) run(clock);
  }};
}
const sample=(timeStamp,clientX,clientY=0,type='pointermove')=>({pointerId:1,clientX,clientY,type,timeStamp});
const near=(actual,want,epsilon=1e-6)=>assert.ok(Math.abs(actual-want)<epsilon,actual+' vs '+want);

test('same release across 60–480 input samples/s, including a turn and a stopped finger',()=>{
  const {M}=engine();
  for(const hz of [60,90,120,144,240,480]){
    function drag(path,hold=0){
      const p=M.pointer(sample(0,0));
      for(let i=1;i<=Math.ceil(hz/5);i++){
        const time=Math.min(200,i*1000/hz);
        p.move(sample(time,path(time),-time));
      }
      near(p.dx,path(200));near(p.dy,-200);
      return p.speed(sample(200+hold,path(200),-200,'pointerup'));
    }
    const straight=drag(t=>t);
    near(straight.vx,1);near(straight.vy,-1);
    near(drag(t=>t*t/400).vx,.926,.008);
    near(drag(t=>t,78).vx,0);
    const turn=drag(t=>t<175?t:350-t);
    assert.ok(turn.vx<-.55 && turn.vx>-.7);
    assert.equal(M.backIntent(150,turn.vx,390),false);
  }
});

test('coalesced paths, timestamp rounding, cancellation and final release coordinates',()=>{
  const {M}=engine(),path=[sample(20,20),sample(40,40),sample(54,26),sample(65,15)];
  const direct=M.pointer(sample(0,0)),grouped=M.pointer(sample(0,0));
  for (const e of path) direct.move(e);
  grouped.move({...path.at(-1),getCoalescedEvents:()=>path});
  const up=sample(65,15,0,'pointerup');
  near(grouped.speed(up).vx,direct.speed(up).vx);
  assert.ok(grouped.speed(up).vx<-.5);
  assert.equal(grouped.move({...sample(70,900),pointerId:3}),false);
  near(grouped.dx,15);
  for(const t of ['pointercancel','lostpointercapture']) near(grouped.speed({...up,type:t}).vx,0);
  grouped.move(sample(65,14));
  assert.ok(Number.isFinite(grouped.speed(sample(65,14,0,'pointerup')).vx));
  const p=M.pointer(sample(0,0));p.move(sample(20,35));
  assert.ok(p.speed(sample(52,2,0,'pointerup')).vx<-.45);
  near(p.dx,2);
});

test('one coherent two-axis paint per scheduled frame, no idle work or rate drift',()=>{
  for(const [screen,cap] of [[60,0],[120,0],[90,60],[120,60],[144,60],[144,120],[240,90],[60,120]]){
    const {M,step,pending}=engine(cap);
    let paints=0;
    const xy=M.track2D(300,-600,(x,y)=>{paints++;near(x*2,-y);});
    xy.to(0,0);
    for(let i=1;i<=screen/2;i++){
      assert.equal(pending(),1);
      step(i*1000/screen);
      if (i===1) assert.equal(paints,1);
    }
    assert.equal(paints,Math.min(screen,cap||screen)/2,screen+' / '+cap);
    step(2400);near(xy.x,0);near(xy.y,0);assert.equal(pending(),0);
  }
});

test('a new target preserves physical velocity, including at custom speeds and on interruption',()=>{
  for(const speed of [.5,1,2]){
    const {M,step,pending}=engine();
    M.save({speed});
    const xy=M.track2D(0,0,()=>{});
    xy.to(0,0,600,-300);step(.001);
    near(xy.x,.0006,1e-7);near(xy.y,-.0003,1e-7);
    const before=[xy.x,xy.y,xy.vx,xy.vy];
    xy.to(-80,33);xy.to(45,-22);
    assert.deepEqual([xy.x,xy.y,xy.vx,xy.vy],before);
    assert.equal(pending(),1);
    xy.set(1,2);
    step(50);near(xy.x,1);near(xy.y,2);assert.equal(pending(),0);
  }
});

test('restarting inside a paint leaves exactly one pending frame',()=>{
  const {M,step,pending}=engine();
  let reentered=false;
  const xy=M.track2D(5,0,()=>{
    if (!reentered) {reentered=true;xy.stop();xy.to(1,3);}
  });
  xy.to(0,0);
  for (const t of [10,20,30]) {step(t);assert.equal(pending(),1);}
  xy.stop();assert.equal(pending(),0);
});

test('sampled curve is subpixel on an 800px default transition, with no reversal stall',()=>{
  const {M}=engine();
  for(const bounded of [true,false])for(const v of [0,4,10]){
    const points=M.samples(v,bounded);
    assert.equal(points[0].offset,0);assert.equal(points.at(-1).offset,1);
    assert.equal(points,M.samples(v,bounded));
    let peak=0;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      assert.ok(b.offset>a.offset);
      for(let j=1;j<16;j++){
        const f=j/16, t=a.offset+(b.offset-a.offset)*f;
        const delta=M.curve(t,v,bounded)-(a.progress+(b.progress-a.progress)*f);
        peak=Math.max(peak,800*Math.abs(delta));
      }
    }
    assert.ok(peak<.5,'peak deviation '+peak+'px');
  }
  assert.ok(M.curve(.01,-8,true)>0);
  const before=M.samples();
  M.save({stiffness:700,damping:5,mass:.5});
  assert.notEqual(M.samples(),before);
  for(const {progress} of M.samples()) assert.ok(progress>-.09 && progress<1.12);
});
