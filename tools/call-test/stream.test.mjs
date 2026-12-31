// Real local speech fixtures from WARMTH FM (clean synthesized narration).
// No provider, voice enrollment, files written, permissions or network.
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const env={window:{},URL,document:{currentScript:{src:"https://warmth.invalid/os/call-stream.js"}},btoa,atob};
vm.runInNewContext(readFileSync(new URL("../../os/call-stream.js",import.meta.url),"utf8"),env);
const {Endpoint,encode}=env.window.WarmthVoiceLink;
function check(x,rate=24000,opts={}) {
  const meter=new Endpoint(),len=rate/50,events=[];
  let raised,voiced=0,charge=0,tt=performance.now();
  for(let i=0;i<=x.length+rate;i+=len) {
    const frame=x.subarray(i,i+len);
    const action=meter.push(frame.length===len?frame:new Float32Array(len),rate,opts);
    if(action==="start") raised=i/rate-.04;
    if(["split","drop","commit"].includes(action)) {
      assert.ok(raised!==undefined);
      events.push({action,start:raised,end:(i+len)/rate,ms:meter.voiced,quiet:meter.quiet});
      if(action!=="drop")voiced+=meter.voiced;
      raised=undefined;
      meter.reset();
    }
  }
  charge=performance.now()-tt;
  return {events,voiced,charge};
}
// Resampling has the same duration, packet size, zero and signed range
// on low-rate headsets, CD, browser default and studio capture clocks.
for(const rate of [8000,16000,22050,24000,32000,44100,48000,96000]) {
  const n=rate/50;
  for(const [amp,sample] of [[0,0],[.5,16384],[-.5,-16384],[1.2,32767],[-1.2,-32768]]) {
    const a=new Float32Array(n).fill(amp);
    const frame=Buffer.from(encode(a),"base64");
    assert.equal(frame.length,960);
    for(let j=0;j<480;j++)assert.equal(frame.readInt16LE(j*2),sample);
  }
}
const tone=(s,f)=>Float32Array.from({length:24000*s},(_,i)=>Math.sin(2*Math.PI*f*i/24000)*.08);
assert.equal(check(tone(10,370)).events.length,0);
assert.equal(check(tone(10,490)).events.length,0);
let rn=14;
const random=()=>((rn=Math.imul(1664525,rn)+1013904223>>>0)/4294967296-.5);
const noisy=Float32Array.from({length:24000*6},()=>.05*random());
assert.equal(check(noisy).voiced,0);
const keys=new Float32Array(24000*7);
for (let i=0;i<keys.length;i+=4800)keys.set(noisy.subarray(i%18000,i%18000+340),i);
assert.equal(check(keys).voiced,0);
const wav=i=>{
  const b=readFileSync(new URL("../../docs/angel-fm-takes/letter-"+i+".wav",import.meta.url));
  assert.equal(b.toString("ascii",0,4),"RIFF");
  const f=b.indexOf("fmt ")+8;
  assert.equal(b.readUInt16LE(f),1);assert.equal(b.readUInt16LE(f+2),1);
  assert.equal(b.readUInt32LE(f+4),24000);assert.equal(b.readUInt16LE(f+14),16);
  const offset=b.indexOf("data")+8;
  return Float32Array.from({length:b.readUInt32LE(offset-4)/2},(_,j)=>b.readInt16LE(offset+j*2)/32768);
};
let duration=0,total=0,charge=0;
for(let i=1;i<=4;i++) {
  const x=wav(i),normal=check(x);
  duration+=x.length/24;charge+=normal.charge;total+=normal.voiced;
  const soft=check(x.map(v=>v*.33+.006*random()));
  const continuous=check(x,24000,{kind:"open"}),question=check(x,24000,{kind:"question"});
  const count=normal.events.filter(v=>v.action==="commit").length;
  if (process.env.FULL==="1")console.log(JSON.stringify({i,count,normal,soft:soft.voiced}));
  assert.ok(count>=3&&count<24);
  assert.ok(normal.voiced>4200&&normal.voiced<x.length/24);
  assert.ok(soft.voiced>normal.voiced*.68);
  assert.ok(question.events.every(x=>x.quiet===180));
  assert.ok(continuous.events.every(x=>x.quiet===620));
  assert.ok(continuous.events.length<=normal.events.length);
}
console.log("✓ 20 ms PCM across eight rates. No turns for sustained tones, broadband noise or brief taps.");
console.log(JSON.stringify({msInput:Math.round(duration),msVoiced:total,msCPU:Math.round(charge)}));

