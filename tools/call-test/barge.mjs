// Optional endpoint benchmark. Serve the very same decoded FLEURS clips as
// tools/call-vad/dialect/evaluate-device, without any live accounts or ASR.
// Observe the mute transition on the live receiving output path. This is
// not a measurement of speaker hardware, DAC or Bluetooth latency.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";

// An independent, fixed set of visual estimates in 10 ms units from
// spectrograms of test recordings 32..47 per language. In each row:
// Mandarin, Japanese, English, Cantonese, Korean. Initial DC offset,
// steady room noise and clicks can precede a reading by several seconds.
// These are approximate acoustic landmarks, not phoneme annotations.
// Keep the original energy benchmark intact and report them separately.
const marked=[
   71, 477, 122, 109, 223,
   61, 317, 124, 150, 110,
  175, 168, 111, 103, 255,
  113, 144,  99,  54, 126,
  406, 195, 157,  38, 136,
  108, 436,  31,  47,  66,
  123, 402,  46,  62, 158,
  109, 379,   9,  49, 238,
   96, 406,  58, 125, 171,
  139, 149, 108, 108, 155,
  499, 170, 105,  50, 113,
  163, 281,  22,  65, 222,
  294,  62,  95,  60, 110,
   83, 181,  50,  85, 175,
  179, 181,   9,  92, 211,
   81, 210,  34,  95, 135
];

// Align each onset with an independent energy reference before any
// application VAD. Normalize the 99th percentile 10 ms window to -21 dB.
// Keep 80 ms of pre-roll including initial consonants and 0.8 s of speech.
function onset(file,volume,mark) {
  const data=readFileSync(file);
  const index=data.indexOf("data")+8;
  assert.equal(data.readUInt16LE(20),3);
  assert.equal(data.readUInt32LE(24),16000);
  const x=new Float32Array(data.buffer.slice(data.byteOffset+index,data.byteOffset+index+data.readUInt32LE(index-4)));
  const energy=[],hop=160;
  for(let i=0;i+hop<x.length;i+=hop) {
    let n=0;for(let j=i;j<i+hop;j++)n+=x[j]**2;
    energy.push(Math.sqrt(n/hop));
  }
  const peak=energy.toSorted((a,b)=>b-a)[Math.floor(energy.length*.01)];
  const level=peak*.09;
  const first=mark??energy.findIndex((v,i)=>v>=level&&energy.slice(i,i+9).filter(e=>e>=level).length>=6);
  assert.ok(first>=0&&peak>.0002,"missing onset");
  if(mark!=null)assert.ok(mark+80<energy.length,"recording shorter than marker");
  const pre=mark==null?16:44;
  const out=new Float32Array(hop*(pre+88));
  for(let j=-Math.min(first,pre-8)*hop;j<80*hop;j++)out[j+pre*hop]=Math.max(-.98,Math.min(.98,(x[first*hop+j]||0)*volume*.09/peak));
  return Buffer.from(out.buffer).toString("base64");
}

