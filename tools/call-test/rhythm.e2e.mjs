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
      p.talk=(engine='browser')=>o.onState('speaking',engine);p.listen();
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
      p.say('我想學日語。');await wait(400);
      r.heldUntilResponse=C.state.waiting&&p.model.length===n;
      p.say('換你說');
      await p.until(()=>p.live);
      r.joined=p.model.at(-1).text;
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
      return values;
    });
    assert.deepEqual(edges.map(x=>x.early),["I can do that.","지금은 괜찮아요.","هل نبدأ؟","जब चाहें तब बोलें।","","","","Have a nice day.”","It is 1.25 metres.","Visit example.org today."]);
    assert.deepEqual(edges.slice(4,7).map(x=>x.full),["Hello Dr.","It is 1.","See https://test."]);
    for(const edge of edges)if(edge.early)assert.equal(edge.full,edge.early);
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
