// FLEURS or scripted audio through a silent 48 kHz graph, PCM detector and
// explicitly installed local worker. Test harness only. No saved words.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";

// Tests may assert the backend without exposing a runtime flag to the app.
export async function observeBackends(page){
  await page.evaluate(()=>{
    window.backends=[];
    window.Worker=class extends Worker {
      constructor(url,opts){
        super(url,opts);
        if(String(url).endsWith("/os/call-pack-worker.mjs"))
          this.addEventListener("message",({data})=>{
            if(data.ready)backends.push(data.engine);
          });
      }
    };
  });
}

export async function installFromPanel(page,base) {
  const shot=async name=>{
    if(!process.env.CALL_SHOTS)return;
    await mkdir(process.env.CALL_SHOTS,{recursive:true});
    await page.screenshot({path:join(process.env.CALL_SHOTS,name+".png")});
  };
  await page.addStyleTag({url:base+"/os/call-panel.css"});
  for(const file of ["os/call-rhythm","os/call-language","os/call-sense","os/call-panel","yw-stt"])
    await page.addScriptTag({url:base+"/"+file+".js"});
  await page.evaluate(async()=>{
    window.local=await import("./os/call-pack.mjs");
    window.ctrl=new AbortController();
    window.stats={calls:0,posts:0,errors:[],statusChecks:0,ready:false};
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{
      async getUserMedia(){stats.calls++;return stats.out.stream;}
    }});
    const request=window.fetch.bind(window);
    window.fetch=async(path,opts)=>{
      // The app's independent dictation feature checks local key availability.
      // A body-less GET is counted separately. Reject every audio POST.
      if(path==="/api/stt"&&(opts?.method||"GET")==="GET"&&opts?.body==null){
        stats.statusChecks++;
        return Response.json({openai:true,elevenlabs:true});
      }
      if((opts?.method||"GET")!=="GET"||opts?.body!=null||String(path).startsWith("/api/")){
        stats.posts++;throw Error("unexpected API request");
      }
      return request(path,opts);
    };
    WarmthCallPanel.open();
    if(!document.querySelector("[data-pref=engine]"))throw Error("settings failed to open");
  });
  await page.locator('[data-pref=engine]').selectOption("pack");
  const get=page.locator('[data-action=pack-get]');
  await get.waitFor();
  assert.equal(await page.evaluate(()=>stats.calls),0);
  assert.equal(await page.evaluate(()=>local.installed()),false);
  await shot("pack-download");
  const start=performance.now();
  await get.click();
  await page.locator('[data-action=pack-cancel]').waitFor();
  await shot("pack-progress");
  await page.locator('[data-action=pack-remove]').waitFor({timeout:150000});
  const ms=Math.round(performance.now()-start);
  await shot("pack-ready");
  for(const name of ["turn","sound"]){
    if(process.env["DEVICE_"+name.toUpperCase()]!=="1")continue;
    await page.locator("[data-tab=sense]").click();
    await page.locator("[data-action="+name+"-get]").click();
    const enable=page.locator("[data-switch="+name+"Audio]");
    await enable.waitFor({timeout:45000});
    await enable.click();
    await shot(name+"-ready");
  }
  await page.locator('[data-action=apply]').click();
  assert.equal(await page.evaluate(()=>WarmthRhythm.engine()),"pack");
  assert.equal(await page.evaluate(()=>WarmthVoiceSense.settings().turnAudio),process.env.DEVICE_TURN==="1");
  assert.equal(await page.evaluate(()=>WarmthVoiceSense.settings().soundAudio),process.env.DEVICE_SOUND==="1");
  assert.equal(await page.evaluate(()=>stats.calls),0);
  return ms;
}

