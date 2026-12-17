// SOAK_LIBRARY=1 runs two clicks per route. Consecutive clicks are not
// necessarily warm. Reuse is measured by the identity of the iframe document.
// To strip local run details use --capture <folder> with {before,after}-{1,2}.json.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const routes=['Main.dc.html','Notes.dc.html','Settings.dc.html','Album.html','WorldBook.html'];
const arms=['before','after'];
const load=path=>JSON.parse(readFileSync(path,'utf8'));

function capture(folder){
  const out={source:'library-click-pairs'};
  for(const arm of arms){
    out[arm]=[1,2].map(index=>{
      const run=load(resolve(folder,arm+'-'+index+'.json'));
      assert.equal(run.source,out.source);
      out.engine??=run.engine;
      assert.equal(run.engine,out.engine);
      assert.deepEqual(run.errors,[]);
      assert.equal(run.opens,500);
      assert.equal(run.samples.at(-1).settled,true);
      assert.equal(run.samples.at(-1).opens,run.opens);
      assert.equal(run.timings.length,run.opens);
      return run.timings.map(({route,warm,interactive,ms},i)=>{
        assert.equal(route,routes[Math.floor(i/2)%routes.length]);
        return [route,warm,interactive,ms];
      });
    });
  }
  return out;
}

function summary(rows){
  const n=rows.length;
  if(!n)return {n};
  const values=rows.map(x=>x[2]).sort((a,b)=>a-b);
  const at=percent=>values[Math.ceil(n*percent/100)-1];
  return {n,reused:rows.filter(x=>x[1]).length,p50:at(50),p95:at(95),p99:at(99),
    max:at(100),over150:rows.filter(x=>x[2]>150).length};
}

function analyze(data){
  assert.equal(data.source,'library-click-pairs');
  assert.match(data.engine,/^\d+(\.\d+)+$/);
  const out={engine:data.engine};
  for(const arm of arms){
    assert.equal(data[arm].length,2);
    for(const run of data[arm]){
      assert.equal(run.length,500);
      for(const [i,[route,warm,interactive,ms]] of run.entries()){
        assert.equal(route,routes[Math.floor(i/2)%routes.length]);
        assert.equal(typeof warm,'boolean');
        assert.ok(Number.isSafeInteger(interactive) && interactive>=0);
        assert.ok(Number.isSafeInteger(ms) && ms>=interactive);
      }
    }
    const clicks=data[arm].flat();
    out[arm]={};
    for(const route of ['all',...routes]){
      const group=clicks.filter(row=>route==='all'||row[0]===route);
      assert.equal(group.length,route==='all'?1000:200);
      out[arm][route]={
        all:summary(group),
        first:summary(group.filter((_,i)=>i%2===0)),
        second:summary(group.filter((_,i)=>i%2===1)),
        reused:summary(group.filter(row=>row[1])),
        fresh:summary(group.filter(row=>!row[1]))
      };
    }
  }
  return out;
}

const [mode,arg]=process.argv.slice(2);
const input=mode==='--capture'?capture(arg):
  load((mode==='--table'?arg:mode)||'docs/verification/warmth-v1.5/library.json');
const result=analyze(input);
if(mode==='--capture')console.log(JSON.stringify(input));
else if(mode==='--table'){
  const rows=arms.flatMap(arm=>Object.entries(result[arm]).map(([route,{all,first,second}])=>
    ({arm,route,...all,firstP95:first.p95,secondP95:second.p95})));
  console.log('Chromium '+result.engine+' · App 資料庫點擊至可操作 · 毫秒');
  console.table(rows);
}else console.log(JSON.stringify(result,null,2));
