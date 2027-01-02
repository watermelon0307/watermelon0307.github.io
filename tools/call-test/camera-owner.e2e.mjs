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
      if(m[1]==='qa-first'&&q.waitRoute)await q.waitRoute;
      return Response.json(call);
    };
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      async getUserMedia(constraints){
        if(constraints.audio || !constraints.video)throw Error('Unexpected permissions');
        q.requests++;
        const key=q.stops.length;
        q.stops.push(0);
        const track={
          enabled:true,
          getConstraints:()=>({facingMode:'user'}),
          applyConstraints:async options=>{
            if(options.facingMode!=='user')throw Error('Lost camera facing');
            (q.rates||=[]).push(options.frameRate.ideal);
            if(q.hold)await new Promise(done=>{q.doneRate=done;});
            if(q.refuse)throw Error('Unsupported frame rate');
          },
          stop(){q.stops[key]++;}
        };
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
  if (baseline) await dial('qa-first');
  else {
    await page.evaluate(()=>{WarmthOS.openApp('#/call/qa-outgoing');});
    await page.waitForFunction(()=>!!cameraQA.button('鏡頭'));
    // The desktop hash changes before React commits. Even while the
    // old control is still connected, it cannot start a camera request.
    const attempts=await page.evaluate(()=>{
      const q=cameraQA, old=q.button('鏡頭');
      q.waitRoute=new Promise(done=>{q.releaseRoute=done;});
      WarmthOS.openApp('#/call/qa-first');
      old.click();
      return q.requests;
    });
    assert.equal(attempts,0,'Do not request the camera from a replaced call');
    await page.waitForFunction(()=>!cameraQA.button('鏡頭'));
    await page.evaluate(()=>{cameraQA.releaseRoute();cameraQA.waitRoute=null;});
    await page.waitForFunction(()=>!!cameraQA.button('鏡頭'));
    await page.evaluate(()=>cameraQA.button('鏡頭').click());
  }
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
  if(!baseline){
    await page.waitForFunction(()=>!YWCall.viewHidden && !ywCam.suspended);
    const quality=await page.evaluate(async()=>{
      const q=cameraQA;
      const configure=saveData=>WarmthFluid.save({...WarmthFluid.config,mode:'fast',lowMemory:false,saveData});
      const wait=()=>new Promise(resolve=>setTimeout(resolve,0));
      // Settle the initially requested profile before testing in-flight
      // changes. The device may have opted in to adaptive mode.
      configure(false);
      await wait();
      q.rates=[];
      q.hold=true;
      configure(true);
      const small=YWCallExtra.cameraProfile();
      configure(false);
      const regular=YWCallExtra.cameraProfile();
      configure(false);
      const during=q.rates.slice();
      q.hold=false;
      q.doneRate();
      await wait();
      q.refuse=true;
      configure(true);
      await wait();
      configure(true);
      return {small,regular,during,all:q.rates,requests:q.requests};
    });
    assert.equal(quality.small.edge,320);
    assert.ok(quality.regular.edge>quality.small.edge);
    assert.ok(quality.small.quality<quality.regular.quality);
    assert.deepEqual(quality.during,[15]);
    assert.deepEqual(quality.all,[15,quality.regular.fps,15]);
    assert.equal(quality.requests,2);
    console.log('Camera changes',quality);
    const before=await page.evaluate(()=>{
      const revision=ywCam.revision;
      document.querySelector('.call').style.setProperty('display','none','important');
      return revision;
    });
    await page.waitForFunction(()=>YWCall.viewHidden && ywCam.suspended && !ywCam.track.enabled &&
      document.querySelector('video.self-view')?.hasAttribute('data-paused'));
    await page.evaluate(()=>document.querySelector('.call').style.removeProperty('display'));
    await page.waitForFunction(()=>!YWCall.viewHidden && !ywCam.suspended && ywCam.track.enabled &&
      !document.querySelector('video.self-view')?.hasAttribute('data-paused'));
    assert.deepEqual(await page.evaluate(()=>[ywCam.revision,cameraQA.requests]),[before+2,2]);
  }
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
