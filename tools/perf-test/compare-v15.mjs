// Recompute the V1.5 report from observations, never from rounded per-run P95s.
// --capture <soak.json> <display*.json> keeps only counts and timing data.
// <directory> compares before.json and after.json produced with --capture.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const load=path=>JSON.parse(readFileSync(path,'utf8'));
const routes=['Main.dc.html','Notes.dc.html','Settings.dc.html','Album.html','WorldBook.html'];
const checkValue=x=>assert.ok(Number.isFinite(x)&&x>=0);
function summarize(values){
  assert.ok(values.length);
  values.forEach(checkValue);
  const a=values.toSorted((x,y)=>x-y);
  const at=q=>a[Math.ceil(a.length*q)-1];
  return {n:a.length,p50:at(.50),p95:at(.95),p99:at(.99),max:at(1)};
}

function capture(soak,files){
  const {opens,seconds,timings,samples,errors,source}=load(soak);
  assert.equal(source,undefined,'The two-hour comparison uses direct navigation, without SOAK_LIBRARY');
  assert.deepEqual(errors,[]);
  assert.ok(Array.isArray(timings),'Run soak.e2e.mjs with SOAK_DETAIL=1 without SOAK_PROFILE');
  assert.ok(samples.at(-1).settled,'Set SOAK_SETTLE=1');
  let engine;
  const display=files.map(file=>{
    const row=load(file);
    assert.deepEqual(row.errors,[]);
    assert.deepEqual(row.crashes,[]);
    engine??=row.engine;
    assert.equal(engine,row.engine);
    assert.match(engine,/^\d+(\.\d+)+$/);
    const {cpu,count,history,reopened,samples,reads,pair,legacy,plan}=row.display;
    assert.equal(samples.length,count);
    assert.ok(samples.every(s=>!Object.hasOwn(s,'phases')),'Run DISPLAY_PHASES separately from the timed baseline');
    assert.ok(samples.every(s=>!Object.hasOwn(s,'fromRelease')),'Run DISPLAY_TOUCH separately from the click baseline');
    assert.equal(reads.length,count);
    assert.deepEqual(legacy,{duplicate:true,conflict:true});
    const indexed=plan.some(x=>x.includes('USING INDEX idx_messages_cid '));
    const distinct=pair.firstMatched && pair.ordered && pair.same && pair.replay && pair.events===2;
    const duringRead=row.display.duringRead?.count===1&&row.display.duringRead.matched===true;
    return {cpu,history,reopened,indexed,distinct,duringRead,
      clicks:samples.map(({ready,visible,frames},i)=>[ready,visible,frames,reads[i]])};
  });
  return {engine,display,windows:{seconds,opens,
    timings:timings.map(({route,warm,interactive,ms})=>[route,warm,interactive,ms]),
    samples:samples.map(({opens,sec,frames,heapMiB,documents,nodes,listeners,taskSeconds,settled})=>
      ({opens,sec,frames,heapMiB,documents,nodes,listeners,taskSeconds,...(settled?{settled:true}:{})}))}};
}

