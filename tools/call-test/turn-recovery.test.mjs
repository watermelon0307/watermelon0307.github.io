// False onsets near the end of the turn are replayed against the actual
// client. An explicit clock keeps the ordering exact, including zero delay.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

let now=10000;
const timers=new Map();
function tick(delta) {
  const end=now+delta;
  for(;;) {
    const [f,when]=[...timers.entries()].sort((a,b)=>a[1]-b[1])[0]||[];
    if(!f||when>end)break;
    timers.delete(f);now=when;f();
  }
  now=end;
}
const scope={
  AbortController,navigator:{},document:new EventTarget(),performance:{now:()=>now},clearInterval,
  Audio:class {pause(){}},
  setTimeout(fn,delay){timers.set(fn,now+delay);return fn},
  clearTimeout(fn){timers.delete(fn)},
  localStorage:{getItem(){return null}},
};
scope.window=scope;
for(const name of ["language","rhythm","sense","webrtc"]) {
  runInNewContext(readFileSync(new URL("../../os/call-"+name+".js",import.meta.url),"utf8"),scope);
}

function fixture() {
  const lines=[],packets=[];
  const c=new scope.WarmthRTC.Call({
    id:"call",engine:"socket",ch:{id:"actor",name:"小川"},
    x:{line(){},mine(){},mic(){}},notify(){},failed:assert.fail,
    store:{append(who,text){lines.push([who,text])}}
  });
  c.connected=true;
  c.channel={readyState:"open",send:v=>packets.push(JSON.parse(v)),close(){}};
  const begin=id=>c.event({type:"input_audio_buffer.speech_started",item_id:id});
  const end=id=>{
    c.event({type:"input_audio_buffer.speech_stopped",duration:435,item_id:id});
    c.event({type:"input_audio_buffer.committed",item_id:id});
  };
  const final=(id,text)=>c.event({type:"conversation.item.input_audio_transcription.completed",item_id:id,transcript:text});
  const say=(id,text)=>{begin(id);end(id);final(id,text)};
  const grants=()=>packets.filter(p=>p.type==="response.create").length;
  const close=()=>{c.close();tick(20000);assert.equal(timers.size,0)};
  return {c,begin,end,final,say,grants,lines,close};
}

const question="今天要去哪裡？";
for(const reversed of [false,true]) {
  const f=fixture();
  f.begin("a");f.end("a");
  if(!reversed)f.final("a",question);
  f.say("b","[cough]");
  if(reversed)f.final("a",question);
  assert.equal(f.grants(),0);
  tick(600);
  assert.equal(f.grants(),1);
  assert.deepEqual(f.lines,[["user",question]]);
  assert.equal(f.c.fragments.length,0);
  f.close();
}
for(const text of ["等等，我還沒說完","我今天想去……","想一下，然後就是……","算了，不用了","我在想"]) {
  const f=fixture();
  f.say("a",question);f.say("b",text);f.say("c","[cough]");
  tick(1000);
  assert.equal(f.grants(),0,text);f.close();
}
for(const action of ["mute","cancel","missing","timeout","other","disconnected"]) {
  const f=fixture();
  f.say("a",question);
  f.begin("b");
  if(action==="mute")f.c.setMute(true);
  if(action==="cancel")f.c.cancelPending();
  if(action==="timeout")tick(3200);
  if(action==="disconnected")f.c.close();
  f.end("b");
  f.final("b",action==="other"?"媽媽，等一下。":action==="missing"?"":"咳嗽");
  tick(1200);
  assert.equal(f.grants(),0,action);f.close();
}
{
  const f=fixture();
  f.say("a",question);f.say("b","咳嗽");f.say("c","啊不對，是明天。");
  tick(800);
  assert.equal(f.grants(),1);
  assert.deepEqual(f.lines,[["user",question+" 啊不對，是明天。"]]);
  f.close();
}
console.log("✓ Recover exactly one interrupted question after brief noise. Respect opt-out, stale and reordered turns.");
