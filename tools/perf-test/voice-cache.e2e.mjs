// 朗讀重播：真實 IndexedDB，模擬聲音供應商與播放器。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const page=await context.newPage();
  await page.route(base+'/test',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><button data-yvp="msg">播放</button>'}));
  await page.goto(base+'/test');
  await page.evaluate(()=>{
    const voice={provider:'mock',voiceId:'one'};
    const ch={id:'char',data:{voice}};
    const msg={id:'msg',from:'npc',text:'早安'};
    const inst={__live:{charOf:{npc:ch}},state:{view:'chat',who:'npc',threads:{npc:[msg]}},renderVals(){},setState(){}};
    const stats=window.stats={requests:0,writes:0,plays:0};
    window.fixture={ch,voice,msg,inst};
    window.YWIdn={scope:'primary'};
    localStorage.setItem('yowen_session',JSON.stringify({id:'first'}));
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==='clips') stats.writes++;
      return put.apply(this,args);
    };
    window.Audio=class {pause(){} play(){stats.plays++;queueMicrotask(()=>this.onended?.());return Promise.resolve()}};
    window.WOS={root:()=>document.body,adapt:(name,fn)=>fn(inst),host:{fetch:async()=>{
      stats.requests++;
      if(window.fixture.wait) await new Promise(r=>window.fixture.resume=r);
      return new Response(new Blob([fixture.audio||'test audio']),{headers:{'cache-control':window.fixture.policy||'private','content-type':'audio/mpeg'}});
    }}};
  });
  if(process.env.BASELINE_VOICE) await page.route(base+'/os/chat-voice.js',r=>r.fulfill({path:process.env.BASELINE_VOICE,contentType:'text/javascript'}));
  await page.addScriptTag({url:base+'/os/chat-voice.js'});
  const results=await page.evaluate(async baseline=>{
    const {voice,ch,msg,inst}=fixture;
    async function play(){
      document.querySelector('button').click();
      for(let n=0;n<200 && inst.__readingText;n++) await new Promise(r=>setTimeout(r,5));
      if(inst.__readingText) throw Error('playback timeout');
    }
    // Encoding for IndexedDB runs after playback, especially when the test
    // decoder finishes in one microtask. Do not equate onended with a write.
    async function written(count){
      for(let n=0;n<200 && stats.writes<count;n++) await new Promise(r=>setTimeout(r,5));
    }
    for(let i=0;i<5;i++) await play();
    if(!baseline) await written(1);
    const snapshots=[{...stats}];
    if(baseline) return snapshots;
    voice.voiceId='two'; await play();
    ch.id='other'; await play();
    YWIdn.scope='other'; await play();
    localStorage.setItem('yowen_session',JSON.stringify({id:'second'})); await play();
    await written(5);
    snapshots.push({...stats});
    msg.text='不快取'; fixture.policy='no-store'; await play(); await play();
    snapshots.push({...stats});
    fixture.wait=true;
    const late=play();
    for(let n=0;n<200 && !fixture.resume;n++) await new Promise(r=>setTimeout(r,5));
    voice.voiceId='third'; fixture.resume(); await late;
    snapshots.push({...stats});
    fixture.wait=false; fixture.policy='private';
    fixture.audio=new Uint8Array(4*1024*1024+1);
    await play(); await play();
    fixture.audio=null;
    localStorage.removeItem('yowen_session');
    await play(); await play();
    snapshots.push({...stats});
    return snapshots;
  },!!process.env.BASELINE_VOICE);
  console.log(results);
  if(!process.env.BASELINE_VOICE) assert.deepEqual(results,[
    {requests:1,writes:1,plays:5},{requests:5,writes:5,plays:9},
    {requests:7,writes:5,plays:11},{requests:8,writes:5,plays:11},{requests:12,writes:5,plays:15}
  ]);
}finally{await browser.close();srv.close()}
