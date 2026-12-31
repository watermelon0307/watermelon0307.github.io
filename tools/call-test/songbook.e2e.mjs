// Synthetic bytes only. Verify the account namespace, normal IndexedDB
// representation, fallback on Blob errors and loss of write authority.
import assert from "node:assert/strict";
import {localBrowser} from "../check/browser-fixture.mjs";

const {base,browser,context,page,srv}=await localBrowser(undefined,[],{
  serve(req,res,path) {
    if(!["enter","book"].includes(path))return;
    const body=path==="book"?'<script src="/yw-idn.js"></script><script src="/yw-sing.js"></script>':"";
    res.writeHead(200,{"content-type":"text/html;charset=utf-8"}).end("<body>"+body);
    return true;
  }
});
const errors=[];
const enter=async id=>{
  await page.goto(base+"/enter");
  await page.evaluate(id=>localStorage.setItem("yowen_session",JSON.stringify({id})),id);
  await page.goto(base+"/book");
  assert.equal(await page.evaluate(()=>YWIdn.isCurrent()),true);
};
try {
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(!r.url().startsWith(base+"/")||r.method()!=="GET")errors.push(r.method());});
  await enter("test-a");
  const saved=await page.evaluate(async()=>{
    const raw=IDBObjectStore.prototype.put;
    let cause="",writes=0;
    IDBObjectStore.prototype.put=function(entry){
      if(this.name==="songs") {
        writes++;
        if(cause&&entry.blob instanceof Blob)throw new DOMException("fixture",cause);
      }
      return raw.call(this,entry);
    };
    const make=title=>{
      const blob=new Blob([Uint8Array.of(61,2,3,253)],{type:"audio/wav"});
      return {source:"local",character:{id:"same"},blob,song:{title,lines:[{text:"fixture"}]},
        rights:{origin:"local-score",vocal:"synth",share:"private"},
        res:{timeline:{lines:[{text:"fixture",start:0,end:1}]},takes:[blob,blob],
          mode:"hum",score:{notes:[{tick:0}]}}};
    };
    const ids=[(await YWSing.keep(make("standard"),true)).id];
    for(cause of ["UnknownError","DataCloneError"])ids.push((await YWSing.keep(make(cause),true)).id);
    cause="QuotaExceededError";
    const before=writes;
    const reason=await YWSing.keep(make("full"),true).then(()=>false,e=>e.name);
    const failedWrites=writes-before;
    cause="UnknownError";
    const work=make("cancel");
    const encode=work.blob.arrayBuffer.bind(work.blob);
    work.blob.arrayBuffer=async()=>{
      localStorage.setItem("yowen_session",JSON.stringify({id:"test-b"}));
      return encode();
    };
    const denied=await YWSing.keep(work,true).then(()=>false,()=>true);
    const hidden=await YWSing.rehearsal();
    return {ids,reason,failedWrites,denied,hidden};
  });
  assert.equal(saved.reason,"QuotaExceededError");
  assert.equal(saved.failedWrites,1);
  assert.deepEqual(saved.hidden,[]);assert.equal(saved.denied,true);
  await enter("test-b");
  assert.deepEqual(await page.evaluate(()=>YWSing.library("same")),[]);
  assert.deepEqual(await page.evaluate(()=>YWSing.rehearsal()),[]);
  assert.equal(await page.evaluate(id=>YWSing.recall({id:"same"},id),saved.ids[1]),null);
  assert.equal(await page.evaluate(id=>YWSing.forget("same",id),saved.ids[1]),false);
  await enter("test-a");
  const actual=await page.evaluate(async ids=>{
    const list=await YWSing.rehearsal();
    const bytes=[];
    for(const id of ids){
      const song=await YWSing.recall({id:"same"},id);
      const guide=await YWSing.rehearsal(id);
      if(guide.blob||guide.takes||guide.character||guide.song)throw Error("score included private data");
      bytes.push([song.blob.type,...new Uint8Array(await song.blob.arrayBuffer())]);
      if(!await YWSing.forget("same",id))throw Error("forget");
    }
    return {count:list.length,bytes,left:(await YWSing.library("same")).length};
  },saved.ids);
  assert.deepEqual(actual,{count:3,left:0,bytes:saved.ids.map(()=>["audio/wav",61,2,3,253])});
  assert.deepEqual(errors,[]);
  console.log("✓ Saved audio survives Blob write errors and reload. No other account access, retry on quota, or write after switching.");
} finally {await context.close();await browser.close();srv.close();}
