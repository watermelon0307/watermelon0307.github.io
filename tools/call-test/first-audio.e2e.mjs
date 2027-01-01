// Local DB, real call assets, TTS router, shared speech queue and browser
// decoder. Never open a device, use a credential or contact a model.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,context,page,srv}=await localBrowser(undefined,['--autoplay-policy=no-user-gesture-required']);
const errors=[];
try {
  page.setDefaultTimeout(25000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yw_call_hum:'off',yw_call_idle:'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
    const p=window.probe={remote:[],permissions:0,played:[],spoken:[],streams:[],request:[],active:new Set()};
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      getUserMedia(){p.permissions++;throw Error('Unexpected media request');}
    }});
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      getVoices:()=>[],cancel(){},speak(u){if(u.text?.trim())p.spoken.push(u.text);u.onstart?.();queueMicrotask(()=>u.onend?.());}
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    const original=window.fetch;
    const frames=new Uint8Array(417*96);
    for(let i=0;i<frames.length;i+=417)frames.set([255,251,144,0],i);
    window.fetch=async function(url,init){
      if(!String(url).startsWith('https://api.elevenlabs.io/'))return original(url,init);
      const data=JSON.parse(init.body);
      const req={stream:String(url).includes('/stream?'),aborted:false,name:data.text,settings:data.voice_settings,model:data.model_id};
      p.remote.push(req);
      init.signal?.addEventListener('abort',()=>{req.aborted=true;});
      return new Response(new ReadableStream({
        start(c){
          req.delay=()=>{c.enqueue(frames.slice(0,17));c.enqueue(frames.slice(17,417*64));};
          if(!p.hold)req.delay();
          req.finish=()=>{c.enqueue(frames.slice(417*64));c.close();};
          req.drop=()=>c.error(Error('interrupted'));
        },
        cancel(){req.aborted=true;}
      }),{headers:{'Content-Type':'audio/mpeg'}});
    };
    document.addEventListener('playing',e=>{
      if(e.target===window.__ywCallAud && !e.target.muted)p.played.push(performance.now());
    },true);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db);
  await page.evaluate(async()=>{
    const p=probe;
    const request=(path,data,method='POST')=>fetch(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if(!(await request('/api/settings/voice',{elevenlabsKey:'test-only'},'PUT')).ok)throw Error('no test voice');
    const voice={provider:'elevenlabs',voiceId:'testVoiceId'};
    const {character}=await (await request('/api/characters',{name:'測試語音',data:{opening:'你好。',proactiveOff:true,voice}})).json();
    const now=Date.now(),id='probe_call';
    const state={id,status:'ringing',kind:'wake',attempt:1,reason:'只在本機測試通話',transcript:[],characterId:character.id,createdAt:now,ringingAt:now};
    YWVecMemApp.db.run("INSERT INTO collection(kind,id,data,created_at) VALUES('call',?,?,?)",id,JSON.stringify(state),now);
    p.x={id,ch:character,line(){},mine(){},toast(){},typing(){},mic(){}};
    const read=window.fetch;
    window.fetch=(url,init)=>{
      if(url==='/api/tts')p.request.push(!!JSON.parse(init.body).stream);
      return read(url,init);
    };
    WarmthOS.openApp('#/call/'+id);
  });
  await page.waitForFunction(()=>window.YWCall?.speak && !!document.querySelector('#root .call'));
  await page.locator('#root .call button').filter({hasText:/接聽|接起|接通/}).first().waitFor();
  const canStream=await page.evaluate(()=>{
    const p=probe;
    const make=URL.createObjectURL.bind(URL),release=URL.revokeObjectURL.bind(URL);
    URL.createObjectURL=b=>{
      const url=make(b);
      if(/MediaSource/.test(b.constructor.name)){
        p.streams.push(url);
        p.active.add(url);
      }
      return url;
    };
    URL.revokeObjectURL=url=>{p.active.delete(url);return release(url);};
    return [window.MediaSource,window.ManagedMediaSource].some(C=>C?.isTypeSupported?.('audio/mpeg'));
  });
  const speak=async(label,hold=false)=>{
    const before=await page.evaluate(([text,wait])=>{
      const p=probe;
      p.hold=wait;
      const old=p.remote.length;
      p.at=performance.now();
      YWCall.speak(p.x,text);
      return old;
    },[label,hold]);
    await page.waitForFunction(i=>probe.remote.length>i,before,{timeout:9000});
    return before;
  };
  const played=async()=>page.waitForFunction(()=>window.__ywCallAud?.currentTime>0.05 && !__ywCallAud.paused && YWCall.state.speaking,null,{timeout:8000});
  const first=await speak('第一段測試紀錄。');
  const check=await page.evaluate(()=>({stream:probe.remote[0].stream,module:!!window.YWVoiceStream,sent:probe.request}));
  console.log('Call speech mode',canStream,check);
  assert.equal(check.stream,canStream);
  assert.deepEqual(check.sent,[canStream]);
  const actual=await page.evaluate(()=>probe.remote[0].settings);
  assert.ok(actual.speed>1&&actual.speed<=1.05);
  assert.equal(actual.similarity_boost,.8);
  if(canStream){
    await played();
    assert.deepEqual(await page.evaluate(()=>[__ywCallAud.preservesPitch,__ywCallAud.playbackRate]),[true,1]);
    const part=await page.evaluate(()=>({active:probe.active.size,calls:probe.remote.length,playing:__ywCallAud.currentTime>0.05}));
    assert.deepEqual(part,{active:1,calls:1,playing:true});
    console.log('✓ Player advanced before the remaining frames were released');
  }
  await page.evaluate(i=>probe.remote[i].finish(),first);
  if(!canStream)await played();
  await page.waitForFunction(()=>YWCall.state.queue===0);
  assert.equal(await page.evaluate(()=>probe.active.size),0);
  if(canStream){
    const next=await speak('明天幾點出門？');
    await played();
    const follow=await page.evaluate(n=>[probe.remote[n].settings,probe.remote[n].model],next);
    assert.ok(follow[0].speed<1&&follow[0].speed>=.95);
    assert.equal(follow[1],"eleven_v3");
    assert.equal(follow[0].stability,actual.stability);
    assert.equal(follow[0].similarity_boost,actual.similarity_boost);
    await page.evaluate(()=>YWCall.interrupt());
    // Mid-utterance failure must not speak the partial sentence again.
    const broken=await speak('說到中途斷線。');
    await played();
    await page.evaluate(i=>probe.remote[i].drop(),broken);
    await page.waitForFunction(()=>!YWCall.state.queue && !YWCall.state.speaking);
    assert.deepEqual(await page.evaluate(()=>[probe.remote.length,probe.spoken.length,probe.active.size]),[broken+1,0,0]);

    // If the first decode fails, replay only the already requested bytes.
    const fallback=await speak('沿用這份音檔。',true);
    await page.waitForFunction(()=>probe.active.size===1 && !!__ywCallAud.onerror);
    await page.evaluate(i=>{
      __ywCallAud.dispatchEvent(new Event('error'));
      probe.remote[i].delay();probe.remote[i].finish();
    },fallback);
    await played();
    assert.deepEqual(await page.evaluate(()=>[probe.remote.length,probe.spoken.length,probe.active.size]),[fallback+1,0,0]);
    await page.evaluate(()=>YWCall.interrupt());

    // Keep two upstream jobs at most, even while the first sentence plays.
    const batch=await speak('第一句先開始。第二句接著說。第三句等一下。');
    await page.waitForFunction(n=>probe.remote.length>=n+2,batch);
    await played();
    assert.deepEqual(await page.evaluate(n=>[probe.request.slice(n),probe.remote.slice(n).map(r=>r.stream)],batch),[[true,false],[true,false]]);
    await page.evaluate(()=>{
      const p=probe;
      p.stale=__ywCallAud.onended;
      p.staleError=__ywCallAud.onerror;
      YWCall.interrupt();
      // Start the next sentence on the same element without a pause.
      YWCall.speak(p.x,'中斷後立即重開。');
    });
    await page.waitForFunction(n=>probe.remote[n].aborted && probe.remote[n+1].aborted &&
      probe.remote[n+2]?.stream && probe.active.size===1,batch);
    await played();
    await page.evaluate(()=>{probe.stale?.();probe.staleError?.();});
    assert.deepEqual(await page.evaluate(()=>[YWCall.state.speaking,probe.active.size,probe.spoken.length]),[true,1,0]);
    await page.evaluate(()=>YWCall.stop());
    await page.waitForFunction(n=>probe.remote[n+2].aborted,batch);
    assert.deepEqual(await page.evaluate(()=>[probe.active.size,probe.request.length,probe.remote.length]),[0,batch+3,batch+3]);
    console.log('✓ Early failure reused bytes, interrupted stream and prefetch cancelled, old callbacks ignored');
  }
  // A cold or unsupported decoder must not prevent full-file playback.
  await page.evaluate(()=>{window.YWVoiceStream=undefined;});
  const full=await speak('一般播放測試。');
  assert.deepEqual(await page.evaluate(i=>[probe.request[i],probe.remote[i].stream],full),[false,false]);
  await page.evaluate(i=>probe.remote[i].finish(),full);
  await played();
  assert.equal(await page.evaluate(()=>probe.spoken.length),0);
  await page.evaluate(()=>YWCall.stop());
  // Use the same local route and decoder for ordinary character speech.
  // A stopped segment must not start the next provider request.
  const offset=await page.evaluate(()=>{
    const p=probe;
    p.hold=false;
    const index=p.remote.length;
    p.segments=[];
    p.speech=YWVoiceOut.speakLong({
      text:'清晨的步道。'.repeat(32),max:70,characterId:p.x.ch.id,
      onpart:i=>{p.segments.push(i);if(i===1)p.speech.stop();},
      onaudio:(blob,el)=>{el.muted=true;p.speechEl=el;}
    });
    return index;
  });
  await page.waitForFunction(i=>probe.remote[i],offset);
  await page.evaluate(i=>probe.remote[i].finish(),offset);
  await page.waitForFunction(()=>probe.speechEl?.currentTime>0.05);
  await page.waitForFunction(()=>probe.segments.length===2);
  assert.deepEqual(await page.evaluate(async()=>[
    await probe.speech.done,probe.speech.at(),probe.remote.length,YWVoiceOut.stats().speaking
  ]),['stopped',1,offset+1,0]);
  const pending=await page.evaluate(()=>{
    const p=probe;p.hold=true;
    const index=p.remote.length;
    p.cancel=new AbortController();
    p.pending=YWVoiceOut.speak({text:'取消還在準備的語音。',signal:p.cancel.signal,characterId:p.x.ch.id});
    return index;
  });
  await page.waitForFunction(i=>probe.remote[i],pending);
  await page.evaluate(()=>probe.cancel.abort());
  await page.waitForFunction(i=>probe.remote[i].aborted,pending);
  assert.deepEqual(await page.evaluate(async()=>[
    await probe.pending.done,probe.remote.length,YWVoiceOut.stats().speaking
  ]),['stopped',pending+1,0]);
  console.log('✓ Voice playback and preparation cancellation propagated through /api/tts');
  assert.equal(await page.evaluate(()=>probe.permissions),0);
  assert.deepEqual(errors,[]);
  console.log('✓ First audio, file fallback, interruption and immediate redial');
}finally{
  await context.close();await browser.close();srv.close();
}
