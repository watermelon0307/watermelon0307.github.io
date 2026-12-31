// No microphone, fixtures, network or provider credentials.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const read=name=>readFileSync(new URL("../../os/"+name,import.meta.url));
const module=await WebAssembly.compile(read('call-end.wasm'));
assert.deepEqual(WebAssembly.Module.imports(module).map(i=>i.name),["log"]);
assert.ok(read("call-end.wasm").length<22*1024);
const model=new WebAssembly.Instance(module,{env:Math}).exports;
const input=new Float32Array(model.memory.buffer,model.init(),516);
assert.equal(model.predict(),0);
for(let t=0;t<119;t++){
  for(let i=0;i<input.length;i++)input[i]=Math.cos((i+4*t)*.1)**4;
  model.feed();
}
assert.ok(Number.isFinite(model.predict())&&model.predict()!==0);
model.reset();
assert.ok(input.every(v=>v===0));
assert.equal(model.predict(),0);
for(let i=0;i<120;i++)model.feed();
assert.equal(model.predict(),0);

const calls=[],events=[],base="https://warmth.invalid/os/";
const self={location:{href:base+"call-vad-worker.js"},close:assert.fail};
const context={WebAssembly,self,URL,performance,postMessage:m=>events.push({...m}),
  fetch:async(url,options)=>{
    const path=url.href.slice(base.length);
    assert.equal(url.href,base+path);
    assert.equal(options.mode,"same-origin");assert.equal(options.credentials,"omit");
    assert.equal(options.redirect,"error");
    calls.push(path);
    return new Response(read(path));
  }};
const run=code=>runInNewContext(code,context);
const send=data=>self.onmessage({data:{epoch:0,turn:1,...data}});
async function until(s){
  for(let i=0;i<200;i++){
    if(run(s))return;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.fail(s);
}
run(read('call-vad-worker.js').toString());
await until("!!engine");
assert.deepEqual(calls,["call-vad.wasm"]);
send({mode:16});
await until("!!edge");
assert.deepEqual(calls,["call-vad.wasm","call-end.wasm"]);
// Controlled prediction boundary after exercising the actual binary.
run("let feeds=0,resets=0,value=-3;edge.model={feed(){feeds++},reset(){resets++},predict(){return value}}");
const audio=new Float32Array(320).fill(.015);
for(let i=1;i<=30;i++)send({seq:i,audio});
send({pause:1});
assert.equal(run("feeds"),0);
send({mode:32});
const port={postMessage(){},close(){this.closed=true;}};
send({port});
for(let seq=1;seq<=30;seq++)port.onmessage({data:{seq,audio}});
assert.ok(run("feeds")>=18);
send({pause:2,turn:0});send({pause:3,epoch:-1});
for(const value of ["-2.9","NaN","Infinity","-Infinity","0"]){
  run("value="+value);send({pause:4});
}
assert.ok(!port.closed);
assert.equal(events.filter(e=>e.continuing).length,0);
run("value=-3");
send({pause:5});
assert.deepEqual(events.filter(e=>e.continuing),[{epoch:0,turn:1,pause:5,continuing:true}]);
port.onmessage({data:{seq:39,audio}});
assert.equal(events.at(-1).continuing,false);
send({reset:true,epoch:1});
assert.ok(run("resets>=2&&edge===null")&&port.closed);

let worker;
const ui={navigator:{},URL,WebAssembly,performance,document:{addEventListener(){},currentScript:{src:base+"call-sense.js"}},
 Worker:class {constructor(){worker=this;}postMessage(m){this.last=m;}terminate(){this.dead=true;}}};
ui.window=ui;
for(const name of ['language','rhythm','sense'])runInNewContext(read('call-'+name+'.js').toString(),ui);
const V=ui.WarmthVoiceSense;
const gate=new V.QuietGate();
const capture={detector:()=>.83,releaseDetector(){}};
const frame=(active,opts={})=>gate.push(audio,16000,.02,active,false,true,capture,{...V.defaults,...opts});
const back=data=>worker.onmessage({data});
frame(false);
back({ready:true});
back({reset:true,epoch:worker.last.epoch});
frame(false);
assert.equal(gate.activity.mode,16);
frame(true);
assert.equal(gate.activity.mode,32);
gate.observeTurn(80,280);
gate.observeTurn(60,620);
assert.equal(worker.last.pause,undefined);
gate.observeTurn(80,620);
const stale={...worker.last,continuing:true};
assert.ok(Number.isInteger(stale.pause));
gate.observeTurn(120,620);
assert.equal(stale.pause,worker.last.pause);
gate.observeTurn(0,640);gate.observeTurn(80,640);
back(stale);
assert.equal(gate.finishTurn(true),null);
gate.observeTurn(80,660);
back({...worker.last,continuing:true});
assert.equal(gate.finishTurn(false),null);
gate.observeTurn(80,700);
back({...worker.last,continuing:true});
const turnHint=gate.finishTurn(true);
assert.ok(turnHint.continuing);
assert.equal(gate.finishTurn(true),null);
for(const setting of ["semantic","patience","prosody"]){
  frame(true,{[setting]:false});assert.equal(gate.activity.mode,0);
}
gate.close();
const sample="我今天去學校了。";
const meta={voicedMs:860,endpoint:true,turnHint};
const normal=V.decide(sample,{...meta,turnHint:null},{quiet:100});
const patient=V.decide(sample,meta,{quiet:100});
assert.equal(patient.action,"reply");assert.equal(patient.wait,380);
assert.ok(patient.wait>normal.wait);
assert.equal(V.decide(sample,meta,{quiet:630}).wait,0);
for(const k of ["nonverbal","semantic","patience","prosody"]){
  const prefs={...V.defaults,[k]:false};
  assert.equal(V.decide(sample,meta,{quiet:100},prefs).wait,V.decide(sample,{...meta,turnHint:null},{quiet:100},prefs).wait);
}
for(const t of ["你覺得怎麼樣？","等一下，我還沒說完。","喔，我想一下……","先不用。","我今天想去……","How are you?","ちょっと待って","[咳嗽]"]){
  const expected=V.decide(t,{...meta,turnHint:null});
  assert.deepEqual(V.decide(t,meta),expected);
}
console.log("✓ One optional grace period per tentative pause. No replay across resets, speech, override or model loss.");
