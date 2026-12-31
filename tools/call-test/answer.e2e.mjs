// Exercise both the flow-through and the reversible Web Audio path with
// a synthetic remote stream. The fixture never asks for a microphone.
import assert from "node:assert/strict";
import {localBrowser} from "../check/browser-fixture.mjs";
const {base,browser,page,srv}=await localBrowser(undefined,["--autoplay-policy=no-user-gesture-required"],{
  firefoxLoopback:process.env.ANSWER_FIREFOX==="1",desktopWebKit:process.env.CHECK_WEBKIT==="1",
  serve(req,res,path){
    if(path!=="gate")return;
    res.writeHead(200,{"content-type":"text/html;charset=utf-8"}).end("<button>Start</button>");
    return true;
  }
});
const errors=[];
try{
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/gate");
  for(const script of ["stream","webrtc"])await page.addScriptTag({url:base+"/os/call-"+script+".js"});
  await page.evaluate(()=>{
    const p=window.p={items:[],grants:0,errors:[]};
    document.querySelector("button").onclick=async()=>{
      const ac=p.ac=new AudioContext({latencyHint:"interactive"});
      await ac.resume();
      await ac.audioWorklet.addModule("/os/call-capture.js");
      // Same path as the browser remote audio receiver, no peer required.
      const call=p.call=new WarmthRTC.Call({
        id:"answer",ch:{id:"test"},sense:{clear(){},pause(){},interrupt(){},policy(){return {};}},
        store:{append:(who,text)=>{p.items.push(text);}},
        x:{line(){},toast(){}},notify(){},failed:code=>p.errors.push(code)
      });
      const sender=new AudioContext({latencyHint:"interactive"});
      p.sender=sender;await sender.resume();
      p.stream=()=>{
        const src=sender.createOscillator(),gain=sender.createGain(),sink=sender.createMediaStreamDestination();
        src.frequency.value=170;gain.gain.value=.015;
        src.connect(gain).connect(sink);src.start();(p.sources??=[]).push([src,gain,sink]);
        return sink.stream;
      };
      const media=p.stream();
      call.ac=ac;call.connected=true;call.tap={node:{port:true},close(){}};
      call.receive({track:media.getAudioTracks()[0],streams:[media]});
      p.ready=true;
    };
  });
  await page.click("button");
  await page.waitForFunction(()=>p.ready);
  const config=await page.evaluate(()=>{
    const c=p.call;
    c.response=c.slot("char","out");
    c.response.text="完整的回答";
    c.event({type:"output_audio_buffer.started",response_id:"out"});
    return {graph:c.output.graph,direct:c.output.direct,sink:c.sink===p.ac,single:c.remote.muted===c.output.direct};
  });
  assert.equal(config.graph,true);
  assert.equal(config.direct,config.sink);
  assert.equal(config.single,true);
  await page.waitForFunction(()=>p.call.output.level()>.003).catch(async error=>{
    console.error("no receiver audio",config,await page.evaluate(()=>[p.ac.state,p.ac.currentTime,p.sender.currentTime,p.sources[0][2].stream.active,p.call.remote.readyState,p.call.playing,p.call.blocked,p.errors]),errors);throw error;
  });
  await page.evaluate(()=>{
    const c=p.call;
    c.anticipate(60);p.start=c.ac.currentTime;
  });
  await page.waitForFunction(()=>p.call.ac.currentTime-p.start>.25&&p.call.output.level()===0&&p.call.response.playedMs!=null);
  assert.equal(await page.evaluate(()=>{
    const c=p.call;
    c.response.done=true;
    c.event({type:"output_audio_buffer.stopped",response_id:"out"});
    c.dip=false;c.syncVolume();
    return c.playing&&c.response.draining&&!p.items.length;
  }),true);
  await page.waitForFunction(()=>p.call.playing&&p.call.output.level()>.003);
  await page.waitForFunction(()=>!p.call.playing&&p.call.output.level()===0);
  assert.deepEqual(await page.evaluate(()=>p.items),["完整的回答"]);
  // Two long, ambiguous onsets on the same answer should not turn
  // into an overflow and permanent cut. A real partial still wins.
  await page.evaluate(()=>{
    const c=p.call;
    c.response=c.slot("char","next");
    c.response.text="這句沒有播完";
    c.event({type:"output_audio_buffer.started",response_id:"next"});
    c.anticipate(30);p.start=c.ac.currentTime;
  });
  await page.waitForFunction(()=>p.call.dip&&p.call.ac.currentTime-p.start>.90);
  await page.evaluate(()=>{p.call.dip=false;p.call.syncVolume();});
  await page.waitForFunction(()=>p.call.response?.queuedMs>=800&&p.call.output.level()>.003);
  await page.evaluate(()=>p.call.anticipate(45));
  await page.waitForFunction(()=>p.call.response?.queuedMs>=1500&&!p.call.dip&&p.call.output.level()>.003);
  assert.deepEqual(await page.evaluate(()=>{
    const c=p.call;
    c.anticipate(50);
    const a=[c.playing,c.outputMuted];
    const row={ducked:true,overlap:true,local:true};
    c.x.mine=()=>{};c.sense.partial=()=>"question";
    c.preview(row,"欸，等一下！");
    return [...a,c.playing,c.outputMuted,p.items];
  }),[true,false,false,true,["完整的回答"]]);
  await page.evaluate(()=>{
    const c=p.call;
    c.tap=null;
    const media=p.stream();
    c.receive({track:media.getAudioTracks()[0],streams:[media]});
    c.response=c.slot("char","plain");
    c.event({type:"output_audio_buffer.started",response_id:"plain"});
    p.direct=c.remote.srcObject===media&&!c.remote.muted;
    c.speaker(false);
    p.muted=c.remote.muted;
    c.close();p.sender.close();
  });
  await page.waitForFunction(()=>p.ac.state==="closed");
  assert.deepEqual(await page.evaluate(()=>[p.direct,p.muted,p.call.remote.srcObject,p.errors,p.items]),
    [true,true,null,[],["完整的回答"]]);
  assert.deepEqual(errors,[]);
  console.log("✓ Drained in Graph, one audible route, fallback, speaker mute, release",config);
} finally{await browser.close();srv.close();}
