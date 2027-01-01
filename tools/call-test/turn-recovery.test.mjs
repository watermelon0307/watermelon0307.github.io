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
  AbortController,URL,navigator:{},document:Object.assign(new EventTarget(),{currentScript:{src:"https://test.invalid/os/call-stream.js"}}),performance:{now:()=>now},clearInterval,
  Audio:class {pause(){}},
  setTimeout(fn,delay){timers.set(fn,now+delay);return fn},
  clearTimeout(fn){timers.delete(fn)},
  localStorage:{getItem(){return null}},
};
scope.window=scope;
runInNewContext(readFileSync(new URL("../../yw-call-turn.js",import.meta.url),"utf8"),scope);
for(const name of ["language","rhythm","sense","stream","webrtc"]) {
  runInNewContext(readFileSync(new URL("../../os/call-"+name+".js",import.meta.url),"utf8"),scope);
}

function fixture(engine="socket") {
  const lines=[],packets=[];
  const c=new scope.WarmthRTC.Call({
    id:"call",engine,ch:{id:"actor",name:"小川"},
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
  return {c,begin,end,final,say,grants,lines,packets,close};
}

// Resume carries text from this link only. Turning it off at any
// point, even during reconnection, must erase the expanded selection.
for (const engine of ["socket","webrtc"]){
  const {c,grants,close}=fixture(engine);
  const past=(who,text)=>{
    const row=c.slot(who,"row-"+n++);
    row.frame="private image";row.note="private note";
    c.finish(row,text);
  };
  let n=0;
  for(let i=0;i<8;i++){past("user","before consent");past("char","earlier");}
  const allow=enabled=>{
    c.sense.configure({...c.sense.prefs,resumeTopics:enabled});
    c.configure();
  };
  assert.equal(c.reconnectText().length,6);
  assert.equal(c.topics.length,0);
  allow(true);
  past("user","旅行の予定");past("char","どこに行く？");
  past("user","うちの猫はソラです。");past("char","ソラ、いい名前ですね。");
  for(let i=0;i<13;i++){past("user","散步"+i);past("char","河堤"+i);}
  past("user","How about the cat?");past("char","On the train?");
  const replay=c.reconnectText(),body=JSON.stringify(replay);
  assert.ok(replay.length>6&&replay.length<=12);
  assert.match(body,/うちの猫はソラです/);
  assert.doesNotMatch(body,/before consent|private/);
  assert.equal(JSON.stringify(replay.slice(-6)),JSON.stringify(c.recent));
  assert.equal(grants(),0);
  c.connected=false;
  allow(false);
  assert.equal(c.topics.length,0);
  allow(true);
  assert.equal(c.reconnectText().length,6);
  past("user","after re-enable");
  close();
  assert.equal(c.topics.length+c.recent.length,0);
}

// Explicit speed changes take effect in the same call. The role and
// existing audio output must not be reconfigured after speech starts.
for (const engine of ["webrtc","socket"]){
  const {c,packets,grants,close}=fixture(engine);
  const original=scope.localStorage.getItem;
  for (const [mode,effort,cap] of [["natural","low",768],["flash","minimal",384],["studio","low",1536],["natural","low",768]]){
    scope.localStorage.getItem=k=>k==="warmth.local.call.mode"?mode:null;
    const settings=scope.WarmthRTC.config(c.ch,"",c.sense.prefs,engine);
    assert.equal(settings.reasoning.effort,effort);
    assert.equal(settings.max_output_tokens,cap);
    c.configure();
    const {type,session}=packets.at(-1);
    assert.equal(type,"session.update");
    assert.equal(session.reasoning.effort,effort);
    assert.equal(session.max_output_tokens,cap);
    assert.equal(session.audio.output,undefined);
    assert.equal(!!session.audio.input.turn_detection,engine==="socket");
    assert.equal(grants(),0);
  }
  scope.localStorage.getItem=original;
  close();
}

// Text can arrive exactly as a local onset or server VAD starts.
// It supersedes the unfinished speech; a late event cannot speak twice.
for(const local of [false,true]){
  const f=fixture(local?"webrtc":"socket"),c=f.c;
  f.begin("before-typing");
  c.capture.local=local;
  assert.equal(c.typed("你好，請說日語。"),true);
  assert.equal(f.grants(),1);
  assert.equal(c.userSpeaking||c.sense.active,false);
  f.end("before-typing");f.final("before-typing","請說法語");
  tick(900);
  assert.equal(f.grants(),1);
  assert.deepEqual(f.lines,[["user","你好，請說日語。"]]);
  assert.equal(c.inputs.size,0);
  f.close();
}
// A turn cue must reach the response itself. Keep raw input in the
// conversation, never in a system message or a later response.
for(const [line,needle] of [["我今天真的超累。","具體細節"],["我講錯了。","更正的地方"],["可以講慢一點嗎？","放慢一點"]]){
  const f=fixture();
  f.say("current",line);
  tick(850);
  const output=f.packets.find(p=>p.type==="response.create")?.response?.instructions;
  assert.ok(output?.includes(needle),line);
  assert.ok(!output.includes(line));
  assert.ok(output.includes("未成年")&&output.includes("AI"));
  f.close();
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
// A duration cap may cut through the utterance or exactly at its end.
// Neither the transport boundary nor a fast transcript may decide this.
for(const step of ["end","continue","mute","close","open","pause","slow"]) {
  const f=fixture();
  f.begin("cut");
  f.c.inputs.get("cut").boundaryAt=now+420;
  f.end("cut");
  if(step==="slow")tick(800);
  f.final("cut",step==="open"?"我今天想去……":step==="pause"?"等一下，我還沒說完":question);
  if(step==="close"){f.close();continue;}
  if(step==="mute")f.c.setMute(true);
  if(step==="continue")f.begin("next");
  if(step!=="slow") {
    tick(410);
    assert.equal(f.grants(),0,step);
  }
  tick(850);
  if(step==="continue"){
    assert.equal(f.grants(),0);
    f.end("next");
    f.final("next","明天也可以嗎？");
    tick(1100);
    assert.equal(f.grants(),1);
    assert.deepEqual(f.lines,[["user",question+" 明天也可以嗎？"]]);
  } else {
    assert.equal(f.grants(),["end","slow"].includes(step)?1:0,step);
  }
  f.close();
}
// The next onset crossed the size cap but contributed no words. The
// transport guard released it, the semantic guard must make the decision.
for(const text of [question,"我今天想去……","我還沒說完","我在想"]) {
  for(const reversed of [false,true]) {
    const f=fixture();
    f.begin("cut");f.c.inputs.get("cut").boundaryAt=now+420;f.end("cut");
    if(!reversed)f.final("cut",text);
    f.begin("b");tick(680);assert.equal(f.grants(),0);
    f.end("b");f.final("b","[cough]");
    if(reversed)f.final("cut",text);
    tick(1100);
    assert.equal(f.grants(),Number(text===question),text);
    if(text===question)assert.deepEqual(f.lines,[["user",question]]);
    f.close();
  }
}
{
  const note=scope.YWTurn.cadence;
  const yes=text=>({who:"char",text});
  const rows=[yes("嗯，什麼時候？"),{who:"user",text:"明天。"},yes("嗯，真的要去車站嗎？")];
  assert.match(note(rows),/相同開場/);
  assert.match(note(rows),/連著問/);
  assert.doesNotMatch(note(rows),/車站|明天/);
  assert.equal(note(rows.slice(-2)),"");
  assert.equal(note(rows,"interpret"),"");
  assert.equal(note(rows.map(r=>({...r,who:"user"}))),"");
  assert.equal(note(rows.map(r=>({...r,partial:true}))),"");
  assert.equal(note([yes("Really?"),yes("Nice.")]),"");
  assert.match(note([yes("I see, what time?"),yes("I see, on the train.")]),/相同開場/);
  const f=fixture();
  f.c.recent=rows;
  f.c.grant(false,false,"接下來呢？");
  const prompt=f.packets.at(-1).response.instructions;
  assert.match(prompt,/連著問/);
  assert.doesNotMatch(prompt,/車站|明天/);
  f.close();
}

// A packet counter is cumulative. Sampling every two packets, or slow
// arrival during a pause, must not keep the receiver stuck on a weak link.
{
  const {c,close}=fixture("webrtc");
  let good=94,bad=6,source=12;
  const report=()=>new Map([[0,{type:"inbound-rtp",kind:"audio",ssrc:source,
    packetsReceived:good,packetsLost:bad,jitter:.011}]]);
  c.receiver={jitterBufferTarget:null};
  c.pc={getStats:async()=>report(),close(){}};
  c.sense.prefs.adapt=true;
  await c.quality();
  assert.equal(c.link.weak,true);
  assert.equal(c.receiver.jitterBufferTarget,65);
  for(let i=0;i<5;i++){
    good+=2;
    await c.quality();
    assert.equal(c.link.weak,i<4,"accumulate sparse received packets");
  }
  assert.equal(c.receiver.jitterBufferTarget,null);
  // Cover sparse negative and positive changes. A delayed packet can
  // decrement packetsLost. It must not manufacture a new loss on recovery.
  good+=3;bad--;await c.quality();
  good+=7;await c.quality();
  assert.equal(c.link.loss,0);
  good+=9;bad+=1;await c.quality();
  assert.equal(c.link.loss,10);
  assert.equal(c.link.weak,true);
  // A new inbound RTP stream or reset cannot inherit the old buffer.
  source++;good+=80;bad=0;await c.quality();
  assert.equal(c.link,null);
  assert.equal(c.receiver.jitterBufferTarget,null);
  good+=10;await c.quality();assert.equal(c.link.weak,false);
  good=1;await c.quality();assert.equal(c.link,null);
  good+=10;await c.quality();assert.equal(c.link.weak,false);
  const old=c.link;
  let resolveOld;
  c.pc.getStats=()=>new Promise(done=>resolveOld=done);
  const pending=c.quality();
  c.pc={getStats:async()=>report(),close(){}};
  good+=100;bad+=80;resolveOld(report());await pending;
  assert.equal(c.link,old,"ignore a late result from the previous connection");
  close();
}
// Probe sooner at start and on a weak link. Return to a slower cadence
// after recovery, and stop monitoring entirely when adaptation is disabled.
{
  const {c,close}=fixture("webrtc"),settle=()=>new Promise(setImmediate);
  let calls=0,slow;
  const stat=()=>new Map([[0,{type:"inbound-rtp",kind:"audio",packetsReceived:calls*50,
    packetsLost:3,jitter:.012}]]);
  c.sense.prefs.adapt=true;
  c.pc={getStats:async()=>{calls++;return stat();},close(){}};
  c.watchQuality(true);
  tick(999);assert.equal(calls,0);
  tick(1);await settle();assert.equal(calls,1);assert.equal(c.link.weak,true);
  tick(1000);await settle();assert.equal(calls,2);assert.equal(c.link.weak,false);
  tick(3499);await settle();assert.equal(calls,2);
  tick(1);await settle();assert.equal(calls,3);
  c.pc.getStats=()=>new Promise(done=>{calls++;slow=done});
  tick(3500);await settle();assert.equal(calls,4);
  c.sense.prefs.adapt=false;c.configure();
  slow(stat());await settle();
  assert.equal(c.link,null);
  tick(7500);assert.equal(calls,4);
  c.sense.prefs.adapt=true;
  c.pc.getStats=async()=>{calls++;return stat()};
  c.configure();tick(1000);await settle();assert.equal(calls,5);
  close();assert.equal(calls,5);
}
console.log("✓ Accumulate sparse WebRTC samples, release weak-link buffering and ignore stale connections.");
console.log("✓ Recover exactly one interrupted question after brief noise. Respect opt-out, stale and reordered turns.");