export async function exercise(page,until) {
  const langs=["cmn_hans_cn","ja_jp","en_us","yue_hant_hk","ko_kr"];
  const requested=Math.max(0,Math.min(80,Number(process.env.RTC_BARGE_COUNT??80)));
  const samples=resolve(process.env.RTC_BARGE_SAMPLES);
  const visual=process.env.RTC_BARGE_MARKED==="1";
  const offset=visual?32:Number(process.env.RTC_BARGE_OFFSET||0);
  assert.ok(Number.isInteger(offset)&&offset>=0&&offset<=90);
  const scripted=process.env.RTC_BARGE_DIALOGUE==="1";
  if(visual)assert.ok(!scripted&&requested===marked.length,"use complete marked readings");
  // The two non-speech cases in dialogue.py use separate noise controls.
  const files=Array.from({length:requested},(_,i)=>i).filter(i=>!scripted||i!==37&&i!==38);
  const total=files.length;
  const result=[],outage=process.env.RTC_BARGE_OUTAGE==='1';
  await page.evaluate(()=>{
    const c=p.client,ac=p.ac,volume=c.syncVolume.bind(c);
    p.testSource.gain.gain.value=0;
    p.preMute=volume;
    p.beforeFrame=c.audioFrame.bind(c);
    const gate=c.endpoint.quietGate;
    c.audioFrame=(x,hz)=>{
      const k=p.probe;
      if(k&&k.enter==null&&ac.currentTime>=k.start-.04){
        let sum=0;for(const v of x)sum+=v*v;
        if(sum/x.length>(.006*k.vol)**2)k.enter=Math.round(1000*(ac.currentTime-k.start));
      }
      p.beforeFrame(x,hz);
      if(k){
        k.frames=(k.frames||0)+1;
        k.gap=gate.score==null?(k.gap||0)+1:0;
        if(k.gap){
          k.missing=(k.missing||0)+1;
          k.worst=Math.max(k.worst||0,k.gap);
        }
      }
    };
    c.syncVolume=()=>{
      const before=c.outputMuted;
      volume();
      const k=p.probe;
      if (!k||before===c.outputMuted) return;
      k.rows.push({mute:c.outputMuted,ms:Math.round(1000*(ac.currentTime-k.start)),score:gate.score,gap:k.gap||0});
    };
    p.testMic=async(raw,kind,vol,visual)=>{
      const pre=visual&&kind==="voice"?44:16;
      const hz=16000,hop=hz/100,buffer=ac.createBuffer(1,hop*(pre+88),hz),audio=buffer.getChannelData(0);
      if(kind==="voice")audio.set(new Float32Array(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer));
      else {
        let seed=472;
        for(let i=0;i<60*hop;i++){
          const rnd=((seed=(1664525*seed+1013904223)>>>0)/2**31)-1;
          audio[16*hop+i]=kind==="key"?i%2200<120?.28*rnd:0:
            kind==="sine"?.12*Math.sin(2*Math.PI*420*i/hz):
            kind==="fan"?.02*rnd:kind==="hiss"?.18*rnd:0;
        }
      }
      const s=ac.createBufferSource();
      s.buffer=kind.startsWith("env/")?await ac.decodeAudioData(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer):buffer;
      s.connect(p.testSource.out);
      const at=ac.currentTime+.055;
      p.probe={vol,start:at+pre/100,rows:[],commits:p.ending(),source:s,done:false};
      s.onended=()=>{s.disconnect();p.probe.done=true;};
      s.start(at);
    };
  });
  await until(()=>p.client.endpoint.quietGate.activity.ready&&p.client.inLevel<.002);
  if(outage)await page.evaluate(()=>{
    // Drop only local VAD scores. The microphone clock, Opus stream,
    // recognition event channel and playout all remain live.
    p.client.endpoint.quietGate.activity.observe=()=>null;
  });
  const ambient=process.env.RTC_BARGE_NOISE;
  const noiseFiles=new Map();
  if(ambient) for(const [i,line] of readFileSync(resolve(ambient,"list.txt"),"utf8").trim().split("\n").entries()) {
    // Local copy of ESC-10 by K. Piczak, CC BY. Never auto-download.
    const [file,cat]=line.split(" ");
    assert.match(file,/^[\dA-Z-]+\.wav$/);
    assert.match(cat,/^(dog|rain|clock_tick|sneezing|chainsaw|crackling_fire|helicopter|crying_baby|rooster|sea_waves)$/);
    noiseFiles.set("env/"+cat+"/"+i,resolve(ambient,file));
  }
  const noises=["key","sine","fan","hiss",...noiseFiles.keys()];
  const gain=Math.min(2,Math.max(.05,Number(process.env.RTC_BARGE_GAIN)||1));
  for (let i=0;i<total+noises.length;i++) {
    const kind=noises[i-total]||"voice",id="barge-"+i;
    const audio=kind==="voice"?onset(resolve(samples,scripted?files[i]+".wav":"test-"+langs[i%5]+"-"+(offset+Math.floor(i/5))+".wav"),gain,visual?marked[i]:null):
      noiseFiles.has(kind)?readFileSync(noiseFiles.get(kind)).toString("base64"):"";
    await page.evaluate(()=>{
      p.bargeGrants=p.grants();
      YWCall.send(p.x,'繼續說一個故事。');
    });
    await until(()=>p.grants()>p.bargeGrants);
    await page.evaluate(id=>{
      p.packet({type:'response.created',response:{id,metadata:p.lastGrant().response.metadata}});
      p.packet({type:'output_audio_buffer.started',response_id:id});
      p.packet({type:'response.output_audio_transcript.delta',response_id:id,delta:"還有一段"});
    },id);
    await until(()=>p.client.playing&&!p.client.outputMuted&&p.client.outLevel>.005);
    await page.evaluate(({audio,kind,gain,visual})=>p.testMic(audio,kind,gain,visual),{audio,kind,gain,visual});
    await page.waitForFunction(()=>p.probe.done,{},{timeout:18000});
    await until(()=>!p.client.userSpeaking&&p.ending()-p.probe.commits===p.client.unsynced.length);
    const row=await page.evaluate(id=>{
      const {rows,commits}=p.probe;
      const ret={frames:p.probe.frames,missing:p.probe.missing||0,worst:p.probe.worst||0,input:p.probe.enter,ms:rows.find(r=>r.mute)?.ms??null,rows,cut:!p.client.playing,commits:p.ending()-commits};
      p.probe=null;
      YWCall.interrupt();
      p.packet({type:'output_audio_buffer.stopped',response_id:id});
      for(let j=0;j<ret.commits;j++) {
        const k=id+"-input-"+j;
        p.ack(k);p.final(k,"等一下，我還沒有說完。");
      }
      return ret;
    },id);
    await until(()=>!p.client.playing&&!p.client.unsynced.length&&!p.client.inputs.size);
    const data={i,kind,gain,...row};result.push(data);
    console.log("barge",JSON.stringify(data));
  }
  await page.evaluate(outage=>{
    if(outage)delete p.client.endpoint.quietGate.activity.observe;
    p.client.syncVolume=p.preMute;p.client.audioFrame=p.beforeFrame;
    p.testSource.gain.gain.value=.035;
    if(YWCall.state.paused)YWCall.continueListening();
  },outage);
  const voices=result.filter(r=>r.kind==="voice");
  const valid=voices.filter(r=>Number.isFinite(r.ms)&&r.ms>=0);
  const timings=valid.map(r=>r.ms).sort((a,b)=>a-b);
  const pct=p=>timings[Math.ceil(timings.length*p)-1];
  const other=result.filter(r=>r.kind!=="voice");
  console.log("barge summary",JSON.stringify({outage,reference:visual?"spectrum":scripted?"synthetic":"energy",total,detected:valid.length,before:voices.filter(r=>r.ms<0).length,
    within150:valid.filter(r=>r.ms<=150).length,p50:pct(.5),p95:pct(.95),
    stopped:voices.filter(r=>r.cut).length,noiseDuck:other.filter(r=>r.rows.length).length,
    noiseInput:other.filter(r=>r.commits).length,noiseStop:other.filter(r=>r.cut).length}));
  assert.ok(other.filter(r=>!r.kind.startsWith("env/")).every(r=>!r.cut&&!r.commits),"synthetic noise never cuts or commits");
  if(outage){
    assert.ok(result.every(row=>row.frames>0&&row.missing===row.frames),"probed frames must have no model scores");
    assert.ok(!result.some(row=>row.cut),"no permanent cancellation before recognition");
  }
  assert.ok(valid.length>=total*.8,"at least 80% measured");
}
