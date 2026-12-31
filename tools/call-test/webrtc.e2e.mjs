// A real Opus peer and data channel on loopback. MediaStreamDestination
// supplies both test signals. No API key, microphone, camera or model.
import assert from 'node:assert/strict';
import {localBrowser,waitForPageState} from '../check/browser-fixture.mjs';
const {base,browser,context,page,srv}=await localBrowser(undefined,[
  '--autoplay-policy=no-user-gesture-required','--allow-loopback-in-peer-connection',
  '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'
],{firefoxLoopback:process.env.RTC_FIREFOX==='1',firefoxImpair:process.env.RTC_IMPAIR==='1',serve(req,res,path){
  if (path!=='rtc')return;
  res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end('<div class="call" style="min-height:100px"><div class="top"></div><div class="subs"></div></div>');
  return true;
}});
const errors=[];
let impairment;
try {
  if(process.env.RTC_IMPAIR==='1')impairment=await (await import('./loopback.mjs')).loopback(page);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/rtc');
  await page.evaluate(()=>{
    const p=window.p={sent:[],history:[],toasts:[],requests:0,access:0,id:'peer',line:'',mine:''};
    p.x={id:p.id,ch:{id:'voice',name:'測試',data:{voice:{provider:'openai',voiceId:'cedar'}}},mic:v=>p.mic=v,
      typing:v=>p.typing=v,toast:v=>p.toasts.push(v.title),line:v=>p.line=v,mine:v=>p.mine=v};
    window.WarmthCallContext={
      ready:()=>true,
      live:()=>({recent:[{who:'char',text:'開場。'}],append(who,text){p.history.push([who,text]);}})
    };
    const ac=p.ac=new AudioContext({latencyHint:'interactive'});ac.resume();
    p.testAudio=fetch("/docs/angel-fm-takes/letter-1.wav").then(r=>r.arrayBuffer()).then(buf=>ac.decodeAudioData(buf));
    p.createTestStream=(hz)=>{
      const source=ac.createOscillator(),gain=ac.createGain(),out=ac.createMediaStreamDestination();
      gain.gain.value=.035;source.frequency.value=hz;
      if(hz===370)p.testSource={gain,out};
      source.connect(gain).connect(out);source.start();
      return out.stream;
    };
    Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async opts=>{
      p.access++;p.constraints=opts;
      if (p.late) return new Promise(resolve=>p.resolve=resolve);
      if (p.refuse) throw new DOMException('test','NotAllowedError');
      return p.device=p.createTestStream(370);
    }}});
    const readAsset=window.fetch.bind(window);
    window.fetch=async(url,opt)=>{
      if(String(url)===location.origin+"/os/call-text.wasm"&&
         opt?.mode==="same-origin"&&opt.credentials==="omit"&&opt.referrerPolicy==="no-referrer"&&
         !opt.method&&!opt.headers&&!opt.body)return readAsset(url,opt);
      if(url==='/api/characters/voice')return Response.json(p.x.ch);
      if(url==='/api/calls/peer/sang'){
        (p.songLog??=[]).push(JSON.parse(opt.body));
        return Response.json({});
      }
      if(url!=='/api/calls/peer/realtime'){p.other=true;throw Error('foreign relay');}
      p.requests++;p.sdp=opt.body;
      if(p.stopOnOffer)return new Promise((resolve,reject)=>{
        p.pending=opt.signal;
        opt.signal.addEventListener('abort',()=>reject(new DOMException('ended','AbortError')),{once:true});
      });
      if(p.pc) {
        p.pc.close();p.tone?.getTracks().forEach(t=>t.stop());p.receive?.disconnect();
      }
      const pc=p.pc=new RTCPeerConnection({iceServers:[]});
      pc.ontrack=e=>{
        p.track=e.track;
        p.receive=ac.createMediaStreamSource(new MediaStream([p.track]));
        p.analyser=ac.createAnalyser();p.receive.connect(p.analyser);
        const zero=ac.createGain();zero.gain.value=0;
        p.analyser.connect(zero).connect(ac.destination);
      };
      pc.ondatachannel=e=>{
        p.dc=e.channel;
        p.dc.onmessage=({data})=>p.sent.push(JSON.parse(data));
        p.packet=data=>p.dc.send(JSON.stringify(data));
        const welcome=()=>p.packet({type:'session.created',session:{expires_at:Math.floor(Date.now()/1000)+3600}});
        if(p.dc.readyState==="open")welcome();else p.dc.onopen=welcome;
      };
      await pc.setRemoteDescription({type:'offer',sdp:opt.body});
      p.tone=p.createTestStream(490);
      pc.addTrack(p.tone.getAudioTracks()[0],p.tone);
      await pc.setLocalDescription(await pc.createAnswer());
      if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
        pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')resolve();};
      });
      let answer=pc.localDescription.sdp;
      if(window.pairAudioPorts) {
        const source=p.client.pc;
        if(source.iceGatheringState!=="complete")await new Promise(ok=>{
          source.addEventListener("icegatheringstatechange",()=>{if(source.iceGatheringState==="complete")ok();});
        });
        // Use only a shared IPv4 host candidate. The fixture verifies
        // the address against this test machine's own interfaces.
        const candidate=/^a=candidate:\S+ 1 udp \d+ ([\d.]+) (\d+) typ host.*$/im;
        const parse=c=>c.localDescription.sdp.match(candidate);
        const a=parse(source),b=parse(pc);
        if(!a||!b||a[1]!==b[1])throw new Error("missing same-host test route");
        const gateway=await window.pairAudioPorts(a[1],[Number(a[2]),Number(b[2])]);
        let keep=false;
        answer=answer.split("\r\n").filter(line=>{
          if(!line.startsWith("a=candidate:"))return true;
          if(keep||!candidate.test(line))return false;
          keep=true;return true;
        }).join("\r\n").replace(candidate,x=>x.replace(" "+b[2]+" typ host"," "+gateway+" typ host"));
      }
      return new Response(answer,{headers:{'content-type':'application/sdp'}});
    };
    localStorage.setItem('warmth.local.call.engine','webrtc');
  });
  for(const name of ['yw-call-turn.js','os/call-rhythm.js','os/call-language.js','os/call-sense.js','os/call-singing.js','os/call-stream.js','os/call-webrtc.js','yw-call-monitor.js'])
    await page.addScriptTag({url:base+'/'+name});
  const info=await page.evaluate(async()=>{
    // Do not preconnect to any off-device service in this fixture.
    window.WarmthCallContext.ready=()=>false;
    YWCall.speak(p.x,'');
    const before=[p.access,p.requests];
    window.WarmthCallContext.ready=()=>true;
    const append=document.head.appendChild.bind(document.head);
    document.head.appendChild=el=>el.rel==='preconnect'?el:append(el);
    const cfg=WarmthRTC.config(p.x.ch);
    window.WarmthRTC={...WarmthRTC,Call:class extends WarmthRTC.Call {
      constructor(o){super(o);p.client=this;}
    }};
    YWCall.toggleMic(p.x);
    return {before,turn:cfg.audio.input.turn_detection,asr:cfg.audio.input.transcription,voice:cfg.audio.output.voice};
  });
  assert.deepEqual(info,{before:[0,0],turn:null,asr:{model:'gpt-live-transcribe'},voice:'cedar'});
  const until=async fn=>{
    try {await waitForPageState(page,fn,undefined,{timeout:6500});}
    catch(e){console.error(await page.evaluate(()=>({state:YWCall.state,pc:p.pc?.connectionState,dc:p.dc?.readyState,
      ice:p.pc?.iceGatheringState,audio:p.ac.state,stats:p.stats,energy:p.energy,meter:p.client?.endpoint,input:p.client?.inLevel,micState:p.client?.ac?.state,
      requests:p.requests,access:p.access,toasts:p.toasts,history:p.history.slice(-8),sent:p.sent.slice(-25).map(m=>m.type),
      userSpeaking:p.client?.userSpeaking,waiting:p.client?.waitingForReply,queued:p.client?.response?.queuedMs,
      turn:p.client?.serial,phase:p.client?.phase,inputs:p.client?.inputs.size,acks:p.client?.unsynced.length})),errors);throw e;}
  };
  await until(()=>p.dc?.readyState==='open' && p.track && p.sent.length && YWCall.state.status==='listening');
  await until(async()=>{
    const reports=Array.from((await p.pc.getStats()).values());
    p.inbound=reports.find(s=>s.type==='inbound-rtp');
    p.outbound=reports.find(s=>s.type==='outbound-rtp');
    p.stats=[p.inbound?.bytesReceived,p.outbound?.bytesSent];
    const sample=new Float32Array(1024);p.analyser.getFloatTimeDomainData(sample);
    p.energy=sample.reduce((n,x)=>n+x*x,0);
    return p.inbound?.bytesReceived>200 && p.outbound?.bytesSent>200 && p.energy>.001;
  });
  const transport=await page.evaluate(()=>({
    audio:p.constraints.audio,video:p.constraints.video,
    opus:/opus\/48000/i.test(p.sdp),noVideo:!p.sdp.includes('m=video'),mic:p.device.getAudioTracks()[0].enabled,
    first:p.sent[0]?.item?.content?.[0]?.text,requests:p.requests
  }));
  assert.deepEqual(transport,{audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},
    video:false,opus:true,noVideo:true,mic:true,first:'開場。',requests:1});
  await page.evaluate(()=>{
    p.packet({type:'input_audio_buffer.speech_started',item_id:'u1'});
    p.packet({type:'input_audio_buffer.speech_stopped',item_id:'u1'});
    p.packet({type:'input_audio_buffer.committed',item_id:'u1'});
    p.packet({type:'conversation.item.input_audio_transcription.delta',item_id:'u1',delta:'hello'});
  });
  await until(()=>p.mine==='hello');
  assert.equal(await page.evaluate(()=>p.sent.some(x=>x.type==='response.create')),false);
  await page.evaluate(()=>{
    p.packet({type:'conversation.item.input_audio_transcription.completed',item_id:'u1',transcript:'hello 你好'});
  });
  await until(()=>p.sent.at(-1)?.type==='response.create');
  await page.evaluate(()=>{
    const metadata=p.sent.at(-1).response.metadata;
    p.packet({type:'response.created',response:{id:'r1',metadata}});
    p.packet({type:'response.output_audio_transcript.delta',response_id:'r1',delta:'晚上'});
    p.packet({type:'output_audio_buffer.started',response_id:'r1'});
  });
  await until(()=>p.line==='晚上' && p.mine==='hello 你好' && YWCall.state.speaking && __ywCallMonitor.level>0);
  assert.equal(await page.evaluate(()=>p.device.getAudioTracks()[0].enabled),true);
  await page.evaluate(()=>{
    p.packet({type:'response.output_audio_transcript.done',response_id:'r1',transcript:'晚上好'});
    p.packet({type:'response.done',response:{id:'r1',status:'completed'}});
    p.packet({type:'output_audio_buffer.stopped',response_id:'r1'});
    p.packet({type:'conversation.item.input_audio_transcription.completed',item_id:'u1',transcript:'重複結果'});
  });
  await until(()=>p.history.length===2);
  assert.deepEqual(await page.evaluate(()=>p.history),[['user','hello 你好'],['char','晚上好']]);
  await page.evaluate(()=>{
    YWCall.send(p.x,'說一個故事');
    p.packet({type:'response.created',response:{id:'r2'}});
    p.packet({type:'output_audio_buffer.started',response_id:'r2'});
    p.packet({type:'response.output_audio_transcript.delta',response_id:'r2',delta:'不完整'});
  });
  await until(()=>p.line==='不完整');
  assert.equal(await page.evaluate(()=>YWCall.interrupt()),true);
  await until(()=>p.sent.at(-1).type==='output_audio_buffer.clear');
  assert.equal(await page.evaluate(()=>p.sent.at(-2).type),'response.cancel');
  await page.evaluate(()=>{
    p.packet({type:'response.output_audio_transcript.done',response_id:'r2',transcript:'不能復活'});
    p.packet({type:'response.done',response:{id:'r2',status:'completed'}});
    p.packet({type:'output_audio_buffer.stopped',response_id:'r2'});
    p.packet({type:'input_audio_buffer.speech_started',item_id:'u2'});
    p.packet({type:'input_audio_buffer.speech_stopped',item_id:'u2'});
    p.packet({type:'conversation.item.input_audio_transcription.completed',item_id:'u2',transcript:'等一下'});
  });
  await until(()=>YWCall.state.status==='waiting');
  assert.deepEqual(await page.evaluate(()=>[p.line,p.history.length,p.history.at(-1)]),['',3,['user','說一個故事']]);
  await page.evaluate(()=>{
    p.speak=(id,text,close=true)=>{
      p.packet({type:'input_audio_buffer.speech_started',item_id:id});
      p.packet({type:'input_audio_buffer.speech_stopped',item_id:id});
      p.packet({type:'input_audio_buffer.committed',item_id:id});
      if(close)p.final(id,text);
    };
    p.final=(id,text)=>p.packet({type:'conversation.item.input_audio_transcription.completed',item_id:id,transcript:text});
    p.speak('u3','我今天想去……',false);
    p.speak('u4','看看星星。');
    p.final('u3','我今天想去……');
    p.speak('u5','[cough]');
  });
  await until(()=>p.sent.some(m=>m.type==='conversation.item.delete'&&m.item_id==='u5'));
  assert.equal(await page.evaluate(()=>p.sent.filter(m=>m.type==='response.create').length),2);
  await page.evaluate(()=>p.speak('u6','可以回答了'));
  await until(()=>p.sent.filter(m=>m.type==='response.create').length===3);
  assert.deepEqual(await page.evaluate(()=>p.history.at(-1)),['user','我今天想去…… 看看星星。']);
  await page.evaluate(()=>{
    const metadata=p.sent.at(-1).response.metadata;
    p.speak('u7','今日は何を話そうか？');
    p.packet({type:'response.created',response:{id:'late',metadata}});
    p.packet({type:'output_audio_buffer.started',response_id:'late'});
    p.packet({type:'response.output_audio_transcript.delta',response_id:'late',delta:'不應顯示'});
  });
  await until(()=>p.sent.filter(m=>m.type==='response.create').length===4);
  assert.deepEqual(await page.evaluate(()=>[p.line,p.requests,p.sent.at(-1).response.instructions.includes('本輪口語回覆用日語')]),['',1,true]);
  await page.evaluate(()=>{
    const metadata=p.sent.at(-1).response.metadata;
    p.packet({type:'response.created',response:{id:'ja',metadata}});
    p.packet({type:'output_audio_buffer.started',response_id:'ja'});
    p.packet({type:'response.output_audio_transcript.delta',response_id:'ja',delta:'こんにちは'});
  });
  await until(()=>p.line==='こんにちは');
  await page.evaluate(()=>p.speak('u8','嗯嗯'));
  await until(()=>p.sent.filter(m=>m.type==='response.create').length===5);
  assert.ok(await page.evaluate(()=>p.sent.at(-1).response.instructions.includes('簡短接續')));
  await page.evaluate(()=>{
    const metadata=p.sent.at(-1).response.metadata;
    p.packet({type:'response.created',response:{id:'ja2',metadata}});
    p.packet({type:'output_audio_buffer.started',response_id:'ja2'});
    p.packet({type:'response.output_audio_transcript.done',response_id:'ja2',transcript:'おはよう'});
    p.packet({type:'response.done',response:{id:'ja2',status:'completed'}});
    p.packet({type:'output_audio_buffer.stopped',response_id:'ja2'});
  });
  await until(()=>p.history.at(-1)?.[1]==='おはよう');
  // A second text response must never claim the audio grant or leak its
  // translation into the visible transcript after the next spoken turn.
  await page.evaluate(()=>{
    const v=WarmthVoiceSense;
    v.save({...v.settings(),captions:"both",subtitle:"zh-TW"});
    p.speak("jp3","明日は何をする予定ですか？");
    p.lastGrant=()=>p.sent.findLast(m=>m.response?.metadata?.yw_turn);
    p.lastCaption=()=>p.sent.findLast(m=>m.response?.metadata?.yw_caption);
  });
  await until(()=>p.history.at(-1)?.[1]==='明日は何をする予定ですか？'&&p.lastGrant()?.response?.instructions?.includes('本輪口語回覆用日語')&&p.sent.filter(m=>m.type==='response.create').length>=6);
  await page.evaluate(()=>{
    const metadata=p.lastGrant().response.metadata;
    p.packet({type:"response.created",response:{id:"jp-answer",metadata}});
    p.packet({type:"output_audio_buffer.started",response_id:"jp-answer"});
    p.packet({type:"response.output_audio_transcript.done",response_id:"jp-answer",transcript:"散歩に行こうか？"});
  });
  await until(()=>p.lastCaption()&&p.line==="散歩に行こうか？");
  const sub=await page.evaluate(()=>{
    const event=p.lastCaption(),metadata=event.response.metadata;
    p.packet({type:"response.created",response:{id:"translate-1",metadata}});
    p.packet({type:"response.output_text.delta",response_id:"translate-1",delta:"要一起"});
    return event.response;
  });
  assert.deepEqual([sub.conversation,sub.output_modalities,sub.tools,sub.input.length,sub.input[0].content[0].text],
    ["none",["text"],[],1,"散歩に行こうか？"]);
  await until(()=>p.line==="要一起"&&YWCall.state.speaking&&document.querySelector(".yc-orig")?.textContent==="散歩に行こうか？");
  await page.evaluate(()=>{
    p.packet({type:"response.output_text.done",response_id:"translate-1",text:"要一起去散步嗎？"});
    p.packet({type:"response.done",response:{id:"jp-answer",status:"completed"}});
    p.packet({type:"output_audio_buffer.stopped",response_id:"jp-answer"});
  });
  await until(()=>p.history.at(-1)?.[1]==="散歩に行こうか？"&&p.line==="要一起去散步嗎？");
  await page.evaluate(()=>{
    const v=WarmthVoiceSense;
    v.save({...v.settings(),captions:"original"});
    p.packet({type:"response.output_text.done",response_id:"translate-1",text:"舊字幕"});
    p.packet({type:"response.done",response:{id:"translate-1",status:"completed",metadata:p.lastCaption().response.metadata}});
  });
  await until(()=>p.sent.some(m=>m.type==="response.cancel"&&m.response_id==="translate-1"));
  assert.deepEqual(await page.evaluate(()=>[p.line==="舊字幕",p.history.some(([,s])=>s==="要一起去散步嗎？"),p.requests]),[false,false,1]);
  // Switching hardware replaces only a track. No new API session, no
  // default-mic fallback on a missing device, no persistent device id.
  await until(()=>p.client.endpoint?.quietGate?.activity?.ready&&Number.isFinite(p.client.endpoint.quietGate.score));
  const swapped=await page.evaluate(async()=>{
    const detector=p.client.endpoint.quietGate.activity;
    const before=p.device.getAudioTracks()[0],pc=p.pc;
    const available=YWCall.deviceInfo().canIn;
    p.refuse=true;const denied=await YWCall.changeDevice("input","missing");p.refuse=false;
    const prev=before.readyState;
    const ok=await YWCall.changeDevice("input","test-input");
    if(!detector.closed||detector.worker||p.client.endpoint.quietGate.activity===detector)
      throw Error("detector followed previous device");
    return [available,denied,prev,ok,p.constraints.audio.deviceId?.exact,
      before.readyState,p.device.getAudioTracks()[0].enabled,YWCall.deviceInfo().inId,pc===p.pc,p.requests];
  });
  assert.deepEqual(swapped,[true,false,"live",true,"test-input","ended",true,"test-input",true,1]);
  const net=await page.evaluate(async()=>{
    // Normal media and data flow above. Inject only the metrics & ICE
    // events, to cover severe conditions without stressing any network.
    const c=p.client,pc=c.pc,get=pc.getStats,receiver=c.receiver;
    let inPackets=215,loss=25,jit=.061;
    pc.getStats=async()=>new Map([
      [0,{type:"candidate-pair",nominated:true,state:"succeeded",currentRoundTripTime:.463}],
      [1,{type:"inbound-rtp",kind:"audio",packetsReceived:inPackets,packetsLost:loss,jitter:jit}]]);
    c.receiver={jitterBufferTarget:null};c.counts=null;
    await c.quality();
    const weak={...YWCall.deviceInfo().link},target=c.receiver.jitterBufferTarget;
    c.sense.prefs.adapt=false;await c.quality();
    const reset=[c.receiver.jitterBufferTarget,YWCall.deviceInfo().link];
    c.sense.prefs.adapt=true;c.receiver=receiver;pc.getStats=get;
    const track=p.device.getAudioTracks()[0],state=()=>[track.enabled,YWCall.state.status];
    c.network("disconnected");
    const off=state();
    c.event({type:"input_audio_buffer.speech_started",item_id:"while-down"});
    c.event({type:"response.created",response:{id:"stale-offline"}});
    c.event({type:"output_audio_buffer.started",response_id:"stale-offline"});
    c.setMute(true);c.network("connected");
    const muted=state();
    c.setMute(false);c.network("disconnected");
    await new Promise(r=>setTimeout(r,100));
    c.network("completed");
    return [weak,target,reset,off,muted,state(),p.requests,YWCall.metrics.reconnect.n,c.inputs.size];
  });
  assert.deepEqual(net,[{weak:true,jitter:61,loss:10.4,rtt:463},142,[null,null],
    [false,"reconnecting"],[false,"muted"],[true,"listening"],1,2,0]);
  // Real local rendering, interruption and replay on top of the
  // established call. A long pause, feedback or a provisional command
  // must never start a new generation or an extra server reply.
  await page.evaluate(()=>{
    p.grants=()=>p.sent.filter(x=>x.type==="response.create").length;
    p.was=[p.grants(),p.history.length,p.requests,p.access];
    p.speak('music0','',false);
    p.packet({type:'conversation.item.input_audio_transcription.delta',item_id:'music0',delta:'哼一段'});
  });
  await until(()=>p.mine==='哼一段');
  assert.equal(await page.evaluate(()=>YWCall.music.active||YWCall.music.preparing),false);
  await page.evaluate(()=>p.final('music0','哼一段原創旋律。'));
  await until(()=>YWCall.music.active&&YWCall.state.song?.time>.24);
  await page.evaluate(()=>{
    p.seed=YWCall.music.score.seed;
    p.packet({type:'input_audio_buffer.speech_started',item_id:'music1'});
  });
  await until(()=>YWCall.state.song?.duck);
  await page.evaluate(()=>{
    p.packet({type:'input_audio_buffer.speech_stopped',item_id:'music1'});
    p.packet({type:'input_audio_buffer.committed',item_id:'music1'});
    p.final('music1','嗯嗯');
  });
  await until(()=>YWCall.music.active&&!YWCall.state.song?.duck);
  await page.evaluate(()=>p.speak('music2','先停一下。'));
  await until(()=>YWCall.music.paused);
  await page.evaluate(()=>p.speak('music3','繼續唱'));
  await until(()=>YWCall.music.active&&YWCall.state.song?.time>.45);
  await page.evaluate(()=>p.speak('music4','可以唱慢一點嗎？'));
  await until(()=>YWCall.music.active&&YWCall.music.prefs?.bpm===81&&YWCall.state.song?.time>.5);
  assert.equal(await page.evaluate(()=>YWCall.music.score.seed===p.seed),true);
  await page.evaluate(()=>p.speak('music5','等等，我還沒說完。'));
  await until(()=>YWCall.music.paused&&YWCall.state.status==='waiting');
  await page.evaluate(()=>p.speak('music6','不要唱了'));
  await until(()=>!YWCall.music.name&&!YWCall.music.active&&!YWCall.music.preparing);
  assert.equal(await page.evaluate(()=>p.songLog?.length>=1&&
    !p.other&&p.songLog.every(x=>x.mode==='hum')&&p.client.inputs.size===0&&
    JSON.stringify(p.was)===JSON.stringify([p.grants(),p.history.length,p.requests,p.access])),true);
  console.log('✓ Live session retained for synthesis, provisional input, feedback, pause, replay, tempo and cancellation.');
  await (await import('./live-input.mjs')).liveInput(page,until);
  // Advance only the renewal event. The physical mic, call and completed
  // history are retained, the old transport and timers must close.
  const baseMic=await page.evaluate(()=>{
    p.beforeRenew={device:p.device,dc:p.client.channel,router:p.client.sense.router,sent:p.sent.length};
    p.client.renewIdle();return p.access;
  });
  await until(()=>p.requests===2&&p.client.connected&&p.dc.readyState==="open"&&
    p.sent.slice(p.beforeRenew.sent).filter(m=>m.type==='conversation.item.create').length>=6);
  await until(()=>p.client.inLevel>0&&p.client.receiver&&p.pc.connectionState==="connected"&&p.client.renew);
  assert.deepEqual(await page.evaluate(()=>[
    p.client.sense.router===p.beforeRenew.router,p.device===p.beforeRenew.device,
    p.beforeRenew.dc.readyState,p.access,p.client.recent.map(m=>m.text).join('|')===p.history.slice(-6).map(m=>m[1]).join('|'),
    p.sent.slice(p.beforeRenew.sent).filter(m=>m.type==='response.create').length
  ]),[true,true,"closed",baseMic,true,0]);
  // The prior explicit "wait" survives mute/unmute and session rotation.
  // A new test conversation must release it using the same control as the UI.
  assert.deepEqual(await page.evaluate(()=>[YWCall.state.paused,YWCall.state.status,
    YWCall.continueListening(),YWCall.state.paused,YWCall.state.status]),[true,"waiting",true,false,"listening"]);
  console.log("✓ Scheduled renewal retains track, explicit hold, language state and ordered context without replaying any audio.");
  if(process.env.RTC_FIREFOX==="1")await (await import("./answer.mjs")).answerGate(page,until);
  if(process.env.RTC_SHORT)await (await import("./short-voice.mjs")).shortVoice(page,until,Math.min(200,Number(process.env.RTC_SHORT)));
  if(impairment)await impairment.exercise(until);
  if (process.env.RTC_BARGE_SAMPLES) await (await import("./barge.mjs")).exercise(page,until);
  // Optional real-time endurance run. The test exercises the same peer
  // continuously and checks the decoded audio in both directions, every
  // turn. Synthetic protocol frames are deliberately out of order.
  const minutes=Number(process.env.RTC_SOAK_MINUTES||0);
  if(minutes>0) {
    const start=performance.now(),duration=minutes*60000;
    // Measure coverage on every processed frame as well as at each turn.
    // The counter never reads the audio, sample text or score value.
    await page.evaluate(()=>{
      p.cover={frames:0,fallback:0,direct:0};
      const proto=WarmthVoiceSense.QuietGate.prototype,original=proto.push;
      proto.push=function(...args){
        const result=original.apply(this,args);
        p.cover.frames++;
        if(!Number.isFinite(this.score))p.cover.fallback++;
        if(this.activity.capture?.sensor?.confirmed)p.cover.direct++;
        return result;
      };
    });
    // Keep one language for the first hour. Then exercise the full
    // switch, quote and loan-word policy without a new call.
    const topics=[
      ['zh','你覺得今天要做什麼？','可以看看電影。'],
      ['ja','明日は何をする予定ですか？','ゆっくり休もうか。'],
      ['en','What kind of movies do you recommend?','A short comedy.'],
      ['yue','有冇啲搞笑嘅電影呀？','有呀，鍾意邊類喜劇？'],
      ['ko','한국 영화는 어때?','좋지! 어떤 장르를 좋아해?'],
      ['zh','我今天想去 convenience store。','想買什麼？'],
      ['zh','「ありがとう」是什麼意思？','意思是謝謝。']
    ];
    const followAt=minutes>=61?3600000:0;
    let i=0,last=0,inBytes=0,outBytes=0,priorLink=2,observed=0,coverage,switched=0;
    do {
      i++;
      if(process.env.RTC_STALL_RECOVERY==="1"&&i===3) {
        const state=await page.evaluate(()=>{
          const tap=p.client.tap;
          const wasDirect=!!tap.sensor?.confirmed;
          tap.fallback();
          return [wasDirect,!!tap.sensor,tap.delay];
        });
        assert.deepEqual(state,[true,false,2000]);
      }
      if(process.env.RTC_STALL_RECOVERY==="1"&&i===5) {
        await until(()=>p.client.tap.sensor?.confirmed);
        console.log("✓ Bounded main-thread fallback recovered the direct audio channel without redial.");
      }
      const [lang,question,answer]=performance.now()-start<followAt?
        ['zh','問題 '+i+'？','回答 '+i]:topics[(++switched)%topics.length];
      await until(()=>p.client.connected&&p.dc.readyState==="open"&&p.client.inLevel>0&&p.pc.connectionState==="connected");
      const result=await page.evaluate(async({i,question,answer})=>{
        p.soakAnswer=answer;
        const item_id='soak-in-'+i;
        p.packet({type:'input_audio_buffer.speech_started',item_id});
        p.packet({type:'input_audio_buffer.speech_stopped',item_id});
        p.packet({type:'input_audio_buffer.committed',item_id});
        p.prior=p.sent.filter(m=>m.type==='response.create').length;
        p.packet({type:'conversation.item.input_audio_transcription.completed',item_id,transcript:question});
        return p.history.length;
      },{i,question,answer});
      await until(()=>p.sent.filter(m=>m.type==='response.create').length>p.prior);
      await page.evaluate(i=>{
        const id='soak-out-'+i;
        p.packet({type:'response.created',response:{id,metadata:p.lastGrant().response.metadata}});
        p.packet({type:'output_audio_buffer.started',response_id:id});
        p.packet({type:'response.output_audio_transcript.delta',response_id:id,delta:p.soakAnswer});
      },i);
      await until(()=>p.line.includes(p.soakAnswer) && YWCall.state.speaking && __ywCallMonitor.level>0);
      await page.evaluate(async i=>{
        const id='soak-out-'+i;
        p.packet({type:'response.output_audio_transcript.done',response_id:id,transcript:p.soakAnswer});
        p.packet({type:'response.done',response:{id,status:'completed'}});
        if(i%4===0) YWCall.interrupt();
        p.packet({type:'output_audio_buffer.stopped',response_id:id});
      },i);
      await until(()=>!YWCall.state.speaking);
      const stats=await page.evaluate(async()=>{
        const reports=Array.from((await p.pc.getStats()).values()),newest=p.history.at(-1)?.[1];
        const incoming=reports.find(s=>s.type==='inbound-rtp'),outgoing=reports.find(s=>s.type==='outbound-rtp');
        const samples=new Float32Array(1024);p.analyser.getFloatTimeDomainData(samples);
        return {
          newest,rows:p.history.length,energy:samples.reduce((n,x)=>n+x*x,0),
          coverage:p.cover,reply:p.client.sense.router.reply,
          detector:p.client.endpoint?.quietGate?.activity.ready&&Number.isFinite(p.client.endpoint.quietGate.score),
          detectorState:((m)=>[m.ready===true,m.closed===true,m.epoch,m.seq-m.ack,m.stalls,!!m.retryAt])(
            p.client.endpoint.quietGate.activity
          ),
          received:incoming.bytesReceived,sent:outgoing.bytesSent,lost:incoming.packetsLost,
          status:p.pc.connectionState,mic:p.device.getTracks()[0].readyState,requests:p.requests,access:p.access,renew:p.client.sense.router===p.beforeRenew.router
        };
      });
      assert.equal(stats.rows,result+(i%4?2:1));assert.equal(stats.newest,i%4?answer:question);
      assert.equal(stats.reply.split('-')[0],lang,'turn '+i+' reply language');
      assert.equal(stats.mic,'live');assert.equal(stats.access,baseMic);assert.equal(stats.renew,true);assert.equal(stats.status,'connected');
      assert.ok(stats.energy>0);
      coverage=stats.coverage;
      if(stats.detector)observed++;
      else if(i<5||i%10===0)console.log('VAD fallback',i,stats.detectorState);
      if(i>1&&stats.requests===priorLink)assert.ok(stats.received>inBytes && stats.sent>outBytes);
      priorLink=stats.requests;
      inBytes=stats.received;outBytes=stats.sent;
      const ms=Math.round(performance.now()-start);
      if(i===1 || ms-last>290000 || ms>=duration) {
        console.log(JSON.stringify({ms,rounds:i,followTurns:switched,interrupts:Math.floor(i/4),inBytes,outBytes,lost:stats.lost,renewals:stats.requests-2,errors:errors.length,vadSamples:observed,...coverage}));
        last=ms;
      }
      if(ms>=duration)break;
      await new Promise(r=>setTimeout(r,Math.min(9700,Math.max(320,duration-ms))));
    }while(true);
    if(i>30) {
      assert.ok(observed>=i*.95,'voice activity running on at least 95% of sampled turns');
      assert.ok(coverage.frames>0&&coverage.fallback<=coverage.frames*.05,'usable VAD score on 95% of processed frames');
    }
  }
  const links=await page.evaluate(()=>p.requests);
  if(minutes>=120)assert.equal(links,4);
  await until(()=>p.client.endpoint.quietGate.activity.ready);
  const stopped=await page.evaluate(async()=>{
    const gate=p.client.endpoint.quietGate,detector=gate.activity;
    YWCall.toggleMic(p.x);const off=!p.device.getAudioTracks()[0].enabled && !p.mic;
    if(!detector.closed||detector.worker||detector.capture||p.client.tap.sensor||gate.score!=null)throw Error("detector retained on mute");
    YWCall.toggleMic(p.x);const on=p.device.getAudioTracks()[0].enabled && p.mic;
    p.late=true;
    const pending=YWCall.changeDevice("input","slow-permission");
    YWCall.stop(p.id);
    if(!gate.activity.closed||gate.activity.worker)throw Error('detector leaked on hangup');
    const late=p.createTestStream(420);p.resolve(late);
    if(await pending||late.getTracks()[0].readyState!=="ended"||YWCall.deviceInfo().inId) throw Error("late device switch");
    p.pc.close();p.tone.getTracks().forEach(t=>t.stop());
    return [off,on,p.device.getAudioTracks()[0].readyState,YWCall.state.id,p.requests];
  });
  assert.deepEqual(stopped,[true,true,'ended','',links]);
  const late=await page.evaluate(async()=>{
    const pause=()=>new Promise(resolve=>setTimeout(resolve,15));
    p.late=true;YWCall.toggleMic(p.x);await pause();YWCall.stop();
    const stream=p.createTestStream(610);p.resolve(stream);await pause();
    const late=stream.getAudioTracks()[0].readyState;
    p.late=false;p.refuse=true;YWCall.toggleMic(p.x);await pause();
    const err=[p.requests,p.mic,p.typing];YWCall.stop();
    p.refuse=false;p.stopOnOffer=true;YWCall.toggleMic(p.x);
    for(let i=0;i<60&&!p.pending;i++)await pause();
    YWCall.stop();await pause();
    return [late,err,p.pending?.aborted,p.device.getAudioTracks()[0].readyState];
  });
  assert.deepEqual(late,['ended',[links,false,true],true,'ended']);
  await page.evaluate(()=>{
    p.stopOnOffer=false;p.typing=false;
    YWCall.toggleMic(p.x);
  });
  await until(()=>p.client?.connected && YWCall.state.status==="listening");
  await page.evaluate(()=>p.client.network("disconnected"));
  await until(()=>p.typing&&p.device.getTracks()[0].readyState==="ended");
  assert.deepEqual(await page.evaluate(async()=>{
    p.pc.close();p.tone.getTracks().forEach(t=>t.stop());
    YWCall.stop();await p.ac.close();
    return [p.client.closed,p.requests,p.mic];
  }),[true,links+2,false]);
  assert.deepEqual(errors,[]);
  console.log('✓ Two local WebRTC peers exchange Opus while captions stream. Commit after playout, cancel, mute and reject late permissions/SDP.');
} finally {impairment?.close();await context.close();await browser.close();srv.close();}
