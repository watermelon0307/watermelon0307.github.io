// Exercise the public recorder/recognizer APIs with deterministic tracks.
// No device permission, external service or recorded sample is used.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,page,srv}=await localBrowser();
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/probe',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>PCM</title>'}));
  await page.goto(base+'/probe');
  await page.evaluate(()=>{
    const p=window.test={tracks:[],nodes:[],loads:[],closed:0,posts:0,modern:true};
    window.fetch=async (_,opts={})=>{
      if(opts.method==='POST')p.posts++;
      return Response.json({});
    };
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      getUserMedia:async()=>{
        const track=new EventTarget();
        track.active=true;
        track.stop=()=>{track.active=false;};
        p.tracks.push(track);
        return {get active(){return track.active;},getTracks:()=>[track],getAudioTracks:()=>[track]};
      }
    }});
    class Node {
      connect(){}
      disconnect(other){ if(!other)this.off=true; }
    }
    window.AudioWorkletNode=class extends Node{
      constructor(){
        super();
        p.nodes.push(this);
        this.port={postMessage(){},close(){this.closed=true;}};
      }
    };
    window.AudioContext=class {
      state='running'; sampleRate=48000;
      audioWorklet=p.modern?{addModule:()=>new Promise(done=>p.loads.push(done))}:null;
      createAnalyser(){return new Node();}
      createMediaStreamSource(){return new Node();}
      createGain(){return Object.assign(new Node(),{gain:{value:0}});}
      createScriptProcessor(size){
        const node=new Node();
        node.size=size;p.nodes.push(node);return node;
      }
      close(){this.state='closed';p.closed++;}
    };
    window.MediaRecorder=class{
      state='inactive';
      start(){this.state='recording';}
      stop(){this.state='inactive';this.onstop();}
    };
  });
  await page.addScriptTag({url:base+'/yw-stt.js'});
  const result=await page.evaluate(async()=>{
    const p=window.test, S=YWSTT;
    const tick=()=>new Promise(ok=>setTimeout(ok,0));
    async function until(fn){
      const start=Date.now();
      while(!fn()){
        if(Date.now()-start>5000)throw Error('Media transition '+fn);
        await tick();
      }
    }
    const listen=keep=>S.listen(()=>{},null,true,{keep,status(){}});
    const send=(fn,n=960)=>fn({data:new Float32Array(n)});
    const result={};
    const recording=S.record();
    await recording.ready;
    result.alone=[p.tracks.length,p.loads.length,p.nodes.length];
    const early=listen([]);
    await until(()=>p.loads.length===1);
    early.abort();
    p.loads[0]();
    await tick();
    result.early=[p.nodes.length,p.tracks[0].active];

    const a=[],b=[], first=listen(a),second=listen(b);
    await until(()=>p.nodes.length===1);
    const old=p.nodes[0].port.onmessage;
    send(old);
    first.abort();send(old);
    result.shared=[a.length,b.length,p.nodes[0].off||false,p.tracks.length];
    second.abort();
    result.stopped=[p.nodes[0].off,p.nodes[0].port.closed,p.tracks[0].active,p.closed];
    const c=[],next=listen(c);
    await until(()=>p.nodes.length===2);
    send(old);
    const current=p.nodes[1].port.onmessage;
    send(current,480);
    p.tracks[0].stop();
    p.tracks[0].dispatchEvent(new Event('ended'));
    await until(()=>p.nodes.length===3);
    send(current);
    const resumed=p.nodes[2].port.onmessage;
    send(resumed,510);
    result.old=[c.length,p.tracks.length,p.nodes[1].off];
    send(resumed,451);
    result.after=[c.length,next.audio()?.size];
    recording.cancel();
    await recording.stop();
    result.stillListening=p.tracks[1].active;
    document.dispatchEvent(new Event('yw:owner-leaving'));
    result.left=[next.audio(),p.tracks[1].active,p.nodes[2].off,p.closed];
    p.modern=false;
    const d=[],last=listen(d);
    await until(()=>p.nodes.length===4);
    send(resumed);
    const script=p.nodes[3], fn=script.onaudioprocess;
    const event={inputBuffer:{getChannelData:()=>new Float32Array(1024)}};
    fn(event);
    last.abort();
    fn(event);
    result.compat=[script.size,d.length,script.off,p.tracks[2].active,p.closed,p.posts];
    return result;
  });
  console.log('PCM leases',result);
  assert.deepEqual(result,{
    alone:[1,0,0],early:[0,true],shared:[1,2,false,1],
    stopped:[true,true,true,0],old:[0,2,true],after:[1,684],stillListening:true,
    left:[null,false,true,1],compat:[1024,1,true,false,2,0]
  });
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
