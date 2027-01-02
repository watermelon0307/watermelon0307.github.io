// Run the actual call queue and recorder against controlled media devices.
// No microphone permission, remote request, model credit or personal data required.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium,webkit} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = process.env.CHECK_WEBKIT==='1' ? await webkit.launch() :
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const script = name => fileURLToPath(new URL('../../'+name, import.meta.url));
const errors = [];
try {
  const page = await browser.newPage({serviceWorkers:'block'});
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => route.request().url() === 'http://localhost/'
    ? route.fulfill({contentType:'text/html',body:'<div class="call"></div>'}) : route.abort());
  await page.goto('http://localhost/');
  await page.evaluate(() => {
    localStorage.yw_call_hum = 'off';
    localStorage.yw_call_idle = 'off';
    const a = window.probe = {
      requests:[], pending:[], mic:[], fallback:[], live:new Set(), freed:0, stopped:0, tracks:0,
      mode:'cloud', lines:[], toasts:[], offs:0, play:'ok', spoken:0, seq:0, contextClosed:0,
      start(id) { return { id, ch:{id:'a',data:{voice:{provider:'browser'}}},
        line:t=>a.lines.push([id,t]), mine(){}, toast:t=>a.toasts.push(t), typing(){}, mic(){} }; },
      audio() { return {active:true,getTracks:()=>[{stop:()=>a.tracks++}]}; }
    };
    const realURL = URL.createObjectURL.bind(URL), free = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = blob => { const u = realURL(blob); a.live.add(u); if(a.mode==='pcm')a.clip=blob; return u; };
    URL.revokeObjectURL = url => { if (!a.live.delete(url)) throw Error('double release'); a.freed++; free(url); };
    window.OfflineAudioContext = window.webkitOfflineAudioContext = null;
    window.Audio = class extends EventTarget {
      paused = true; src = ''; duration = 30; currentTime = 0;
      pause(){ this.paused = true; }
      load(){}
      removeAttribute(){ this.src = ''; }
      play(){
        this.paused = false;
        if (a.play === 'reject') { this.onerror?.(); return Promise.reject(new Error('test')); }
        this.onplaying?.(); return Promise.resolve();
      }
    };
    Object.defineProperty(window,'speechSynthesis',{value:{
      getVoices:()=>[], cancel(){},
      speak(u){ if (u.text.trim()) a.fallback.push(u.text); u.onstart?.(); queueMicrotask(() => u.onend?.()); }
    }});
    window.SpeechSynthesisUtterance = class { constructor(t){this.text=t;} };
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{}});
    navigator.mediaDevices.getUserMedia = () => new Promise(r => a.mic.push(r));
    window.YWSTT = {canListen:true, engine:'browser',use:()=>false,
      auto(fin, part, cont, opt){ a.final=fin; a.last = opt; if (a.syncFail) opt.onError('not-allowed'); return () => a.offs++; }};
    window.fetch = async (url,opt={}) => {
      if (url === '/api/characters/a') return Response.json({id:'a',data:{voice:{provider:'browser'}}});
      if (url === '/api/tts') {
        a.requests.push(opt.signal);
        if (a.mode === 'wait') return new Promise(ok=>a.pending.push(()=>ok(new Response('audio'))));
        if (a.mode === 'pcm') return new Response(a.body,{headers:{'content-type':'audio/wav'}});
        if (a.mode === 'padded') return new Response('fixture',{headers:{'content-type':'audio/mpeg'}});
        if (a.mode === 'broken') return {status:200, arrayBuffer:()=>Promise.reject(new Error('closed'))};
        if (a.mode === 'limited') return new Response('{}',{status:429});
        if (a.mode === 'offline') throw new TypeError('disconnected');
        return new Response('audio');
      }
      if (url.endsWith('/say')) {
        if (a.mode === 'old') {
          a.oldSignal = opt.signal;
          return new Promise(ok => { a.old = () => ok(Response.json({line:'過時的話。'})); });
        }
        const chunk = new TextEncoder().encode('data: {"d":"月亮很亮。"}\r\n\r\ndata: {"done":1,"stay":1}');
        return new Response(new ReadableStream({start(c){ for (const b of chunk) c.enqueue(Uint8Array.of(b)); c.close(); }}),
          {headers:{'content-type':'text/event-stream'}});
      }
      if (url === '/api/stt') {
        if (!opt.body) return Response.json({openai:true});
        a.spoken++; a.sttSignal=opt.signal;
        return Response.json({text:'測試完畢'});
      }
      throw Error('unexpected '+url);
    };
  });
  for (const name of ['os/fluid.js','os/tasks.js','yw-call-monitor.js']) await page.addScriptTag({path:script(name)});
  const calls = await page.evaluate(async () => {
    const a = probe, tick = () => new Promise(r=>setTimeout(r,0)), x = a.start('one');
    const result = {}, C = YWCall;
    async function until(fn) {
      const t0 = Date.now();
      while (!fn()) {
        if (Date.now() - t0 > 3000) throw Error(String(fn)+' '+JSON.stringify({result,state:C.state,live:a.live.size,requests:a.requests.length}));
        await tick();
      }
    }
    a.mode = 'wait';
    C.speak(x,'第一句話。第二句話。第三句話。');
    result.parallel = a.requests.length; C.interrupt();
    result.aborted = a.requests.every(s=>s?.aborted);
    a.pending.splice(0).forEach(done=>done()); await tick();
    result.late = C.state.queue === 0 && !C.state.speaking && a.live.size === 1; // one silent unlock tone
    C.stop();
    a.mode = 'cloud';
    C.speak(x,'第一句話。第二句話。第三句話。第四句話。'); await until(()=>a.live.size===3);
    result.buffered = a.live.size;
    C.stop('one'); result.left = a.live.size; result.unloaded = !window.__ywCallAud.src;
    a.play = 'reject'; C.speak(x,'這句只播一次。'); await until(()=>!C.state.queue);
    result.once = a.fallback.slice(); result.done = !C.state.queue;
    a.play = 'ok'; C.speak(x,'不要重播。'); await until(()=>window.__ywCallAud.onerror); window.__ywCallAud.onerror(); await until(()=>!C.state.queue);
    result.afterPlay = a.fallback.length;
    const before = a.requests.length;
    for (const mode of ['offline','broken']) { a.mode = mode; C.speak(x, '中斷之後可繼續。'); await until(()=>!C.state.queue); }
    result.failure = [a.requests.length-before,C.state.queue,a.fallback.length];
    a.mode = 'limited'; C.speak(x, '不重試。'); await tick(); C.interrupt();
    const count = a.requests.length; await new Promise(r=>setTimeout(r,550));
    result.noRetries = count === a.requests.length;
    a.mode = 'old'; const old = C.send(x,'第一通'); await tick();
    a.mode = 'cloud'; const next = a.start('two');
    await C.send(next,'第二通'); await until(()=>C.state.said.length); a.old(); await old; await tick();
    result.redial = [a.oldSignal.aborted,C.state.id,C.state.stay,C.state.said.join(''),a.lines.some(x=>/過時/.test(x[1]))];
    result.foreground = WarmthTasks.snapshot().foreground;
    C.stop();
    C.toggleMic(x); const stale=a.last; C.stop(); a.mic.shift()(a.audio()); await tick();
    result.lateMic = [a.offs, a.tracks, C.state.micOn];
    window.AudioContext = class { constructor(){ throw Error('no device'); } };
    C.toggleMic(next); a.mic.shift()(a.audio()); await tick(); const n=a.toasts.length;
    stale.onError('not-allowed'); result.stale = [C.state.micOn,a.toasts.length===n,a.tracks];
    C.stop(); a.syncFail = true; C.toggleMic(next);
    result.syncFail = [C.state.micOn,a.mic.length,a.offs];
    C.stop(); C.stop();
    result.clean = [C.state.charId, a.live.size, WarmthTasks.snapshot().foreground];
    return result;
  });
  assert.deepEqual(calls,{
    parallel:2,aborted:true,late:true,buffered:3,left:0,unloaded:true,once:['這句只播一次。'],done:true,
    afterPlay:1,failure:[2,0,3],noRetries:true,redial:[true,'two',true,'月亮很亮。',false],
    foreground:1,lateMic:[1,1,false],stale:[true,true,2],syncFail:[false,0,3],clean:['',0,0]
  });
  const timing=await page.evaluate(async()=>{
    const a=probe,C=YWCall;
    const until=async test=>{
      for (let i=0;i<450;i++){
        if(test())return;
        await new Promise(done=>setTimeout(done,10));
      }
      throw Error('no playback');
    };
    a.mode='cloud';a.play='ok';a.syncFail=false;
    const metrics=()=>WarmthFluid.snapshot();
    // Only the second of the overlapping test calls reached playback.
    const first=metrics();
    const player=window.__ywCallAud;
    const x=a.start('private-call-id');
    a.mode='wait';
    await C.send(x,'中斷的回覆');
    await until(()=>a.pending.length);
    C.interrupt();
    a.pending.splice(0).forEach(done=>done());
    await new Promise(done=>setTimeout(done,0));
    const cancelled=metrics()['call-typed']?.n;
    a.mode='cloud';
    C.toggleMic(x);
    a.mic.shift()(a.audio());
    const now=Date.now();
    a.final('有沒有聽清楚呢？',{endAt:now-900,sttAt:now});
    await until(()=>C.state.speaking && C.last.t.audio1!=null);
    player.onplaying?.();
    const spoken=metrics();
    C.stop();
    const keep=['call-typed','call-spoken','call-first','call-prepare'];
    return {
      first:keep.map(k=>first[k]?.n||0),cancelled,
      spoken:keep.map(k=>spoken[k]?.n||0),
      endReference:spoken['call-spoken']?.p50>=900,
      clean:!(/private-call-id|聽清楚|中斷的回覆/.test(JSON.stringify(spoken)))
    };
  });
  assert.deepEqual(timing,{first:[1,0,1,1],cancelled:1,spoken:[1,1,2,2],endReference:true,clean:true});
  console.log('✓ Send to playback, speech end to playback, interruptions and duplicate starts',timing);
  await page.addScriptTag({path:script('os/call-rhythm.js')});
  const waves = await page.evaluate(async () => {
    const R=WarmthRhythm, rests=[];
    window.WarmthRhythm={...R,gap(...args) {
      const gap=R.gap(...args);
      rests.push({elapsed:Math.round(args[1]),gap});
      return gap;
    }};
    const C=YWCall, a=probe, call=document.querySelector('.call');
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const until=async fn=>{
      const start=performance.now();
      while(!fn()){
        if(performance.now()-start>12000)throw Error('Call waveform wait: '+fn);
        await tick();
      }
    };
    let decoded=0, reads=0, contexts=0;
    const rects=call.getClientRects.bind(call);
    call.getClientRects=()=>{reads++;return rects();};
    const pending=[];
    window.OfflineAudioContext=class{
      constructor(){contexts++;}
      decodeAudioData(_,ok){
        decoded++;
        // A 320 ms quiet tail, including a possibly partial final bin.
        const buffer={sampleRate:1000,getChannelData:()=>new Float32Array(1000).fill(0.05,0,680)};
        pending.push(()=>ok(buffer));
      }
    };
    call.style.minHeight='140px';
    call.hidden=true;
    await until(()=>C.viewHidden);
    const before=a.requests.length;
    a.play='ok';a.mode='cloud';
    const x=a.start('wave');
    C.speak(x,'第一句話。第二句話。第三句話。第四句話。');
    await until(()=>a.live.size>=3 && !!__ywCallAud.onended);
    await tick(); await tick();
    const hidden=decoded;
    call.hidden=false;
    await until(()=>!C.viewHidden && decoded>0);
    const visible=decoded;
    pending.splice(0).forEach(ok=>ok());
    await tick(); await tick();
    reads=0;
    for(let i=0;i<12;i++)await tick();
    const reflows=reads;
    call.style.visibility='hidden';
    await until(()=>C.viewHidden);
    __ywCallAud.onended();
    await until(()=>!!__ywCallAud.onended);
    call.style.visibility='';
    await until(()=>!C.viewHidden && decoded>visible);
    const next=decoded;
    C.interrupt(); C.stop();
    pending.splice(0).forEach(ok=>ok());
    await tick();
    delete call.getClientRects;
    window.OfflineAudioContext=null;
    delete window.WarmthRhythm;
    return {hidden,visible,reflows,next,contexts,requests:a.requests.length-before,live:a.live.size,rests};
  });
  console.log('Call waveform work',waves);
  assert.equal(waves.hidden,0);
  assert.equal(waves.visible,1);
  assert.equal(waves.rests.length,1);
  assert.ok(waves.rests[0].elapsed>=260);
  assert.equal(waves.rests[0].gap,0);
  assert.equal(waves.next,2);
  assert.equal(waves.contexts,2);
  assert.ok(waves.reflows<=1);
  assert.equal(waves.live,0);
  assert.ok(waves.requests<=4);
  await page.addScriptTag({path:script('os/call-rhythm.js')});
  const files = await page.evaluate(async()=>{
    const a=probe, C=YWCall, x=a.start('wav');
    a.mode='pcm';
    const render=async buf=>{
      a.clip=null;
      a.body=buf;
      C.speak(x,'測試語音。');
      for(let i=0;i<50&&!a.clip;i++)await new Promise(r=>setTimeout(r,0));
      if(a.clip?.type!=='audio/wav')throw Error('missing WAV');
      const result=await a.clip.arrayBuffer();
      C.interrupt();
      return new Uint8Array(result);
    };
    const check=ok=>{if(!ok)throw Error('Unexpected PCM data')};
    const equal=(x,y)=>check(x.length===y.length&&x.every((v,i)=>v===y[i]));
    // Make a canonical PCM16 file with a silent interior pause. The
    // quietest sample on the *last* channel marks the start and end.
    const file=(head,tail,ch=2,rate=16000,body=400)=>{
      const align=ch*2,frames=ms=>Math.ceil(rate*ms/1000);
      const a=frames(head),b=a+frames(body),n=align*(b+frames(tail));
      const buf=new ArrayBuffer(44+n),view=new DataView(buf);
      for(const [pos,word] of [[0,"RIFF"],[8,"WAVEfmt "],[36,"data"]])
        for(let i=0;i<word.length;i++)view.setUint8(pos+i,word.charCodeAt(i));
      for(const [pos,val] of [[4,36+n],[16,16],[24,rate],[28,rate*align],[40,n]])view.setUint32(pos,val,true);
      for(const [pos,val] of [[20,1],[22,ch],[32,align],[34,16]])view.setUint16(pos,val,true);
      const write=(frame,sample)=>view.setInt16(44+frame*align+align-2,sample,true);
      write(a,1);write(a+4,9500);write(b-1,-1);
      return {buf,a,b,align,keep:frames(15)};
    };
    const unchanged=async buf=>equal(await render(buf),new Uint8Array(buf));
    let clips=0;
    for(const rate of [8000,16000,22050,24000,44100,48000,96000]){
      for(const ch of [1,2]){
        for(const [head,tail] of [[120,120],[0,820],[900,0],[0,0],[119,119],[350,963]]){
          const {buf,a,b,align,keep}=file(head,tail,ch,rate);
          const left=head>=120?a-keep:0;
          const end=tail>=120?b+keep:(buf.byteLength-44)/align;
          const sent=await render(buf);
          const header=new DataView(sent.buffer);
          check(header.getUint32(4,true)===sent.length-8);
          check(header.getUint32(40,true)===sent.length-44);
          equal(sent.subarray(8,40),new Uint8Array(buf,8,32));
          const retained=sent.subarray(44);
          equal(retained,new Uint8Array(buf,44+left*align,(end-left)*align));
          check(!new Uint8Array(buf,44,left*align).some(Boolean));
          check(!new Uint8Array(buf,44+end*align).some(Boolean));
          clips++;
        }
      }
    }
    for(const off of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
      const {buf}=file(400,700);
      new Uint8Array(buf)[off]^=1;
      await unchanged(buf);
    }
    const {buf}=file(400,700);
    new Uint8Array(buf,44).fill(0);
    for(const bad of [buf,buf.slice(0,18),buf.slice(0,-2),file(2000,10).buf,
      file(10,2400).buf,file(150,150,2,16000,12).buf])await unchanged(bad);
    a.mode='cloud';a.body=null;a.clip=null;
    C.stop();
    return {clips,live:a.live.size};
  });
  assert.deepEqual(files,{clips:84,live:0});
  console.log('✓ TTS file padding, stereo whispers, interior pauses, malformed headers and bounds');
  // Soft samples remain in the file, but time already spent playing
  // them can count towards the gap. Check each channel and both signs.
  await page.addScriptTag({path:script('os/call-rhythm.js')});
  const credit=await page.evaluate(async()=>{
    const a=probe, C=YWCall, R=WarmthRhythm, seen=[];
    a.mode='pcm';
    const x=a.start('credit');
    let fixed;
    const now=performance.now.bind(performance);
    window.WarmthRhythm={...R,
      delivery(...args){return {...R.delivery(...args),rate:1};},
      gap(t,elapsed,p,mode,space){
        seen.push([elapsed,space??0,R.gap(t,elapsed,p,mode,space)]);
        return 0;
      }
    };
    const run=async (head,tail,word,where)=>{
      const len=760*16, bytes=len*4;
      const body=new ArrayBuffer(44+bytes), v=new DataView(body);
      for(const [offset,w]of [[0,"RIFF"],[8,"WAVEfmt "],[36,"data"]])
        for(let i=0;i<w.length;i++)v.setUint8(offset+i,w.charCodeAt(i));
      for(const [pos,val]of [[4,36+bytes],[16,16],[24,16000],[28,64000],[40,bytes]])v.setUint32(pos,val,true);
      for(const [pos,val]of [[20,1],[22,2],[32,4],[34,16]])v.setUint16(pos,val,true);
      const put=(frame,ch,value)=>v.setInt16(44+frame*4+ch*2,value,true);
      for(let j=160*16;j<600*16;j++){
        put(j,0,-4);
        put(j,1,4);
      }
      put((160+head)*16,where,-5);
      put((600-tail)*16-1,1-where,5);
      put(350*16,0,20000);
      a.body=body;
      const n=seen.length;
      C.speak(x,'我們可以去河邊走走。'+word);
      const deadline=Date.now()+3000;
      const tick=async()=>{
        if(Date.now()>deadline)throw Error('PCM transition stalled');
        await new Promise(r=>setTimeout(r,1));
      };
      while(!window.__ywCallAud?.onended)await tick();
      // Freeze only the time between ended and gap so a busy CI system
      // cannot affect these accounting checks.
      fixed=now();
      performance.now=()=>fixed;
      try{
        __ywCallAud.onended();
        while(seen.length===n)await tick();
      }finally{delete performance.now;}
      C.interrupt();
    };
    try{
      await run(0,0,"今天的天氣很好。",0);
      await run(6,30,"接著沿著木棧道散步。",1);
      await run(38,15,"不過要先看看天色。",0);
      await run(84,80,"還有那座小橋。",1);
      return seen;
    }finally{
      C.stop();delete window.WarmthRhythm;
      a.mode='cloud';a.body=null;a.clip=null;
    }
  });
  assert.deepEqual(credit,[[30,0,125],[66,-43,46],[83,43,115],[126,-43,0]]);
  console.log('✓ Stereo near-silence counted once and contextual phrase spacing');
  const padding = await page.evaluate(async()=>{
    const C=YWCall, a=probe, x=a.start('tail');
    a.mode='padded';
    let decoded=0;
    window.OfflineAudioContext=class{
      decodeAudioData(_,ok){
        const data=new Float32Array(32000);
        data.fill(.03,4000,8000);
        // Quiet until just before 1 s. One soft sample on the right.
        const right=data.slice();
        right[15999]=.00001;
        ok({numberOfChannels:2,sampleRate:16000,length:data.length,getChannelData:i=>i?right:data});
        decoded++;
      }
    };
    const start=async()=>{
      const n=decoded;
      C.speak(x,'沒有省掉最後一個字。');
      for(let i=0;i<160&&decoded===n;i++)await new Promise(r=>requestAnimationFrame(r));
      if(decoded!==n+1)throw Error('Missing playback envelope');
      const el=__ywCallAud;
      Object.assign(el,{duration:2,currentTime:0,readyState:4,paused:false,seeking:false,
        played:{length:1,start:()=>0,end:()=>el.currentTime}});
      return el;
    };
    const el=await start();
    const step=(time,changes={})=>{
      Object.assign(el,{currentTime:time},changes);
      el.dispatchEvent(new Event('timeupdate'));
      return !!el.onended;
    };
    const kept=[step(.82),step(1.05),step(1.5,{duration:2.2}),step(1.5,{duration:2,paused:true}),
      step(1.5,{paused:false,seeking:true}),step(1.5,{seeking:false,readyState:1})];
    el.played.length=2;
    kept.push(step(1.5,{readyState:4}));
    el.played.length=1;
    const ended=!step(1.5);
    await start();
    C.interrupt();
    a.mode='cloud';
    C.speak(x,'不應被上一個片段中止。');
    for(let i=0;i<120&&!el.onended;i++)await new Promise(r=>requestAnimationFrame(r));
    const next=step(1.5);
    C.stop();
    window.OfflineAudioContext=null;
    delete window.WarmthRhythm;
    return {kept,ended,next,live:a.live.size};
  });
  assert.deepEqual(padding,{kept:new Array(7).fill(true),ended:true,next:true,live:0});
  console.log('✓ Only confirmed digital tails end playback early. Wait through soft speech, timeline changes and seeking.');
  {
    const guard = await page.evaluate(async()=>{
      const C=YWCall, a=probe, timers=new Map(), real=window.setTimeout, clear=window.clearTimeout;
      const before=a.fallback.length, calls=a.requests.length;
      let n=-1;
      window.setTimeout=(f,ms,...args)=>{
        if(ms!==15000)return real(f,ms,...args);
        timers.set(--n,f);return n;
      };
      window.clearTimeout=id=>{if(!timers.delete(id))clear(id);};
      const until=async fn=>{
        const start=performance.now();
        while(!fn()){
          if(performance.now()-start>6000)throw Error('Missing player guard: '+fn);
          await new Promise(r=>real(r,10));
        }
      };
      const expire=()=>{
        const [[id,fn]]=timers;
        timers.delete(id);
        fn();
        return fn;
      };
      try{
        const x=a.start('guard');
        C.speak(x,'前半句已經播放。後半句正常播放。');
        await until(()=>!!__ywCallAud.onended && timers.size);
        __ywCallAud.currentTime=1;
        expire();
        const moving=timers.size;
        const stale=expire();
        await until(()=>timers.size && !!__ywCallAud.onended);
        stale();
        const playing=C.state.speaking;
        __ywCallAud.onended();
        await until(()=>!C.state.queue);
        C.stop();
        return {moving,playing,left:timers.size,live:a.live.size,browser:a.fallback.length-before,tts:a.requests.length-calls};
      }finally{window.setTimeout=real;window.clearTimeout=clear;}
    });
    assert.deepEqual(guard,{moving:1,playing:true,left:0,live:0,browser:0,tts:2});
    console.log('✓ Lost playback events advance once, late timers never finish the next player');
  }
  // A prepared sentence must not replace the gesture clip before the
  // shared player is ready. Exercise retries and cancellation at that
  // boundary without relying on a real decoder's event timing.
  const startup=await page.evaluate(async()=>{
    const a=probe,C=YWCall,tick=()=>new Promise(r=>setTimeout(r,0));
    const until=async fn=>{
      const t=performance.now();
      while(!fn()){
        if(performance.now()-t>3000)throw Error('player handoff stalled');
        await tick();
      }
    };
    const calls=a.requests.length, fallback=a.fallback.length;
    let pending=null;
    window.YWAudioUnlock={callPending:el=>el===pending};
    const results=[];
    for(const action of ['playing','error','interrupt','stop','timeout']){
      const el=pending=window.__ywCallAud=new Audio();
      el.paused=false;el.src='unlock';
      let plays=0;
      const play=el.play.bind(el);
      el.play=()=>{plays++;return play();};
      C.speak(a.start('open-'+action),'第一句先準備好。');
      await until(()=>a.live.size===1);
      await tick();
      const cold=el.src==='unlock'&&!plays&&!C.state.speaking;
      if(action==='interrupt')C.interrupt();
      if(action==='stop')C.stop();
      if(action!=='timeout'){
        pending=null;
        el.dispatchEvent(new Event(action==='error'?'error':'playing'));
      }
      if(action==='stop'||action==='interrupt')await tick();
      else await until(()=>!!el.onended);
      el.onended?.();
      await until(()=>!C.state.queue);
      C.stop();
      results.push([action,cold,plays,a.live.size]);
    }
    delete window.YWAudioUnlock;
    return [results,a.requests.length-calls,a.fallback.length-fallback];
  });
  assert.deepEqual(startup,[[['playing',true,1,0],['error',true,1,0],['interrupt',true,0,0],
    ['stop',true,0,0],['timeout',true,1,0]],5,0]);
  console.log('✓ Cold player handoff, timeout, error, interruption and stop');
  await page.addScriptTag({path:script('yw-vfx.js')});
  const cueTest=await page.evaluate(async()=>{
    const a=probe,C=YWCall,F=YWVfx,x=a.start('voice-cues');
    a.mode='offline';
    const heard=[];
    for(const line of ['〔輕聲〕等牠出來。','〔轻声〕等它出来。','〔低聲〕等等。','〔輕笑〕沒問題。',
                      '等一下。〔嘆氣〕還是差一點。','〔吸氣〕','他說小聲一點。','保留〔圖二〕的內容。']){
      const before=a.fallback.length;
      C.speak(x,line);
      const at=performance.now();
      while(C.state.queue){
        if(performance.now()-at>3000)throw Error('voice cue stalled');
        await new Promise(r=>setTimeout(r,0));
      }
      heard.push(a.fallback.slice(before));
    }
    C.stop();
    return {heard,cues:['小聲','小声','輕聲','轻声','低聲','低声'].map(tag=>F.toTts('〔'+tag+'〕等等。','eleven')),left:a.live.size};
  });
  assert.deepEqual(cueTest.heard,[['等牠出來。'],['等它出来。'],['等等。'],['沒問題。'],
    ['等一下。','還是差一點。'],[],['他說小聲一點。'],['保留〔圖二〕的內容。']]);
  assert.deepEqual(cueTest.cues,Array(6).fill('[whispers] 等等。'));
  assert.equal(cueTest.left,0);
  console.log('✓ Voice cues reach a compatible service but are not read aloud on device fallback');
  await page.evaluate(() => {
    const a = probe;
    a.tracks=0; delete window.YWSTT;
    window.AudioContext = class {
      state = 'running'; close(){ a.contextClosed++; }
      createAnalyser(){ return {}; }
      createMediaStreamSource(){ return {connect(){},disconnect(){}}; }
    };
    navigator.mediaDevices.getUserMedia = async () => a.audio();
    window.MediaRecorder = class {
      state='inactive'; start(){ this.state='recording'; }
      stop(){ this.state='inactive'; this.ondataavailable({data:new Blob([new Uint8Array(2300)])}); this.onstop(); }
    };
  });
  await page.addScriptTag({path:script('yw-stt.js')});
  const recordings = await page.evaluate(async () => {
    const a = probe, s = YWSTT;
    const r1=s.record(), r2=s.record();
    await Promise.all([r1.ready,r2.ready]);
    r1.cancel(); r1.cancel(); await r1.stop();
    const shared=[a.spoken, a.tracks, a.contextClosed];
    await Promise.all([r2.stop(), r2.stop()]);
    const success=[a.spoken, a.tracks, a.contextClosed];
    const r3=s.record(); r3.cancel(); await r3.stop();
    const cancelled=[a.spoken, a.tracks, a.contextClosed];
    window.MediaRecorder = class {constructor(){throw Error('no recorder');}};
    try { await s.record().ready; } catch { /* expected */ }
    return {shared,success,cancelled,failed:[a.spoken, a.tracks, a.contextClosed]};
  });
  assert.deepEqual(recordings,{shared:[0,0,0],success:[1,1,1],cancelled:[1,2,2],failed:[1,3,3]});
  assert.deepEqual(errors,[]);
  console.log('通話、語音、麥克風生命週期通過', JSON.stringify({calls,recordings}));
} finally { await browser.close(); }
