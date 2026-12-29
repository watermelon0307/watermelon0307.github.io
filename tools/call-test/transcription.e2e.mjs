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
  assert.deepEqual(errors,[]);
} finally {
  await context.close();
  await browser.close();
  srv.close();
}
