// The full install suite checks hashes and the previous worker. Here hold a
// write open deliberately to cover backpressure and cancellation without timers.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync(new URL('../../sw.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('async function copyStartup('),src.indexOf('async function carryPublic('));
const scope='https://app.invalid/';
const step=()=>new Promise(ok=>setImmediate(ok));
function fixture({files=Array.from({length:14},(_,i)=>i+'.js'),put=()=>{},copy=()=>true,profile=()=>true,selected=[]}={}){
  const read=[],writes=[],profiles=[],abort=new AbortController();
  let active=0,peak=0;
  const run=runInNewContext(fn+';copyStartup',{
    VERSION:'fresh',STARTUP_VERSION:'fresh',URL,SCOPE:scope,
    STARTUP_COPIES:files.map(k=>[k]),WARM_LIST:files.filter(k=>k!=='outside.js').map(k=>scope+k),
    PROFILE_SCRIPTS:['profile.js'],
    async pinnedFile([key]){read.push(key);return await copy(key)?[key,{}]:null;},
    async resolvePinnedFile([key]){profiles.push(key);return await profile(key)?[key,{}]:null;},
    shellCache:async()=>({async put(k){
      writes.push(k);
      active++;
      peak=Math.max(active,peak);
      try {await put(k);} finally {active--;}
    }})
  });
  const done=run(null,new Set(selected.map(k=>scope+k)),abort.signal);
  return {done,abort,read,writes,profiles,get peak(){return peak;},get active(){return active;}};
}
for (const stop of [false,true]) {
  const gate=Promise.withResolvers();
  const sample=fixture({put:()=>gate.promise});
  await step();
  assert.deepEqual(sample.writes,['0.js','1.js','2.js']);
  assert.deepEqual(sample.read,['0.js','1.js','2.js','3.js','4.js','5.js']);
  assert.equal(sample.active,3);
  if(stop)sample.abort.abort();
  gate.resolve();await sample.done;
  assert.equal(sample.peak,3);
  assert.equal(sample.active,0);
  assert.equal(new Set(sample.writes).size,stop?3:14);
  assert.equal(sample.writes.length,stop?3:14);
  assert.equal(sample.read.length,stop?6:14);
}
{
  const gate=Promise.withResolvers();
  const sample=fixture({
    files:['os/char-plus.js','profile.js','mandatory.js','outside.js','old.js','bad.js','fail.js','last.js'],
    selected:['mandatory.js'],
    profile:()=>gate.promise,
    copy:key=>{if(key==='bad.js')throw Error('read');return key!=='old.js';},
    put:key=>{if(key==='fail.js')throw Error('write');}
  });
  let done=false;
  const finished=sample.done.then(()=>{done=true;});
  await step();
  assert.equal(done,false);
  assert.deepEqual(sample.profiles,['profile.js']);
  assert.deepEqual(sample.writes.sort(),['os/char-plus.js','fail.js','last.js'].sort());
  assert.ok(!sample.read.some(key=>['mandatory.js','profile.js','outside.js'].includes(key)));
  sample.abort.abort();
  gate.resolve(true);
  await finished;
  assert.ok(!sample.writes.includes('profile.js'));
}
for (const missing of [false,true]){
  const sample=fixture({files:['os/char-plus.js','profile.js'],copy:()=>!missing,put:()=>{throw Error('quota');}});
  await sample.done;
  assert.equal(sample.profiles.length,0);
}
console.log('✓ Bounded read-ahead, no writes after abort, independent failures, protected entries and profile gating');
