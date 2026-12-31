// Cross-browser harness for the isolated four-bar recorder. Nothing is
// obtained from an actual microphone. Full call integration uses CALL_TAKE=1.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {localBrowser} from "../check/browser-fixture.mjs";

const errors=[],requests=[];
const {browser,page,srv,base}=await localBrowser({width:320,height:568},["--autoplay-policy=no-user-gesture-required"],{
  firefoxLoopback:process.env.TAKE_FIREFOX==="1",
  serve(req,res,path) {
    if(req.method!=="GET")requests.push(path);
    if(path!=="solo")return false;
    res.writeHead(200,{"content-type":"text/html; charset=utf-8"});
    res.end('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="stylesheet" href="/os/call-panel.css"><script src="/os/call-singing.js"></script><button>Open</button>');
    return true;
  }
});
const shot=async name=>{
  if(!process.env.CHAT_SHOTS)return;
  await mkdir(process.env.CHAT_SHOTS,{recursive:true});
  await page.screenshot({path:process.env.CHAT_SHOTS+"/"+name+".png"});
};
const state=()=>page.evaluate(()=>({
  ready:__probe.stream?.getAudioTracks()[0]?.readyState,
  count:__probe.count,done:__probe.done,closed:__probe.closed,
  text:document.querySelector(".wcp-take [role=status]")?.textContent
}));
const wait=async(fn,timeout=8500)=>{
  try {await page.waitForFunction(fn,null,{timeout});}
  catch(e){console.error(await state(),errors);throw e;}
};
try {
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(base+"/solo");
  await page.evaluate(async()=>{
    const {openTake}=await import("/os/call-take.mjs");
    const data=window.__probe={count:0,done:0,closed:0};
    const prefs=WarmthSinging.validate({bpm:175});
    const rendered=await WarmthSinging.perform(null,{prefs}).promise;
    URL.revokeObjectURL(rendered.url);
    const score=rendered.res.score;
    WarmthSinging.edit(score,0,0,"scale");
    document.querySelector("button").onclick=async()=>{
      const audio=data.audio=new AudioContext();
      audio.resume().catch(()=>{});
      const osc=audio.createOscillator(),gain=audio.createGain();
      gain.gain.value=.16;osc.frequency.value=332;osc.connect(gain);osc.start();
      const getUserMedia=async()=>{
        data.count++;
        await audio.resume();
        const d=audio.createMediaStreamDestination();gain.connect(d);
        return data.stream=d.stream;
      };
      Object.defineProperty(navigator,"mediaDevices",{value:{getUserMedia},configurable:true});
      if(navigator.mediaDevices.getUserMedia!==getUserMedia)throw Error("Missing fixture");
      const ctrl=data.ctrl=new AbortController();
      const lease={signal:ctrl.signal,valid:()=>!ctrl.signal.aborted,release(){data.closed++;ctrl.abort();}};
      openTake({lease,prefs,score,night:true,title:"夜空",done(){data.done++;}});
    };
  });
  await page.click("button");
  await wait(()=>document.querySelector(".wcp-take [type=checkbox]")?.disabled===false);
  assert.equal((await state()).count,0);
  const start=async()=>{
    await page.locator(".wcp-take [type=checkbox]").check();
    await page.click("[data-take=record]");
    await wait(()=>document.querySelector(".wcp-take")?.dataset.recording==="active");
  };
  const noSpill=async()=>{
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll(".wcp-take,.wcp-take .wcp-body,.wcp-take .wcp-stage")]
      .every(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1)));
  };
  await noSpill();
  await start();
  await wait(()=>document.querySelector(".wcp-points").getAttribute("d")?.includes("M"));
  await shot("voice-320");
  await wait(()=>!document.querySelector("[data-mixer]").hidden);
  assert.equal((await state()).ready,"ended");
  await noSpill();
  await shot("mix-320");
  await page.click("[data-take=reset]");
  await start();
  await page.evaluate(()=>__probe.stream.getAudioTracks()[0].dispatchEvent(new Event("ended")));
  await wait(()=>__probe.stream.getAudioTracks()[0].readyState==="ended");
  assert.match((await state()).text,/中斷/);
  await start();
  await page.evaluate(()=>__probe.ctrl.abort());
  assert.deepEqual(await state(),{ready:"ended",count:3,done:1,closed:1,text:undefined});
  await page.evaluate(()=>__probe.audio.close());
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log("✓ 320px, dark mode, worklet timing, pitch curve, release on completion, permission revocation and account abort.");
}finally{await browser.close();srv.close();}
