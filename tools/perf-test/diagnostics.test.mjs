// Exercise production instrumentation around real Response and streaming APIs.
// Fixture adapters deliberately fail, cancel and report usage; never bill or
// connect to a model. Other suites test the full UI and HTTP stream.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
const bundle=read('index.app.js');
function extract(start,end) {
  const a=bundle.indexOf(start), b=bundle.indexOf(end,a);
  assert.ok(a!==-1 && b>a);
  return bundle.slice(a,b);
}
const hidden='never-record-this';
let now=0;
const document={documentElement:{toggleAttribute(){}},addEventListener(){}};
const window={document,addEventListener(){},dispatchEvent(){}};
const env=vm.createContext({window,document,localStorage:{getItem:()=>null},navigator:{},CustomEvent,
  matchMedia:()=>({matches:false}),performance:{now:()=>now},Request,URL,AbortController,rKA:'https://example.invalid'});
vm.runInContext(read('os/fluid.js'),env);
const stats=env.WarmthFluid=window.WarmthFluid;
const readCalls=vm.runInContext(extract('function ywLocalReads(','function lKA(')+';ywLocalReads',env);
const model=vm.runInContext(extract('const ywScopes =',', ywOn = (c) =>')+
  ';({ywReg,ywUnreg,'+extract('  metered(A) {','  quirks =')+'})',env);
const snapshot=()=>JSON.parse(JSON.stringify(stats.snapshot()));
assert.equal(snapshot().vitals,undefined);
assert.equal(snapshot().models,undefined);
assert.equal(snapshot().requests,undefined);
// No User Timing, missing phases or inconsistent order must never become
// made-up zeroes, negative numbers or a failure to render diagnostics.
assert.equal(snapshot().startup,undefined);
stats.note('home',120);
assert.equal(snapshot().startup,undefined);
const boot={lock:60,save:61,engine:72,app:80,ready:101};
env.performance.getEntriesByName=(name,type)=>{
  assert.equal(type,'mark');
  const step=name.slice('warmth:boot:'.length);
  return step in boot ? [{startTime:boot[step],detail:hidden},{startTime:9999}] : [];
};
assert.deepEqual(snapshot().startup,{scripts:60,lock:1,read:11,dependencies:8,initialize:21,desktop:19});
boot.app=50;
assert.equal(snapshot().startup,undefined);
boot.app=NaN;
assert.equal(snapshot().startup,undefined);
delete boot.app;
assert.equal(snapshot().startup,undefined);
env.performance.getEntriesByName=()=>{throw new Error(hidden);};
assert.equal(snapshot().startup,undefined);
delete env.performance.getEntriesByName;
let calls=0,reply,handlers=[];
const local=readCalls({fetch(){calls++;return reply();}});
const path='/api/conversations/'+hidden+'/messages?search='+hidden;
reply=()=>new Promise(resolve=>handlers.push(resolve));
const pair=[local(path,{},'GET'),local(path,{},'GET')];
assert.equal(calls,1);
now+=100;
handlers.shift()(new Response('two independent bodies'));
assert.deepEqual(await Promise.all(pair.map(p=>p.then(r=>r.text()))),['two independent bodies','two independent bodies']);
reply=()=>{now+=20;return new Response('no',{status:503});};
assert.equal((await local('/api/angel/posts',{},'GET')).status,503);
reply=()=>{now+=60;return Promise.reject(new Error(hidden));};
await assert.rejects(local(path,{},'GET'),/never-record/);
reply=()=>{now+=500;return Promise.reject(new DOMException(hidden,'AbortError'));};
await assert.rejects(local(path,{},'GET'),{name:'AbortError'});
reply=()=>{now+=20;throw new Error(hidden);};
assert.throws(()=>local('/api/'+hidden,{},'GET'),/never-record/);
const results=snapshot().requests;
assert.deepEqual([results.n,results.ok,results.failed,results.cancelled,results.success],[5,1,3,1,25]);
assert.deepEqual(results.latency,{n:4,mean:50,p50:20,p75:60});
assert.equal(results.groups.find(g=>g.group==='inbox').n,3);
assert.equal(results.groups.find(g=>g.group==='social').failed,1);
assert.equal(results.groups.find(g=>g.group==='other').failed,1);
assert.equal(snapshot().merged,1);
console.log('✓ Coalesced calls, synchronous and HTTP errors, cancellations, mean and P75');
// Classifying a write does not turn on read coalescing. Keys, device
// names, chat identifiers, queries and bodies never become metric names.
const beforeWrite=calls;
reply=()=>new Response('ok');
const post=(name,init={})=>local('/api/'+name,{method:'POST',...init},'POST');
const pendingVoice=Promise.all([post('stt?file='+hidden),post('stt?file='+hidden)]);
assert.equal(calls,beforeWrite+2);
now+=75;
await pendingVoice;
reply=()=>{now+=75;return new Response('ok');};
await post('conversations/'+hidden+'/messages',{body:hidden});
await post('calls/'+hidden+'/say',{body:hidden});
await post('calls/'+hidden+'/answer');
await post('calls',{body:hidden});
await post('calls/'+hidden+'/subtitle');
await post('stt/'+hidden);
await local('/api/stt',{},'GET');
const unreadStream=new ReadableStream();
reply=()=>{now+=123;return new Response(unreadStream);};
const audioStart=await post('tts',{body:hidden});
assert.equal(audioStart.bodyUsed,false);
await audioStart.body.cancel();
reply=()=>{now+=910;return new Response(null,{status:499});};
assert.equal((await post('tts')).status,499);
assert.equal((await post('calls')).status,499);
reply=()=>{now+=101;return new Response(null,{status:502});};
await post('stt');
const labels=Object.fromEntries(snapshot().requests.groups.map(g=>[g.group,g]));
assert.deepEqual([labels.stt.n,labels.stt.ok,labels.stt.failed,labels.stt.latency.p75],[3,2,1,101]);
assert.deepEqual([labels.tts.n,labels.tts.cancelled,labels.tts.success,labels.tts.latency.mean],[2,1,100,123]);
assert.deepEqual([labels.callReply.n,labels.callReply.ok,labels.callReply.cancelled,labels.callReply.latency.mean],[4,3,1,75]);
assert.equal(labels.messageWrite.n,1);
assert.equal(labels.other.n,4);
assert.equal(snapshot().merged,1);
assert.doesNotMatch(JSON.stringify(snapshot()),/never-record|example.invalid/);
console.log('✓ HTTP 499, transcription, synthesis headers, call turns and sends, no stream consumption');