export async function exercisePCM(page,count,labels=[]) {
  // Observe counts only in this isolated test page. A leading noise check
  // may rule out a veto without leaving any ticket on the final transcript.
  // Never log PCM, transcripts, intermediate class scores or participant IDs.
  if(process.env.DEVICE_SOUND==="1")await page.evaluate(()=>{
    const m=stats.soundMetrics={opened:0,unavailable:0,requested:0,returned:0,
      late:0,positive:0,failed:0};
    const open=local.soundPack.open;
    local.soundPack.open=async(...args)=>{
      let model;
      try {model=await open(...args);}catch(error){m.unavailable++;throw error;}
      const run=model.decode.bind(model);
      m.opened++;
      model.decode=(...input)=>{
        const start=performance.now();
        m.requested++;
        const result=run(...input);
        result.then(noise=>{
          m.returned++;
          if(performance.now()-start>400)m.late++;
          else if(noise===true)m.positive++;
        },()=>{m.failed++;});
        return result;
      };
      return model;
    };
  });
  await page.evaluate(()=>{
    Object.assign(localStorage,{yw_call_hum:"off",yw_call_idle:"off",yw_call_bye:"off"});
    Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{
      getVoices:()=>[],cancel(){},speak(u){
        if(u.text.trim()){if(window.benchVoice)stats.errors.push('unexpected fallback');queueMicrotask(()=>{u.onstart?.();u.onend?.();});}
      }
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    const role={id:"voice",name:"星野",data:{voice:{provider:window.benchVoice?"fixture":"browser"}}};
    const request=window.fetch;
    window.fetch=async(path,opts)=>{
      if(path==="/api/characters/voice")return Response.json(role);
      if(window.benchVoice&&path==="/api/tts"){
        const {text,voice}=JSON.parse(opts.body);
        stats.segments++;
        return window.benchVoice("speak",voice.callLocale,text,opts.signal);
      }
      if(path==="/api/calls/device/say"){
        // Read the actual chat policy. Use a fixed in-page answer by
        // default, or an explicitly selected local CPU test process.
        const text=JSON.parse(opts.body).text;
        if(!text)throw Error("missing text");
        if(stats.score)stats.answered+=text;
        if(stats.expectedMode&&YWCall.state.mode!==stats.expectedMode)stats.errors.push("mode");
        const reply=YWCall.policy("device").locale;
        stats.decisions.push(reply);
        stats.policyMs.push(stats.endAt?Date.now()-stats.endAt:null);
        if(stats.results.length)stats.results.at(-1).reply=reply;
        if(window.benchVoice)return window.benchVoice("talk",reply,text,opts.signal);
        return new Response('data: {"d":"好。"}\n\ndata: {"done":1}\n\n',
          {headers:{"content-type":"text/event-stream"}});
      }
      return request(path,opts);
    };
    stats.x={id:"device",ch:role,mic(){},typing(){},line(){},mine(){},toast(){}};
  });
  for(const name of ["yw-call-turn.js","yw-call-monitor.js"])
    await page.addScriptTag({url:new URL(name,page.url()).href});
  if(process.env.DEVICE_TIMING==="1")await page.evaluate(()=>{stats.timing=true;});
  const warm=await page.evaluate(async()=>{
    const t=window.stats,start=performance.now();
    const ac=t.ac=new AudioContext({sampleRate:48000});
    await ac.resume();
    t.out=ac.createMediaStreamDestination();
    const s=t.silence=ac.createConstantSource();
    s.offset.value=0;s.connect(t.out);s.start();
    if(window.benchVoice)window.startMeter(ac,t);
    const listen=YWSTT.auto.bind(YWSTT);
    const proto=WarmthVoiceSense.Session.prototype,commit=proto.commit;
    proto.commit=function(text,...args){
      const d=commit.call(this,text,...args);
      t.routing.push({chars:text.length,recognizer:this.lastInfo?.language,
        language:d.primary,source:d.evidence,uncertain:d.uncertain,reply:d.reply});
      return d;
    };
    YWSTT.auto=(done,draft,continuous,opts)=>{
      const {onState,onError}=opts;
      return listen((text,meta)=>{
        const row={asr:meta.language,local:meta.localModel,chars:text.length,
          confidence:Math.round(100*meta.languageConfidence),wordPeak:meta.wordPeak==null?null:Math.round(100*meta.wordPeak),early:!!meta.earlyDecode,
          ms:meta.sttAt-meta.endAt,audioMs:meta.voicedMs,pending:meta.pendingChunks};
        if(t.timing){
          const tail=text.trim().slice(-1);
          row.timing={
            start:meta.startAt-t.begin,end:meta.endAt-t.begin,received:meta.sttAt-t.begin,
            punctuation:/[?!…？！。.,，:：、;；]/u.test(tail)?tail:null,
            pitch:Math.round(100*(meta.prosody?.pitch||0)),
            level:Math.round(100*(meta.prosody?.energy||0)),pause:meta.prosody?.pause,
            continuing:!!meta.turnHint?.continuing,split:!!meta.continues
          };
        }
        if(meta.turnHint){
          row.acousticEnd=Number.isFinite(meta.turnHint.score)?Math.round(100*meta.turnHint.score):null;
          row.acousticMs=meta.turnHint.ms;
          if(meta.turnHint.sound)row.filteredSound=meta.turnHint.sound.noise===true;
        }
        t.endAt=meta.endAt;t.results.push(row);
        if(t.score)t.recognized+=(t.mixed&&t.recognized?" ":"")+text;
        done(text,meta);
        row.kind=YWCall.state.action;
      },text=>{
        if(text&&text!=="…")t.partial++;
        draft(text);
      },continuous,{...opts,onState:(state,engine)=>{
        if(engine!=="pack")t.errors.push("wrong engine");
        if(state==="speaking"){
          t.onsets++;
          if(t.timing&&t.starts)t.starts.push(Date.now()-t.begin);
        }
        if(state==="listening"&&YWSTT.voice?.ready)t.ready=true;
        onState(state,engine);
      },onError:c=>{t.errors.push(c);onError(c);}});
    };
    YWCall.toggleMic(t.x);
    const limit=start+75000;
    while(!t.ready&&!t.errors.length&&performance.now()<limit)await new Promise(r=>setTimeout(r,50));
    if(!t.ready)throw Error("warm "+JSON.stringify(t.errors));
    return Math.round(performance.now()-start);
  });
  console.log("pack microphone warm",warm);
  for(let i=0;i<count;i++){
    const result=await page.evaluate(async([i,ref])=>{
      const t=window.stats,{ac}=t;
      Object.assign(t,{results:[],partial:0,onsets:0,decisions:[],policyMs:[],endAt:0,routing:[],score:!!ref,mixed:!!ref?.mixed,recognized:"",answered:""});
      if(window.benchVoice)Object.assign(t,{soundAt:null,turn:[],segments:0});
      const raw=new Int16Array(await(await fetch("/sample"+i)).arrayBuffer());
      const source=ac.createBufferSource(),buf=ac.createBuffer(1,raw.length,16000);
      buf.getChannelData(0).set(Float32Array.from(raw,x=>x/32768));
      source.buffer=buf;
      source.connect(t.out);
      const end=new Promise(resolve=>source.onended=resolve);
      if(t.timing){t.begin=Date.now();t.starts=[];}
      source.start(ac.currentTime+.5);
      await end;source.disconnect();
      await new Promise(r=>setTimeout(r,960));
      const limit=performance.now()+75000;
      while(!t.errors.length&&(YWSTT.voice?.on||YWSTT.voice?.pending)&&performance.now()<limit)
        await new Promise(r=>setTimeout(r,70));
      // Let the actual merge/hold/correction timers decide this turn.
      await new Promise(r=>setTimeout(r,730));
      if(window.benchVoice) {
        const busy=()=>YWCall.state.speaking||YWCall.state.generating||YWCall.state.queue||t.decisions.length>0&&t.soundAt==null;
        while(busy()&&!t.errors.length&&performance.now()<limit)await new Promise(r=>setTimeout(r,70));
        if(busy()||t.turn.length!==t.decisions.length||t.decisions.length===0&&t.soundAt!==null)t.errors.push("playback mismatch");
      }
      const edit=difference(t.recognized,ref),sentEdit=difference(t.answered,ref);
      const mixed=measureMixed(t.recognized,ref);
      t.recognized=t.answered="";
      return {i,mixed,starts:t.starts,soundAt:t.soundAt,segments:t.segments,turn:t.turn,duration:raw.length/16,results:t.results,partial:t.partial,onsets:t.onsets,edit,sentEdit,
        waiting:YWCall.state.waiting,decisions:t.decisions,policyMs:t.policyMs,routing:t.routing,
        pending:YWSTT.voice?.pending,status:t.statusChecks,errors:t.errors,calls:t.calls,posts:t.posts};
    },[i,labels[i]]);
    console.log("mic",JSON.stringify(result));
    assert.equal(result.pending,0);
    assert.equal(result.calls,1);
    assert.equal(result.posts,0);
    assert.deepEqual(result.errors,[]);
    for(const seg of result.results)assert.equal(seg.local,true);
  }
  const closed=await page.evaluate(async()=>{
    const t=window.stats;
    document.dispatchEvent(new CustomEvent("yw:owner-leaving"));
    await new Promise(r=>setTimeout(r,100));
    const ended=t.out.stream.getAudioTracks().every(track=>track.readyState==="ended");
    clearInterval(t.poll);t.silence.stop();await t.ac.close();
    return {ended,pending:YWSTT.voice!=null,calls:t.calls};
  });
  assert.deepEqual(closed,{ended:true,pending:false,calls:1});
  if(process.env.DEVICE_SOUND==="1"){
    const m=await page.evaluate(()=>stats.soundMetrics);
    console.log("sound jobs",JSON.stringify(m));
    assert.ok(m.opened+m.unavailable>0,"Sound pack enabled but never requested");
    assert.ok(m.returned+m.failed<=m.requested&&m.positive+m.late<=m.returned);
  }
  console.log("PASS one device microphone, no audio uploads, owner cleanup.");
}
