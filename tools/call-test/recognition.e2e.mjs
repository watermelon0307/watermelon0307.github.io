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
      if (![12000,20000,6500,8000,2500,600000,4500].includes(ms))return tick(fn,ms,...args);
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
    const p=probe,s=YWSTT,results=[];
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
    return [first.aborted,second.aborted,results,p.recognizers.length];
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
