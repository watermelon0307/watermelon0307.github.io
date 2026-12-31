// Header-only status probes are local. Assert that a missing or corrupt
// device pack cannot switch to *any* other recognizer, even with keys set.
import assert from "node:assert/strict";
import {localBrowser} from "../check/browser-fixture.mjs";

const {browser,page,base,srv}=await localBrowser(undefined,[],{serve(req,res,path){
  if(path==="probe"){res.writeHead(200,{"content-type":"text/html;charset=utf-8"}).end("<title>Device speech</title>");return true;}
}});
const errors=[];
try{
  page.on("pageerror",err=>errors.push(err.message));
  await page.goto(base+"/probe");
  await page.evaluate(()=>{
    const count=window.test={mic:0,requests:0,sr:0};
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{
      async getUserMedia(){count.mic++;throw Error("unexpected microphone");}
    }});
    window.SpeechRecognition=class {constructor(){count.sr++;throw Error("browser service");}};
    window.fetch=async (path,o)=>{
      if(path==="/api/stt"&&!o?.body&&(o?.method||"GET")==="GET")return Response.json({openai:true,elevenlabs:true});
      count.requests++;
      throw Error("no uploads or model requests");
    };
  });
  for(const path of ["os/call-rhythm","os/call-language","os/call-sense","os/call-panel","yw-stt"])
    await page.addScriptTag({url:base+"/"+path+".js"});
  await page.addStyleTag({url:base+"/os/call-panel.css"});
  await page.evaluate(async()=>{
    window.local=await import("./os/call-pack.mjs");
    window.listen=async (lang="auto")=>{
      const sense={prefs:{},listening:()=>lang};
      let stop,code;
      await new Promise(resolve=>{
        stop=YWSTT.auto(()=>{throw Error("unexpected words");},null,true,
          {callEnd:()=>300,sense,pack:true,localOnly:true,onError:c=>{code=c;resolve();}});
      });
      stop.abort();
      return code;
    };
    await YWSTT.check(true);
    WarmthCallPanel.open();
  });
  await page.locator("select[data-pref=engine]").selectOption("socket");
  assert.equal(await page.locator("[data-switch=resumeTopics]").getAttribute("aria-checked"),"false");
  await page.locator("[data-switch=resumeTopics]").click();
  await page.locator("[data-action=apply]").click();
  assert.equal(await page.evaluate(()=>WarmthVoiceSense.settings().resumeTopics),true);
  await page.evaluate(()=>WarmthCallPanel.open());
  await page.locator("[data-switch=resumeTopics]").click();
  await page.locator('select[data-pref=engine]').selectOption('pack');
  await page.locator('[data-action=pack-get]').waitFor();
  for(const [width,height] of [[320,568],[844,390],[390,844]]){
    await page.setViewportSize({width,height});
    const spill=await page.locator('.wcp-body').evaluate(b=>b.scrollWidth-b.clientWidth);
    assert.ok(spill<2,width+"px");
  }
  await page.locator('[data-action=apply]').click();
  assert.equal(await page.evaluate(()=>WarmthRhythm.engine()),"pack");
  await page.evaluate(()=>WarmthCallPanel.open("voice","warm",false,{roles:[
    {id:"warm",name:"星野"},{id:"cold",name:"小川"}
  ]}));
  const localTerms=page.locator("[data-switch=packTerms]");
  assert.equal(await localTerms.getAttribute("aria-checked"),"false");
  await page.locator("textarea[data-pref=words]").fill("星野\n餘溫 = 余溫");
  await localTerms.click();
  assert.equal(await localTerms.getAttribute("aria-checked"),"true");
  if(process.env.CHAT_SHOTS) {
    const {mkdir}=await import('node:fs/promises');
    await mkdir(process.env.CHAT_SHOTS,{recursive:true});
    await localTerms.scrollIntoViewIfNeeded();
    await page.screenshot({path:process.env.CHAT_SHOTS+"/personal-terms.png"});
  }
  await page.locator("[data-action=apply]").click();
  assert.deepEqual(await page.evaluate(()=>[
    WarmthRhythm.dna("warm").packTerms,WarmthRhythm.dna("warm").words,
    WarmthRhythm.dna("cold").packTerms
  ]),[true,"星野\n餘溫 = 余溫",false]);
  assert.equal(await page.evaluate(()=>listen()),"pack-missing");
  assert.equal(await page.evaluate(()=>listen("vi-VN")),"pack-language");
  const bad=await page.evaluate(async()=>{
    const cache=await caches.open(local.cacheName);
    for(const p of [...local.parts,{name:"ready"}])
      await cache.put(local.key(p.name),new Response("expired"));
    if(!await local.installed())throw Error("fixture");
    return listen();
  });
  assert.equal(bad,"pack-hash");
  // Test worker ownership without retaining the 254 MB fixture in CI.
  // No raw samples may be provided to an unclaimed worker.
  const used=await page.evaluate(async()=>{
    const real=window.Worker,workers=[];
    const restore=()=>{window.Worker=real;};
    window.Worker=class{
      constructor(){this.count=0;workers.push(this);}
      postMessage(m){
        if(!m.open||m.samples!=null)throw Error("unclaimed capture");
        this.count++;
        queueMicrotask(()=>this.onmessage?.({data:{ready:true}}));
      }
      terminate(){this.done=true;}
    };
    try{
      const call=new AbortController();
      await local.prepare(call.signal);
      await local.prepare(call.signal);
      const c=new AbortController();
      const mic=await local.open(c.signal);
      if(mic.busy||workers.length!==1||workers[0].done)throw Error("unused prewarm");
      c.abort();
      if(!workers[0].done)throw Error("did not stop on mute");
      await local.prepare(call.signal);
      call.abort();
      if(!workers[1].done)throw Error("idle after call");
      await local.prepare(new AbortController().signal);
      document.dispatchEvent(new CustomEvent("yw:owner-leaving"));
      if(!workers[2].done)throw Error("idle after owner switch");
      return workers.map(w=>w.count);
    }finally{restore();}
  });
  assert.deepEqual(used,[1,1,1]);
  // A slow installation benchmark must not force a 254 MB reinstall.
  // Retest uses open, never install. Cancel keeps the previous measurement.
  await page.evaluate(async()=>{
    const cache=await caches.open(local.cacheName);
    await cache.put(local.key("ready"),new Response("ready",{headers:{"X-Voice-Pace":"slow"}}));
    const real=window.Worker;
    window.probes=[];
    window.endProbe=()=>{window.Worker=real;};
    window.Worker=class{
      postMessage(data){probes.push({worker:this,data});}
      terminate(){this.stopped=true;}
    };
    WarmthCallPanel.open();
  });
  const retest=page.locator("[data-action=pack-retest]");
  for(const i of [0,1]){
    await retest.click();
    await page.waitForFunction(i=>probes.length===i+1,i);
    assert.deepEqual(await page.evaluate(i=>probes[i].data,i),{open:true,benchmark:true});
    if(!i){
      await page.locator("[data-action=pack-cancel]").click();
      await retest.waitFor();
      assert.ok(await page.evaluate(async()=>probes[0].worker.stopped&&await local.limited()));
    }else{
      await page.evaluate(()=>probes[1].worker.onmessage({data:{ready:true,slow:false}}));
      await page.locator("[data-action=pack-remove]").waitFor();
      assert.equal(await retest.count(),0);
      assert.ok(await page.evaluate(async()=>await local.installed()&&!await local.limited()));
    }
  }
  await page.evaluate(()=>endProbe());
  await page.locator('[data-action=pack-remove]').click();
  await page.locator('[data-action=pack-get]').waitFor();
  // Inspect, cancel twice, explicitly activate, then remove. Opening
  // either panel may not opt a caller into running an acoustic model.
  for(const [source,tab] of [["wide","language"],["sound","sense"]]){
    await page.evaluate(()=>{
      const original=window.Worker,seen=window.workers=[];
      window.restoreWorker=()=>{window.Worker=original;};
      window.Worker=class{
        constructor(){this.posts=[];seen.push(this);}
        postMessage(data){this.posts.push(data);}
        terminate(){this.stopped=true;}
      };
      if(!document.querySelector(".wcp-body"))WarmthCallPanel.open();
    });
    await page.locator("[data-tab="+tab+"]").click();
    const btn=name=>page.locator("[data-action="+source+"-"+name+"]");
    await btn("get").waitFor();
    assert.equal(await page.evaluate(()=>workers.length),0);
    for(const [width,height] of [[320,568],[844,390],[390,844]]){
      await page.setViewportSize({width,height});
      assert.ok(await page.locator(".wcp-body").evaluate(b=>b.scrollWidth-b.clientWidth)<2);
    }
    const enabled=()=>page.evaluate(async key=>[await local[key+"Pack"].installed(),WarmthVoiceSense.settings()[key+"Audio"]],source);
    for(const i of [0,1]){
      await btn("get").click();
      await page.waitForFunction(k=>workers[k]?.posts.length===1,i);
      assert.deepEqual(await page.evaluate(k=>workers[k].posts,i),[{install:true,[source]:true}]);
      const bar=page.locator("[data-download="+source+"]");
      const status=()=>bar.evaluate(e=>e.closest(".wcp-block").previousElementSibling.querySelector("small").textContent);
      assert.equal(await status(),"0%");
      await page.evaluate(({i,key})=>{
        const w=workers[i],{total}=local[key+"Files"];
        w.onmessage({data:{progress:Math.floor(total*.4),resuming:true}});
        w.onmessage({data:{progress:Math.ceil(total*.64)}});
      },{i,key:source});
      assert.equal(await status(),"續傳 64%");
      assert.equal(await bar.evaluate(e=>e.value),64);
      if(i===0){
        await btn("cancel").click();
        await btn("get").waitFor();
      }else await page.evaluate(()=>WarmthCallPanel.close());
      await page.waitForFunction(k=>workers[k].stopped,i);
      assert.deepEqual(await enabled(),[false,false]);
    }
    await page.evaluate(async({source,tab})=>{
      restoreWorker();
      const f=local[source+"Files"],cache=await caches.open(f.cacheName);
      for(const name of ["runtime","model","ready"])await cache.put(f.key(name),new Response("fixture"));
      WarmthCallPanel.open(tab);
    },{source,tab});
    const on=k=>page.locator("[data-switch="+k+"]");
    const toggle=on(source+"Audio");
    await toggle.click();
    if(source==="wide"){
      assert.equal(await on("previewAudio").getAttribute("aria-checked"),"true");
      await on("previewAudio").click();
    }else await page.locator("[data-action=reset]").click();
    assert.equal(await toggle.getAttribute("aria-checked"),"false");
    await toggle.click();
    await page.locator("[data-action=apply]").click();
    assert.deepEqual(await enabled(),[true,true]);
    await page.evaluate(tab=>WarmthCallPanel.open(tab),tab);
    await btn("remove").click();await btn("get").waitFor();
    await page.locator("[data-action=apply]").click();
    assert.deepEqual(await enabled(),[false,false]);
  }
  const final=await page.evaluate(async()=>{
    WarmthCallPanel.close();
    return {...test,installed:await local.installed(),voice:YWSTT.voice};
  });
  assert.deepEqual(final,{mic:0,requests:0,sr:0,installed:false,voice:null});
  assert.deepEqual(errors,[]);
  console.log("PASS device selection, damaged, missing and unsupported pack, no implicit microphone, dictation or fallback.");
}finally{await browser.close();srv.close();}
