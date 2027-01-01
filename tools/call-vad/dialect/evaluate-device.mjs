// Optional, not a CI download. A real module worker, device encoder or ORT,
// Validated pack bytes. FLEURS, ASCEND or scripted dialogue. Loopback only.
import assert from "node:assert/strict";
import {readFileSync,createReadStream,statSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,basename} from "node:path";
import {localBrowser} from "../../check/browser-fixture.mjs";
import {exercisePCM,installFromPanel,observeBackends} from "./device-call.mjs";
import {parts as speechFiles,turnFiles,soundFiles} from "../../../os/call-pack.mjs";
const turn=process.env.DEVICE_TURN==="1";
const sound=process.env.DEVICE_SOUND==="1";
const parts=[...speechFiles];
if(turn)parts.push({...turnFiles.parts[1],name:"turn"});
if(sound)parts.push({...soundFiles.parts[1],name:"sound"});
import {enableScoring,loadLabels} from "./reference.mjs";
const folder=resolve(process.argv[2]||"pack");
const clips=resolve(process.argv[3]||"eval");
const rows=["cmn_hans_cn","ja_jp","en_us","yue_hant_hk","ko_kr"];
const expect=["zh","ja","en","yue","ko"];
const files=parts.map(p=>resolve(folder,basename(p.source)));
for(const [i,f] of files.entries())assert.equal(statSync(f).size,parts[i].size);
// The dialogue oracle stays out of the browser. Only recorded wave bytes
// enter the microphone; keep reference checks and all grading in Node.
const dialogue=process.env.DIALOGUE==="1"?JSON.parse(readFileSync(resolve(clips,"turns.json"),"utf8")):null;
if(dialogue)assert.ok(Array.isArray(dialogue)&&dialogue.length>=1&&dialogue.length<=40);
const mixed=process.env.DEVICE_MIXED==="1"?JSON.parse(readFileSync(resolve(clips,"mixed.json"),"utf8")):null;
if(mixed){
  assert.ok(!dialogue&&!process.env.CALL_LOCAL_MODEL&&!process.env.FLEURS_LABELS);
  assert.ok(["test","validation"].includes(mixed.split));
  assert.equal(mixed.rows.length,mixed.split==="test"?373:213);
}
const pace=process.env.DEVICE_PACE;
if(pace)assert.ok(dialogue&&["natural","flash","studio"].includes(pace),
  "Choose flash, natural or studio with DIALOGUE=1 and the synthetic fixtures");
