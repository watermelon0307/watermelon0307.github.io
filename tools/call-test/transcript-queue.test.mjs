// Production call queue with independently controlled service completions.
// No microphone, browser, user data, credentials or provider requests.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../../yw-stt.js',import.meta.url),'utf8');
const a=source.indexOf('  function callJobs('),b=source.indexOf('  /* opts：status',a);
assert.ok(a>=0&&b>a);
const make=runInNewContext(source.slice(a,b)+'\ncallJobs');
const turn=()=>new Promise(r=>setImmediate(r));
function fixture() {
  const ctrl=new AbortController(),started=[],paste=[],failures=[];
  const schedule=make(ctrl.signal,code=>{failures.push(code);ctrl.abort();});
  function add(i,secs=2) {
    schedule(()=>new Promise((resolve,reject)=>started.push({i,resolve,reject})),16000*secs,
      t=>paste.push([i,t]),error=>paste.push([i,'error:'+error?.message]));
  }
  return {started,paste,failures,add,abort:()=>ctrl.abort()};
}
{
  const f=fixture();
  for(let i=1;i<=5;i++)f.add(i);
  await turn();
  assert.deepEqual(f.started.map(s=>s.i),[1,2]);
  f.started[1].resolve('先等等');
  await turn();
  assert.deepEqual(f.paste,[]);
  assert.deepEqual(f.started.map(s=>s.i),[1,2,3]);
  f.started[2].reject(Error('offline'));
  await turn();
  f.started[3].resolve('');
  await turn();
  f.started[0].resolve('今天去');
  await turn();
  assert.deepEqual(f.paste,[[1,'今天去'],[2,'先等等'],[3,'error:offline'],[4,'']]);
  f.started[4].resolve('明天吧');
  await turn();
  assert.deepEqual(f.paste.at(-1),[5,'明天吧']);
  assert.deepEqual(f.failures,[]);
}
for(const fatal of ['cloud-key','cloud-quota']) {
  const f=fixture();
  f.add(1);f.add(2);f.add(3);
  await turn();
  f.started[1].reject(Object.assign(Error('denied'),{fatal}));
  await turn();
  f.started[0].resolve('late');
  f.add(4);
  await turn();
  assert.deepEqual(f.failures,[fatal]);
  assert.deepEqual(f.paste,[]);
  assert.equal(f.started.length,2);
}
for(const times of [[20,20,5,.02],[1,1,1,1,1,1]]) {
  const f=fixture();
  for(const [i,secs] of times.entries()){f.add(i,secs);await turn();}
  assert.deepEqual(f.failures,['cloud-slow']);
  assert.equal(f.started.length,2);
  for(const job of f.started)job.resolve('ignored');
  await turn();
  assert.deepEqual(f.paste,[]);
}
{
  const f=fixture();
  f.add(0);f.abort();
  await turn();
  assert.equal(f.started.length,0);
  f.add(1);
  await turn();
  assert.equal(f.started.length,0);
}
{
  const f=fixture();
  f.add(1);f.add(2);f.add(3);
  await turn();f.abort();
  f.started[0].reject(Error('interrupted'));
  f.started[1].resolve('stale');
  await turn();
  assert.deepEqual(f.failures,[]);
  assert.deepEqual(f.paste,[]);
  assert.equal(f.started.length,2);
}
console.log('PASS two concurrent call transcriptions, FIFO corrections, abort, rate limits and backlog bounds');
