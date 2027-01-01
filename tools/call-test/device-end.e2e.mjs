// The PCM and turn code is shipped; the controlled local decoder returns
// its job number. An abandoned tentative result must never become a turn.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,page,srv}=await localBrowser(undefined,['--autoplay-policy=no-user-gesture-required']);
const errors=[];
try{
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(base+'/probe',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>Local timing</title>'}));
  await page.route(base+'/os/call-pack.mjs',r=>r.fulfill({contentType:'text/javascript',body:`
    export const language=()=>0;
    export async function open(signal){
      const p=window.fixture;
      let busy=0;
      return {
        slow:p.slow,
        get busy(){return busy>0;},
        close(){p.closed=true;},
        async decode(pcm,lang){
          if(signal.aborted||lang!=="auto"&&!(lang==="zh"&&p.testHandoff))throw Error("stale decode");
          const n=p.work.push(pcm.length/16);
          busy++;
          await new Promise(r=>setTimeout(r,p.cost));
          busy--;
          if(p.testHandoff){
            if(lang==="zh"&&p.testHandoff==="failure")throw Error("unavailable");
            return {text:lang==="auto"?"现在话你说了。":"現在換你說了。",localModel:true,language:"zh",languageConfidence:.98};
          }
          return {text:"片段"+n,language:"zh",languageConfidence:.98};
        }
      };
    }
  `}));
  await page.goto(base+'/probe');
  await page.addScriptTag({url:base+'/yw-stt.js'});
  if(errors.length)throw Error(errors.join(" "));
  await page.evaluate(()=>{
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{
      async getUserMedia(){fixture.calls++;return fixture.output.stream;}
    }});
    window.fetch=async(path,opts)=>{
      if(path==="/api/stt"&&!opts?.body)return Response.json({});
      throw Error("no requests");
    };
    window.begin=async (slow=false,cost=20)=>{
      const t=window.fixture={calls:0,slow,cost,closed:false,posts:[],work:[],errors:[],final:[],live:false};
      const ac=t.ac=new AudioContext({sampleRate:48000});
      t.output=ac.createMediaStreamDestination();
      const silence=ac.createConstantSource();
      silence.offset.value=0;silence.connect(t.output);silence.start();
      await ac.resume();
      t.sense={prefs:{nonverbal:!!window.missingTest,semantic:true},listening:()=>"auto"};
      t.job=YWSTT.listen((text,info)=>t.final.push([text,!!info.earlyDecode,!!info.continues]),()=>{},true,{
        callEnd:()=>500,sense:t.sense,pack:true,
        status:(state,error)=>{if(error)t.errors.push(error);if(state==="speaking")t.live=true;}
      });
      t.sequence=intervals=>{
        const from=ac.currentTime+.1;
        for(const [delay,duration] of intervals) {
          const node=ac.createOscillator();
          node.frequency.value=174;
          node.connect(t.output);node.start(from+delay);node.stop(from+delay+duration);
        }
      };
    };
    window.closeTest=async()=>{
      const t=fixture;
      t.job.abort();
      await t.job.idle();
      await t.ac.close();
      return {ticks:t.work.length,final:t.final,calls:t.calls,closed:t.closed&&t.output.stream.getAudioTracks().every(s=>s.readyState==="ended"),errors:t.errors};
    };
  });
  const ready=async(slow,cost)=>{
    await page.evaluate(a=>begin(...a),[slow,cost]);
    await page.waitForFunction(()=>fixture.calls>0&&YWSTT.voice?.ready);
    await page.waitForTimeout(360);
  };
  const end=async n=>{
    await page.waitForFunction(n=>fixture.final.length>=n,n,{timeout:13000});
    const r=await page.evaluate(()=>closeTest());
    assert.equal(r.calls,1);assert.equal(r.closed,true);assert.deepEqual(r.errors,[]);
    return r;
  };
  await ready(false,40);
  await page.evaluate(()=>fixture.sequence([[0,.72]]));
  assert.deepEqual((await end(1)).final,[["片段1",true,false]]);
  await ready(false,65);
  await page.evaluate(()=>fixture.sequence([[0,.68],[.955,.63]]));
  // Lull ends before the turn boundary. Never hand over stale 片段1.
  const continued=await end(1);
  assert.equal(continued.ticks,2);
  assert.deepEqual(continued.final,[["片段2",false,false]]);
  await ready(true,60);
  await page.evaluate(()=>fixture.sequence([[0,5.86]]));
  const slow=await end(2);
  assert.deepEqual(slow.final,[["片段1",false,true],["片段2",false,false]]);
  // On an uncalibrated worker the last fraction of a common two-second
  // turn must not queue behind an extra, thrown-away partial decode.
  await ready(false,650);
  await page.evaluate(()=>fixture.sequence([[0,2.06]]));
  const brief=await end(1);
  assert.equal(brief.ticks,1);
  assert.deepEqual(brief.final,[["片段1",true,false]]);
  await ready(false,600);
  await page.evaluate(()=>fixture.sequence([[0,.65]]));
  await page.waitForFunction(()=>fixture.work.length>0);
  await page.evaluate(()=>closeTest());
  await page.waitForTimeout(680);
  assert.deepEqual(await page.evaluate(()=>fixture.final),[]);
  for(const mode of ["paused","listening","failure","disabled","abort"]){
    await ready(false,mode==="abort"?260:15);
    await page.evaluate(mode=>{
      fixture.testHandoff=mode;
      fixture.sense.paused=mode!=="listening";
      fixture.sense.prefs.semantic=mode!=="disabled";
      fixture.sequence([[0,.81]]);
    },mode);
    if(mode==="abort"){
      await page.waitForFunction(()=>fixture.work.length===2);
      await page.evaluate(()=>closeTest());
      await page.waitForTimeout(300);
      assert.deepEqual(await page.evaluate(()=>fixture.final),[]);
      continue;
    }
    const result=await end(1);
    assert.equal(result.ticks,mode==="listening"||mode==="disabled"?1:2,mode);
    assert.equal(result.final.length,1,mode);
    assert.equal(result.final[0][0],mode==="paused"?"現在換你說了。":"现在话你说了。",mode);
  }
  console.log("✓ Independent short recheck is paused-only, local, cancellable and silent on failure");
  // Non-speech can be loud for seconds. A missed detector message in
  // the middle of it is not an onset. A real outage must still recover.
  await page.evaluate(()=>{
    window.missingTest=true;
    window.WarmthVoiceSense={QuietGate:class{
      high=0;
      push(audio,hz,rms){
        if(rms>.15)this.high++;
        // Inspect the real PCM ring one frame before the gate updates it.
        if(this.high===4)fixture.onset=YWSTT.voice?.emerging;
        if(this.high===15)fixture.sustained=YWSTT.voice?.emerging;
        const gap=this.high>=10&&this.high<=13;
        if(gap)fixture.gaps=(fixture.gaps||0)+1;
        this.pending=gap;
        this.score=gap||fixture.offline?null:.02;
        return false;
      }
      close(){}
    }};
  });
  await ready(false,40);
  await page.evaluate(()=>fixture.sequence([[0,.70]]));
  await page.waitForFunction(()=>fixture.gaps>=4);
  await page.waitForTimeout(850);
  assert.equal(await page.evaluate(()=>fixture.live),false);
  assert.deepEqual(await page.evaluate(()=>[fixture.onset,fixture.sustained,YWSTT.voice?.emerging]),[true,false,false]);
  assert.equal(await page.evaluate(()=>fixture.work.length),0);
  await page.evaluate(()=>{fixture.offline=true;fixture.sequence([[0,.72]]);});
  assert.equal((await end(1)).final.length,1);
  assert.deepEqual(errors,[]);
  console.log("PASS tentative endpoint reuse, uninterrupted continuation, slow-device caps and hang-up.");
}finally{await browser.close();srv.close();}
