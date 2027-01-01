// A real installed service worker and a second, air-gapped browser page.
// This test provisions only externally supplied copies of the three public
// files and measures one held-out utterance. No third-party connections.
import assert from "node:assert/strict";
import {readFileSync,createReadStream,statSync} from "node:fs";
import {resolve,basename} from "node:path";
import {localBrowser} from "../../check/browser-fixture.mjs";
import {observeBackends} from "./device-call.mjs";
import {parts} from "../../../os/call-pack.mjs";
const folder=resolve(process.argv[2]||"pack");
const files=parts.map(p=>resolve(folder,basename(p.source)));
for(const [i,f] of files.entries())assert.equal(statSync(f).size,parts[i].size);
const b=readFileSync(resolve(process.argv[3]||"eval","test-yue_hant_hk-0.wav"));
const p=b.indexOf("data")+8;
const signal=Int16Array.from(new Float32Array(b.buffer.slice(b.byteOffset+p,b.byteOffset+p+b.readUInt32LE(p-4))),
  v=>Math.max(-32768,Math.min(32767,Math.round(32768*v))));
let blind=false;
const requests=[],errors=[];
const {base,browser,context,page,srv}=await localBrowser(undefined,[],{
  serviceWorkers:"allow",serve(req,res,path){
    if(blind){req.socket.destroy();return true;}
    if(!path){res.writeHead(200,{"content-type":"text/html"}).end(readFileSync("index.html"));return true;}
    if(path==="probe"){res.writeHead(200,{"content-type":"text/html;charset=utf-8"}).end("<title>Local ASR</title>");return true;}
    if(path==="signal"){res.writeHead(200,{"content-type":"application/octet-stream"}).end(new Uint8Array(signal.buffer));return true;}
    if(path.startsWith("mirror/")){
      const id=files.findIndex(f=>"mirror/"+basename(f)===path);
      if(id<0)return false;
      res.writeHead(200,{"content-type":"application/octet-stream","content-length":parts[id].size});
      createReadStream(files[id]).pipe(res);return true;
    }
    if(path.includes("call-encoder")||path.includes("call-pack")||path.startsWith("vendor/ort/"))requests.push(path);
    return false;
  }
});
try{
  context.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
  await page.goto(base+"/probe");
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"});
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:30000});
  console.log("service worker ready");
  await page.evaluate(async()=>{
    const pack=await import("./os/call-pack.mjs");
    const {checked}=await import("./os/call-pack-worker.mjs");
    const cache=await caches.open(pack.cacheName);
    for(const part of pack.parts){
      const response=await fetch("/mirror/"+part.source.split("/").pop(),{cache:"no-store"});
      const bytes=await checked(response,part);
      await cache.put(pack.key(part.name),new Response(bytes));
    }
    await cache.put(pack.key("ready"),new Response("ready"));
    const ctrl=new AbortController();
    const worker=await pack.open(ctrl.signal);
    worker.close();
  });
  console.log("loaded",requests.join(" "));
  const next=await context.newPage();
  await next.goto(base+"/probe");
  await observeBackends(next);
  await next.evaluate(async()=>window.fixture=new Int16Array(await(await fetch("/signal",{cache:"no-store"})).arrayBuffer()));
  await page.close();
  blind=true;
  await context.setOffline(true);
  const result=await next.evaluate(async()=>{
    const pack=await import("./os/call-pack.mjs");
    const ctrl=new AbortController();
    try{
      // The five-language pack can be remeasured entirely offline and
      // the verified worker handed directly to the microphone owner.
      await pack.retest(ctrl.signal);
      const worker=await pack.open(ctrl.signal);
      const detected=await worker.decode(fixture,"auto");
      return {network:navigator.onLine,lang:detected.language,caption:!!detected.text};
    }finally{
      ctrl.abort();
      await pack.remove();
    }
  });
  assert.deepEqual(result,{network:false,lang:"yue",caption:true});
  const engines=await next.evaluate(()=>window.backends);
  assert.ok(engines.length&&engines.every(k=>k==="simd"||k==="dot"),JSON.stringify(engines));
  assert.ok(requests.includes("os/call-encoder.wasm"));
  assert.deepEqual(errors,[]);
  console.log("offline engines",engines);
  console.log("PASS cold offline module worker, local Cantonese ASR and cache removal.");
}finally{await context.close();await browser.close();srv.close();}