const limit=dialogue?.length??mixed?.rows.length??80;
const count=Math.max(1,Math.min(limit,Number(process.argv[4])||dialogue?.length||mixed?.rows.length||5));
const labels=dialogue?[]:mixed?mixed.rows.slice(0,count).map(r=>({
  text:r.text.replace(/\[UNK\]/gi," "),zh:true,mixed:true
})):loadLabels(clips,rows,count);
if(mixed)console.log("ASCEND",mixed.split,count);
// Optional ambient mix. The reference captions are looked up by the hash
// of the *mixed* WAV. Do not feed the source labels or noise to the model.
const scene=process.env.DEVICE_NOISE==="1"?JSON.parse(readFileSync(resolve(clips,"noise.json"),"utf8")):null;
if(scene){
  assert.ok(!mixed&&!dialogue&&!process.env.CALL_LOCAL_MODEL&&labels.length===count);
  assert.equal(scene.rows.length,80);
  assert.ok(Number.isInteger(scene.snr)&&scene.snr>=0&&scene.snr<=30);
  console.log("noise",scene.snr,count);
}
const errors=[],downloads=[];
const interruptDownload=process.env.DEVICE_RESUME==="1";
const resumes=[],cuts=[72*1024**2,180*1024**2];
let offline=false,bench;
if(process.env.CALL_LOCAL_MODEL&&!dialogue)throw Error("Use the synthetic DIALOGUE=1 set");
const mic=!!dialogue||process.env.DEVICE_CALL==="1";
if(turn||sound)assert.ok(mic,"Use DEVICE_CALL=1 or DIALOGUE=1");
const isolated=process.env.DEVICE_ISOLATED==="1";
const compare=!mic&&process.env.DEVICE_COMPARE==="1";
const corrupt=process.env.DEVICE_FALLBACK==="corrupt";
const fallback=corrupt||process.env.DEVICE_FALLBACK==="1";
const {base,browser,context,page,srv}=await localBrowser(undefined,["--autoplay-policy=no-user-gesture-required"],{
  firefoxLoopback:process.env.ASR_FIREFOX==="1",persistentWebKit:true,
  serve(req,res,path,type){
    if(isolated){
      res.setHeader("Cross-Origin-Opener-Policy","same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy","require-corp");
    }
    if(fallback&&path==="os/call-encoder.wasm"){
      // Simulate an old offline shell without changing any user setting
      // or any byte of the authenticated pack.
      if(corrupt){
        const b=readFileSync(path);
        b[b.length-1]^=1;
        res.writeHead(200,{"content-type":"application/wasm"}).end(b);
      }else res.writeHead(404).end();
      return true;
    }
    if(bench&&path.startsWith("test/"))return bench.serve(req,res,path);
    if(path==="api/stt"&&req.method==="GET"){
      // Loading the traditional-script utility also checks availability
      // of the separate dictation tool. Never contact a service.
      res.writeHead(200,{"content-type":"application/json"}).end("{}");return true;
    }
    if(path==="probe"){res.writeHead(200,{"content-type":"text/html;charset=utf-8"}).end("<title>Local call pack</title>");return true;}
    // Only change the origin serving the pack, retaining every byte limit,
    // model revision, sha256, supported-language gate and CacheStorage path.
    if(path==="os/call-pack.mjs"){
      const source=readFileSync(new URL("../../../os/call-pack.mjs",import.meta.url),"utf8")
        .replace(soundFiles.parts[1].source,'/mirror/'+basename(soundFiles.parts[1].source))
        .replace(turnFiles.parts[1].source,'/mirror/'+basename(turnFiles.parts[1].source))
        .replace(/const url="https:[^"]+"/,'const url="/mirror/"')
        .replace(/"https:[^"]+ort-wasm-simd-threaded\.wasm"/,'"/mirror/ort-wasm-simd-threaded.wasm"');
      res.writeHead(200,{"content-type":type}).end(source);return true;
    }
    if(path.startsWith("mirror/")){
      const id=files.findIndex(f=>"mirror/"+basename(f)===path);
      if(offline||id<0){errors.push("unexpected download");res.writeHead(403).end();return true;}
      assert.equal(req.method,"GET");assert.ok(!req.headers.cookie&&!req.headers.referer);
      // Drop the two transport connections without completing their
      // advertised bodies. The browser may still have buffered bytes.
      if(interruptDownload&&parts[id]===speechFiles[2]){
        const {size}=parts[id];
        const start=Number(req.headers.range?.match(/^bytes=(\d+)-$/)?.[1]??0);
        const previous=cuts[resumes.length-1];
        if(resumes.length===0){
          assert.ok(!req.headers.range);
          downloads.push(parts[id].name);
        }else assert.ok(start>0&&start<=previous&&previous-start<2*1024**2,"unexpected resume offset");
        const end=cuts[resumes.length]??size;
        resumes.push(start);
        res.writeHead(start?206:200,{"content-type":"application/octet-stream","content-length":size-start,
          connection:"close",...(start?{"content-range":"bytes "+start+"-"+(size-1)+"/"+size}:{})});
        const bytes=createReadStream(files[id],{start,end:end-1});
        res.once("close",()=>bytes.destroy());
        bytes.pipe(res);return true;
      }
      assert.equal(req.headers.range,undefined);
      downloads.push(parts[id].name);
      res.writeHead(200,{"content-type":"application/octet-stream","content-length":parts[id].size});
      createReadStream(files[id]).pipe(res);return true;
    }
    if(/^sample[0-9]+$/.test(path)){
      const i=Number(path.slice(6));
      assert.ok(i>=0&&i<count);
      if(mixed){
        const part=mixed.rows[i],pcm=readFileSync(resolve(clips,i+".pcm"));
        assert.equal(part.i,i);
        assert.equal(part.ms,pcm.length/32);
        assert.equal(createHash("sha256").update(pcm).digest("hex"),part.sha256);
        res.writeHead(200,{"content-type":"application/octet-stream"}).end(pcm);
        return true;
      }
      const f=resolve(clips,dialogue?i+".wav":"test-"+rows[i%5]+"-"+Math.floor(i/5)+".wav");
      const b=readFileSync(f),p=b.indexOf("data")+8;
      if(scene){
        const row=scene.rows[i];
        assert.equal(row.i,i);
        assert.ok(/^[a-z_]+$/.test(row.kind));
        assert.equal(createHash("sha256").update(b).digest("hex"),row.sha256);
        console.log("scene",i,row.kind,row.ms);
      }
      if(dialogue) {
        assert.equal(dialogue[i].i,i);
        assert.equal(createHash("sha256").update(b).digest("hex"),dialogue[i].sha256);
        console.log("fixture",i,dialogue[i].sha256);
      }
      const pcm=Int16Array.from(new Float32Array(b.buffer.slice(b.byteOffset+p,b.byteOffset+p+b.readUInt32LE(p-4))),
        v=>Math.max(-32768,Math.min(32767,Math.round(32768*v))));
      res.writeHead(200,{"content-type":"application/octet-stream"}).end(new Uint8Array(pcm.buffer));
      return true;
    }
    if(req.method!=="GET"){errors.push("unexpected upload");res.writeHead(403).end();return true;}
  }
});
try{
  page.on("pageerror",e=>{errors.push(e.message);console.log("page error",e.message.slice(0,120));});
  page.on('console',m=>{if(m.type()==="error")console.log(m.text().slice(0,120));});
  await page.goto(base+"/probe");
  await observeBackends(page);
  if(isolated||compare){
    const info=await page.evaluate(async()=>{
      const {threads}=await import("./os/call-pack.mjs");
      return {isolated:crossOriginIsolated,requested:threads()};
    });
    if(isolated)assert.ok(info.isolated);
    console.log("worker",info);
  }
  if(process.env.CALL_LOCAL_MODEL){
    const {startBench,measurePlayback}=await import("./measure-voice.mjs");
    bench=await startBench(process.env.CALL_LOCAL_MODEL,page);
    await page.evaluate(measurePlayback);
  }
  const init=mic?await installFromPanel(page,base):await page.evaluate(async()=>{
    const start=performance.now();
    const s=window.local=await import("./os/call-pack.mjs");
    const signal=(window.ctrl=new AbortController()).signal;
    let done=0;
    await s.install(signal,n=>done=n);
    if(!await s.installed()||done!==s.total)throw Error("cache incomplete");
    return Math.round(performance.now()-start);
  });
  assert.deepEqual(downloads,parts.map(p=>p.name));
  if(interruptDownload){
    assert.equal(resumes.length,3);
    console.log("resumed model download",resumes);
  }
  offline=true;
  if(labels.length&&!mic)await page.addScriptTag({url:base+"/yw-stt.js"});
  await page.evaluate(enableScoring);
  if(pace){
    const selected=await page.evaluate(value=>{
      if(!WarmthRhythm.setMode(value))throw Error("Call mode not saved");
      return stats.expectedMode=WarmthRhythm.mode();
    },pace);
    assert.equal(selected,pace);
    console.log("call mode",selected);
  }
  if(mic)await exercisePCM(page,count,labels);
  const warm=await page.evaluate(async()=>{
    const start=performance.now();
    window.call=await local.open(ctrl.signal,()=>{window.failed=true;});
    return Math.round(performance.now()-start);
  });
  console.log({init,warm});
  const stats={};
  for(let i=0;i<(mic?0:count);i++){
    const result=await page.evaluate(async([i,ref,compare])=>{
      const samples=new Int16Array(await (await fetch("/sample"+i)).arrayBuffer());
      let short;
      if(compare){
        const start=performance.now();
        const clip=await call.decode(samples.slice(16000,48000),"auto");
        const ms=Math.round(performance.now()-start);
        const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(clip.text));
        short={ms,language:clip.language,hash:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("")};
      }
      const duration=samples.length/16;
      const start=performance.now();
      // Production PCM sends at most 20 seconds plus detector padding.
      // One of these readings is longer. Count a match only if both
      // halves agree on the language and each transcribes real words.
      const k=Math.floor(samples.length/2);
      const slices=duration>20000?[samples.slice(0,k),samples.slice(k)]:[samples];
      const results=[];
      for(const part of slices)results.push(await call.decode(part,"auto"));
      const language=results.every(r=>r.language===results[0].language)?results[0].language:"";
      const chars=results.every(r=>r.text)?results.reduce((n,r)=>n+r.text.length,0):0;
      return {duration,ms:Math.round(performance.now()-start),language,chars,short,
        edit:difference(results.map(x=>x.text).join(""),ref),
        mixed:measureMixed(results.map(x=>x.text).join(" "),ref),
        noise:results.some(r=>r.nonverbal),local:results.every(r=>r.localModel),parts:slices.length};
    },[i,labels[i],compare]);
    assert.equal(result.local,true);
    if(mixed){
      assert.equal(mixed.rows[i].ms,result.duration);
      console.log(JSON.stringify({i,...result}));
      continue;
    }
    const expected=expect[i%5],row=stats[expected]??={n:0,matched:0,text:0};
    row.n++;row.matched+=Number(expected===result.language);row.text+=Number(!!result.chars);
    console.log(JSON.stringify({i,expected,...result}));
  }
  const closed=await page.evaluate(async()=>{
    const task=call.decode(new Int16Array(24000),"auto").catch(e=>e.name);
    ctrl.abort();
    const reason=await task;
    await local.remove();
    const present=await local.installed();
    const missing=await local.open(new AbortController().signal).then(()=>"",e=>e.message);
    return {reason,missing,present,failed:!!window.failed};
  });
  assert.deepEqual(closed,{reason:"AbortError",missing:"pack-missing",present:false,failed:false});
  for(const id of [turn&&"turnPack",sound&&"soundPack"].filter(Boolean))assert.equal(await page.evaluate(async key=>{
    const p=local[key];
    if(!await p.installed())return false;
    await p.remove();
    return !await p.installed();
  },id),true);
  assert.deepEqual(errors,[]);
  const backends=await page.evaluate(()=>window.backends);
  console.log("speech engines",backends);
  if(fallback)assert.ok(backends.length>0&&backends.every(x=>x==="ort"));
  if(process.env.DEVICE_ENGINE)assert.ok(backends.includes(process.env.DEVICE_ENGINE));
  console.log("PASS install, local inference, abort and removal.",JSON.stringify(stats));
}finally{
  try{await bench?.close();}
  finally{await context.close();await browser.close();srv.close();}
}
