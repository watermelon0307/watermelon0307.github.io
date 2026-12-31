// Vary the relative phase of real Web Audio, PCM and the local worker.
// Record only frame timing, levels and detector decisions for the local
// 160 ms speech fixture. No external services or speaker hardware.
import assert from "node:assert/strict";

export async function shortVoice(page,until,count=40){
  await page.evaluate(()=>{
    const meter=p.client.endpoint;
    p.frameTrace=meter.push.bind(meter);
    meter.push=(audio,rate,opts)=>{
      const ev=p.frameTrace(audio,rate,opts);
      const probe=p.ear;
      if(probe){
        let sum=0;
        for(const v of audio)sum+=v*v;
        const level=Math.round(Math.sqrt(sum/audio.length)*1000);
        const ms=Math.round(1000*(p.ac.currentTime-probe.t));
        const gate=meter.quietGate;
        probe.frames.push([ms,level,Math.round(100*(gate.score??-1)),ev,gate.cue,meter.voiced,meter.burst,
          Math.round(100*meter.spread),Math.round(1000*meter.peak),meter.quiet]);
      }
      return ev;
    };
    p.testSource.gain.gain.value=0;
  });
  let pass=0,detected=0,samples=0;
  for(let i=0;i<count;i++){
    const id="probe-"+i;
    await page.evaluate(()=>{
      p.lastBase=p.grants();
      YWCall.send(p.x,"請繼續說下去。");
    });
    await until(()=>p.grants()>p.lastBase);
    await page.evaluate(id=>p.synthAnswer(id),id);
    await until(()=>p.client.playing&&p.client.outLevel>.005&&p.client.endpoint.quietGate.activity.ready);
    await page.evaluate(async i=>{
      const ac=p.ac,s=ac.createBufferSource(),target=ac.currentTime+.07+(i*29%160)/1000;
      s.buffer=await p.testAudio;s.connect(p.testSource.out);
      p.ear={t:target,frames:[],before:p.ending(),done:false};
      s.onended=()=>{s.disconnect();p.ear.done=true;};
      s.start(target,3.19,.16);
    },i);
    await until(()=>p.ear.done&&p.ac.currentTime-p.ear.t>.65&&!p.client.userSpeaking&&
      p.ending()-p.ear.before===p.client.unsynced.length);
    const result=await page.evaluate(id=>{
      const {frames,before}=p.ear;
      const commits=p.ending()-before;
      const loud=frames.filter(f=>f[1]>=6).length;
      const onset=frames.find(f=>f[3]==="start"||f[4])?.[0];
      if(commits===1){p.ack(id+"-in");p.final(id+"-in","嗯嗯");}
      p.ear=null;
      return {commits,loud,onset,frames:commits===1?[]:frames.filter(f=>f[0]>=-20&&f[0]<950)};
    },id);
    if(result.commits===1)pass++;
    if(result.loud>=5)samples++;
    if(result.onset!=null)detected++;
    console.log("short",i,JSON.stringify(result));
    assert.ok(result.commits<=1);
    await until(()=>!p.client.inputOrder.length&&!p.client.unsynced.length);
    assert.equal(await page.evaluate(()=>p.client.playing),true,"ack must not cancel");
    await page.evaluate(()=>YWCall.interrupt());
  }
  await page.evaluate(()=>{
    p.testSource.gain.gain.value=.035;
    p.client.endpoint.push=p.frameTrace;
  });
  console.log("short feedback",JSON.stringify({count,samples,detected,pass}));
  assert.ok(pass>=.95*count);
}
