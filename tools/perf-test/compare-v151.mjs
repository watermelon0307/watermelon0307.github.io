// Collect only synthetic timings, counters and status checks. Recalculate
// percentiles on all observations, never on the average of per-run P95s.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {rounds} from './rounds-v151.mjs';

const jobs=rounds(),versions=['before','after'];
const routes=['Main.dc.html','Notes.dc.html','Settings.dc.html','Album.html','WorldBook.html'];
const launch=['desktop','mobile','window','soak'],chat=['click1','click4','touch1','touch4'];
const source={desktop:'library-click-controls',mobile:'library-tap-controls',window:'library-click-pairs'};
const columns={
  navigation:['route','reused','frame','complete','top','ready','control','home','fromRelease'],
  display:['firstFrame','visible','frames','read','toClick','dispatch','fromRelease']
};
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const select=(row,cols)=>Object.fromEntries(cols.map(k=>[k,row[k]]));
const finite=x=>Number.isFinite(x)&&x>=0;
const validate=values=>{for(const n of values)assert.ok(finite(n),'Invalid measurement '+n);};
const series=(values,limit)=>{
  if(!values.length)return {n:0};
  validate(values);
  const a=values.toSorted((x,y)=>x-y), at=p=>a[Math.ceil(a.length*p/100)-1];
  return {n:a.length,p50:at(50),p95:at(95),p99:at(99),max:at(100),
    ...(limit==null?{}:{over:values.filter(v=>v>limit).length,limit})};
};
function capture(group,raw){
  if(raw.errors)assert.deepEqual(raw.errors,[]);
  if(launch.includes(group)){
    assert.equal(raw.source,source[group]);
    assert.deepEqual(raw.errors,[]);
    assert.equal(raw.opens,raw.timings.length);
    if(group==='desktop'||group==='mobile'){
      assert.deepEqual(raw.viewport,group==='desktop'?{width:1440,height:960}:{width:390,height:844});
    }
    const timings=raw.timings.map(t=>{
      const row=[t.route,t.warm,t.interactive,t.ms];
      if(source[group]&&group!=='window')row.push(t.front,t.ready,t.usable,t.home);
      if(group==='mobile')row.push(t.fromRelease);
      return row;
    });
    const samples=raw.samples.map(r=>select(r,['opens','sec','frames','heapMiB','documents','nodes','listeners','taskSeconds','settled']));
    return {timings,samples,seconds:raw.seconds};
  }
  if(chat.includes(group)){
    assert.deepEqual(raw.errors,[]);
    assert.deepEqual(raw.crashes,[]);
    const d=raw.display;
    assert.equal(d.count,d.reads.length);
    assert.equal(d.count,d.samples.length);
    assert.deepEqual(d.duringRead,{count:1,matched:true});
    assert.deepEqual(d.legacy,{duplicate:true,conflict:true});
    assert.deepEqual(d.pair,{firstMatched:true,ordered:true,same:true,replay:true,events:2});
    assert.ok(d.plan.some(row=>row.includes('idx_messages_cid')));
    const timings=d.samples.map((r,index)=>{
      assert.ok(!r.phases);
      const row=[r.ready,r.visible,r.frames,d.reads[index]];
      if(group.startsWith('touch'))row.push(r.toClick,r.dispatch,r.fromRelease);
      return row;
    });
    return {cpu:d.cpu,history:d.history,reopened:d.reopened,lookupMs:d.lookupMs,timings};
  }
  if(group==='flow'){
    assert.deepEqual(raw.errors,[]);
    assert.equal(raw.gesturesMode,'touch');
    assert.equal(raw.cpuThrottle,4);
    assert.ok(raw.idle);
    assert.equal(raw.check.length,5);
    assert.equal(raw.gestures.starts,55);
    assert.equal(raw.gestures.ends,55);
    assert.ok(raw.gestures.endSupported&&raw.gestures.completed===55);
    assert.equal(new Set(raw.revisited).size,5);
    for(const item of raw.check)assert.ok(item.same&&item.rows===1);
    return {frames:raw.frames,inputs:raw.inputs,history:raw.count,gestures:raw.gestures.completed,
      streams:raw.check.length,maxMounted:raw.maxMounted,commits:raw.storage.commits,snapshots:raw.storage.snapshots};
  }
  if(group==='tab'){
    assert.deepEqual(raw.errors,[]);
    return raw.samples.map(t=>select(t,['width','pending','notified','accepted','ready','settled']));
  }
  if(group.startsWith('notes')){
    return {...select(raw,['width','searchDom','editDom','back']),...select(raw.initial,['ms','nodes','count','cards','screen'])};
  }
  if(group==='album')return select(raw,['count','hits','n','cold','times','update']);
  throw Error('Unknown benchmark '+group);
}
function collect(dir,wanted){
  const data={format:'warmth-benchmark/1.5.1',columns,runs:{}};
  for(const {group,name} of jobs){
    if(wanted&&!wanted.has(group))continue;
    try{
      const raw=read(resolve(dir,name+'.json'));
      const engine=raw.engine||raw.browser;
      data.engine??=engine;
      assert.ok(typeof engine==='string'&&engine===data.engine,'all runs must use the same Chromium');
      data.runs[name]=capture(group,raw);
    }catch(e){throw Error(name+' failed collection',{cause:e});}
  }
  return data;
}

