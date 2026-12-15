// Exercise the actual React call route using local delayed completions.
// The browser never asks for media permission or contacts a model.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
const baseline=process.env.CALL_CAMERA_BASELINE==='1';
try {
  page.setDefaultTimeout(16000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.intro.settings':JSON.stringify({v:3,theme:'gothic'}),
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  const boot=async()=>{
    await page.goto(base+'/index.html?from=intro');
    await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  };
  await boot();
  await page.evaluate(async()=>{
    const put=(url,body,method='POST')=>fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    await put('/api/user',{onboarded:true},'PUT');
    const {character}=await (await put('/api/characters',{name:'鏡頭測試',data:{opening:'你好。'}})).json();
    sessionStorage.setItem('camera.qa.role',character.id);
  });
  await boot();
  await page.evaluate(()=>{
    const q=window.cameraQA={requests:0,stops:[],endCount:0,blocked:true};
    const id=sessionStorage.getItem('camera.qa.role');
    const original=window.fetch;
    window.fetch=async(path,options={})=>{
      const m=String(path).match(/^\/api\/calls\/(qa-[\w-]+)(?:\/(.*))?$/);
      if (!m) return original(path,options);
      const call={id:m[1],status:'active',startedAt:Date.now(),characterId:id};
      if (m[2]==='end') {
        q.endCount++;
        if(q.blocked)await new Promise(resolve=>{q.done=resolve;});
        return Response.json({...call,status:'ended'});
      }
      return Response.json(call);
    };
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      async getUserMedia(constraints){
        if(constraints.audio || !constraints.video)throw Error('Unexpected permissions');
        q.requests++;
        const key=q.stops.length;
        q.stops.push(0);
        const track={stop(){q.stops[key]++;}};
        const stream=new MediaStream();
        stream.getTracks=stream.getVideoTracks=()=>[track];
        if(q.blocked)await new Promise(resolve=>{q.grant=resolve;});
        return stream;
      }
    }});
    q.button=label=>[...document.querySelectorAll('.call button')].find(b=>b.textContent.includes(label));
  });
  const dial=async id=>{
    await page.evaluate(id=>{WarmthOS.openApp('#/call/'+id);},id);
    await page.waitForFunction(()=>!!cameraQA.button('鏡頭'));
    await page.evaluate(()=>cameraQA.button('鏡頭').click());
  };
  const snapshot=()=>page.evaluate(()=>({
    stops:cameraQA.stops.slice(),active:!!window.ywCam?.on,
    preview:!!document.querySelector('.call video')?.srcObject
  }));
  await dial('qa-first');
  await page.waitForFunction(()=>!!cameraQA.grant);
  await page.evaluate(()=>{
    const end=cameraQA.button('掛斷');
    end.click();end.click();
  });
  await page.waitForFunction(()=>!!cameraQA.done);
  await page.evaluate(()=>cameraQA.grant());
  await page.waitForFunction(()=>cameraQA.stops[0]>0 || !!window.ywCam);
  const pending=await snapshot();
  const requests=await page.evaluate(()=>cameraQA.endCount);
  await page.evaluate(()=>{cameraQA.blocked=false;cameraQA.done();});
  await page.waitForFunction(()=>!document.querySelector('.call'));
  await dial('qa-next');
  await page.waitForFunction(()=>!!document.querySelector('.call video')?.srcObject);
  const ready=await snapshot();
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  const hidden=await snapshot();
  // The app can reload after a persisted pageshow. Read the immediate
  // restoration state before that navigation discards the test window.
  const restored=await page.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    return {stops:cameraQA.stops.slice(),active:!!window.ywCam?.on,
      preview:!!document.querySelector('.call video')?.srcObject};
  });
  const report={pending,requests,ready,hidden,restored};
  console.log(JSON.stringify(report));
  if(process.env.CALL_CAMERA_OUT)writeFileSync(process.env.CALL_CAMERA_OUT,JSON.stringify(report,null,2)+'\n');
  assert.deepEqual(errors,[]);
  if(!baseline){
    assert.deepEqual(pending,{stops:[1],active:false,preview:false});
    assert.equal(requests,1);
    assert.deepEqual(ready,{stops:[1,0],active:true,preview:true});
    assert.deepEqual(hidden,{stops:[1,1],active:false,preview:false});
    assert.deepEqual(restored,hidden);
  }
}finally{await context.close();await browser.close();srv.close();}