// A brief high posterior can still be a non-verbal sound. Giving up the
// answer has a separate threshold from the provisional speaker mute.
const overlap=new Endpoint();
const speaker=Float32Array.from({length:480},(_,i)=>.04*(Math.sin(2*Math.PI*190*i/24000)+Math.sin(2*Math.PI*380*i/24000)));
// A worker may miss a few frames even while the other end is silent.
// Keep the same pre-roll and wait for evidence or a genuine outage.
for(const returns of ["negative","speech","outage"]){
  const ep=new Endpoint();
  const g=ep.quietGate={score:.1,pending:false,push(){return false;}};
  const feed=()=>ep.push(speaker,24000,{playing:false,prefs:{nonverbal:true}});
  for(let k=0;k<8;k++)assert.equal(feed(),"");
  g.pending=true;g.score=null;
  for(let k=0;k<5;k++)assert.equal(feed(),"");
  g.pending=false;
  if(returns!=="outage")g.score=returns==="negative"?.1:.98;
  assert.equal(feed(),returns==="negative"?"":"start");
}
const gate=overlap.quietGate={push(){return false;},score:.3};
const playing=()=>overlap.push(speaker,24000,{playing:true});
for(let i=0;i<6;i++)assert.equal(playing(),"");
gate.score=null;gate.pending=true;
for(let i=0;i<4;i++)assert.equal(playing(),"");
gate.pending=false;gate.score=.96;
assert.equal(playing(),"start");
for(let i=0;i<4;i++)playing();
assert.equal(overlap.confirmed,false);
gate.score=.995;
for(let i=0;i<11;i++)playing();
assert.equal(overlap.confirmed,false);
playing();
assert.equal(overlap.confirmed,true);
overlap.reset();
assert.equal(overlap.confirmed,false);
gate.score=null;
for(let i=0;i<41;i++)playing();
assert.equal(overlap.confirmed,false);
for(let i=0;i<3;i++)playing();
assert.equal(overlap.confirmed,true);
console.log("✓ Provisional silence, sustained confirmation, reset and acoustic-only fallback");