function navigation(group,runs){
  const direct=group==='soak',controls=!direct&&group!=='window',mobile=group==='mobile';
  const count=direct?600:500;
  for(const run of runs){
    assert.equal(run.timings.length,count);
    assert.ok(finite(run.seconds)&&(!direct||run.seconds>=7199.99));
    for(const [i,row] of run.timings.entries()){
      const [route,warm,frame,ms,top,ready,control,home,fromRelease]=row;
      const j=direct?(i%10<5?i%5:0):Math.floor(i/2)%5;
      assert.equal(route,routes[j]);
      assert.equal(typeof warm,'boolean');
      assert.equal(row.length,mobile?9:controls?8:4);
      validate(row.slice(2));
      assert.ok(row.slice(2).every(Number.isInteger));
      assert.ok(ms>=frame);
      if(controls)assert.ok(top<=ready&&ready<=frame&&frame<=control&&control<=ms&&home>0);
      if(mobile)assert.ok(fromRelease>=control);
    }
    assert.equal(run.samples.length,count/10+2);
    for(const [i,s] of run.samples.entries()){
      validate([s.opens,s.sec,s.heapMiB,s.frames,s.documents,s.nodes,s.listeners,s.taskSeconds]);
      assert.equal(s.opens,Math.min(i*10,count));
      assert.equal(!!s.settled,i===run.samples.length-1);
    }
  }
  const samples=runs.map(r=>r.samples.at(-1));
  const target=mobile?8:controls?6:2;
  const subset=rows=>({
    measured:series(rows.map(r=>r[target]),150),reused:rows.filter(r=>r[1]).length,
    fresh:series(rows.filter(r=>!r[1]).map(r=>r[target]),150),
    cached:series(rows.filter(r=>r[1]).map(r=>r[target]),150),
    frame:series(rows.map(r=>r[2]),150),complete:series(rows.map(r=>r[3])),
    ...(controls?{control:series(rows.map(r=>r[6]),150),home:series(rows.map(r=>r[7]),150)}:{})
  });
  const all=runs.flatMap(r=>r.timings);
  const output={...subset(all),seconds:runs.map(r=>r.seconds),settled:samples,
    rounds:runs.map(r=>series(r.timings.map(row=>row[target]),150))};
  output.byApp=Object.fromEntries(routes.map(route=>[route,subset(all.filter(t=>t[0]===route))]));
  if(direct){
    const samples=runs[0].samples;
    output.firstHour=samples.find(row=>row.opens===300);
    output.start=samples[0];
    output.lateHeap=series(samples.filter(s=>s.opens>=300).map(s=>s.heapMiB));
  }
  return output;
}

function display(group,runs){
  const touch=group.startsWith('touch');
  for(const d of runs){
    assert.equal(d.cpu,Number(group.at(-1)));
    assert.equal(d.history,10000);
    assert.equal(d.reopened,50);
    assert.equal(d.timings.length,50);
    for(const row of d.timings){
      const [ready,visible,frames,,toClick,dispatch,fromRelease]=row;
      validate(row);
      assert.equal(row.length,touch?7:4);
      assert.ok(visible>=ready&&Number.isSafeInteger(frames)&&frames>0);
      if(touch)assert.ok(fromRelease>=dispatch&&fromRelease>=visible&&Math.abs(visible+toClick-fromRelease)<.11);
    }
    assert.ok(Math.abs(d.timings.reduce((sum,r)=>sum+r[3],0)-d.lookupMs)<.011);
  }
  const rows=runs.flatMap(d=>d.timings);
  const measured=r=>r[touch?6:1];
  return {measured:series(rows.map(measured),100),click:series(rows.map(r=>r[1]),100),
    first:series(runs.map(d=>measured(d.timings[0])),100),later:series(runs.flatMap(d=>d.timings.slice(1).map(measured)),100),
    rounds:runs.map(d=>series(d.timings.map(measured),100)),
    oneFrame:rows.filter(r=>r[2]===1).length,read:series(rows.map(r=>r[3])),
    ...(touch?{dispatch:series(rows.map(r=>r[5]))}:{}),reopened:runs.reduce((n,r)=>n+r.reopened,0)};
}

