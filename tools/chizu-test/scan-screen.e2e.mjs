import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

// 僅回傳測試頁產生的單色串流。延遲的授權結果即使已離開畫面也要停掉每個軌道。
await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/#/scan',reduced:true,init:()=>{
    const state=window.captureCheck={log:[],stopped:0,pending:null,mode:'late',real:0};
    const capture=state.handler=async o=>{
      state.log.push(o);
      if(state.mode==='reject')throw new DOMException('cancel','NotAllowedError');
      if(state.mode==='late')return new Promise(resolve=>{state.pending=()=>resolve({
        getTracks:()=>[{stop(){state.stopped++;}},{stop(){state.stopped++;}}]
      });});
      const c=document.createElement('canvas');c.width=640;c.height=320;
      const g=c.getContext('2d');
      const paint=()=>{g.fillStyle='#d8efd2';g.fillRect(0,0,c.width,c.height);};
      paint();
      const stream=c.captureStream(10);
      const timer=setInterval(paint,100);
      state.track=stream.getVideoTracks()[0];
      const stop=state.track.stop.bind(state.track);
      state.track.stop=()=>{state.real++;clearInterval(timer);stop();};
      return stream;
    };
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getDisplayMedia:capture}});
  }});
  p.setDefaultTimeout(35000);
  const screen=p.locator('.im-choices button').filter({hasText:'螢幕'});
  await screen.waitFor();
  assert.equal(await p.evaluate(()=>navigator.mediaDevices.getDisplayMedia===captureCheck.handler),true);
  assert.deepEqual(await p.evaluate(()=>captureCheck.log),[]);
  await screen.click();
  await p.waitForFunction(()=>!!captureCheck.pending);
  assert.deepEqual(await p.evaluate(()=>captureCheck.log),[{video:true,audio:false}]);
  await p.locator('.im-notice').getByRole('button',{name:'停止',exact:true}).click();
  await p.evaluate(()=>{captureCheck.pending();captureCheck.pending=null;});
  await p.waitForFunction(()=>captureCheck.stopped===2);
  assert.equal(await p.locator('.im-thumb').count(),0);
  await p.evaluate(()=>{captureCheck.mode='reject';});
  await screen.click();
  await p.waitForFunction(()=>captureCheck.log.length===2);
  await p.locator('.im-notice button').waitFor({state:'hidden'});
  assert.equal(await p.locator('.im-thumb').count(),0);
  const synthetic=await p.evaluate(()=>!!document.createElement('canvas').captureStream&&!!window.MediaStream);
  if(synthetic){
    await p.evaluate(()=>{captureCheck.mode='sample';});
    await screen.click();
    await p.locator('.im-view img').waitFor();
    assert.deepEqual(await p.evaluate(()=>[captureCheck.real,captureCheck.track.readyState]),[1,'ended']);
    assert.equal(await p.locator('.im-thumb').count(),1);
    assert.equal(await p.locator('body>video').count(),0);
  }
  await p.evaluate(()=>{captureCheck.mode='late';});
  await screen.click();
  await p.waitForFunction(()=>!!captureCheck.pending);
  await p.evaluate(()=>{location.hash='#/media';});
  await p.locator('.studio-page').waitFor();
  await p.evaluate(()=>{captureCheck.pending();});
  await p.waitForFunction(()=>captureCheck.stopped===4);
  assert.ok(await p.evaluate(()=>captureCheck.log.every(o=>o.audio===false&&o.video===true)));
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  await p.context().close();
  console.log('✓ 螢幕擷取不要求音訊，拒絕、停止、離開後的授權均無殘留。模擬畫面串流',synthetic);
});
