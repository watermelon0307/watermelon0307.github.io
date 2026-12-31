// Opt-in test. Local FLEURS files and the two pinned package files only.
// Play the real PCM clock into the app's normal two workers, never a
// microphone, speaker, recognizer or AI. The label stays outside the page.
import assert from "node:assert/strict";
import {readFileSync,createReadStream,statSync,mkdirSync} from "node:fs";
import {resolve,basename,join} from "node:path";
import {localBrowser} from "../../check/browser-fixture.mjs";
import {wideFiles} from "../../../os/call-pack.mjs";
const folder=resolve(process.argv[2]||"pack"),clips=resolve(process.argv[3]||"eval");
const split=process.env.LID_DEV==="1"?"dev":"test";
const groups=readFileSync(new URL("preview-order.txt",import.meta.url),"utf8").trim().split("\n")
  .map(s=>s.split(" ")).filter(([type])=>type===split);
const rows=[];
for(let i=0;i<Math.max(...groups.map(g=>+g[2]));i++){
  for(const [,name,n] of groups)if(i<n)rows.push({name,i});
}
const install=process.env.SMALL_ONLY!=="1";
const files=install?wideFiles.parts.map(p=>resolve(folder,basename(p.source))):[];
files.forEach((f,i)=>assert.equal(statSync(f).size,wideFiles.parts[i].size));
const offset=Number(process.env.LID_OFFSET||0);
assert.ok(Number.isSafeInteger(offset)&&offset>=0&&offset<rows.length);
const samples=rows.slice(offset,offset+(Number(process.argv[4])||rows.length));
const wasm=readFileSync(new URL("../../../os/call-vad.wasm",import.meta.url));
const vad=(await WebAssembly.instantiate(wasm,{env:Math})).instance.exports;
const audio=new Float32Array(vad.memory.buffer,vad.init(),512);
// Reproducible start, separate from the language decision. As in
// evaluate-preview, for this benchmark we do not segment mid-phrase.
function slice({name,i}){
  const wav=readFileSync(resolve(clips,split+"-"+name+"-"+i+".wav"));
  const off=wav.indexOf("data")+8;
  const end=off+wav.readUInt32LE(off-4);
  assert.ok(off>8&&end<=wav.length&&wav.readUInt32LE(24)===16000);
  const pcm=new Float32Array(wav.buffer.slice(wav.byteOffset+off,wav.byteOffset+end));
  vad.reset();
  let voiced=0,at=0;
  for(let k=0;k+512<=pcm.length;k+=512){
    audio.set(pcm.subarray(k,k+512));
    voiced=vad.score()>=.52?voiced+1:0;
    if(voiced>=2){at=Math.ceil((k+512)/320)*320;break;}
  }
  if(!at)return "";
  const head=3200,clip=new Float32Array(Math.min(at+64000,pcm.length)-at+head);
  clip.set(pcm.subarray(Math.max(0,at-head),at+64000),Math.max(0,head-at));
  return Buffer.from(clip.buffer).toString("base64");
}
const errors=[],downloads=[],results=[];
let offline=false;
const {base,page,browser,srv}=await localBrowser(undefined,[],{
  persistentWebKit:true,firefoxLoopback:process.env.ASR_FIREFOX==="1",
  serve(req,res,path,type){
    if(req.method!=="GET"){errors.push(req.method);res.writeHead(403).end();return true;}
    if(path==="bench"){
      res.writeHead(200,{"content-type":"text/html;charset=utf-8","permissions-policy":"microphone=(), camera=()"})
        .end("<meta name=viewport content='width=device-width,initial-scale=1'><title>Local test</title>");
      return true;
    }
    if(path==="os/call-pack.mjs"){
      let source=readFileSync(new URL("../../../os/call-pack.mjs",import.meta.url),"utf8");
      wideFiles.parts.forEach(p=>{source=source.replace(p.source,"/local/"+p.name);});
      res.writeHead(200,{"content-type":type}).end(source);return true;
    }
    if(path.startsWith("local/")){
      const id=wideFiles.parts.findIndex(p=>"local/"+p.name===path);
      if(offline||id<0){errors.push(path);res.writeHead(403).end();return true;}
      downloads.push(path);res.writeHead(200,{"content-type":"application/octet-stream"});
      createReadStream(files[id]).pipe(res);return true;
    }
  }
});
const shot=async id=>{
  if(!process.env.CALL_SHOTS)return;
  mkdirSync(process.env.CALL_SHOTS,{recursive:true});
  await page.screenshot({path:join(process.env.CALL_SHOTS,"lang-"+id+".png")});
};
try{
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(!r.url().startsWith(base+"/"))errors.push("unexpected origin");});
  await page.goto(base+"/bench");
  await page.addStyleTag({url:base+"/os/call-panel.css"});
  for(const file of ["rhythm","language","sense","panel"])await page.addScriptTag({url:base+"/os/call-"+file+".js"});
  await page.evaluate(async()=>{
    window.local=await import("./os/call-pack.mjs");
    WarmthCallPanel.open("language");
  });
  const action=name=>page.locator('[data-action="'+name+'"]');
  await action("wide-get").scrollIntoViewIfNeeded();
  assert.deepEqual(downloads,[]);
  let wide=install;
  if(install){
    await shot("download");
    await action("wide-get").click();
    await action("wide-remove").waitFor({timeout:130000});
    assert.deepEqual(downloads,["local/runtime","local/model"]);
    offline=true;
    if(await page.evaluate(()=>local.widePack.limited())){
      await shot("slow");
      console.log("Pace guard triggered during installation. Retesting from local cache.");
      await action("wide-retest").click();
      await action("wide-remove").waitFor({timeout:75000});
    }
    if(await page.evaluate(()=>local.widePack.limited())){
      assert.equal(process.env.TEST_LID_LIMIT,"1","Device too slow for the pack");
      assert.equal(await page.locator("[data-switch=wideAudio]").count(),0);
      console.log("Limited. Verifying lightweight fallback only.");
      wide=false;
    }
  }
  offline=true;
  const control=page.locator(wide?"[data-switch=wideAudio]":"[data-switch=previewAudio]");
  await control.waitFor({timeout:2000});
  assert.equal(await control.getAttribute("aria-checked"),"false");
  await control.click();
  assert.equal(await page.locator("[data-switch=previewAudio]").getAttribute("aria-checked"),"true");
  await shot("ready");
  await action("apply").click();
  const configured=await page.evaluate(async()=>{
    // Release the validation instance to test loading from warm storage.
    document.dispatchEvent(new CustomEvent("yw:owner-leaving"));
    const sense=window.engine=new WarmthVoiceSense.Session({id:"local"});
    const prefs=sense.prefs;
    const gate=window.gate=new WarmthVoiceSense.QuietGate();
    gate.push(new Float32Array(320),16000,0,false,false,true,null,prefs,sense);
    return [prefs.wideAudio,prefs.previewAudio,sense.router.reply];
  });
  assert.deepEqual(configured.slice(0,2),[wide,true]);
  await page.waitForFunction(want=>!!gate.wide===want&&gate.activity.ready,wide,{timeout:60000});
  await page.evaluate(()=>{
    const delay=ms=>new Promise(r=>setTimeout(r,ms));
    const sense=window.engine,p=sense.prefs;
    let probe;
    if(gate.wide){
      const decode=gate.wide.model.decode;
      gate.wide.model.decode=async(...args)=>{
        const record=probe,ms=performance.now();
        const value=await decode(...args);
        record.jobs.push(Math.round(performance.now()-ms));
        return value;
      };
    }
    const offer=sense.acousticPreview.bind(sense);
    sense.acousticPreview=(id,wide)=>{
      offer(id,wide);
      if(sense.previewed&&!probe.code){
        probe.code=sense.state.primary_language;
        probe.source=wide?"pack":"small";
        probe.ms=Math.round(performance.now()-probe.at);
      }
    };
    window.run=async b64=>{
      const pcm=new Float32Array(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)).buffer);
      const history=[sense.router.primary,sense.router.reply];
      const record=probe={code:"",ms:null,source:"",jobs:[],worst:0};
      gate.reset();
      // A lightweight hint can win while an optional model is finishing
      // its previous window. Drain the fixture between independent clips,
      // outside the measured 20ms feed and the production hint deadline.
      const drainUntil=performance.now()+4000;
      while((gate.activity.resetUntil||gate.wide?.model.busy)&&performance.now()<drainUntil)await delay(10);
      if(gate.wide?.closed||gate.wide?.model.busy||gate.activity.resetUntil)throw Error("preview worker unavailable");
      record.cooling=performance.now()<(gate.wide?.cooldown||0);
      const start=performance.now();
      for(let k=0;k+320<=pcm.length;k+=320){
        const remaining=start+k/16-performance.now();
        if(remaining>0)await delay(remaining);
        record.worst=Math.max(record.worst,Math.round(performance.now()-(start+k/16)));
        const active=k>=3200;
        if(k===3200){record.at=performance.now();sense.start();}
        const audio=pcm.subarray(k,k+320);
        let sum=0;for(const v of audio)sum+=v*v;
        gate.push(audio,16000,Math.sqrt(sum/320),active,false,true,null,p,sense);
        if(record.code)break;
      }
      sense.pause();gate.finishTurn(true);
      if(history[0]!==sense.router.primary||history[1]!==sense.router.reply)throw Error("cue overrode language");
      delete record.at;pcm.fill(0);
      return record;
    };
  });
  for(const row of samples){
    const clip=slice(row),expected=row.name.replace(/^cmn_/,"zh_").split("_")[0];
    const out=clip?await page.evaluate(chunk=>window.run(chunk),clip):{code:"",noOnset:true,jobs:[]};
    const result={...row,...out,correct:out.code.split("-")[0]===expected};
    results.push(result);console.log("probe",JSON.stringify(result));
  }
  const stats=await page.evaluate(()=>{
    const wide=gate.wide;gate.suspend();gate.close();engine.close();
    WarmthCallPanel.open("language");
    return {wide:!!wide,closed:!wide||wide.closed,zero:!wide||wide.ring.every(n=>n===0)};
  });
  assert.deepEqual(stats,{wide,closed:true,zero:true});
  if(install)await action("wide-remove").click();
  await action("wide-get").waitFor();
  await action("apply").click();
  assert.deepEqual(await page.evaluate(async()=>[await local.widePack.installed(),WarmthVoiceSense.settings().wideAudio]),[false,false]);
  assert.deepEqual(errors,[]);
  const kept=results.filter(x=>x.code),yes=kept.filter(x=>x.correct);
  const times=kept.map(x=>x.ms).sort((a,b)=>a-b);
  const jobs=results.flatMap(x=>x.jobs).sort((a,b)=>a-b);
  const ms=x=>[.5,.95].map(p=>x[Math.ceil(p*x.length)-1]);
  console.log(JSON.stringify({split,wide,offset,count:results.length,shown:kept.length,correct:yes.length,ms:ms(times),work:ms(jobs),
    small:kept.filter(x=>x.source==="small").length,cooling:results.filter(x=>x.cooling).length}));
}finally{await browser.close();srv.close();}
