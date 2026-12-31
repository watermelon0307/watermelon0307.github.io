// Scribe -> the existing selected role pipeline. The WebSocket is
// intercepted locally. No credentials, hardware or third-party network.
import assert from 'node:assert/strict';
import {localBrowser,waitForPageState} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser(undefined,["--autoplay-policy=no-user-gesture-required"]);
const errors=[];
const until=fn=>waitForPageState(page,fn,undefined,{timeout:4900,polling:15});
let stream,frames=0,bad=0;
const terms=[];
let policy="ok";
const send=(message_type,text,turn_probability)=>stream.send(JSON.stringify({message_type,text,turn_probability}));
try {
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(base+"/stt-test",r=>r.fulfill({contentType:"text/html",body:'<meta charset="utf-8"><div class="call"><div class="top"></div><div class="subs"></div></div>'}));
  await page.routeWebSocket("**/asr",r=>{
    stream=r;
    r.onMessage(text=>{
      const e=JSON.parse(text);
      if(e.message_type==="update_keyterms"){
        terms.push(e.keyterms);
        assert.deepEqual(Object.keys(e).sort(),["keyterms","message_type"]);
        if(policy==="reject")r.send(JSON.stringify({message_type:"keyterms_update_rejected",reason:"invalid_keyterm"}));
        if(policy==="ok")r.send(JSON.stringify({message_type:"keyterms_updated",keyterm_count:e.keyterms.length}));
        return;
      }
      if(e.message_type!=="input_audio_chunk"||e.sample_rate!==24000||Buffer.from(e.audio_base_64,"base64").length!==1920)bad++;
      frames++;
    });
    r.send(JSON.stringify({message_type:"session_started",config:{model_id:"scribe_v3_live"}}));
  });
  await page.goto(base+"/stt-test");
  await page.evaluate(()=>{
    const p=window.p={models:[],access:0,signs:0,connections:0,alerts:[],allowed:true};
    Object.assign(localStorage,{"warmth.local.call.engine":"scribe",yw_call_hum:"off",yw_call_idle:"off",yw_call_bye:"off"});
    p.x={id:"voice",ch:{id:"role",name:"星野",data:{voice:{provider:"browser"}}},mic:v=>p.mic=v,
      typing:v=>p.typing=v,toast:v=>p.alerts.push(v.title),line:v=>p.line=v,mine:v=>p.mine=v};
    const ac=p.ac=new AudioContext();ac.resume();
    Object.defineProperty(navigator,"mediaDevices",{value:{getUserMedia:async o=>{
      p.access++;p.options=o;
      const out=ac.createMediaStreamDestination(),tone=ac.createOscillator(),gain=ac.createGain();
      tone.frequency.value=330;gain.gain.value=.04;tone.connect(gain).connect(out);tone.start();
      p.stream=out.stream;
      if(p.delay)await new Promise(ok=>p.resume=ok);
      return out.stream;
    }}});
    window.WarmthCallContext={scribe:(id,cid)=>p.allowed&&id==="voice"&&cid==="role"};
    window.YWSTT={canListen:false,auto(){throw Error("no second engine")},playback(){}};
    window.fetch=async(url,o)=>{
      if(url==="/api/characters/role")return Response.json(p.x.ch);
      if(url==="/api/calls/voice/scribe") {
        p.signs++;return new Response("sutkn_test_once");
      }
      if(!url.endsWith("/say"))throw Error("unexpected upload");
      p.models.push(JSON.parse(o.body));
      return new Response("data: "+JSON.stringify({done:1})+"\n\n",{headers:{"content-type":"text/event-stream"}});
    };
    const WS=window.WebSocket;
    window.WebSocket=class extends WS{
      constructor(url){
        const u=new URL(url);
        if(u.origin!=="wss://api.elevenlabs.io"||u.pathname!=="/v1/speech-to-text/realtime"||
           u.searchParams.get("token")!=="sutkn_test_once")throw Error("invalid socket");
        super("ws://"+location.host+"/asr");
        p.connections++;u.searchParams.delete("token");p.params=Object.fromEntries(u.searchParams);
      }
    };
  });
  for (const name of ["yw-call-turn","os/call-sense","os/call-language","os/call-rhythm","os/call-scribe","os/call-stream","yw-call-monitor","os/call-panel"])
    await page.addScriptTag({url:base+"/"+name+".js"});
  assert.deepEqual(await page.evaluate(()=>{
    window.WarmthVoiceLink={...WarmthVoiceLink,Endpoint:class extends WarmthVoiceLink.Endpoint{
      constructor(){super();p.meter=this;}
    }};
    WarmthRhythm.save("role",{words:"星之來信 = 發音限定\nMinecraft"});
    YWCall.speak(p.x,"");const intro=[p.access,p.signs,p.connections];
    YWCall.toggleMic(p.x);return intro;
  }),[0,0,0]);
  await until(()=>YWCall.state.status==="listening"&&YWCall.inputLevel>0);
  await until(()=>Number.isFinite(p.meter.quietGate.score));
  assert.equal(await page.evaluate(()=>p.meter.quietGate.activity.capture?.sensor?.confirmed),true);
  const params=await page.evaluate(()=>p.params);
  assert.equal(params.model_id,"scribe_v3_live");
  assert.equal(params.commit_strategy,"turn_prediction");
  assert.equal(params.multilang_mode,"true");
  assert.equal(params.filter_background_audio,"true");
  assert.equal(params.language_code,undefined);
  assert.equal(params.keyterms,undefined);
  assert.equal(params.diarize,undefined);
  await page.addStyleTag({url:base+"/os/call-panel.css"});
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>WarmthCallPanel.open("call","role",true));
  const opt=page.locator('[data-action="scribe-terms"]');
  await opt.waitFor({timeout:4900});
  assert.match(await opt.locator("..").innerText(),/20%/);
  assert.doesNotMatch(await opt.locator("..").innerText(),/發音限定/);
  await opt.evaluate(b=>b.click());
  assert.deepEqual(terms,[],"no opt-in from a synthetic event");
  await page.evaluate(()=>WarmthRhythm.save("role",{words:"Mio = 專用念法\nMinecraft"}));
  await opt.click();
  await until(()=>document.querySelector('[data-action="scribe-terms"]').parentNode.innerText.includes("Mio"));
  assert.deepEqual(terms,[],"do not send a changed list");
  await page.evaluate(()=>WarmthCallPanel.open("call","role",true));
  if(process.env.CHAT_SHOTS) {
    const {mkdir}=await import('node:fs/promises');
    await mkdir(process.env.CHAT_SHOTS,{recursive:true});
    await opt.scrollIntoViewIfNeeded();
    await page.screenshot({path:process.env.CHAT_SHOTS+"/scribe-terms.png"});
  }
  policy="reject";
  await opt.click();
  await until(()=>!YWCall.scribeTerms.busy&&!document.querySelector('[data-action="scribe-terms"]').disabled);
  assert.deepEqual(terms,[["Minecraft","Mio"]]);
  assert.equal(await page.evaluate(()=>YWCall.scribeTerms.enabled),false);
  policy="ok";
  await opt.click();await until(()=>YWCall.scribeTerms.enabled&&YWCall.scribeMode==="active");
  await opt.click();await until(()=>!YWCall.scribeTerms.enabled&&YWCall.scribeMode==="available");
  assert.deepEqual(terms,[["Minecraft","Mio"],["Minecraft","Mio"],[]]);
  await page.evaluate(()=>WarmthCallPanel.close());
  send("partial_transcript","我今天想",.32);
  await until(()=>YWCall.turnPrediction===.32&&p.mine==="我今天想");
  send("eager_end_of_turn","我今天想去",.8);
  send("turn_resumed");
  send("committed_transcript","我今天想去……",.98);
  await until(()=>YWCall.state.waiting);
  assert.equal(await page.evaluate(()=>p.models.length),0);
  send("partial_transcript","convenience store。",.94);
  await until(()=>p.mine?.includes("store"));
  send("committed_transcript","convenience store。",.96);
  await until(()=>p.models.length===1);
  const turn=await page.evaluate(()=>p.models[0].text);
  assert.ok(turn.includes("我今天想去")&&turn.includes("convenience store"));
  send("partial_transcript","等等，我還沒說完。",.99);
  send("committed_transcript","等等，我還沒說完。");
  await until(()=>YWCall.state.paused);
  send("committed_transcript","等一下還要看電影。",.96);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>p.models.length),1);
  send("committed_transcript","繼續說。",.9);
  await until(()=>p.models.length===2);
  send("committed_transcript","今日は何を話そうか？",.91);
  await until(()=>p.models.length===3);
  assert.deepEqual(await page.evaluate(()=>[YWCall.perception.reply_language,p.connections,p.access,p.signs,YWCall.deviceInfo().canIn]),["ja-JP",1,1,1,true]);
  assert.ok(frames>0);assert.equal(bad,0);
  send("quota_exceeded");
  await until(()=>p.typing&&!p.mic);
  assert.deepEqual(await page.evaluate(()=>[p.stream.getTracks()[0].readyState,p.connections,p.signs,p.access]),["ended",1,1,1]);
  await page.evaluate(()=>{p.typing=false;YWCall.toggleMic(p.x);});
  await until(()=>!!YWCall.scribeTerms);
  assert.equal(await page.evaluate(()=>YWCall.scribeTerms.enabled),false);
  assert.equal(terms.length,3,"previous paid confirmation must not carry over");
  await page.evaluate(()=>WarmthCallPanel.open("call","role",true));
  await opt.click();await until(()=>YWCall.scribeTerms.enabled);
  policy="reject";
  await opt.click();await until(()=>!p.mic&&p.typing);
  assert.deepEqual(await page.evaluate(()=>[p.stream.getAudioTracks()[0].readyState,p.alerts.at(-1)]),["ended","已關閉 Scribe 收音"]);
  await page.evaluate(()=>{WarmthCallPanel.close();p.allowed=false;p.typing=false;YWCall.toggleMic(p.x);});
  await until(()=>p.typing&&!p.mic);
  assert.equal(await page.evaluate(()=>p.access),2);
  const late=await page.evaluate(async()=>{
    p.allowed=true;p.delay=true;YWCall.toggleMic(p.x);YWCall.stop();p.resume();
    await new Promise(ok=>setTimeout(ok,120));
    return [p.signs,p.connections,p.access,p.stream.getTracks()[0].readyState,Object.values(localStorage).join("").includes("sutkn_")];
  });
  assert.deepEqual(late,[2,2,3,"ended",false]);
  assert.deepEqual(errors,[]);
  console.log("✓ Scribe v3 Live fixture:",frames,"PCM packets, per-lease keyterm consent, rejected and cleared terms, partial + resume, no early answer or silent retry, mixed script, quota and late permission.");
} catch(e) {
  console.error(await page.evaluate(()=>({access:p.access,connections:p.connections,calls:p.signs,alerts:p.alerts,state:YWCall.state,
    meter:p.meter,mine:p.mine,models:p.models.map(m=>m.text)})),errors,frames);throw e;
} finally {await browser.close();srv.close();}
