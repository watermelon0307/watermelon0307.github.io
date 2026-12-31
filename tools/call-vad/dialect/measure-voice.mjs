// Optional test for the synthetic dialogue manifest only. Keep text and
// generated audio inside the loopback fixture. No production URLs or keys.
import {spawn} from "node:child_process";
import {randomBytes} from "node:crypto";
import {createInterface} from "node:readline";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";

function local(mode,model) {
  const file=fileURLToPath(new URL("./measure-voice.py",import.meta.url));
  const proc=spawn(process.env.PYTHON||"python3",[file,mode,resolve(model)],{
    stdio:["pipe","pipe","inherit"],
    env:{...process.env,HF_HUB_OFFLINE:"1",OMP_NUM_THREADS:"1",OPENBLAS_NUM_THREADS:"1",MKL_NUM_THREADS:"1"}
  });
  const jobs=new Map();
  const ready=Promise.withResolvers();
  const closed=Promise.withResolvers();
  let id=0,ended=false;
  function failed() {
    ended=true;
    ready.reject(Error("local "+mode+" initialization failed"));
    for(const res of jobs.values())res.destroy();
    jobs.clear();
  }
  proc.once("error",()=>{failed();closed.resolve();});
  proc.once("close",()=>{failed();closed.resolve();});
  proc.stdin.on("error",failed);
  const lines=createInterface({input:proc.stdout});
  lines.on("line",line=>{
    const t=JSON.parse(line);
    if(t.ready){ready.resolve();return;}
    const res=jobs.get(t.id);
    if(!res)return;
    if(t.error) {res.destroy();jobs.delete(t.id);return;}
    if(mode==="talk"&&t.delta)res.write("data: "+JSON.stringify({d:t.delta})+"\n\n");
    if(mode==="speak"&&t.wav)res.write(Buffer.from(t.wav,"base64"));
    if(t.done) {
      if(mode==="talk")res.write('data: {"done":1}\n\n');
      res.end();
      jobs.delete(t.id);
    }
  });
  return {
    ready:ready.promise,
    async close(){
      proc.stdin.end();
      const timer=setTimeout(()=>proc.kill(),5000);
      try{await closed.promise;}finally{clearTimeout(timer);}
    },
    request(res,lang,text) {
      if(ended||jobs.size>=8){res.writeHead(503).end();return;}
      res.writeHead(200,{"content-type":mode==="talk"?"text/event-stream":"audio/wav","cache-control":"no-store"});
      res.flushHeaders();
      jobs.set(++id,res);
      proc.stdin.write(JSON.stringify({lang,text,id})+"\n");
    }
  };
}

export async function startBench(model,page) {
  const key=randomBytes(24).toString("hex");
  const chat=local("talk",model),voice=local("speak",model);
  const close=()=>Promise.all([chat.close(),voice.close()]);
  let timer;
  try {
    const out=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("local init timed out")),120000);});
    await Promise.race([out,Promise.all([chat.ready,voice.ready])]);
    await page.evaluate(key=>{
      const request=window.fetch.bind(window);
      window.benchVoice=(target,lang,text,signal)=>{
        if(target!=="speak"&&target!=="talk")throw Error("route");
        return request("/test/"+target,{
          method:"POST",body:JSON.stringify({lang:lang.split("-")[0],text}),
          headers:{"x-test":key},signal,credentials:"omit"
        });
      };
    },key);
  }catch(e){await close();throw e;}
  finally{clearTimeout(timer);}
  return {close,async serve(req,res,path){
    const task=path==="test/talk"?chat:path==="test/speak"?voice:null;
    if(!task||req.method!=="POST"||req.headers["x-test"]!==key){res.writeHead(403).end();return true;}
    const body=[];
    let n=0;
    for await(const chunk of req) {
      n+=chunk.length;if(n>8192){res.writeHead(413).end();return true;}
      body.push(chunk);
    }
    const {lang,text}=JSON.parse(Buffer.concat(body).toString());
    if(!["zh","ja","en"].includes(lang)||typeof text!=="string"||!text.length||text.length>800){
      res.writeHead(400).end();return true;
    }
    task.request(res,lang,text);return true;
  }};
}

// These helpers run only in the fixture's test page. Intercept the actual
// HTMLAudioElement used in the call, listen for non-silence and apply a
// gain of zero at the speaker. Nothing is mixed back into the input.
export function measurePlayback() {
  window.startMeter=(ac,t)=>{
    const a=window.__ywCallAud=new Audio();
    const node=ac.createAnalyser(),out=ac.createGain();
    node.fftSize=2048;
    const data=new Float32Array(node.fftSize);
    out.gain.value=0;
    ac.createMediaElementSource(a).connect(node).connect(out).connect(ac.destination);
    t.poll=setInterval(()=>{
      if(!t.endAt||t.soundAt!=null)return;
      node.getFloatTimeDomainData(data);
      if(data.some(x=>Math.abs(x)>.005))t.soundAt=Date.now()-t.endAt;
    },8);
    document.addEventListener("yw-call-timing",e=>{
      const {t:log,ms}=e.detail;
      if(ms)t.turn.push({...ms,play:log.audio1-log.tts1Back});
    });
  };
}
