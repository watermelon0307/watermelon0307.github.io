// Exercise the local voice routes, with the paid transports replaced before
// the shell loads. No device microphone, external provider or real account.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,context,page,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(26000);
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
    const real=window.fetch;
    const p=window.asrProbe={steps:[],calls:[]};
    window.fetch=async(url,init)=>{
      const path=String(url);
      const request=path==='https://api.elevenlabs.io/v1/speech-to-text'?'elevenlabs':
        path==='https://api.openai.com/v1/audio/transcriptions'?'openai':null;
      if(!request)return real(url,init);
      const expected=p.steps.shift();
      p.calls.push(request);
      p.meta=Object.fromEntries(['language','language_code','prompt','tag_audio_events'].map(k=>[k,init.body.get(k)]));
      if(!expected)throw Error('unexpected second upload');
      if(expected.off)throw new TypeError('OpenAI 400 private phrase');
      if(expected.late)await new Promise(resolve=>{p.release=resolve;});
      return new Response(expected.raw??JSON.stringify(expected.body),{status:expected.status||200});
    };
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWSTT?.transcribe);
  const keys=await page.evaluate(async()=>{
    const save=async(path,method,body)=>{
      const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!r.ok)throw Error(path+' '+r.status);
    };
    await save('settings/voice','PUT',{elevenlabsKey:'test-voice-only'});
    await save('providers','POST',{kind:'openai',baseUrl:'https://api.openai.com/v1',apiKey:'test-asr-only',name:'測試語音',model:'local'});
    const p=asrProbe;
    p.run=async(provider,steps,signal)=>{
      p.steps=steps;p.calls=[];p.release=null;
      const data=new FormData();
      data.append('provider',provider);
      data.append('file',new File([new Uint8Array(4000)],'sample.wav',{type:'audio/wav'}));
      const response=await fetch('/api/stt',{method:'POST',body:data,signal});
      const value=await response.json().catch(()=>null);
      return {status:response.status,calls:p.calls.slice(),value};
    };
    return (await fetch('/api/stt')).json();
  });
  assert.deepEqual(keys,{elevenlabs:true,openai:true});
  const call=(provider,...steps)=>page.evaluate(([provider,steps])=>asrProbe.run(provider,steps),[provider,steps]);
  const ok={body:{text:'  看見了橘色的貓  '}},silence={body:{text:''}};
  for (const provider of ['elevenlabs','openai']) {
    const fallback=provider==='elevenlabs'?'openai':'elevenlabs';
    assert.deepEqual(await call(provider,ok),{status:200,calls:[provider],value:{text:'看見了橘色的貓'}});
    assert.deepEqual(await call(provider,silence),{status:200,calls:[provider],value:{text:''}});
    for(const step of [{raw:'{"text":"private phrase'},{body:{}},{body:{text:42}},{body:{text:null}},{body:{text:['error']}},
                       {body:{error:'private phrase'}},{body:null},{off:true},{status:503,body:{error:'private phrase'}}]){
      const result=await call(provider,step,ok);
      assert.equal(result.status,502);
      assert.deepEqual(result.calls,[provider]);
      assert.equal(typeof result.value?.error,'string');
      assert(!result.value.error.includes('private phrase'));
    }
    assert.deepEqual(await call(provider,{status:403,body:{}},ok),{status:200,calls:[provider,fallback],value:{text:'看見了橘色的貓'}});
    const stopped=await page.evaluate(async provider=>{
      const controller=new AbortController(),p=asrProbe;
      const value=p.run(provider,[{status:400,late:true,body:{error:'model missing'}}],controller.signal)
        .then(r=>r.status,e=>e.name);
      for(let i=0;i<300 && !p.release;i++)await new Promise(resolve=>setTimeout(resolve,5));
      controller.abort();if(p.release)p.release();
      return [await value,p.calls];
    },provider);
    assert([499,'AbortError'].includes(stopped[0]));
    assert.deepEqual(stopped[1],[provider]);
    console.log('✓',provider,'有效空白與缺損回應分開，模糊結果不重送，撤銷後不再換模型');
  }
  await page.addScriptTag({url:base+'/os/call-language.js'});
  const sessions=await page.evaluate(async()=>{
    const p=asrProbe;
    const send=async(lang,respond,error=false)=>{
      p.calls=[];p.steps=[error?{status:403,body:{}}:{body:{text:' 今晚 meeting の後に行く？ ',language_code:'jpn',language_probability:.96}}];
      const fd=new FormData();
      fd.set('provider',respond);fd.set('lang',lang);fd.set('callLanguage','1');fd.set('soundEvents','1');
      fd.set('file',new File([new Uint8Array(4096)],'clip.wav',{type:'audio/wav'}));
      const res=await fetch('/api/stt',{method:'POST',body:fd});
      return {status:res.status,fields:p.meta,calls:p.calls,value:await res.json()};
    };
    return [await send('auto','openai'),await send('auto','elevenlabs'),await send('ja-JP','openai'),
      await send('yue-HK','elevenlabs'),await send('fr-FR','openai'),await send('auto','elevenlabs',true),
      await send('auto','openai',true)];
  });
  for (const {fields,value,status} of sessions.slice(0,2)) {
    assert.equal(status,200);
    assert.equal(fields.language,null);
    assert.equal(fields.language_code,null);
    assert.equal(fields.prompt,null);
    assert.deepEqual(value,{text:'今晚 meeting の後に行く？',language:'jpn',languageConfidence:.96});
  }
  assert.equal(sessions[1].fields.tag_audio_events,'true');
  assert.equal(sessions[2].fields.language,'ja');
  assert.equal(sessions[3].fields.language_code,'yue');
  assert.equal(sessions[4].fields.language,'fr');
  assert.deepEqual(sessions.slice(-2).map(s=>[s.status,s.calls]),[[502,['elevenlabs']],[502,['openai']]]);
  console.log('✓ Multilingual original, no forced language or second upload, language posterior distinct from word confidence');
  assert.deepEqual(errors,[]);
} finally {
  await context.close();
  await browser.close();
  srv.close();
}
