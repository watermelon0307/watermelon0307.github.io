// Controlled Web Audio input and local promises. Verify real YWSTT.listen
// scheduling without using hardware, a model, network credentials or quota.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,page,srv}=await localBrowser(undefined,['--autoplay-policy=no-user-gesture-required']);
const errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/probe',r=>r.fulfill({contentType:'text/html',
    body:'<!doctype html><meta charset="utf-8"><button>Start</button>'}));
  await page.goto(base+'/probe');
  await page.addScriptTag({url:base+'/yw-stt.js'});
  await page.evaluate(()=>{
    const p=window.test={calls:0,frames:[],pending:[],posts:[],results:[],events:[]};
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      async getUserMedia(){p.calls++;return p.out.stream;}
    }});
    window.fetch=async (path,options)=>{
      if(path!=='/api/stt')throw Error('unexpected request');
      const data=options.body;
      p.posts.push([options.method,data.get('lang'),data.get('callLanguage'),data.get('file')?.type]);
      return new Promise(resolve=>p.pending.push({
        signal:options.signal,finish:(text,status=200)=>resolve(Response.json(
          status===200?{text,language:'zh'}:{error:'限流'},{status}))
      }));
    };
    document.querySelector('button').onclick=()=>{
      const ac=p.ac=new AudioContext({sampleRate:48000});
      p.out=ac.createMediaStreamDestination();
      const mute=ac.createConstantSource();
      mute.offset.value=0;
      mute.connect(p.out);mute.start();ac.resume();
      p.job=YWSTT.listen((text,meta)=>{
        p.results.push([text,meta.pendingChunks,meta.language]);
        if(p.boundaries)p.boundaries.push(meta.continues);
      },null,true,{
        keep:p.frames,callEnd:()=>p.boundaries?340:210,sense:{prefs:{nonverbal:false},listening:()=>'auto'},
        status:(s,c)=>{if(s==='error')p.events.push(c);}
      });
      p.play=()=>{
        for(const delay of [0.03,1.10]){
          // Single-frequency test signal, not speech. The optional acoustic
          // model is off here to test only boundaries and queue ordering.
          const node=ac.createOscillator();
          node.frequency.value=174;
          node.connect(p.out);
          node.start(ac.currentTime+delay);node.stop(ac.currentTime+delay+.48);
        }
      };
    };
  });
  await page.locator('button').click();
  await page.waitForFunction(()=>test.frames.length>20,null,{timeout:13000});
  await page.evaluate(()=>test.play());
  await page.waitForFunction(()=>test.posts.length===2,null,{timeout:9000});
  const state=await page.evaluate(async()=>{
    const p=test;
    p.pending[1].finish('不對，是星期五');
    await new Promise(r=>setTimeout(r,80));
    const held=p.results.length;
    p.pending[0].finish('星期三見');
    await new Promise(r=>setTimeout(r,100));
    return {held,results:p.results,posts:p.posts,pending:YWSTT.voice?.pending};
  });
  assert.equal(state.held,0);
  assert.deepEqual(state.results,[['星期三見',1,'zh'],['不對，是星期五',0,'zh']]);
  assert.deepEqual(state.posts,Array(2).fill(['POST','auto','1','audio/wav']));
  assert.equal(state.pending,0);
  // Exercise the actual 12s split, then speak continuously through
  // the 20s cap. Both transcriptions finish before the quiet window.
  await page.evaluate(()=>{
    const p=test;
    p.boundaries=[];
    p.long=seconds=>{
      const node=p.ac.createOscillator();
      node.frequency.value=174;
      node.connect(p.out);
      node.start(p.ac.currentTime+.03);node.stop(p.ac.currentTime+.03+seconds);
    };
    p.long(12.3);
  });
  const finish=async n=>{
    await page.waitForFunction(n=>test.pending.length===n,n,{timeout:28000});
    await page.evaluate(n=>test.pending[n-1].finish('今天要去哪裡？'),n);
  };
  await finish(3);
  await page.waitForFunction(()=>test.boundaries.length===1);
  await page.evaluate(()=>test.long(21.4));
  await finish(4);await finish(5);
  await page.waitForFunction(()=>test.boundaries.length===3);
  assert.deepEqual(await page.evaluate(()=>test.boundaries),[false,true,false]);
  await page.evaluate(()=>{
    test.boundaries=null;
    test.results.length=test.posts.length=test.pending.length=2;
    test.play();
  });
  await page.waitForFunction(()=>test.posts.length===4,null,{timeout:9000});
  const failed=await page.evaluate(async()=>{
    const p=test;
    p.pending[3].finish('',429);
    await p.job.idle();
    p.pending[2].finish('不能補發');
    await new Promise(r=>setTimeout(r,100));
    await p.ac.close();
    return {calls:p.calls,posts:p.posts.length,late:p.results.length,events:p.events,
      aborted:p.pending[2].signal.aborted,closed:p.out.stream.getAudioTracks().every(t=>t.readyState==='ended')};
  });
  assert.deepEqual(failed,{calls:1,posts:4,late:2,events:['cloud-quota'],aborted:true,closed:true});
  assert.deepEqual(errors,[]);
  console.log('PASS call recordings overlap, corrections stay ordered and a late quota error releases the microphone.');
} finally {await browser.close();srv.close();}
