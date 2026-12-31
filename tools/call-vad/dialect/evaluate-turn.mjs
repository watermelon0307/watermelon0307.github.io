// Optional real-model benchmark. Supply the two official files and an
// explicitly selected local test split. Only loopback bytes are served.
// No credentials, external downloads, speech provider or microphone.
import assert from "node:assert/strict";
import {basename,resolve,join} from "node:path";
import {readFileSync,statSync,createReadStream} from "node:fs";
import {turnFiles} from "../../../os/call-pack.mjs";
import {localBrowser} from "../../check/browser-fixture.mjs";
const pack=resolve(process.argv[2]||"pack");
const clips=resolve(process.argv[3]||"cases");
const order=JSON.parse(readFileSync(join(clips,"order.json"),"utf8"));
const from=Number(process.argv[4]||0),count=Number(process.argv[5]||16);
assert.ok(Number.isInteger(from)&&Number.isInteger(count)&&from>=0&&count>0&&from+count<=order.length);
const subset=order.slice(from,from+count);
for(const code of subset)assert.match(code,/^(zho|jpn|kor|eng)-[01]-\d{2}$/);
const {parts}=turnFiles;
const files=parts.map(p=>join(pack,basename(p.source)));
for(const [i,path] of files.entries())assert.equal(statSync(path).size,parts[i].size);
const failures=[],downloads=[];
let offline=false;
const shots=process.env.CALL_SHOTS;
const {browser,base,page,context,srv}=await localBrowser(undefined,[],{
  firefoxLoopback:process.env.ASR_FIREFOX==="1",persistentWebKit:true,
  serve(req,res,path,type){
    if(req.method!=="GET"){failures.push("unexpected upload");res.writeHead(400).end();return true;}
    if(process.env.DEVICE_ISOLATED==="1"){
      res.setHeader("Cross-Origin-Opener-Policy","same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy","require-corp");
    }
    if(path==="probe"){res.writeHead(200,{"content-type":"text/html;charset=utf-8"}).end("<title>Voice Sense</title>");return true;}
    if(path==="os/call-pack.mjs"){
      let source=readFileSync(new URL("../../../os/call-pack.mjs",import.meta.url),"utf8");
      for(const p of parts)source=source.replace(p.source,"/mirror/"+basename(p.source));
      res.writeHead(200,{"content-type":type}).end(source);return true;
    }
    if(path.startsWith("mirror/")){
      const i=files.findIndex(f=>"mirror/"+basename(f)===path);
      if(offline||i<0||req.headers.cookie||req.headers.referer){
        failures.push("unexpected download");res.writeHead(403).end();return true;
      }
      downloads.push(parts[i].name);
      res.writeHead(200,{"content-type":"application/octet-stream"});
      createReadStream(files[i]).pipe(res);return true;
    }
    if(subset.includes(path)){
      const input=readFileSync(join(clips,path+".bin"));
      assert.ok(input.length%4===0&&input.length<=128000*4);
      res.writeHead(200,{"content-type":"application/octet-stream"}).end(input);return true;
    }
  }
});
async function exercise(){
  page.on("pageerror",err=>failures.push(err.message));
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+"/probe");
  await page.addStyleTag({url:base+"/os/call-panel.css"});
  for(const name of ["rhythm","language","sense","stream","panel"])
    await page.addScriptTag({url:base+"/os/call-"+name+".js"});
  await page.evaluate(async()=>{
    window.pack=await import("./os/call-pack.mjs");
    window.mics=0;
    Object.defineProperty(navigator,"mediaDevices",{value:{getUserMedia(){mics++;throw Error("unexpected microphone");}}});
    WarmthCallPanel.open("sense");
  });
  const button=id=>page.locator('[data-action="'+id+'"]');
  const select=page.locator("[data-switch=turnAudio]");
  const shot=async name=>{
    if(!shots)return;
    await page.screenshot({path:join(shots,name+".png")});
  };
  await button("turn-get").waitFor({timeout:5000});
  for(const [width,height] of [[320,568],[844,390],[390,844]]){
    await page.setViewportSize({width,height});
    assert.ok(await page.locator(".wcp-body").evaluate(b=>b.scrollWidth-b.clientWidth<2));
  }
  await button("turn-get").scrollIntoViewIfNeeded();await shot("turn-before");
  await button("turn-get").click();
  await button("turn-remove").waitFor({timeout:95000});
  assert.deepEqual(downloads,["runtime","model"]);
  offline=true;
  if(await button("turn-retest").count()){
    await shot("turn-limited");
    const limited=await page.evaluate(async()=>{
      const ctrl=new AbortController();
      await pack.turnPack.prepare(ctrl.signal);
      return pack.turnPack.open(ctrl.signal).then(()=>"unexpected",e=>e.message);
    });
    assert.equal(limited,"pack-slow");
    await button("turn-retest").click();
    await button("turn-cancel").click();
    await button("turn-retest").waitFor();
    assert.ok(await page.evaluate(()=>pack.turnPack.installed()));
    await button("turn-retest").click();
    await button("turn-remove").waitFor({timeout:95000});
    if(await button("turn-retest").count()){
      assert.equal(await select.count(),0);
      await button("turn-remove").click();
      await button("turn-get").waitFor();
      assert.equal(await page.evaluate(async()=>await pack.turnPack.installed()||mics>0),false);
      assert.equal(downloads.length,2);assert.deepEqual(failures,[]);
      console.log("LIMITED: timing guard, cancel, offline retest and removal. No acoustic model on this device.");
      return;
    }
  }
  assert.equal(await select.getAttribute("aria-checked"),"false");
  await select.click();
  await button("turn-remove").scrollIntoViewIfNeeded();await shot("turn-ready");
  await button("apply").click();
  if(process.env.TURN_COLD==="1")await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  const load=await page.evaluate(async()=>{
    if(!WarmthVoiceSense.settings().turnAudio||await pack.installed())throw Error("settings");
    const start=performance.now();
    const prefs=WarmthVoiceSense.settings();
    const gate=window.gate=new WarmthVoiceSense.QuietGate();
    // Exactly the same lazy import as real protected PCM endpoints.
    gate.push(new Int16Array(320),16000,0,false,false,false,null,prefs);
    const deadline=Date.now()+45000;
    while(!gate.turn&&Date.now()<deadline)await new Promise(r=>setTimeout(r,10));
    if(!gate.turn)throw Error("no turn worker");
    const t=gate.turn;
    window.predict=async key=>{
      const x=new Float32Array(await (await fetch(key)).arrayBuffer());
      const pcm=Int16Array.from(x,v=>Math.max(-32768,Math.min(32767,Math.round(v*32768))));
      if(t.closed)throw Error("turn worker closed");
      const begin=performance.now(),score=await t.model.decode(pcm);
      return {key,score,ms:Math.round(performance.now()-begin)};
    };
    return {load:Math.round(performance.now()-start),limited:await pack.turnPack.limited(),threads:pack.threads()};
  });
  console.log("opened",load);
  const rows=[];
  for(const key of subset){
    const row=await page.evaluate(key=>predict(key),key);
    assert.ok(Number.isFinite(row.score)&&row.score>=0&&row.score<=1);
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  const check=await page.evaluate(async key=>{
    const cap=gate.turn;
    const data=new Float32Array(await (await fetch(key)).arrayBuffer());
    for(let i=0;i<data.length;i+=320)cap.push(data.subarray(i,i+320),16000,true);
    for(let i=1;i<=4;i++){
      cap.push(new Int16Array(320),16000,true);
      cap.observe(i*20,750);
    }
    const hint=cap.finish(true);
    const deadline=performance.now()+1800;
    while(hint.score===undefined&&performance.now()<deadline&&!cap.closed)
      await new Promise(r=>setTimeout(r,10));
    gate.suspend();gate.close();
    WarmthCallPanel.open("sense");
    return {score:hint.score,closed:cap.closed,cleared:cap.ring.every(x=>!x),mic:mics};
  },subset[0]);
  console.log("on pause",check);
  assert.ok(check.cleared&&check.closed&&!check.mic);
  if(!load.limited)assert.ok(Number.isFinite(check.score));
  await button("turn-remove").click();
  await button("turn-get").waitFor();
  await button("apply").click();
  assert.equal(await page.evaluate(async()=>await pack.turnPack.installed()||WarmthVoiceSense.settings().turnAudio),false);
  assert.deepEqual(failures,[]);
  assert.equal(downloads.length,2);
  for(const lang of ["zho","eng","jpn","kor",""]){
    const t=rows.filter(({key})=>key.startsWith(lang));if(!t.length)continue;
    const ms=t.map(r=>r.ms).sort((a,b)=>a-b);
    const wrong=t.filter(({key,score})=>(score>=.5)!==(key[4]==="1"));
    console.log("result",JSON.stringify({lang:lang||"total",n:t.length,errors:wrong.length,
      falseGrace:t.filter(({key,score})=>score<.2&&key[4]==="1").length,
      p50:ms[Math.ceil(ms.length*.5)-1],p95:ms[Math.ceil(ms.length*.95)-1]}));
  }
}
try{await exercise();}
finally{
  await context.close();await browser.close();srv.close();
}