function inspect(data){
  const {display,windows:{seconds,opens,timings,samples}}=data;
  assert.match(data.engine,/^\d+(\.\d+)+$/);
  checkValue(seconds);
  assert.ok(seconds>=7200&&opens===600,'The long run requires 2h and 600 opens');
  assert.equal(timings.length,opens);
  assert.equal(samples.length,opens/10+2);
  samples.forEach((row,i)=>{
    assert.equal(row.opens,Math.min(10*i,opens));
    for(const field of ['sec','frames','heapMiB','documents','nodes','listeners','taskSeconds'])checkValue(row[field]);
    if(i>0)assert.ok(row.sec>=samples[i-1].sec && row.taskSeconds>=samples[i-1].taskSeconds);
  });
  assert.ok(samples.at(-1).settled);
  for(const [i,[route,warm,interactive,ms]] of timings.entries()){
    assert.equal(route,routes[i%10>=5?0:i%5]);
    assert.equal(typeof warm,'boolean');
    checkValue(interactive);
    checkValue(ms);
    assert.ok(interactive<=ms);
  }
  const windows={seconds,firstCycle:samples[1],lastCycle:samples.at(-1),
    maxFrames:Math.max(...samples.map(r=>r.frames)),maxSampledHeapMiB:Math.max(...samples.map(r=>r.heapMiB))};
  for(const key of ['all','cold','warm',...routes]){
    const rows=timings.filter(([route,warm])=>key==='all'||key===route||key===(warm?'warm':'cold'));
    windows[key]={reused:rows.filter(x=>x[1]).length,interactive:summarize(rows.map(x=>x[2])),
      complete:summarize(rows.map(x=>x[3])),over150:rows.filter(x=>x[2]>150).length};
  }
  const chat={};
  assert.equal(display.length,6);
  for(const cpu of [1,4]){
    const runs=display.filter(x=>x.cpu===cpu);
    assert.equal(runs.length,3);
    for(const run of runs){
      assert.equal(run.history,10000);
      assert.equal(run.clicks.length,50);
      assert.equal(run.reopened,50);
      for(const key of ['indexed','distinct','duringRead'])assert.equal(typeof run[key],'boolean');
      for(const [ready,visible,frames,read] of run.clicks){
        checkValue(ready);
        checkValue(visible);
        checkValue(read);
        assert.ok(ready<=visible && Number.isSafeInteger(frames) && frames>=1);
      }
    }
    const clicks=runs.flatMap(r=>r.clicks);
    const lookup=clicks.map(x=>x[3]);
    chat[cpu]={runs:runs.length,visible:summarize(clicks.map(x=>x[1])),ready:summarize(clicks.map(x=>x[0])),
      over100:clicks.filter(x=>x[1]>100).length,reopened:runs.reduce((s,r)=>s+r.reopened,0),
      perRunP95:runs.map(r=>summarize(r.clicks.map(x=>x[1])).p95),
      lookup:summarize(lookup),lookupTotal:+lookup.reduce((a,b)=>a+b,0).toFixed(1),
      extraFrame:clicks.filter(x=>x[2]>1).length,indexed:runs.filter(x=>x.indexed).length,
      distinct:runs.filter(x=>x.distinct).length,duringRead:runs.filter(x=>x.duringRead).length};
  }
  return {engine:data.engine,windows,chat};
}

const [, ,mode,...args]=process.argv;
if(mode==='--capture'){
  const data=capture(args[0],args.slice(1));
  inspect(data);
  console.log(JSON.stringify(data));
}else{
  const root=(mode==='--table'?args[0]:mode)||'docs/verification/warmth-v1.5';
  const before=inspect(load(resolve(root,'before.json')));
  const after=inspect(load(resolve(root,'after.json')));
  assert.equal(before.engine,after.engine);
  for(const run of Object.values(after.chat)){
    assert.equal(run.indexed,run.runs);
    assert.equal(run.distinct,run.runs);
    assert.equal(run.duringRead,run.runs);
  }
  if(mode==='--table'){
    const select=(data,version)=>{
      const rows=[];
      for(const cpu of [1,4]){
        const {visible,over100}=data.chat[cpu];
        rows.push({version,metric:'訊息可見 · CPU ×'+cpu,...visible,over100});
      }
      for(const [key,label] of [['all','所有頁面'],['warm','重用文件'],['cold','新建文件']]){
        const {interactive,complete,over150}=data.windows[key];
        rows.push({version,metric:label+' · 可操作',...interactive,over150});
        rows.push({version,metric:label+' · 轉場完成',...complete});
      }
      return rows;
    };
    console.log('Chromium '+after.engine+' · 毫秒 · 最接近排名法 · 每項 n 為樣本數');
    console.table([...select(before,'原版'),...select(after,'候選版')]);
  }else{
    console.log(JSON.stringify({before,after},null,2));
  }
}
