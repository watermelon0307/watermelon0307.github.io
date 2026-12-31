// Reproducible, local-only acoustic check. Supply the same PCM span
// regardless of the scheduling of the VAD, recognizer or response model.
// A flag is only a suggestion to the turn policy, never a reply count.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {basename,resolve} from "node:path";
import {soundFiles} from "../../../os/call-pack.mjs";
import {localBrowser} from "../../check/browser-fixture.mjs";

const [pack,readings,background,controls]=process.argv.slice(2);
assert.ok(pack&&readings&&background&&controls,"Provide the pack, FLEURS, 0 dB mix and ESC-10/ASCEND control directories");
const names=["cmn_hans_cn","ja_jp","en_us","yue_hant_hk","ko_kr"];
const json=file=>JSON.parse(readFileSync(file,"utf8"));
const files=[];
const labels=json(resolve(readings,"labels.json"));
for(const [key,dir] of [["speech",readings],["overlap",background]]){
  const scene=key==="overlap"?json(resolve(dir,"noise.json")):null;
  if(scene)assert.equal(scene.snr,0);
  for(let i=0;i<80;i++){
    files.push({key,path:resolve(dir,"test-"+names[i%5]+"-"+Math.floor(i/5)+".wav"),hash:scene?.rows[i].sha256});
  }
}
for(const source of ["fold1","validation","test","independent"]){
  const controlsUsed=["noise0","noise1"];
  if(source==="validation"||source==="test")controlsUsed.push("speech");
  for(const part of controlsUsed){
    const key=part==="speech"?"short":"noise";
    const dir=resolve(controls,source,part),list=json(resolve(dir,"turns.json"));
    assert.equal(list.length,40);
    for(const {i,sha256} of list)files.push({key,path:resolve(dir,i+".wav"),hash:sha256});
  }
}
const data=files.map(f=>{
  const x=readFileSync(f.path),digest=createHash("sha256").update(x).digest("hex");
  if(f.hash)assert.equal(digest,f.hash);
  else assert.ok(Object.hasOwn(labels,digest));
  const offset=x.indexOf("data")+8;
  assert.ok(offset>7);
  return x.subarray(offset,offset+x.readUInt32LE(offset-4));
});
const {browser,page,context,srv,base}=await localBrowser(undefined,[],{serve(req,res,path,type){
  assert.equal(req.method,"GET");
  if(path==="probe"){res.writeHead(200,{"content-type":"text/html"}).end("<title>Acoustics</title>");return true;}
  const ix=path.match(/^wave(\d+)$/);
  if(ix){res.writeHead(200).end(data[+ix[1]]);return true;}
  const part=soundFiles.parts.find(p=>path==="pack/"+p.name);
  if(part){
    res.writeHead(200).end(readFileSync(resolve(pack,basename(part.source))));return true;
  }
}});
try{
  await page.goto(base+"/probe");
  await page.evaluate(async()=>{
    const m=await import("./os/call-pack.mjs");
    const {SoundWindow}=await import("./os/call-turn.mjs");
    const {checked}=await import("./os/call-pack-worker.mjs");
    const {cacheName,parts,key}=m.soundFiles;
    const c=await caches.open(cacheName);
    for(const part of parts){
      const bytes=await checked(await fetch("/pack/"+part.name),part);
      await c.put(key(part.name),new Response(bytes));
    }
    await c.put(key("ready"),new Response("fixture"));
    const controller=new AbortController();
    const model=await m.soundPack.open(controller.signal);
    let job;
    // The detector may stop this trial after two late jobs. Keep the
    // benchmark's shared model alive until the final trial.
    const meter={close(){},decode:samples=>job=model.decode(samples)};
    window.done=()=>controller.abort();
    window.vote=async(i,short)=>{
      const wave=new Float32Array(await (await fetch("/wave"+i)).arrayBuffer());
      const out=[];
      // The real-time comparison uses live endpoint decisions. Here
      // make the *same* start, duration and decision deadline available
      // to every detector, allowing each isolated job to complete.
      for(const length of short?[0]:[800,1400,2400]){
        const n=short?Math.ceil(wave.length/320):length/20;
        if(wave.length<(n-1)*320)continue;
        const start=short?0:Math.max(0,Math.floor((wave.length-n*320)/2));
        const detector=new SoundWindow(meter);
        let runs=0;
        for(let j=0;j<n+4;j++){
          const pos=start+j*320;
          const frame=new Float32Array(320);
          if(j<n)frame.set(wave.subarray(pos,pos+320));
          detector.push(frame,16000,true);
          detector.observe(j<n?0:(j-n+1)*20,Math.min(j+1,n)*20);
          if(job){
            runs++;
            await job;
            job=null;
          }
        }
        out.push({length,flag:detector.finish(true)?.noise===true,runs,late:detector.slow});
      }
      return out;
    };
  });
  const summary={};
  for(const [i,{key}] of files.entries()){
    const rows=await page.evaluate(([id,isShort])=>vote(id,isShort),[i,key==="short"]);
    for(const {length,flag,runs,late} of rows){
      const slot=summary[key+"-"+length]??={n:0,veto:0,jobs:0,late:0};
      slot.n++;slot.veto+=+flag;slot.jobs+=runs;slot.late+=late;
    }
  }
  await page.evaluate(()=>done());
  assert.equal(summary["short-0"].n,80);
  assert.equal(summary["noise-2400"].n,320);
  for(const k of ["speech","overlap"])assert.equal(summary[k+"-2400"].n,80);
  console.log(JSON.stringify(summary));
}finally{
  await context.close();await browser.close();srv.close();
}