const usage=[];
model.usageSink=item=>usage.push(item);
const received=[];
const config={purpose:'chat',messages:[],system:hidden};
const hooks={onUsage:u=>received.push(u)};
const provider=fn=>model.metered({model:hidden,name:hidden,stream:fn});
const chunks=[];
const stream=provider(async (req,onChunk,callbacks)=>{
  now+=33;
  onChunk('');
  onChunk(' \n　');
  now+=50;
  onChunk('甲');
  callbacks.onUsage({input:27,output:2,cacheRead:4});
  callbacks.onUsage({input:3,output:1});
  now+=14;
  onChunk('乙');
  return '甲乙';
});
for(let k=0;k<2;k++)assert.equal(await stream.stream(config,s=>chunks.push(s),hooks),'甲乙');
assert.deepEqual(chunks,['',' \n　','甲','乙','',' \n　','甲','乙']);
assert.equal(received.length,4);
assert.equal(usage.length,2);
assert.deepEqual({...usage[0].reported},{input:30,output:3,cacheRead:4,cacheWrite:0});
const short=provider(async(req,next,callbacks)=>{
  now+=5;
  next('短');
  const ctrl=model.ywReg(null,hidden);
  ctrl.abort();
  model.ywUnreg(ctrl,callbacks);
  return '短';
});
assert.equal(await short.stream(config,()=>{}),'短');
const failed=provider(async(_req,_next,callbacks)=>{
  callbacks.onUsage({input:5,output:1});
  throw new Error(hidden);
});
await assert.rejects(failed.stream(config,()=>{}),/never-record/);
assert.equal(usage.length,4);
assert.equal(usage.at(-1).reported.input,5);
const silent=provider(async()=>hidden);
await silent.stream({...config,signal:AbortSignal.abort()});
await silent.stream({...config,purpose:'summary'});
const m=snapshot().models;
assert.deepEqual([m.n,m.ok,m.failed,m.cancelled,m.success],[5,2,1,2,66.67]);
assert.deepEqual(m.tokens,{n:3,input:65,output:7});
assert.equal(m.first.n,3);
assert.equal(m.first.p50,83);
assert.deepEqual(m.adapters.map(a=>a.adapter),[2,1,3,4]);
assert.equal(m.adapters[0].tokens,null);
assert.equal(m.adapters[0].success,null);
assert.equal(m.adapters[1].ok,2);
assert.equal(m.adapters[2].first,null);
assert.doesNotMatch(JSON.stringify(snapshot()),/never-record|example.invalid|甲乙/);
console.log('✓ Real metering callbacks unchanged, single TTFT, failed usage, partial cancel, anonymous ranking');

// Whitespace-only replies, and a provider callback after cancellation,
// cannot supply the first text of a turn. Neither changes the callbacks,
// adapter-local usage accounting, or a partial answer delivered earlier.
const firstCount=snapshot().models.first.n;
const gap=provider(async(_request,next)=>{
  now+=3;
  next(' \t');
  now+=4;
  next('\n');
  return ' \t\n';
});
const kept=[];
assert.equal(await gap.stream(config,p=>kept.push(p)),' \t\n');
assert.deepEqual(kept,[' \t','\n']);
const afterStop=new AbortController();
const late=provider(async(_request,next)=>{
  afterStop.abort();
  now+=8;
  next('遲到');
  return '遲到';
});
await late.stream({...config,signal:afterStop.signal},p=>kept.push(p));
assert.equal(kept.at(-1),'遲到');
assert.equal(snapshot().models.first.n,firstCount);
assert.equal(snapshot().models.cancelled,m.cancelled+1);
assert.doesNotMatch(JSON.stringify(snapshot()),/遲到/);
console.log('✓ Leading whitespace and post-cancel chunks are not first text');

const r={name:hidden};
for (let j=0;j<300;j++){
  stats.apiResult(hidden,4,'ok');
  stats.modelCall(r,7,null,{input:-1,output:hidden},'ok');
}
stats.modelCall(hidden,4,1,{},'ok');
stats.modelCall(r,NaN,3,{},'ok');
stats.apiResult(hidden,-2,'failed');
stats.apiResult(hidden,9,hidden);
const s=snapshot();
assert.equal(s.requests.n,240);
assert.equal(s.models.n,240);
assert.equal(s.requests.success,100);
assert.equal(s.models.first,null);
assert.equal(s.models.tokens,null);
assert.equal(s.models.adapters.length,1);
assert.doesNotMatch(JSON.stringify(s),/never-record/);
env.WarmthFluid=window.WarmthFluid={note(){throw Error('ignored');},modelCall(){throw Error('ignored');}};
reply=()=>new Response('preserved');
assert.equal(await (await local(path,{},'GET')).text(),'preserved');
assert.equal(await stream.stream(config,()=>{},hooks),'甲乙');
await assert.rejects(failed.stream(config,()=>{}),/never-record/);
console.log('✓ 240 sample cap, fixed labels, invalid data excluded, diagnostics cannot break chat');
