// Real Web Audio capture and playout. A loopback-only mock answers
// WebSocket messages. No outside request, credential or hardware access.
import assert from 'node:assert/strict';
import {localBrowser,waitForPageState} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser(undefined,["--autoplay-policy=no-user-gesture-required"]);
const errors=[],sent=[];
const until=fn=>waitForPageState(page,fn,undefined,{timeout:4900,polling:15});
let route,links=0,audio=0,positive=0,bad=0;
const wait=async cond=>{
  for(let i=0;i<250;i++) {
    if(cond())return;
    await new Promise(ok=>setTimeout(ok,16));
  }
  throw Error("No expected socket response");
};
const send=v=>route.send(JSON.stringify(v));
const lastGrant=()=>sent.findLast(e=>e.type==="response.create");
const grantCount=()=>sent.filter(e=>e.type==="response.create").length;
const speaker=(id,text,ms=220)=>{
  send({type:"response.created",response:{id,metadata:lastGrant().response.metadata}});
  // A non-musical test signal, never recorded or sent to a provider.
  const frame=Buffer.alloc(ms*48);
  for(let i=0;i<frame.length/2;i++)frame.writeInt16LE(i%180<90?1700:-1700,i*2);
  send({type:"response.output_audio.delta",response_id:id,item_id:id+"-sound",content_index:0,delta:frame.toString("base64")});
  send({type:"response.output_audio_transcript.delta",response_id:id,delta:text});
};
const finish=(id,text)=>{
  send({type:"response.output_audio_transcript.done",response_id:id,transcript:text});
  send({type:"response.done",response:{id,status:"completed"}});
};
const input=(id,transcript,code)=>{
  send({type:"input_audio_buffer.speech_started",item_id:id});
  send({type:"input_audio_buffer.speech_stopped",item_id:id});
  send({type:"input_audio_buffer.committed",item_id:id});
  send({type:"conversation.item.input_audio_transcription.completed",item_id:id,transcript,languages:code?[{code}]:[]});
};
try {
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(base+"/voice-test",r=>r.fulfill({contentType:"text/html",body:'<meta charset="utf-8"><div class="call"><div class="top"></div><div class="subs"></div></div>'}));
  await page.routeWebSocket("**/fixture",r=>{
    route=r;links++;
    r.onMessage(text=>{
      const e=JSON.parse(text);
      if(e.type==="input_audio_buffer.append") {
        audio++;
        const b=Buffer.from(e.audio,"base64");
        if(b.length!==960)bad++;
        if(b.some(x=>x!==0))positive++;
      } else sent.push(e);
    });
    send({type:"session.created",session:{audio:{input:{
      turn_detection:{type:"semantic_vad",create_response:false,interrupt_response:false},transcription:{model:"gpt-transcribe"}
    }}}});
  });
  await page.goto(base+"/voice-test");
  await page.evaluate(()=>{
    const p=window.p={history:[],failures:[],access:0,calls:0,signs:0};
    localStorage.setItem("warmth.local.call.engine","socket");
    p.x={id:"demo",ch:{id:"sample",name:"春星",data:{voice:{provider:"openai",voiceId:"cedar"}}},
      mic:v=>p.mic=v,typing:v=>p.typing=v,line:t=>p.line=t,toast:v=>p.failures.push(v.title),mine:t=>p.mine=t};
    const ac=p.origin=new AudioContext({latencyHint:"interactive"});ac.resume();
    Object.defineProperty(navigator,"mediaDevices",{value:{getUserMedia:async constraints=>{
      p.access++;p.options=constraints;
      const signal=ac.createOscillator(),node=ac.createGain(),dest=ac.createMediaStreamDestination();
      signal.frequency.value=350;node.gain.value=.03;signal.connect(node).connect(dest);signal.start();
      return p.stream=dest.stream;
    }}});
    const append=document.head.appendChild.bind(document.head);
    document.head.appendChild=el=>el.rel==="preconnect"?el:append(el);
    window.WarmthCallContext={ready:()=>true,
      reference:(id,cid,pin)=>!p.revoked&&id==="demo"&&cid==="sample"&&pin?.id==="note"?"語言測試用中文筆記":"",
      live:()=>({recent:[],append(who,text){p.history.push([who,text]);}})};
    window.fetch=async(path,opts)=>{
      if(path==="/api/characters/sample")return Response.json(p.x.ch);
      if(path==="/api/calls/demo/realtime/socket"&&opts.method==="POST"&&!opts.body) {
        p.signs++;
        return new Response(p.invalid?"invalid":"ek_demo_only");
      }
      throw Error("unexpected request");
    };
    const WS=window.WebSocket;
    window.WebSocket=class extends WS {
      constructor(url,protocols) {
        if(url!=="wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1"||
           protocols.join(",")!=="realtime,openai-insecure-api-key.ek_demo_only")throw Error("wrong target");
        super("ws://"+location.host+"/fixture");
        p.calls++;p.ws=this;
      }
    };
  });
  for(const name of ["yw-call-turn","os/call-rhythm","os/call-language","os/call-sense","os/call-stream","os/call-webrtc","yw-call-monitor"])
    await page.addScriptTag({url:base+"/"+name+".js"});
  const cfg=await page.evaluate(()=>{
    window.WarmthRTC={...WarmthRTC,Call:class extends WarmthRTC.Call{
      constructor(x){super(x);p.client=this;}
    }};
    YWCall.speak(p.x,"");
    const opts={...WarmthVoiceSense.settings(),listen:"ja-JP"};
    const ws=WarmthRTC.config(p.x.ch,"",opts),rtc=WarmthRTC.config(p.x.ch,"",opts,"webrtc");
    const before=[p.calls,p.access,p.signs];
    YWCall.toggleMic(p.x);
    return [ws.audio.input,rtc.audio.input.transcription,before];
  });
  assert.deepEqual(cfg[0].format,{type:"audio/pcm",rate:24000});
  assert.deepEqual(cfg[0].transcription,{model:"gpt-transcribe",languages:["ja"]});
  assert.deepEqual(cfg[0].turn_detection,{type:"semantic_vad",eagerness:"auto",create_response:false,interrupt_response:false});
  assert.deepEqual(cfg[1],{model:"gpt-live-transcribe",languages:["ja"]});
  assert.deepEqual(cfg[2],[0,0,0]);
  await until(()=>p.client?.connected&&YWCall.state.status==="listening");
  await wait(()=>positive>3);
  assert.equal(bad,0);
  // The opt-in local language preview shares the authorized input.
  // Server endpointing still owns all of the socket's turn events.
  assert.ok(await page.evaluate(()=>!p.client.socketProbe));
  await page.evaluate(()=>p.client.sense.configure({...p.client.sense.prefs,previewAudio:true,yueAudio:true,turnAudio:true}));
  await until(()=>p.client.socketProbe?.activity.mode===5);
  send({type:"input_audio_buffer.speech_started",item_id:"a"});
  await until(()=>p.client.socketProbe?.activity.mode===10);
  assert.ok(await page.evaluate(()=>!p.client.socketProbe.turnOwner&&!p.client.socketProbe.wideOwner));
  assert.equal(sent.some(m=>m.type==="input_audio_buffer.commit"),false);
  send({type:"input_audio_buffer.speech_stopped",item_id:"a"});
  send({type:"input_audio_buffer.committed",item_id:"a"});
  send({type:"conversation.item.input_audio_transcription.completed",item_id:"a",transcript:"我今天想去……",languages:[{code:"zh"}]});
  await until(()=>YWCall.state.status==="waiting");
  assert.equal(grantCount(),0);
  input("b","看海，好不好？","zh");
  await wait(()=>grantCount()===1);
  assert.ok(lastGrant().response.instructions.includes("本輪口語回覆用"));
  speaker("answer","搭火車去嗎？",500);
  await until(()=>p.client.outLevel>.005&&p.line==="搭火車去嗎？"&&YWCall.state.speaking);
  // Brief feedback doesn't consume the tail of a streaming sentence.
  // Let a second block and the completion arrive while the clock is held.
  send({type:"input_audio_buffer.speech_started",item_id:"ack"});
  await until(()=>p.client.player.heldAt!==null&&p.client.remote.muted);
  send({type:"input_audio_buffer.speech_stopped",item_id:"ack"});
  send({type:"input_audio_buffer.committed",item_id:"ack"});
  send({type:"response.output_audio.delta",response_id:"answer",item_id:"answer-sound",
    content_index:0,delta:Buffer.alloc(240*48,2).toString("base64")});
  finish("answer","搭火車去嗎？");
  await until(()=>p.client.player.queue.length===2&&p.client.response?.done);
  const position=await page.evaluate(()=>p.client.player.played);
  await page.waitForTimeout(280);
  assert.deepEqual(await page.evaluate(()=>[p.client.player.played,p.client.player.queue.every(x=>!x.node),p.history.length]),[position,true,1]);
  send({type:"conversation.item.input_audio_transcription.completed",item_id:"ack",transcript:"嗯嗯"});
  await until(()=>p.client.player.heldAt===null&&p.client.player.queue.some(x=>x.node));
  assert.equal(grantCount(),1);
  assert.ok(!sent.some(m=>["response.cancel","conversation.item.truncate"].includes(m.type)));
  assert.equal(await page.evaluate(()=>p.history.length),1);
  await until(()=>p.history.length===2&&!YWCall.state.speaking);
  assert.deepEqual(await page.evaluate(()=>p.history),[["user","我今天想去…… 看海，好不好？"],["char","搭火車去嗎？"]]);
  assert.equal(lastGrant().response.instructions.includes("語言測試用中文筆記"),false);
  assert.ok(await page.evaluate(()=>YWCall.noteChannel()?.apply({id:"note",content:"語言測試用中文筆記"})));
  input("c","What about going by bike?","en");
  await wait(()=>grantCount()===2);
  assert.match(lastGrant().response.instructions,/英語|英文/);
  assert.ok(lastGrant().response.instructions.includes("語言測試用中文筆記"));
  await page.evaluate(()=>p.revoked=true);
  speaker("cut","這一段應該被打斷",2500);
  await until(()=>p.client.outLevel>.005&&p.client.player.queue.length===1);
  await page.waitForTimeout(120);
  input("d","でも、今日は疲れた。","ja");
  await wait(()=>grantCount()===3);
  const trim=sent.find(m=>m.type==="conversation.item.truncate");
  assert.equal(trim.item_id,"cut-sound");
  assert.equal(sent.filter(m=>m.type==="response.cancel"&&m.response_id==="cut").length,1);
  assert.ok(trim.audio_end_ms>0&&trim.audio_end_ms<2100);
  assert.equal(sent.some(m=>m.type==="output_audio_buffer.clear"),false);
  assert.ok(lastGrant().response.instructions.includes("本輪口語回覆用日語"));
  assert.equal(lastGrant().response.instructions.includes("語言測試用中文筆記"),false);
  assert.equal(await page.evaluate(()=>YWCall.noteChannel().selected),"");
  finish("cut","遲到的話");
  speaker("final","そっか。");
  finish("final","そっか。");
  await until(()=>p.history.at(-1)?.[1]==="そっか。");
  assert.deepEqual(await page.evaluate(()=>[p.calls,p.access,p.signs,p.history.length,p.client.player.queue.length]),[1,1,1,5,0]);
  await page.evaluate(()=>YWCall.toggleMic(p.x));
  await wait(()=>sent.some(m=>m.type==="input_audio_buffer.clear"));
  assert.ok(await page.evaluate(()=>!p.client.socketProbe&&!p.client.tap.sensor));
  const stopped=audio;
  await page.waitForTimeout(210);
  assert.equal(audio,stopped);
  await page.evaluate(()=>YWCall.toggleMic(p.x));
  await wait(()=>audio>stopped+2);
  await until(()=>p.client.socketProbe?.activity.mode===5);
  await page.evaluate(()=>p.client.sense.configure({...p.client.sense.prefs,listen:"zh-TW"}));
  await until(()=>!p.client.socketProbe&&!p.client.tap.sensor);
  await page.evaluate(()=>p.client.sense.configure());
  // Switch in the same session. The transcript service here is a fixture,
  // so these verify the app's actual per-response routing, not model fluency.
  const resume=process.env.SOCKET_TOPICS==="1";
  if(resume)await page.evaluate(()=>{
    p.client.sense.configure({...p.client.sense.prefs,resumeTopics:true});p.client.configure();
  });
  const turns=[
    ["中文","聊聊電影好嗎？","zh","喜歡喜劇嗎？"],
    ["日語","でも、今日はちょっと疲れてるんだよね。","ja","少し休む？"],
    ["英語","What kind of movies do you recommend?","en","A short comedy."],
    ["粵語","有冇啲搞笑嘅電影呀？","yue","有呀，鍾意邊類喜劇？"],
    ["韓語","한국 영화는 어때?","ko","좋지!"],
    ["中文","那我們繼續用中文聊吧。","zh","好啊。"],
    ["中文","我今天想去 convenience store。","zh","想買什麼？"],
    ["中文","「ありがとう」是什麼意思？","zh","是謝謝的意思。"],
    ["英語","接下來用英文回答我。","zh","Sure."],
    ["英語","今天好冷喔。","zh","Want a hot drink?"],
    ["中文","不用了，恢復自動跟隨。","zh","好。"]
  ];
  for(const [index,[lang,from,asr,to]] of turns.entries()) {
    const g=grantCount(),h=await page.evaluate(()=>p.history.length);
    const tag="follow-"+index;
    input(tag,from,asr);
    await wait(()=>grantCount()===g+1);
    const line=lastGrant().response.instructions.split("\n").find(t=>t.includes('本輪口語回覆用'));
    assert.ok(line?.includes(lang),String(index)+" "+lang+" "+line);
    assert.ok(!lastGrant().response.instructions.includes("語言測試用中文筆記"));
    speaker(tag+"-answer",to,145);finish(tag+"-answer",to);
    await until(()=>p.client.available());
    assert.deepEqual(await page.evaluate(n=>p.history.slice(n),h),[["user",from],["char",to]]);
  }
  assert.deepEqual(await page.evaluate(()=>[p.calls,p.access,p.signs]),[1,1,1]);

  // An idle 1012 issues a new ticket only after stopping the old channel.
  // Only recent text crosses the new link. No photos, old audio or retries.
  const saved=await page.evaluate(()=>p.history.slice(-6));
  const offset=sent.length,grants=grantCount(),before=audio;
  await route.close({code:1012,reason:"fixture restart"});
  await wait(()=>links===2&&audio>before+3);
  await until(()=>p.client.available());
  const replay=sent.slice(offset).filter(e=>e.type==="conversation.item.create");
  if(resume){
    assert.ok(replay.length>6&&replay.length<=12);
    assert.ok(JSON.stringify(replay).includes("聊聊電影好嗎？"));
    assert.doesNotMatch(JSON.stringify(replay),/語言測試用中文筆記|搭火車|input_audio|input_image/);
  }else assert.equal(replay.length,6);
  assert.deepEqual(replay.slice(-6).map(e=>[e.item.role,...e.item.content.map(t=>t.text)]),
    saved.map(([role,t])=>[role==="user"?"user":"assistant",t]));
  assert.deepEqual(await page.evaluate(()=>[p.calls,p.access,p.signs,p.stream.getTracks()[0].enabled]),[2,1,2,true]);
  assert.equal(grantCount(),grants);
  // Replace a still image with a marker. The question stays in the call
  // after the short-lived image has left the conversation.
  const image=async()=>{
    const last=sent.length;
    assert.equal(await page.evaluate(()=>p.client.typed("請說明圖表",{data:"demo-no-pixels"})),true);
    await wait(()=>sent.slice(last).some(m=>m.type==="response.create"));
    const frame=sent.slice(last).find(m=>m.item?.content?.[0]?.type==="input_image");
    assert.ok(frame?.item?.id);
    assert.equal(frame.item.content[0].image_url,"data:image/jpeg;base64,demo-no-pixels");
    assert.ok(sent.slice(last).some(m=>m.item?.content?.[0]?.text==="請說明圖表"));
    return frame.item.id;
  };
  const removed=id=>sent.filter(m=>m.type==="conversation.item.delete"&&m.item_id===id).length;
  const first=await image();
  assert.equal(removed(first),0);
  speaker("display","這是一張表格。");finish("display","這是一張表格。");
  await wait(()=>removed(first)===1);
  await until(()=>p.history.at(-1)?.[1]==="這是一張表格。");
  const next=await image();
  assert.notEqual(next,first);
  await page.evaluate(()=>p.client.interrupt());
  await wait(()=>removed(next)===1);
  assert.ok(!JSON.stringify(await page.evaluate(()=>[p.history,p.client.recent])).includes('demo-no-pixels'));
  // Change input with the old provider turn still open. The old
  // transcript may still be in flight and cannot take a new turn.
  await page.evaluate(()=>p.client.sense.configure({...p.client.sense.prefs,previewAudio:true}));
  await until(()=>p.client.socketProbe?.activity.ready);
  send({type:"input_audio_buffer.speech_started",item_id:"old-device"});
  await until(()=>p.client.userSpeaking);
  const changed=await page.evaluate(async()=>{
    const tap=p.stream.getTracks()[0],worker=p.client.socketProbe.activity;
    const ok=await p.client.changeInput("fixture-b");
    return [ok,worker.closed,tap.readyState,p.client.userSpeaking,p.client.capture===null,
      p.stream.getTracks()[0].readyState,p.client.sense.active,p.client.ignored.has("old-device")];
  });
  assert.deepEqual(changed,[true,true,"ended",false,true,"live",false,true]);
  input("old-device","遲到的話","zh");
  await wait(()=>removed("old-device")===1);
  await until(()=>p.client.socketProbe?.activity.ready);
  assert.ok(await page.evaluate(()=>!p.client.userSpeaking&&!p.client.inputOrder.length&&!p.history.some(x=>x[1]==="遲到的話")));
  const end=await page.evaluate(async()=>{
    YWCall.stop(p.x.id);
    await new Promise(ok=>setTimeout(ok,35));
    return [p.stream.getTracks()[0].readyState,p.client.ac.state,p.client.closed,p.client.tap.closed,
      Object.values(localStorage).join("").includes("ek_demo"),p.history.some(x=>x[1].includes("被打斷"))];
  });
  assert.deepEqual(end,["ended","closed",true,true,false,false]);
  await page.evaluate(()=>{p.invalid=true;YWCall.toggleMic(p.x);});
  await until(()=>p.typing&&p.signs===3);
  assert.equal(links,2);
  assert.equal(await page.evaluate(()=>p.stream.getTracks()[0].readyState),"ended");
  await page.evaluate(()=>{p.invalid=false;YWCall.toggleMic(p.x);});
  await until(()=>p.client?.connected&&p.calls===3);
  // A stale microphone queue must not leak out when congestion clears.
  const overheard=audio;
  await page.evaluate(()=>Object.defineProperty(p.ws,"bufferedAmount",{value:65537})&&true);
  await until(()=>p.client.closed&&p.typing);
  assert.equal(await page.evaluate(()=>p.stream.getTracks()[0].readyState),"ended");
  const last=audio;
  await page.waitForTimeout(120);
  assert.equal(audio,last);
  assert.ok(last>=overheard);
  assert.equal(grantCount(),grants+2);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({transport:"WS fixture",frames:audio,spoken:positive,corrupt:bad,truncated:trim.audio_end_ms,languageTurns:turns.length,connections:links}));
  console.log("✓ Semantic VAD, per-turn languages, streaming PCM, local cut and ordered playout. No access outside the call.");
} catch(e) {
  console.error({links,audio,positive,bad,errors,sent:sent.map(m=>m.type),status:await page.evaluate(()=>({
    mic:p.mic,signs:p.signs,access:p.access,active:YWCall?.state.status,phase:p.client?.phase,failures:p.failures,
    rt:p.client?.ws?.readyState,clock:p.client?.ac.state,input:p.client?.inLevel,output:p.client?.outLevel
  }))});throw e;
} finally {
  await browser.close();srv.close();
}
