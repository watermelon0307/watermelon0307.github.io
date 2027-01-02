// Reproducible *synthetic* benchmark, not vendor/real-device latency.
// Run the same file against a baseline checkout via CALL_RHYTHM_BASELINE=1.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,context,page,srv}=await localBrowser(undefined,[],{firefoxLoopback:process.env.RTC_FIREFOX==="1",serve(req,res,path){
  if(path!=='test')return;
  res.writeHead(200,{'content-type':'text/html;charset=UTF-8'}).end('<div class="call"><div class="subs"></div></div>');
  return true;
}});
const errors=[],before=process.env.CALL_RHYTHM_BASELINE==='1';
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/test');
  await page.evaluate(()=>{
    const p=window.p={id:'m',line:'',model:[],mine:'',voice:[],release:0,state:null,aborted:0,ended:0};
    Object.assign(localStorage,{yw_call_hum:'off',yw_call_idle:'off',yw_call_bye:'off'});
    p.x={id:'m',ch:{id:'role',name:'星野',data:{voice:{provider:'browser'}}},mic(){},typing(){},
      toast(){},line:v=>p.line=v,mine:v=>p.mine=v};
    const cancel=()=>{ const u=p.live; p.live=null;u?.onend?.(); };
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      getVoices:()=>[],cancel,speak(u){
        if(!u.text.trim())return;
        p.live=u;
        if (!p.suspended) { p.voice.push(u.text); u.onstart?.(); }
      }
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    window.YWSTT={engine:'browser',ios:true,canListen:true,auto(end,partial,_,o){
      p.finish=end;p.partial=partial;p.listen=(engine='browser')=>o.onState('listening',engine);
      p.talk=(engine='browser')=>o.onState('speaking',engine);p.quiet=o.onQuiet;p.listen();
      return {abort(){p.release++;}};
    }};
    p.say=(text,confidence=1)=>{
      p.talk();p.listen();
      const now=Date.now(); p.start=now;
      p.finish(text,{endAt:now,sttAt:now,confidence});
    };
    p.pending=[];
    window.fetch=async (url,o)=>{
      if (url==='/api/characters/role')return Response.json(p.x.ch);
      if (!url.endsWith('/say'))throw Error('unexpected transport');
      const body=JSON.parse(o.body); p.model.push(body);
      if(p.respond)return p.respond(o.signal);
      const stream=new ReadableStream({
        start(c){
          const send=msg=>c.enqueue(new TextEncoder().encode('data: '+JSON.stringify(msg)+'\n\n'));
          const first=setTimeout(()=>send({d:'這是第一個句子。'}),15);
          const last=setTimeout(()=>{
            send({d:'第二句還沒有播。'});send({done:1});
            c.close();p.ended++;
          },315);
          o.signal.addEventListener('abort',()=>{
            clearTimeout(first);clearTimeout(last);p.aborted++;
          },{once:true});
        }
      });
      return new Response(stream,{headers:{'content-type':'text/event-stream'}});
    };
    p.until=async(fn)=>{
      const when=performance.now();
      while(!fn()){
        if(performance.now()-when>3000)throw Error('timeout '+fn+' '+JSON.stringify(YWCall.state));
        await new Promise(r=>setTimeout(r,3));
      }
    };
  });
  for(const name of ['yw-call-turn.js',...before?[]:['os/call-rhythm.js','os/call-language.js','os/call-sense.js'],'yw-call-monitor.js'])
    await page.addScriptTag({url:base+'/'+name});
  const bench=await page.evaluate(async n=>{
    YWCall.toggleMic(p.x);
    const results=[];
    for (let i=0;i<n;i++) {
      p.say('你覺得呢？');
      await p.until(()=>p.live?.text.includes('第一'));
      results.push({wait:YWCall.last.ms.wait,split:YWCall.last.ms.firstSentence,elapsed:YWCall.last.ms.total});
      YWCall.interrupt();
    }
    const stats=k=>{
      const a=results.map(t=>t[k]).sort((a,b)=>a-b);
      return {n,p50:a[Math.ceil(.5*n)-1],p95:a[Math.ceil(.95*n)-1]};
    };
    return {wait:stats('wait'),split:stats('split'),elapsed:stats('elapsed')};
  },Number(process.env.CALL_RHYTHM_N||6));
  console.log(JSON.stringify({before,synthetic:true,...bench}));
  if(!before) {
    assert.ok(bench.elapsed.p50<315,'do not wait for a second SSE frame at a strong phrase boundary');
    const result=await page.evaluate(async()=>{
      const wait=ms=>new Promise(r=>setTimeout(r,ms)), C=YWCall;
      const r={}, n=p.model.length;
      p.say('等一下'); await wait(280);
      p.say('我今天本來想說……');await wait(490);
      p.say('咳嗽');await wait(340);
      r.deliberate=C.state.waiting && p.model.length===n;
      // The microphone is quiet, but ASR hasn't returned yet. A stray
      // press of Continue must not send half of a private utterance.
      p.talk();p.listen();
      if(!C.state.turnPending||C.continueListening()||!C.state.paused||p.model.length!==n)
        throw Error("Resumed before ASR resolved");
      p.finish("我想學日語。");await wait(400);
      if(C.state.turnPending)throw Error("Stuck after ASR");
      r.heldUntilResponse=C.state.waiting&&p.model.length===n;
      const original=p.mine;
      if(C.state.revision!=="remove")throw Error("No unsent addition");
      p.talk();p.listen();
      if(C.reviseWaiting("remove"))throw Error("Removed before the new transcript was ready");
      p.finish("不小心聽錯了這一段。");
      const revised=p.mine;
      if(!revised.includes("不小心")||!C.reviseWaiting("remove")||C.state.revision!=="restore"||
          p.mine!==original||C.reviseWaiting("remove")||!C.state.paused||p.model.length!==n)
        throw Error("Must retract the last addition only, without replying");
      if(!C.reviseWaiting("restore")||p.mine!==revised||!C.state.paused||p.model.length!==n||
          !C.reviseWaiting("remove")||p.mine!==original) throw Error("Interrupted undo");
      p.say('換你說');
      await p.until(()=>p.live);
      r.joined=p.model.at(-1).text;
      if(C.state.revision||C.reviseWaiting("restore")||r.joined.includes("不小心"))
        throw Error("Removed fragment reached a new turn");
      p.live.onboundary({charIndex:3});
      const old=p.live;
      p.talk();r.held=C.state.held;
      p.partial('我還沒說完');
      p.listen();p.finish('我還沒說完');
      old.onend?.();
      r.cut=!p.live && C.state.queue===0 && !C.state.generating && p.line==='這是第';
      p.say('繼續說');
      await p.until(()=>p.live);
      r.heard=p.model.at(-1).heard;
      p.live.onend();p.live=null;
      await p.until(()=>p.live?.text.includes('第二'));
      C.interrupt(); r.remaining=p.line;
      p.say('下一個問題？');
      C.toggleMic(p.x);await wait(480);
      r.muted=p.model.length===n+2;
      p.finish('太遲了');await wait(500);
      r.late=p.model.length===n+2;
      C.toggleMic(p.x);
      p.suspended=true;
      p.say('問題？'); await p.until(()=>p.live);
      C.interrupt(); r.preplay=p.line;
      p.suspended=false;
      const segs=[],s=C.splitter(t=>segs.push(t));
      for(const t of ['測試時間是 3:', '30，今天共有 1,','280 人，','謝謝你。','[[wait]]'])s.feed(t);
      s.end();r.segs=segs.join('');
      // A *transport* boundary may end on a complete sentence followed by
      // room noise. The clip number changed but the caller did not ask us
      // to wait. Ignore the noise, preserving the original reply language.
      const fragment=(text,pendingChunks=1)=>{
        p.talk();p.listen();p.finish(text,{continues:true,pendingChunks,voicedMs:5200,
          localModel:true,language:'ja',languageConfidence:.996,endAt:Date.now()-810});
      };
      const origin=p.model.length;
      fragment('少し歩こうと思います。');
      await wait(385);
      r.reserved=p.model.length===origin;
      p.finish('咳嗽',{pendingChunks:0});
      await wait(420);
      r.tail=p.model.length===origin+1&&p.model.at(-1).text==='少し歩こうと思います。'&&C.policy(p.id).locale==='ja-JP';
      C.interrupt();
      fragment('次は何をしましょう？',0);
      await wait(485);
      r.noTail=p.model.length===origin+2&&p.model.at(-1).text==='次は何をしましょう？';
      C.interrupt();
      fragment('我今天想去……');
      p.partial('');
      await wait(390);
      r.incomplete=C.state.waiting&&p.model.length===origin+2;
      p.say('圖書館。');await p.until(()=>p.live);
      r.reason=p.model.at(-1).text;
      C.interrupt();
      // The second onset reaches the speech threshold just after
      // dispatch would normally run. Neither phrase may be lost.
      let probes=0;
      const count=p.model.length;
      YWSTT.voice={get emerging(){
        probes++;
        if(probes===1)queueMicrotask(()=>p.talk('cloud'));
        return true;
      }};
      p.talk('cloud');p.listen('cloud');
      p.finish('我想買一盒。',{endAt:Date.now()-1800});
      await p.until(()=>probes>0);
      await wait(210);
      r.emerging=p.model.length===count;
      p.listen('cloud');
      p.finish('是藍色的。',{endAt:Date.now()-1800});
      // If the signal remained high but no speech followed, the
      // extra grace period must expire without another probe.
      await p.until(()=>p.live);
      r.resolved=probes===2&&p.model.length===count+1&&p.model.at(-1).text==='我想買一盒。是藍色的。';
      delete YWSTT.voice;
      C.interrupt();
      // The same pause can yield one transcript or two. At 334 ms
      // from the edge the second onset is still below the VAD threshold.
      const paired=p.model.length;
      p.talk();p.listen();
      p.finish('今天除了画画。',{endAt:Date.now()-334,voicedMs:1500,localModel:true,language:'zh'});
      await wait(125);
      if (p.model.length!==paired) throw Error("Sent a standalone first clause before the next onset");
      p.talk();p.listen();
      p.finish('还想去看展览。',{endAt:Date.now()-352,voicedMs:1560,localModel:true,language:'zh'});
      await p.until(()=>p.live);
      if(p.model.length!==paired+1||p.model.at(-1).text!=='今天除了画画。还想去看展览。')
        throw Error("A paired utterance should be sent exactly once with both clauses");
      C.interrupt();
      // A provisional pause is reversible. A partial alone may not latch
      // silent mode or erase a spoken phrase. A final stop still wins.
      const partialStart=p.model.length;
      p.say('想去看海。');await p.until(()=>p.live);
      p.talk();p.partial('等一下');
      if(!C.state.held)throw new Error("Interim stop did not yield immediately");
      p.listen();p.finish('等一下我要搭車了。');
      await p.until(()=>p.live&&p.model.length===partialStart+2);
      if(p.model.at(-1).text!=='等一下我要搭車了。'||C.state.waiting)
        throw new Error("Interim stop persisted after correction");
      p.talk();p.partial('我想一下');
      p.listen();p.finish('我想一下喔。');await wait(260);
      if(p.live||!C.state.waiting||p.model.length!==partialStart+2)
        throw new Error("Thinking must stay quiet without asking for another response");
      const languages=[];
      for(const t of ['我今天去學校了。','うん、今日ずっと忙しかった。','OK','What kind of movies do you recommend?',
                      '有冇啲搞笑嘅電影呀？','한국 영화는 어때?','「ありがとう」是什麼意思？','用英文回答我','你覺得呢？','不用了，恢復自動跟隨。']) {
        p.say(t);await p.until(()=>p.live);
        languages.push([C.policy(p.id).locale,p.live.lang].join('/'));
        C.interrupt();
      }
      r.languages=languages.join(' ');
      p.say('你覺得呢？');await p.until(()=>p.live);
      const before=p.model.length;
      p.talk();p.partial('嗯嗯');p.listen();p.finish('對啊。');
      await p.until(()=>p.live);
      r.feedback=p.model.length===before&&!C.state.held;
      p.say('媽，我等一下就去吃飯。'); await wait(300);
      r.skipped=p.model.length===before&&!C.state.held;
      p.say('ちょっと待って');await wait(325);
      r.foreignStop=C.state.paused&&!C.state.queue&&!p.live&&p.model.length===before;
      C.stop();
      r.clean=p.release===2 && !C.state.micOn && !C.state.queue;
      return r;
    });
    assert.deepEqual(result,{
      languages:'zh-TW/zh-TW ja-JP/ja-JP ja-JP/ja-JP en-US/en-US yue-HK/zh-HK ko-KR/ko-KR zh-TW/zh-TW en-US/en-US en-US/en-US zh-TW/zh-TW',
      reserved:true,tail:true,noTail:true,emerging:true,resolved:true,incomplete:true,reason:'我今天想去……圖書館。',
      feedback:true,skipped:true,foreignStop:true,heldUntilResponse:true,
      deliberate:true, joined:'我今天本來想說……我想學日語。',held:true,cut:true,heard:'這是第',
      remaining:'這是第一個句子。',muted:true,late:true,preplay:'',
      segs:'測試時間是 3:30，今天共有 1,280 人，謝謝你。',clean:true
    });
    // A fallback JSON response uses the same floor controls as SSE. Also
    // exercise a stuck call, including implementations that ignore abort.
    const stalled=await page.evaluate(async()=>{
      const C=YWCall,timer=window.setTimeout,delay=ms=>new Promise(r=>timer(r,ms));
      const v=p.voice.length,base=p.model.length;
      C.toggleMic(p.x);
      try {
        p.respond=()=>Response.json({wait:1,line:"不應該播放。"});
        p.say("你覺得呢？");
        await p.until(()=>p.model.length>base);
        await delay(100);
        if(!C.state.waiting||p.voice.length!==v||!p.model.at(-1).mayContinue)return "fallback ignored wait";
        p.respond=()=>Response.json({line:"收到補充。"});
        p.say("我說的是帽子的顏色。");
        await p.until(()=>p.live);
        if(!p.model.at(-1).join||!p.model.at(-1).text.includes("你覺得呢")||p.live.text!=="收到補充。")return "lost continuation";
        C.interrupt();
        window.setTimeout=(f,ms,...a)=>timer(f,ms===30000?145:ms,...a);
        for(const type of ["headers","json","sse"]){
          let aborted=false,late,cancelled=false;
          const at=p.model.length;
          p.respond=signal=>{
            signal.addEventListener("abort",()=>aborted=true,{once:true});
            if(type==="headers")return new Promise(r=>late=()=>r(Response.json({line:"舊回覆。"})));
            const stream=new ReadableStream({
              start(c){
                if(type==="sse")c.enqueue(new TextEncoder().encode('data: {"d":"完整句子。還沒說完"}\n\n'));
              },
              cancel(){cancelled=true;}
            });
            return new Response(stream,{headers:{"content-type":type==="json"?"application/json":"text/event-stream"}});
          };
          p.say("那另一個呢？");await p.until(()=>p.model.length>at);
          await p.until(()=>aborted&&!C.state.generating);
          if(type==="sse"&&(!cancelled||p.live?.text!=="完整句子。"||C.state.queue!==1))return "lost complete sentence or spoke unfinished tail";
          if(p.model.length!==at+1)return "retried stalled turn";
          C.interrupt();late?.();
          p.respond=()=>Response.json({line:"新的問題。"});
          p.say("你有建議嗎？");await p.until(()=>p.live);
          if(p.live.text!=="新的問題。")return "stale fallback";
          C.interrupt();
        }
        return "ok";
      }finally{window.setTimeout=timer;C.stop();p.respond=null;}
    });
    assert.equal(stalled,"ok");
    // A streamed response can stall just after a sentence. A period at
    // a packet edge is ambiguous: don't break numbers, domain names or
    // forms of address. Korean and RTL scripts also use sentence marks.
    const edges=await page.evaluate(async()=>{
      const run=async (head,next)=>{
        const seen=[],s=YWCall.splitter(t=>seen.push(t));
        s.feed(head);
        if(next) s.feed(next);
        await new Promise(r=>setTimeout(r,220));
        const early=seen.join("");
        s.end();
        return {early,full:seen.join("")};
      };
      const clips=["I can do that.","지금은 괜찮아요.","هل نبدأ؟","जब चाहें तब बोलें।","Hello Dr.","It is 1.","See https://test.","Have a nice day."];
      const values=[];
      for(const clip of clips)values.push(await run(clip,clip==="Have a nice day."?"”":""));
      values.push(await run("It is 1.", "25 metres."));
      values.push(await run("Visit example.", "org today."));
      for(const sample of ["可以啊，","嗯嗯……","列出草莓、蘋果、","「很久以前，","好啊，","Sure, ","いいね、","「好啊，","如果，"])
        values.push(await run(sample));
      // Fast tail and non-device output keep the short opening attached.
      values.push(await run("好啊，","一起去吧。"));
      const voice=p.x.ch.data.voice;
      p.x.ch.data.voice={provider:"openai",voiceId:"marin"};
      try {
        YWCall.speak(p.x,"");
        values.push(await run("好啊，"));
      } finally {
        YWCall.stop();p.x.ch.data.voice=voice;
      }
      return values;
    });
    assert.deepEqual(edges.map(x=>x.early),["I can do that.","지금은 괜찮아요.","هل نبدأ؟","जब चाहें तब बोलें।","","","","Have a nice day.”","It is 1.25 metres.","Visit example.org today.","可以啊，","","","","好啊，","Sure,","いいね、","","","好啊，一起去吧。",""]);
    assert.equal(edges.at(-1).full,"好啊，");
    assert.deepEqual(edges.slice(4,7).map(x=>x.full),["Hello Dr.","It is 1.","See https://test."]);
    for(const edge of edges)if(edge.early)assert.equal(edge.full,edge.early);
    // Once the second sentence is complete it can enter TTS before
    // another SSE event. A tentative number, address or quote cannot.
    const later=await page.evaluate(async()=>{
      const first="我查到了。";
      const run=async (head,tail)=>{
        const out=[],s=YWCall.splitter(x=>out.push(x));
        s.feed(first+head);
        await new Promise(r=>setTimeout(r,230));
        const early=out.slice();
        s.feed(tail);s.end();
        return [early,out];
      };
      const a=await run("散步吧！","你覺得呢？");
      const b=await run("Let's go."," Sure!");
      const c=await run("時間是 11:","35。");
      const d=await run("金額是 1.","25 元。");
      const e=await run("Try Dr."," Finch.");
      const f=await run("See https://example.","org now.");
      const g=await run("明日、","一緒に帰ろう。");
      const h=await run("Bonjour !","");
      return [a,b,c,d,e,f,g,h].map(([early,all])=>[early.length,all.slice(1).join("")]);
    });
    assert.deepEqual(later,[[2,"散步吧！你覺得呢？"],[2,"Let's go.Sure!"],[1,"時間是 11:35。"],
      [1,"金額是 1.25 元。"],[1,"Try Dr. Finch."],[1,"See https://example.org now."],[1,"明日、一緒に帰ろう。"],[2,"Bonjour !"]]);
    const text=await page.evaluate(async()=>{
      const C=YWCall;
      const cases=["Vraiment? Ça marche!","안녕하세요! 괜찮으세요?","聽到了嗎？聽到了。","الطقس جميل؟ نعم!"];
      const actual=[];
      C.toggleMic(p.x);
      try {
        for(const d of cases) {
          p.respond=()=>new Response('data: '+JSON.stringify({d})+'\n\ndata: {"done":1}\n\n',
            {headers:{"content-type":"text/event-stream"}});
          p.say("你覺得呢？");await p.until(()=>p.live);
          const first=p.live;
          first.onend?.();
          await p.until(()=>p.live&&p.live!==first);
          actual.push(p.line);
          C.interrupt();
        }
        return {cases,actual};
      } finally {C.stop();p.respond=null;}
    });
    assert.deepEqual(text.actual,text.cases);
    // No word events from this device. An acknowledgment resumes the same
    // utterance. A real stop still cancels speech and clears global pause.
    const overlap=await page.evaluate(async()=>{
      const C=YWCall,ss=window.speechSynthesis;
      Object.assign(ss,{paused:false,speaking:true,pending:false,
        pause(){this.paused=true},resume(){this.paused=false}});
      C.toggleMic(p.x);
      try{
        p.say("今天要去哪？");
        await p.until(()=>p.live);
        const current=p.live,n=p.voice.length;
        p.talk();p.partial("嗯嗯");
        if(!ss.paused||p.live!==current)throw Error("No pause");
        p.quiet();
        if(ss.paused||p.live!==current||!C.state.speaking)throw Error("Held through ASR latency");
        p.listen();p.finish("嗯嗯。");
        if(ss.paused||p.live!==current||p.voice.length!==n)throw Error("Replayed the phrase");
        p.talk();p.partial("嗯嗯");p.quiet();
        p.talk();if(!ss.paused)throw Error("Second onset lost");
        p.partial("嗯嗯，先等一下");p.quiet();
        if(!ss.paused)throw Error("Correction ignored");
        p.listen();p.finish("先讓我講完。");
        return {paused:ss.paused,live:!!p.live,waiting:C.state.waiting};
      }finally{ss.speaking=false;C.stop();}
    });
    assert.deepEqual(overlap,{paused:false,live:false,waiting:true});
    const voices=await page.evaluate(async()=>{
      const C=YWCall,results=[];
      C.toggleMic(p.x);
      try{
        const d="要不要出去走走？太好了！時間是 13:20。";
        p.respond=()=>new Response('data: '+JSON.stringify({d})+'\n\ndata: {"done":1}\n\n',
          {headers:{"content-type":"text/event-stream"}});
        p.say("想出去玩。");
        let last;
        for(let i=0;i<3;i++){
          await p.until(()=>p.live&&p.live!==last);
          last=p.live;
          results.push([last.text,last.rate,last.pitch]);
          last.onend();
        }
        return results;
      }finally{C.stop();p.respond=null;}
    });
    assert.deepEqual(voices.map(v=>v[0]),["要不要出去走走？","太好了！","時間是 13:20。"]);
    assert.ok(voices[0][2]>1 && voices[2][2]<1 && voices[1][1]>voices[2][1]);
    const context=await page.evaluate(async()=>{
      const C=YWCall,clips=[],d="今天發生什麼事？";
      for(const line of ["今天真的好累。","我今天搭車。","我今天好開心！","請講慢一點。"]){
        C.toggleMic(p.x);
        try{
          p.live=null;
          p.respond=()=>new Response('data: '+JSON.stringify({d})+'\n\ndata: {"done":1}\n\n',
            {headers:{"content-type":"text/event-stream"}});
          p.say(line);
          await p.until(()=>p.live);
          const {text,rate,pitch}=p.live;
          clips.push({text,rate,pitch});
          p.live.onend();
        }finally{C.stop();p.respond=null;}
      }
      return clips;
    });
    assert.equal(new Set(context.map(i=>i.text)).size,1);
    const [gentle,plain,cheer,slow]=context;
    assert.ok(cheer.rate>plain.rate&&plain.rate>gentle.rate&&gentle.rate>slow.rate,JSON.stringify(context));
    assert.ok(cheer.pitch>plain.pitch&&plain.pitch>gentle.pitch,JSON.stringify(context));
    // A completed question must not allow a short topic to submit a
    // second request before the speaker continues the same answer.
    const joined=await page.evaluate(async()=>{
      const C=YWCall,d="接下來想做什麼？",wait=ms=>new Promise(r=>setTimeout(r,ms));
      p.respond=()=>new Response('data: '+JSON.stringify({d})+'\n\ndata: {"done":1}\n\n',
        {headers:{"content-type":"text/event-stream"}});
      try{
        p.live=null;C.toggleMic(p.x);p.say('我想出去走走。');
        await p.until(()=>p.live);
        p.live.onend();p.live=null;await p.until(()=>C.state.phase==="idle");
        const requests=p.model.length;
        const lead={endAt:Date.now()-320,voicedMs:440,prosody:{pitch:.07,energy:-.55},
          localModel:true,language:'ja',languageConfidence:1};
        p.talk();p.listen();p.finish('今日は？',lead);
        await wait(230);
        if(p.model.length!==requests)throw Error('Dispatched topic after assistant question');
        p.talk();p.listen();
        p.finish('どこに行こうかな？',{...lead,endAt:Date.now()-364,voicedMs:1280});
        await p.until(()=>p.live);
        return {requests:p.model.length-requests,content:p.model.at(-1).text,locale:C.policy(p.id).locale};
      }finally{C.stop();p.respond=null;}
    });
    assert.equal(joined.requests,1);
    assert.match(joined.content,/今日は.*どこに行こうかな/u);
    assert.equal(joined.locale,'ja-JP');
    // A spoken direction may last until hangup, or just for one answer.
    const carried=await page.evaluate(async()=>{
      const C=YWCall,d="今天發生什麼事？",rates=[];
      p.respond=()=>new Response('data: '+JSON.stringify({d})+'\n\ndata: {"done":1}\n\n',
        {headers:{"content-type":"text/event-stream"}});
      try {
        for(const batch of [["接下來都講慢一點。","我今天搭車。","講快一點。","我今天搭車。",
            "恢復原本的說話方式。","我今天搭車。","這通都慢一點。"],["我今天搭車。"]]){
          C.toggleMic(p.x);
          for(const text of batch){
            p.live=null;p.say(text);
            await p.until(()=>p.live);
            rates.push(p.live.rate);
            p.live.onend();
            await p.until(()=>C.state.phase==="idle");
          }
          C.stop();
        }
      }finally{C.stop();p.respond=null;}
      return rates;
    });
    assert.deepEqual(carried.slice(0,2),[slow.rate,slow.rate]);
    assert.ok(carried[2]>plain.rate);
    assert.deepEqual(carried.slice(3),[slow.rate,plain.rate,plain.rate,slow.rate,plain.rate]);
    // Only split an unpunctuated breath after a real connector lands.
    const bridged=await page.evaluate(()=>{
      const parts=(...fragments)=>{
        const a=[],s=YWCall.splitter(t=>a.push(t)),calls=[];
        for(const x of fragments){s.feed(x);calls.push(a.length);}
        s.end();
        return [calls,a];
      };
      return [
        parts("我們先去車站吧","然","後","一起散步。"),
        parts("We could walk home"," but"," ","it's raining."),
        parts("もう間に合わないよね","でも"),
        parts("もう時間ですよ","それで","出かけよう。"),
        parts("雨が止んだら歩こうって約束したら、","どこで待つ？"),
        parts("我想吃壽司、","拉麵、","和咖哩。"),
        parts("他說「我們先去車站吧然後","一起散步。」"),
        parts("今天有兩個選項吧然後呢？"),
        parts("看看 https://somewhere.invalid/a?","b=1"),
        parts("我們先去車站吧然後一起散步"),
        parts("'We could walk home"," but we're busy'"),
        parts("It costs 5 dollars", " but today it's free."),
        parts("[whispers]我們先去車站吧","然後一起散步。"),
      ];
    });
    assert.deepEqual(bridged.slice(0,2),[
      [[0,0,1,1],["我們先去車站吧","然後一起散步。"]],
      [[0,0,1,1],["We could walk home","but it's raining."]]
    ]);
    assert.deepEqual(bridged[2][0],[0,0]);
    assert.deepEqual(bridged[3][1],["もう時間ですよ","それで出かけよう。"]);
    assert.deepEqual(bridged[4][1],["雨が止んだら歩こうって約束したら、","どこで待つ？"]);
    for(const [calls,a] of bridged.slice(5,8))assert.equal(a.length,1,JSON.stringify([calls,a]));
    assert.equal(bridged[8][1].join(""),"看看 https://somewhere.invalid/a?b=1");
    for(const [,a] of bridged.slice(9))assert.equal(a.length,1,a.join("|"));
    const grouped=await page.evaluate(()=>{
      const split=phrase=>{
        const chunks=[],stream=YWCall.splitter(t=>chunks.push(t));
        stream.feed(phrase);stream.end();return chunks;
      };
      return ["可以啊，明天下午吧。","This is fine, see you next week.","想去海邊的話，今天風有點大。下週呢？",
        "如果想去海邊，得先搭捷運再換公車，記得查末班車的時間。"].map(split);
    });
    assert.deepEqual(grouped.slice(0,3),[["可以啊，明天下午吧。"],["This is fine, see you next week."],
      ["想去海邊的話，今天風有點大。","下週呢？"]]);
    assert.equal(grouped[3][0],"如果想去海邊，");
    await page.addScriptTag({url:base+'/yw-say.js'});
    const device=await page.evaluate(async()=>{
      const C=YWCall,ss=speechSynthesis,choices=[
        {name:"MeiJia Compact",lang:"zh-TW",localService:true},
        {name:"MeiJia Enhanced",lang:"zh-TW",localService:true},
        {name:"Natural English",lang:"en-US",localService:true}
      ];
      const data=p.x.ch.data;
      data.gender="女";data.voice.pitch=1.4;
      ss.getVoices=()=>choices;
      const readings=[];
      for(const browserVoice of ["","MeiJia Compact","Natural English"]){
        const english=browserVoice==="Natural English";
        p.live=null;
        data.voice.browserVoice=browserVoice;
        C.toggleMic(p.x);
        try{
          const d=english?"Please wait 10 minutes.":"今天開心嗎？";
          p.respond=()=>new Response('data: '+JSON.stringify({d})+'\n\ndata: {"done":1}\n\n',
            {headers:{"content-type":"text/event-stream"}});
          p.say(english?"How much time do we have?":"今天想出門嗎？");await p.until(()=>p.live);
          const {text,voice,lang,pitch}=p.live;
          readings.push({text,name:voice?.name,lang,pitch});
          p.live.onend();
        }finally{C.stop();p.respond=null;}
      }
      return readings;
    });
    assert.deepEqual(device.map(x=>x.name),["MeiJia Enhanced","MeiJia Compact","Natural English"]);
    assert.ok(device[0].pitch<1.25&&device[0].pitch>1&&device[1].pitch>1.36);
    assert.equal(device[2].lang,"en-US");
    assert.equal(device[2].text,"Please wait 10 minutes.");
    const spokenWords=await page.evaluate(()=>{
      // One UTF-16 unit per packet, including a base/combining mark and
      // the two halves of a supplementary character in separate packets.
      const words=["élève","improvisación","Bäckerei","confiance","naïveté","e\u0301le\u0300ve",
        "приветствие","한국어로","كِتاب","हिन्दी","\u{10400}\u{10401}\u{10402}","we’ll","d'accord","8:30","3,205.75"];
      const failures=[];
      for(const word of words)for(const lead of [41,42,43]){
        const parts=[],out=YWCall.splitter(t=>parts.push(t));
        const phrase="a".repeat(lead)+" "+word+" next time.";
        for(let i=0;i<phrase.length;i++)out.feed(phrase[i]);
        out.end();
        if(!parts.some(t=>t.includes(word)))failures.push({word,lead,parts});
      }
      const parts=[],stream=YWCall.splitter(t=>parts.push(t));
      stream.feed("日本語の文には空白がない場合もあります".repeat(8));
      const noSpaces=parts.length;stream.end();
      return {failures,noSpaces};
    });
    assert.deepEqual(spokenWords.failures,[]);
    assert.ok(spokenWords.noSpaces>=2,"still stream continuous Japanese");
    console.log('✓ Preserve pauses, merge a continuation, cut off unheard words, ignore stale results and protect numeric boundaries');
  }
  assert.deepEqual(errors,[]);
}finally{await context.close();await browser.close();srv.close();}
