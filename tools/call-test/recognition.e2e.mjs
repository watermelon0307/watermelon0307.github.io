// Drive the real VAD, queue and recording lifecycle on loopback. Supply
// deterministic input samples and a local fetch adapter, never a microphone,
// provider token, paid transcription or external network.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
try {
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/probe',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Speech</title>'}));
  await page.goto(base+'/probe');
  await page.evaluate(()=>{
    const p=window.probe={mics:[],posts:[],gets:0,plan:[],recognizers:[],later:null};
    const tick=window.setTimeout.bind(window),cancel=window.clearTimeout.bind(window),waiting=p.waiting=new Map();
    p.tick=()=>new Promise(ok=>tick(ok,0));
    window.setTimeout=(fn,ms,...args)=>{
      if (![4000,30000,120000,12000,20000,6500,8000,2500,600000,4500].includes(ms))return tick(fn,ms,...args);
      const id=tick(()=>{},700000);
      waiting.set(id,{ms,fn});
      return id;
    };
    window.clearTimeout=id=>{waiting.delete(id);cancel(id);};
    p.advance=ms=>{
      for (const [id,t] of waiting)if (t.ms===ms) { clearTimeout(id);t.fn();return; }
      throw Error('Missing timer '+ms);
    };
    p.stream=()=>{
      const track=Object.assign(new EventTarget(),{stops:0,stop(){this.stops++;}});
      const stream={track,getTracks:()=>[track],getAudioTracks:()=>[track],clone:p.stream,get active(){return !track.stops;}};
      p.mics.push(stream);
      return stream;
    };
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      getUserMedia(){
        const s=p.stream();
        if (!p.holdMic)return Promise.resolve(s);
        return new Promise(ok=>{p.releaseMic=()=>ok(s);});
      }
    }});
    window.AudioContext=class { constructor(){throw Error('synthetic PCM');} };
    window.MediaRecorder=class {
      state='inactive';
      start(){ this.state='recording'; }
      stop(){
        this.state='inactive';
        if (p.missingEnd)return;
        this.ondataavailable?.({data:new Blob([new Uint8Array(2350)])});
        this.onstop?.();
      }
    };
    window.SpeechRecognition=class {
      start(){p.recognizers.push(this);this.onstart?.();}
      stop(){this.halted=true;}
      abort(){this.aborted=true;}
    };
    const response=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
    window.fetch=async(url,init)=>{
      if(url!=='/api/stt')throw Error('Unexpected '+url);
      if(!init?.method){
        p.gets++;
        if(p.holdGet)return new Promise(ok=>{p.releaseGet=()=>ok(response(200,{openai:true}));});
        return response(200,{elevenlabs:true,openai:false});
      }
      p.posts.push({signal:init.signal,size:init.body.get('file').size});
      const next=p.plan.shift()||'ok';
      if(next==='silent')return response(200,{text:''});
      if(next==='lost')throw new TypeError('Network interrupted');
      if(next==='quota')return response(502,{error:'ElevenLabs 429'});
      if(next==='reject')return response(502,{error:'OpenAI 422'});
      if(next==='hold')return new Promise(ok=>{p.later=()=>ok(response(200,{text:'過期的文字'}));});
      return response(200,{text:'明天去圖書館'});
    };
    p.segment=async()=>{
      await p.tick();
      // A deterministic RMS step and release feed the actual 20ms VAD.
      p.feed(new Float32Array(1600));
      p.feed(new Float32Array(9600).fill(.15));
    };
    p.leave=()=>document.dispatchEvent(new Event('yw:owner-leaving'));
    p.n=()=>p.posts.length;
    p.state=()=>[p.leases(),waiting.size,p.tracks(),p.nodes()];
  });
  const src=await readFile(new URL('../../yw-stt.js',import.meta.url),'utf8');
  await page.addScriptTag({content:src.replace('  window.YWSTT = {',`
    Object.assign(window.probe,{
      feed:samples=>capSubs.slice().forEach(f=>f(samples,16000)),leases:()=>leases.size,
      tracks:()=>users,nodes:()=>capSubs.length
    });
    window.YWSTT = {`)});
  const step=fn=>page.evaluate(fn);
  const ok=label=>console.log('✓ '+label);
  const clear=async()=>assert.deepEqual(await step(()=>probe.state()),[0,0,0,0]);

  assert.deepEqual(await step(async()=>{
    const s=YWSTT,p=probe;
    document.dispatchEvent(new Event('wos:home-ready'));
    await Promise.all([s.check(),s.check(true),s.check()]);
    await s.check();
    await p.tick();
    const before=p.gets;
    p.holdGet=true;
    const old=s.check(true);
    await p.tick();
    p.leave();p.releaseGet();await old;
    const stale=s.configured;
    p.holdGet=false;
    await s.check();
    return [before,stale,s.configured,p.gets];
  }),[1,false,true,3]);
  await clear();
  ok('開機狀態與同時查詢共用一次請求，舊帳號延遲回覆無效');

  const device=await step(async()=>{
    const s=YWSTT,p=probe,mics=p.mics.length,posts=p.posts.length;
    const results=[],checks=[],errors=[],original=window.SpeechRecognition;
    let state='downloadable',resolve,edges=0;
    const voice=()=>s.auto(t=>results.push(t),null,true,{
      localOnly:true,onQuiet:()=>edges++,onError:c=>errors.push(c),sense:{listening:()=>'ja-JP'}
    });
    localStorage.setItem('yw_asr_mode','cloud');
    const prior=s.engine;
    // The classic browser recognizer without processLocally is forbidden.
    voice();await p.tick();
    window.SpeechRecognition=class extends original {
      processLocally=false;
      static available(opts){
        checks.push(opts);
        return state==='pending'?new Promise(ok=>{resolve=ok;}):Promise.resolve(state);
      }
      static install(){throw Error('Do not install a model');}
    };
    voice();await p.tick();
    state='pending';
    const late=voice();
    late.abort();resolve('available');await p.tick();
    voice();p.advance(4500);resolve('available');await p.tick();
    const before=p.recognizers.length;
    state='available';
    const off=voice();await p.tick();
    const r=p.recognizers.at(-1);
    const result=[{transcript:'今日はいい天気。',confidence:.88}];
    result.isFinal=true;
    const cb=r.onresult,quiet=r.onspeechend;
    r.onspeechstart();quiet();
    if(results.length)throw Error('quiet committed a transcript');
    cb({resultIndex:0,results:[result]});
    off.abort();cb({resultIndex:0,results:[result]});quiet();
    if(edges!==1)throw Error('stale speech edge');
    window.SpeechRecognition=original;localStorage.removeItem('yw_asr_mode');
    return [prior,errors,before,checks.length,checks.every(c=>c.processLocally&&c.quality==='dictation'&&
      c.langs.length===1&&c.langs[0]==='ja-JP'),r.processLocally,r.aborted,r.lang,results,
      p.mics.length-mics,p.posts.length-posts,p.recognizers.length-before];
  });
  assert.deepEqual(device,['cloud',Array(3).fill('local-unavailable'),0,4,true,true,true,'ja-JP',['今日はいい天気。'],0,0,1]);
  await clear();
  ok('指定裝置時只接受已安裝語言包，取消、逾時與舊回呼皆不開麥或轉送音訊');

  const retry=await step(async()=>{
    const p=probe;
    p.plan=['reject','ok'];
    const d=YWSTT.dictate();
    await p.segment();
    const a=d.stop(),b=d.stop(),v=await a;
    return [a===b,v,await d.stop(),p.n()];
  });
  const complete={parts:['明天去圖書館'],redo:true};
  assert.deepEqual(retry,[true,complete,complete,2]);
  await clear();
  ok('多次放開只共用一次分段請求和一次完整重試');

  const ambiguous=await step(async()=>{
    const p=probe,before=p.n(),codes=[];
    for (const failure of ['lost','quota']) {
      p.plan=[failure];
      const d=YWSTT.dictate();
      await p.segment();
      try { await d.stop(); } catch (e) { codes.push(e.code); }
    }
    return [codes,p.n()-before];
  });
  assert.deepEqual(ambiguous,[['network','cloud-quota'],2]);
  await clear();
  ok('不確定是否已送達或額度不足時，不重傳整段錄音');

  for (const mode of ['cancel','timeout','account','segment']) {
    const outcome=await page.evaluate(async mode=>{
      const p=probe,before=p.n();
      p.later=null;p.plan=mode==='segment'?['hold']:['reject','hold'];
      const d=YWSTT.dictate();
      await p.segment();
      const finish=d.stop();
      for(let i=0;i<60 && !p.later;i++)await p.tick();
      if (!p.later)throw Error('no pending transcript');
      if (mode==='account')p.leave();
      else if (mode==='cancel') { d.cancel();d.cancel(); }
      else p.advance(mode==='segment'?12000:20000);
      let code;
      try { code=(await finish).cancelled?'cancel':'wrong result'; }catch(e) { code=e.code; }
      p.later();await p.tick();
      return [code,p.n()-before,p.posts.at(-1).signal.aborted,d.parts];
    },mode);
    assert.deepEqual(outcome,[mode==='timeout'?'cloud-fail':mode==='segment'?'network':'cancel',mode==='segment'?1:2,true,[]],mode);
    await clear();
  }
  ok('分段逾時、整段逾時、重試中取消及帳號交接都會停止傳輸並放棄晚到結果');

  const partial=await step(async()=>{
    const p=probe;
    p.plan=['ok','lost'];
    const d=YWSTT.dictate();
    await p.segment();p.feed(new Float32Array(18000));
    await p.segment();
    try { await d.stop(); }catch (e) { return [e.code,e.parts,d.audio()?.size>0]; }
  });
  assert.deepEqual(partial,['network',['明天去圖書館'],true]);
  await clear();
  ok('下一段斷線時前面的文字與錄音仍可用，不重複送出');

  const mixed=await step(async()=>{
    const p=probe, results=[];
    for(const plan of [['ok','reject'],['reject','ok'],['silent','reject'],['reject','reject']]) {
      p.plan=plan;
      const start=p.n(),d=YWSTT.dictate();
      await p.segment();p.feed(new Float32Array(18000));
      await p.segment();
      const a=d.stop(),b=d.stop();
      try {
        const value=await a;
        results.push([a===b,value.redo,value.parts,p.n()-start]);
      } catch (err) {
        results.push([a===b,err.code,err.parts,p.n()-start,d.audio()?.size>0]);
      }
    }
    return results;
  });
  const kept=[true,'partial',['明天去圖書館'],2,true];
  assert.deepEqual(mixed,[kept,kept,[true,'partial',[],2,true],[true,true,['明天去圖書館'],3]]);
  await clear();
  ok('前段或後段已受理就不再上傳整份原音，已辨識的字交給草稿，全部明確拒絕才整段重試');

  const truncated=await step(async()=>{
    const p=probe,before=p.n();
    p.plan=['reject'];
    const d=YWSTT.dictate();
    await p.tick();
    // Fill the 90 s backup before the only utterance. A partial copy must
    // never be uploaded or accepted as the complete original recording.
    for(let i=0;i<91;i++)p.feed(new Float32Array(16000));
    await p.segment();
    try { await d.stop(); } catch(e) { return [e.code,e.parts,p.n()-before]; }
  });
  assert.deepEqual(truncated,['partial',[],1]);
  await clear();
  ok('原音備份不足以覆蓋整段時，不重傳截斷的錄音');

  const gaps=await step(async()=>{
    const p=probe,s=YWSTT,original=window.fetch;
    const tasks=[],observed={};
    // Deliver only the headers. A stalled local adapter need not honor abort.
    window.fetch=async(url,init)=>{
      const method=init.method||'GET';
      const task={signal:init.signal,method};
      tasks.push(task);
      return {ok:true,status:200,json:()=>new Promise(resolve=>{task.send=resolve;}),
        text:()=>new Promise(resolve=>{task.send=data=>resolve(JSON.stringify(data));})};
    };
    const fired=async ms=>{
      await p.tick();
      if([...p.waiting.values()].some(t=>t.ms===ms))p.advance(ms);
      await p.tick();
    };
    const status=async reason=>{
      p.leave();
      let settled=false;
      const before=s.check(true);
      const duplicate=s.check();
      before.then(()=>{settled=true;});
      await p.tick();
      const task=tasks.at(-1);
      if(reason==='leave') { p.leave();await p.tick(); }
      else await fired(8000);
      observed[reason]=[before===duplicate,!!task.send,settled,task.signal.aborted,s.configured];
      task.send({elevenlabs:true});
      await before;
      observed[reason].push(s.configured);
    };
    await status('timeout');
    await status('leave');
    const realNow=Date.now,begin=realNow();
    try {
      window.YWVecMemApp={db:{raw:{listRevision:1,asrRevision:1}}};
      const start=tasks.length,read=s.hints('role',null,'channel');
      read();
      await fired(4000);
      const stale=tasks.at(-1);
      observed.hints=[tasks.length-start,stale.signal.aborted,read()];
      Date.now=()=>begin+8000;
      read();read();
      await p.tick();
      observed.hints.push(tasks.length-start);
      if(stale!==tasks.at(-1))tasks.at(-1).send({hints:['新提示']});
      stale.send({hints:['過期提示']});
      await p.tick();
      observed.hints.push(read());
    } finally { Date.now=realNow; p.leave(); delete window.YWVecMemApp; }
    const clip=new Blob([new Uint8Array(32200)],{type:'audio/wav'});
    const start=tasks.length;
    let state='waiting';
    const tx=s.transcribe(clip).then(()=>{state='ok';},e=>{state=e.name;});
    await fired(30000);
    const post=tasks.at(-1);
    observed.upload=[post.method,!!post.send,state,post.signal.aborted,tasks.length-start];
    post.send({text:'過期的文字'});
    await tx;
    observed.upload.push(state);
    window.fetch=original;
    observed.healthy=(await s.check()).elevenlabs;
    return observed;
  });
  assert.deepEqual(gaps,{
    timeout:[true,true,true,true,false,false],leave:[true,true,true,true,false,false],
    hints:[1,true,[],2,['新提示']],upload:['POST',true,'TimeoutError',true,1,'TimeoutError'],healthy:true
  });
  await clear();
  ok('收到標頭後斷線仍會解除等待，聲音服務與提示能再次查詢，錄音不重送');

  const continuous=await step(async()=>{
    const p=probe, before=p.n(), result=[], failures=[];
    p.later=null;
    p.plan=['hold','ok'];
    const listen=YWSTT.listen(text=>result.push(text),null,true,{status:(s,err)=>{
      if(s==='error')failures.push(err);
    }});
    await p.segment();
    p.feed(new Float32Array(18000));
    await p.segment();
    p.feed(new Float32Array(18000));
    await p.tick();
    const started=p.n()-before;
    p.advance(30000);
    await p.tick();
    listen();
    await listen.idle();
    p.later();await p.tick();
    return [started,p.n()-before,p.posts[before].signal.aborted,failures,result];
  });
  assert.deepEqual(continuous,[1,2,true,['network'],['明天去圖書館']]);
  await clear();
  ok('通話第一句逾時不會卡住第二句，晚到內容不會插回或重送');

  const large=await step(async()=>{
    const p=probe,before=p.n();
    p.later=null;p.plan=['hold'];
    const clip=new Blob([new Uint8Array(32000*60+44)],{type:'audio/wav'});
    const value=YWSTT.transcribe(clip).catch(e=>e.name);
    await p.tick();
    const waits=[...p.waiting.values()].map(t=>t.ms);
    p.advance(120000);
    const error=await value;
    p.later();await p.tick();
    return [waits,error,p.n()-before,p.posts.at(-1).signal.aborted];
  });
  assert.deepEqual(large,[[120000],'TimeoutError',1,true]);
  await clear();
  ok('較長的原音保留上傳時間，超過上限仍能停止');

  const mics=await step(async()=>{
    const p=probe,s=YWSTT;
    p.holdMic=true;
    const old=s.record();
    const prior=p.mics.at(-1).track;
    p.leave();p.holdMic=false;
    const next=s.capture({quiet:true});
    await next.ready;
    const current=p.mics.at(-1).track;
    p.releaseMic();await old.stop();await p.tick();
    const live=[prior.stops,current.stops,s.stream?.active];
    const clip=await next.stop();
    return [live,!!clip?.blob,current.stops];
  });
  assert.deepEqual(mics,[[1,0,true],true,1]);
  await clear();
  ok('帳號切換時才取得舊麥克風授權，舊音軌會停止，新音軌不受影響');

  assert.deepEqual(await step(async()=>{
    const p=probe,s=YWSTT,results=[],before=p.recognizers.length;
    s.setMode('browser');
    const off=s.auto(t=>results.push(t),null,true);
    const first=p.recognizers.at(-1);
    const deliver=first.onresult, ended=first.onend;
    off();off.abort();
    deliver({resultIndex:0,results:[{isFinal:true,0:{transcript:'忽略'}}]});
    ended();
    const b=s.auto(t=>results.push(t),null,true);
    const second=p.recognizers.at(-1);
    const other=second.onresult;
    p.leave();
    other({resultIndex:0,results:[{isFinal:true,0:{transcript:'忽略'}}]});
    b.abort();
    const c=s.auto(t=>results.push(t),null,false);
    const last=p.recognizers.at(-1);
    c();
    last.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:'正常結束聽寫'}}]});
    last.onend();
    return [first.aborted,second.aborted,results,p.recognizers.length-before];
  }),[true,true,['正常結束聽寫'],3]);
  await clear();
  ok('瀏覽器辨識可正常收尾，取消和切換帳號後不接受舊事件');

  assert.deepEqual(await step(async()=>{
    const p=probe;
    p.missingEnd=true;
    const one=YWSTT.capture();
    await one.ready;
    const x=one.stop(),y=one.stop();
    await p.tick();p.advance(2500);
    return [x===y,await x,p.mics.at(-1).track.stops];
  }),[true,null,1]);
  await clear();
  const fallback=await step(async()=>{
    const p=probe;
    const old=YWSTT.record();
    await old.ready;
    const stop=old.stop();
    await p.tick();
    p.advance(2500);
    try { await stop; }catch(e) { return [e.message,p.mics.at(-1).track.stops]; }
  });
  assert.deepEqual(fallback,['裝置無法完成錄音',1]);
  await clear();
  assert.deepEqual(errors,[]);
  ok('裝置沒有傳回錄音結束時，能釋放音軌和計時器');
} finally {
  await context.close();await browser.close();srv.close();
}