function summarize(group,runs){
  if(launch.includes(group))return navigation(group,runs);
  if(chat.includes(group))return display(group,runs);
  const pooled=(key,limit)=>series(runs.flatMap(r=>r[key]),limit);
  if(group==='flow'){
    for(const r of runs){
      assert.ok(r.history===10000&&r.streams===5&&r.gestures===55&&r.inputs.length===62);
      assert.ok(r.frames.length>0&&r.commits.length>0&&r.snapshots.length>0);
      assert.ok(Number.isInteger(r.maxMounted)&&r.maxMounted>0);
    }
    return {frames:pooled('frames',33.5),inputs:pooled('inputs'),gestures:runs.length*55,streams:runs.length*5,
      commits:pooled('commits'),snapshots:pooled('snapshots'),maxMounted:Math.max(...runs.map(r=>r.maxMounted)),
      rounds:runs.map(r=>({frames:series(r.frames,33.5),inputs:series(r.inputs)}))};
  }
  if(group==='tab'){
    for(const rows of runs){
      assert.equal(rows.length,50);
      for(const [i,t] of rows.entries()){
        assert.equal(t.width,i%2?390:1440);
        assert.equal(typeof t.accepted,'boolean');
        assert.equal(t.pending,true);
        validate([t.notified,t.ready,t.settled]);
        assert.ok(t.notified<=t.ready&&t.ready<=t.settled);
      }
    }
    const tab=rows=>({
      accepted:rows.filter(t=>t.accepted).length,
      notified:series(rows.map(t=>t.notified)),ready:series(rows.map(t=>t.ready)),
      settled:series(rows.map(t=>t.settled)),pending:series(rows.map(t=>t.ready-t.notified))
    });
    const list=runs.flat();
    return {...tab(list),desktop:tab(list.filter(t=>t.width===1440)),phone:tab(list.filter(t=>t.width===390))};
  }
  if(group.startsWith('notes')){
    for(const row of runs){
      assert.ok(row.count===1000&&row.width===Number(group.slice(5))&&row.screen==='lib');
      assert.ok(row.back==='list'||row.back==='lib');
    }
    return {open:pooled('ms'),nodes:pooled('nodes'),cardNodes:pooled('cards'),search:pooled('searchDom'),
      editor:pooled('editDom'),returnsToLibrary:runs.filter(r=>r.back==='lib').length};
  }
  if(group==='album'){
    for(const d of runs)assert.ok(d.n===10000&&d.count===10000&&d.hits===60000&&d.times.length===6);
    return {hits:runs.length*60000,batch:pooled('times'),initial:pooled('cold'),update100:pooled('update')};
  }
  throw Error(group);
}
function compare(data,subset){
  assert.equal(data.format,'warmth-benchmark/1.5.1');
  assert.deepEqual(data.columns,columns);
  assert.match(data.engine,/^\d+(\.\d+)+$/);
  const selected=jobs.filter(job=>!subset||subset.has(job.group));
  assert.deepEqual(Object.keys(data.runs).sort(),selected.map(job=>job.name).sort());
  const output={engine:data.engine,tests:selected.length,before:{},after:{}};
  for(const version of versions){
    const selectedArm=selected.filter(job=>job.version===version);
    for(const group of new Set(selectedArm.map(job=>job.group))){
      const rows=selectedArm.filter(job=>job.group===group).map(job=>data.runs[job.name]);
      try{output[version][group]=summarize(group,rows);}
      catch(e){throw Error('Invalid '+group+' '+version+' input',{cause:e});}
    }
  }
  return output;
}
function table(result){
  const rows=[];
  for(const group of Object.keys(result.before)){
    for(const version of versions){
      const row=result[version][group];
      if(row.measured){
        rows.push({version,group,...row.measured,...(row.reused==null?{}:{reused:row.reused})});
      }else{
        for(const [method,stats] of Object.entries(row)){
          if(typeof stats?.p95==='number')rows.push({version,group:group+'-'+method,...stats});
        }
      }
    }
  }
  console.log('Chromium '+result.engine+' · '+result.tests+' 組 · 耗時以毫秒為單位，節點與卡片為個數');
  console.table(rows);
}

export {series, capture, compare, collect, summarize};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,input,...filter]=process.argv.slice(2);
  const usage='Use --table or --json [path], --capture <dir>, --trial <dir> [groups]';
  assert.ok(!mode||['--capture','--trial','--table','--json'].includes(mode),usage);
  if(mode==='--capture'||mode==='--trial')assert.ok(input,usage);
  if(mode!=='--trial')assert.ok(!filter.length,usage);
  const subset=filter.length&&mode==='--trial'?new Set(filter):null;
  if(subset)for(const group of subset)assert.ok(jobs.some(job=>job.group===group),'Unknown group '+group);
  if(mode==='--capture'||mode==='--trial'){
    const data=collect(input,subset);
    const result=compare(data,subset);
    if(mode==='--capture')console.log(JSON.stringify(data));
    else table(result);
  }else{
    const result=compare(read(input||new URL('../../docs/verification/warmth-v1.5.1/benchmarks.json',import.meta.url)));
    if(mode==='--table')table(result);
    else console.log(JSON.stringify(result,null,2));
  }
}