// The 32 ms network and 20 ms energy envelope may be out of phase.
// Model evidence can arrive while the envelope is already silent.
{
  function brief({score,lag=0,recent=true,pending=true,flat=false}){
    const meter=new Endpoint(),events=[];
    const gate=meter.quietGate={push(){return false;},score:null,pending,overlap:{recent}};
    const silence=new Float32Array(speaker.length);
    const envelope=[.23,.54,.76,.9,1,.96,.88,.66];
    for(let i=0;i<38;i++){
      gate.score=i===envelope.length-1+lag?score:null;
      const frame=i<envelope.length?speaker.map(x=>x*(flat?1:envelope[i])):silence;
      const action=meter.push(frame,24000,{playing:true});
      if(action==="start"||action==="commit"||action==="drop")events.push(action);
      assert.equal(meter.confirmed,false);
      if(action==="commit"||action==="drop")break;
    }
    return events;
  }
  const expected=["start","commit"];
  assert.deepEqual(brief({score:.97,lag:5}),expected);
  assert.deepEqual(brief({score:.97,lag:6}),[]);
  assert.deepEqual(brief({score:.6,recent:true}),expected);
  assert.deepEqual(brief({score:.6,recent:false}),[]);
  assert.deepEqual(brief({score:.6,flat:true}),[]);
  assert.deepEqual(brief({score:null}),[]);
  assert.deepEqual(brief({score:.25}),[]);
  // Four voiced frames, a loud flat peak excluded by the energy gate,
  // then four more on the same syllable. The neural score crosses its
  // threshold during that single peak.
  const vowel=new Endpoint(),heard=[];
  const peakGate=vowel.quietGate={push(){return false;},score:.1};
  const sine=Float32Array.from(speaker,(v,i)=>.13*Math.sin(2*Math.PI*i/120));
  for(let i=0;i<36;i++){
    peakGate.score=i<4?.4:.99;
    const chunk=i===4?sine:speaker.map(x=>i<9?x*(1-Math.abs(i-4)*.17):0);
    const action=vowel.push(chunk,24000,{playing:true});
    if(action==="start"||action==="commit"||action==="drop")heard.push(action);
    if(action==="commit"||action==="drop")break;
  }
  assert.deepEqual(heard,expected);
  assert.equal(vowel.voiced,160);
  assert.equal(vowel.confirmed,false);
  // A detector that has stopped answering can also switch over to the
  // normal energy gate mid-vowel. Keep just the existing onset evidence.
  const meter=new Endpoint(),tokens=[];
  const g=meter.quietGate={push(){return false;},score:null,pending:true};
  for(let i=0;i<38;i++){
    g.pending=i<7;
    const action=meter.push(speaker.map(x=>i<8?x*(1-i*.08):0),24000,{playing:true});
    if(["start","commit","drop"].includes(action))tokens.push(action);
    if(action==="commit"||action==="drop")break;
  }
  assert.deepEqual(tokens,expected);
  console.log("✓ Recovered late speech evidence and worker stalls without treating silence as speech or granting an interruption");
}

// Model time advances through a short acknowledgement. The hearing
// clock must not. Include an old onended that arrives after rescheduling.
{
  const nodes=[];
  const connectable=()=>({connect(x){return x;},disconnect(){this.disconnected=true;}});
  const ac={
    currentTime:0,
    createGain:()=>({...connectable(),gain:{value:0}}),
    createAnalyser:connectable,
    createBuffer:(_,n,rate)=>({sampleRate:rate,duration:n/rate,getChannelData:()=>new Float32Array(n)}),
    createBufferSource(){
      const obj={...connectable(),start(start,offset){this.startAt=start;this.at=offset;},stop(){this.stopped=true;}};
      nodes.push(obj);return obj;
    }
  };
  const {Playout}=env.window.WarmthVoiceLink;
  const done=[],player=new Playout(ac,row=>done.push(row));
  const packet={item_id:"audio",content_index:1,delta:Buffer.alloc(12000).toString("base64")};
  const row={};
  player.enqueue(row,packet,true);
  player.enqueue(row,packet,true);
  assert.equal(nodes.length,2);
  const old=nodes[0].onended;
  ac.currentTime=nodes[0].startAt+.125;
  player.hold();player.hold();
  assert.equal(player.played,.125);
  assert.ok(nodes.every(n=>n.stopped&&n.disconnected));
  ac.currentTime+=5;
  player.enqueue(row,packet,true);
  assert.equal(nodes.length,2);
  player.resume();player.resume();
  assert.equal(nodes.length,5);
  assert.equal(nodes[2].at,.125);
  assert.equal(nodes[3].startAt,nodes[2].startAt+.125);
  assert.equal(nodes[4].at,0);
  old();
  assert.equal(player.queue.length,3);
  ac.currentTime=nodes[3].startAt+.105;
  player.hold();
  ac.currentTime+=1;
  assert.equal(player.stop().audio_end_ms,355);
  assert.equal(player.queue.length,0);
  assert.equal(done.length,0);
  player.enqueue(row,packet,true);
  player.hold();
  row.done=true;
  player.finish(row);
  assert.equal(done.length,0);
  player.resume();
  nodes.at(-1).onended();
  assert.deepEqual(done,[row]);
  player.close();
  console.log("✓ Paused PCM, late blocks, stale callbacks, sample offsets, and heard-time truncation");
}
