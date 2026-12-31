// Test-only real-time Chromium audio capture from 80 public reading
// fixtures. The transcripts are precomputed. No network service or
// hardware microphone, and no playback through system speakers.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {localBrowser} from "../../check/browser-fixture.mjs";
const dir=resolve(process.argv[2]||"eval");
const cases=readFileSync(resolve(dir,'readings.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
const family={cmn_hans_cn:"zh",en_us:"en",yue_hant_hk:"yue",ko_kr:"ko",ja_jp:"ja"};
const order=["cmn_hans_cn","ja_jp","en_us","yue_hant_hk","ko_kr"];
assert.equal(cases.length,80);
for(const [i,row] of cases.entries())assert.equal(row.cfg,order[i%5]);
const {base,srv,browser,context,page}=await localBrowser(undefined,['--autoplay-policy=no-user-gesture-required'],{serve(req,res,path){
  if(path==='probe'){res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end('<title>Shared capture lifecycle</title>');return true}
  if(/^sample\d+$/.test(path)){
    const i=Number(path.slice(6));
    if(!cases[i])return false;
    const file="test-"+cases[i].cfg+"-"+Math.floor(i/5)+".wav";
    res.writeHead(200,{'content-type':'audio/wav'}).end(readFileSync(resolve(dir,file)));return true;
  }
}});
const errors=[];
try{
  page.on("pageerror",e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await page.goto(base+"/probe");
  for(const n of ['language','sense','rhythm','stream'])await page.addScriptTag({url:base+'/os/call-'+n+'.js'});
  await page.evaluate(async()=>{
    const ac=new AudioContext({sampleRate:48000});await ac.resume();
    const out=ac.createMediaStreamDestination(),z=ac.createConstantSource();z.offset.value=0;z.connect(out);z.start();
    const meter=new WarmthVoiceLink.Endpoint(),prefs={...WarmthVoiceSense.defaults,yueAudio:true,previewAudio:true};
    const sense=new WarmthVoiceSense.Session({id:'clock'},{simulate:true,prefs,onChange(type,d){
      if(d.language_source==="acoustic-preview"&&ctrl.t0!==null)ctrl.cues.push([d.primary_language, Math.round(1000*(ac.currentTime-ctrl.t0))]);
    }});
    const baseline=new WarmthPolyglot.Router({},{...prefs,yueAudio:false});
    const ctrl={ac,out,meter,sense,prefs,baseline,frames:0,lost:0,clock:0,ops:[],cues:[],t0:null};
    const tap=new WarmthVoiceLink.Capture(ac,(frame,rate)=>{
      const v=meter.push(frame,rate,{prefs,capture:tap,sense});
      if(v==="start")sense.start();
      if(!Number.isFinite(meter.quietGate.score))ctrl.lost++;
      ctrl.frames++;
      if(ctrl.t0!==null&&['start','split','drop','commit'].includes(v)){
        ctrl.ops.push({v,at:Math.round((ac.currentTime-ctrl.t0)*1000),dur:meter.voiced,sil:meter.quiet,yue:meter.quietGate.yue});
      }
      if(['split','drop','commit'].includes(v)){meter.reset();sense.pause()}
    },e=>{throw Error(e)});
    await tap.prepare();tap.attach(out.stream);tap.toggle(true);
    Object.assign(ctrl,{tap,z});window.test=ctrl;
  });
  await page.waitForFunction(()=>test.tap.sensor?.confirmed&&Number.isFinite(test.meter.quietGate.score));
  const stats={};let fail=0;
  const subset=process.argv.includes("--smoke")?cases.slice(0,5):cases;
  for(const [i,c] of subset.entries()) {
    const result=await page.evaluate(async({i,c})=>{
      const {tap,meter,ac,out,sense}=test;
      const raw=await (await fetch('/sample'+i)).arrayBuffer();
      const buf=await ac.decodeAudioData(raw),src=ac.createBufferSource();
      src.buffer=buf;src.connect(out);
      const done=new Promise((resolve,reject)=>{src.onended=resolve;setTimeout(()=>reject(Error('audio stalled')),Math.ceil(buf.duration*1000)+14000)});
      test.t0=ac.currentTime+.05;test.ops=[];test.cues=[];test.frames=0;test.lost=0;
      src.start(test.t0);
      await done;
      await new Promise(ok=>setTimeout(ok,750));
      src.disconnect();test.t0=null;
      const usable=test.ops.filter(o=>o.v==='commit'||o.v==='split');
      const longest=usable.slice().sort((a,b)=>b.dur-a.dur)[0];
      const meta={language:c.language,languageConfidence:c.languageConfidence,acousticYue:longest?.yue===true};
      const baseline=test.baseline.commit(c.asr,{...meta,acousticYue:false});
      const d=sense.router.commit(c.asr,meta);
      return {cues:test.cues,ops:test.ops,frames:test.frames,lost:test.lost,commits:usable.length,asr:c.language,direct:tap.sensor?.confirmed,
        primary:d.primary,evidence:d.evidence,base:baseline.primary,yue:meta.acousticYue};
    },{i,c});
    const r=stats[c.cfg]??={total:0,frames:0,fallback:0,detected:0,early:0,earlyMatched:0,single:0,yue:0,direct:0,cue:0,base:0,matched:0};
    r.total++;r.frames+=result.frames;r.fallback+=result.lost;
    r.detected+=Number(result.commits>0);r.single+=Number(result.commits===1);r.yue+=Number(result.yue);
    r.direct+=Number(result.direct===true);r.cue+=Number(result.evidence==='acoustic');
    r.base+=Number(result.base.split('-')[0]===family[c.cfg]);
    r.matched+=Number(result.primary.split('-')[0]===family[c.cfg]);
    // Only count the earliest cue on a reading, even across pauses.
    if(result.cues.length) {
      r.early++;
      r.earlyMatched+=Number(result.cues[0][0].split('-')[0]===family[c.cfg]);
    }
    console.log(JSON.stringify({i,cfg:c.cfg,...result}));
    if(!result.commits)fail++;
  }
  console.log(JSON.stringify(stats));
  const done=await page.evaluate(async()=>{
    const {ac,z,tap,meter,sense}=test;
    sense.close();test.baseline.close();z.stop();tap.close();meter.quietGate.close();await ac.close();
    return !tap.sensor&&!meter.quietGate.activity.worker;
  });
  assert.deepEqual(errors,[]);
  assert.ok(done,'Workers or capture port survived cleanup');
  assert.equal(fail,0,'Missing speech');
}finally{
  await context.close();await browser.close();srv.close();
}
