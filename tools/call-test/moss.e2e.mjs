// Exercise the optional MOSS adapter through the real in-call controller.
// No remote service, microphone, credential, music or billable session.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(base+"/test",r=>r.fulfill({contentType:"text/html",body:'<meta charset="utf-8"><div class="call"><div class="top"></div><div class="subs"></div></div>'}));
  await page.goto(base+"/test");
  await page.evaluate(()=>{
    const p=window.fixture={denied:false,track:[],closed:0,frames:0,ws:[],live:[],paused:[],other:0,alerts:[],typing:false,events:[]};
    window.YOWEN_AUTH_CONFIG={supabaseUrl:"https://gateway.warmth.test"};
    window.YowenID={accessToken:async()=>"local-test"};
    window.YWSTT={auto(){p.other++;},canListen:true};
    window.WarmthCallContext={live(){return {recent:[],append(who,t){p.live.push([who,t]);return "";}};}};
    const ch={id:"role",name:"星野",data:{voice:{provider:"browser"},nativeLang:{code:"en-US"}}};
    p.x={id:"abc",ch,mic:v=>p.enabled=v,mine:v=>p.mine=v,typing:v=>p.typing=v,line:v=>p.line=v,toast:v=>p.alerts.push(v)};
    localStorage.setItem("warmth.local.call.engine","moss");
    window.fetch=async path=>{
      if (path==="/api/characters/role")return Response.json(ch);
      throw new Error("unexpected request");
    };
    const get=async()=>{
      if(p.denied) throw new DOMException("fixture","NotAllowedError");
      const t={enabled:true,stop(){this.stopped=true;}};
      p.track.push(t);
      const stream={getAudioTracks:()=>[t],getTracks:()=>[t]};
      return p.defer?new Promise(r=>p.resolve=()=>r(stream)):stream;
    };
    Object.defineProperty(navigator,"mediaDevices",{value:{getUserMedia:get}});
    window.WebSocket=class {
      constructor(){
        this.readyState=1;this.bufferedAmount=0;this.sent=[];p.ws.push(this);
        queueMicrotask(()=>this.onopen?.());
      }
      send(chunk) {
        if (typeof chunk!=="string") {p.frames++;return;}
        const msg=JSON.parse(chunk);this.sent.push(msg);
        const answer={"attach_session":"session_attached","session.update":"session.updated","media.configure":"media.configured"}[msg.action];
        if(answer)queueMicrotask(()=>this.event(answer));
      }
      event(action,data={}){this.onmessage?.({data:JSON.stringify({action,data})});}
      speak(id,text){
        const o={run_id:id,turn_id:"t"};
        this.event("response.audio.started",o);
        this.event("output.transcript.done",{...o,text});
        this.event("response.audio.context",{...o,chunk_id:"c"});
        this.onmessage?.({data:new ArrayBuffer(960)});
        this.event("response.audio.done",o);
      }
      close(){this.readyState=3;}
    };
    class Node {
      constructor(){this.gain={value:1};}
      start(){p.events.push(this);}
      stop(){this.stopped=true;}
      connect(){} disconnect(){} getFloatTimeDomainData(x){x.fill(0);}
    }
    window.AudioContext=class {
      constructor(){this.sampleRate=16000;this.currentTime=0;}
      resume(){return Promise.resolve();}
      createGain(){return new Node();}
      createAnalyser(){return new Node();}
      createMediaStreamSource(){return new Node();}
      createScriptProcessor(){return p.node=new Node();}
      createBufferSource(){return new Node();}
      createBuffer(n,l,rate){return {getChannelData:()=>new Float32Array(l),duration:l/rate};}
      close(){p.closed++;return Promise.resolve();}
    };
    p.pcm=()=>p.node.onaudioprocess?.({inputBuffer:{getChannelData:()=>new Float32Array(320)}});
    p.start=()=>YWCall.toggleMic(p.x);
    p.stop=()=>YWCall.stop("abc");
  });
  for(const file of ["yw-call-turn","os/call-rhythm","os/call-language","os/call-sense","yw-call-monitor","yw-moss-live"]) await page.addScriptTag({url:base+"/"+file+".js"});
  await page.evaluate(()=>{fixture.defer=true;fixture.start();});
  await page.waitForFunction(()=>fixture.resolve!=null);
  const after=await page.evaluate(async()=>{
    const p=fixture;p.stop();p.resolve();await new Promise(r=>setTimeout(r,20));
    return [p.ws.length,p.track[0].stopped,p.closed,p.other,p.alerts.length];
  });
  assert.deepEqual(after,[0,true,1,0,0]);
  await page.evaluate(()=>{const p=fixture;p.defer=false;p.denied=true;p.start();});
  await page.waitForFunction(()=>fixture.alerts.length===1);
  assert.deepEqual(await page.evaluate(()=>[fixture.enabled,fixture.typing,fixture.other,fixture.ws.length]),[false,true,0,0]);
  await page.evaluate(()=>{fixture.denied=false;fixture.start();});
  await page.waitForFunction(()=>YWMossLive.active?.connected);
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>!!YWCall.perception),true);
  const result=await page.evaluate(async()=>{
    const p=fixture,ws=p.ws[0];
    const prompt=ws.sent.find(e=>e.action==="session.update").session.instructions;
    p.pcm();
    p.start();p.pcm();const muted=p.track.at(-1).enabled;
    p.start();
    ws.event("input.transcript.done",{turn_id:"s1",text:"等等，我還沒說完。"});
    ws.speak("deferred","不應播放");
    const blocked=p.events.length;
    ws.event("input.transcript.done",{turn_id:"s2",text:"明天要去公園。"});
    ws.event("input.transcript.done",{turn_id:"s3",text:"繼續說"});
    ws.speak("ok","好啊。");
    const before=p.live.length;
    p.events[0].onended();
    ws.speak("cancel","不能保存。");
    YWCall.interrupt();
    ws.speak("cancel","不能繼續播放。");
    const first=p.events.length;
    ws.event("input.transcript.done",{turn_id:"s4",text:"今日はどうしたの？"});
    const lang=YWCall.perception.reply_language;
    const V=WarmthVoiceSense;
    V.save({...V.settings(),captions:"both",subtitle:"zh-TW",localCaptions:false});
    YWCall.configure();
    const translations=[];
    Object.defineProperty(window,"Translator",{configurable:true,value:{
      availability:async pair=>{translations.push([pair.sourceLanguage,pair.targetLanguage]);return "available";},
      create:async()=>({
        translate:async text=>text==="今は何時ですか？"?"現在幾點？":new Promise(resolve=>p.late=resolve),
        destroy(){p.destroyed=(p.destroyed||0)+1;}
      })
    }});
    const tick=()=>new Promise(resolve=>setTimeout(resolve));
    ws.speak("sub","今は何時ですか？");
    p.events.at(-1).onended();
    await tick();
    const caption=p.line;
    ws.speak("stale","まだ話しています。");
    await tick();
    YWCall.interrupt();
    p.late("不應覆蓋字幕");
    await tick();
    const stale=p.line;
    ws.onclose({code:1006});
    ws.speak("old","已結束。");p.pcm();
    const closed=[p.track.at(-1).stopped,p.closed,p.enabled,p.typing,ws.readyState,p.other,p.frames,p.events.length];
    p.stop();
    return {lang,before,muted,blocked,first,closed,prompt,live:p.live,stop:p.events[1].stopped,caption,translations,stale,destroyed:p.destroyed};
  });
  assert.equal(result.blocked,0);
  assert.equal(result.before,1);
  assert.equal(result.muted,false);
  assert.equal(result.first,2);
  assert.equal(result.stop,true);
  assert.equal(result.lang,"ja-JP");
  assert.match(result.prompt,/AI 角色/);
  assert.deepEqual(result.live,[["user","明天要去公園。"],["char","好啊。"],["user","今日はどうしたの？"],["char","今は何時ですか？"]]);
  assert.deepEqual(result.closed,[true,3,false,true,3,0,1,4]);
  assert.equal(result.caption,"現在幾點？");
  assert.notEqual(result.stale,"不應覆蓋字幕");
  assert.deepEqual(result.translations,[["ja","zh-Hant"],["ja","zh-Hant"]]);
  assert.equal(result.destroyed,2);
  assert.deepEqual(errors,[]);
  console.log("✓ MOSS permission race, mute, hold, same-call language switch, ordered captions, stale audio rejection and explicit text fallback.");
} finally { await browser.close();srv.close(); }
