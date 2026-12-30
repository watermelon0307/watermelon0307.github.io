// Feed a silent Web Audio graph through a real browser MediaStream and
// AudioWorklet. Never open hardware, start speech or upload audio.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,page,srv}=await localBrowser(undefined,['--autoplay-policy=no-user-gesture-required']);
const errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/probe',r=>r.fulfill({contentType:'text/html',
    body:'<!doctype html><meta charset="utf-8"><button>Start</button>'}));
  await page.goto(base+'/probe');
  await page.evaluate(()=>{
    const p=window.test={frames:[],requests:0,nodes:0,contexts:[],posts:0};
    window.fetch=async (_,opts={})=>{
      if(opts.method==='POST')p.posts++;
      return Response.json({});
    };
    const Audio=window.AudioContext;
    window.AudioContext=class extends Audio {
      constructor(...args){super(...args);p.contexts.push(this);}
    };
    const Node=window.AudioWorkletNode;
    window.AudioWorkletNode=class extends Node {
      constructor(...args){super(...args);p.nodes++;}
    };
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      async getUserMedia(){
        p.requests++;
        return p.out.stream;
      }
    }});
    document.querySelector('button').onclick=()=>{
      const c=p.c=new Audio();
      p.out=c.createMediaStreamDestination();
      const mute=c.createConstantSource();
      mute.offset.value=0;
      mute.connect(p.out);
      mute.start();
      c.resume();
      p.job=YWSTT.listen(()=>{},null,true,{keep:p.frames,status:s=>{p.status=s;}});
    };
  });
  await page.addScriptTag({url:base+'/yw-stt.js'});
  await page.locator('button').click();
  try {
    await page.waitForFunction(()=>test.frames.length>=12,null,{timeout:13000});
  } catch(e) {
    console.log(await page.evaluate(()=>({
      nodes:test.nodes,states:test.contexts.map(c=>c.state),source:test.c.state,
      frames:test.frames.length,asks:test.requests,status:test.status
    })));
    throw e;
  }
  const state=await page.evaluate(async()=>{
    const p=test,n=p.frames.length;
    p.job.abort();
    await p.job.idle();
    await p.c.close();
    await new Promise(resolve=>setTimeout(resolve,100));
    return {steady:p.frames.length===n,all:p.frames.every(fr=>fr.length===320&&fr.every(x=>x===0)),
      nodes:p.nodes,ended:p.out.stream.getAudioTracks().every(t=>t.readyState==='ended'),
      closed:p.contexts.every(c=>c.state==='closed'),requests:p.requests,posts:p.posts};
  });
  console.log('Browser worklet',state);
  assert.deepEqual(state,{steady:true,all:true,nodes:1,ended:true,closed:true,requests:1,posts:0});
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
