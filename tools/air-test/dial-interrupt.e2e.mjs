// Verify cancellation and data integrity on the public clock dial.
// Only time and transport interruptions are injected. Playback must use
// the production scores, original bytes and native browser decoder.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
import {viewport,width} from './story-fixture.mjs';
import {letters} from '../../os/air/letters.mjs';

const audio=await readFile(new URL('../../os/air/'+letters.src,import.meta.url));
const corrupt=Buffer.from(audio);
corrupt[256]^=1;
let pending,aborts=0,mode='hold';
const requests=[];
const {page,context,base,srv,browser}=await localBrowser(viewport,[],{
  mobileTouch:true,
  serve(req,res,path){
    if(!path.endsWith('.mp3'))return;
    assert.equal(path,'os/air/'+letters.src);
    assert.equal(req.headers.cookie,undefined);
    assert.equal(req.headers.referer,undefined);
    requests.push(mode);
    res.writeHead(200,{'Content-Length':audio.length,'Content-Type':'audio/mpeg'});
    if(mode==='hold'){
      res.write(audio.subarray(0,8192));
      pending=res;
      res.once('close',()=>{if(!res.writableEnded)aborts++;});
    }else res.end(mode==='damaged'?corrupt:audio);
    return true;
  }
});
const q=key=>page.locator('[data-dial-'+key+']');
const tap=k=>q(k).tap();
const state=name=>page.locator('.af-dial[data-state='+name+']').waitFor();
const issue=[];
try{
  page.on('pageerror',e=>issue.push(e.message));
  await context.addCookies([{name:'test_only',value:'no-transfer',url:base}]);
  await page.addInitScript(()=>{
    const now=Date.now,offset=Date.UTC(2026,11,21)+2300-now();
    Date.now=()=>now()+offset;
    const Native=OfflineAudioContext.prototype.decodeAudioData;
    window.counts={active:0,peak:0,starts:0,sources:0};
    OfflineAudioContext.prototype.decodeAudioData=async function(...args){
      counts.starts++;
      counts.peak=Math.max(counts.peak,++counts.active);
      const p=Native.apply(this,args);
      try{
        if(counts.starts===1)await new Promise(resolve=>window.flushDecode=resolve);
        return await p;
      }finally{counts.active--;}
    };
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      counts.sources++;
      return start.apply(this,args);
    };
  });
  await page.goto(base+'/docs/angel-fm-dial.html#station=tide');
  await state('idle');
  assert.equal(await q('title').textContent(),letters.title);
  assert.equal(requests.length,0);
  await tap('start');
  await q('status').filter({hasText:'載入錄音'}).waitFor();
  assert(pending);
  await page.locator('[data-band=sun]').tap();await state('idle');
  await tap('toggle');await state('playing');
  if(!pending.destroyed)pending.end(audio.subarray(8192));
  await page.waitForFunction(()=>document.querySelector('[data-dial-progress]').value>500);
  assert.equal(await page.evaluate(()=>counts.starts),0);
  assert.equal(await q('meta').innerText(),'晴雨之間　／　原創配樂');
  await page.locator('[data-band=tide]').tap();await state('idle');
  mode='damaged';
  await tap('toggle');await state('damaged');
  assert.equal(await page.evaluate(()=>counts.sources),0);
  mode='ok';
  await tap('toggle');
  await page.waitForFunction(()=>!!window.flushDecode);
  for(let n=0;n<5;n++){
    await tap('start');await state('loading');
  }
  const earlier=await page.evaluate(()=>counts);
  assert.deepEqual(earlier,{starts:1,sources:0,active:1,peak:1});
  await page.evaluate(()=>flushDecode());
  await state('playing');
  const stats=await page.evaluate(()=>counts);
  assert.deepEqual(stats,{starts:2,peak:1,active:0,sources:1});
  assert.deepEqual(requests,['hold','damaged','ok']);
  assert.equal(await q('title').innerText(),letters.title);
  await page.evaluate(()=>location.hash='#station='+encodeURIComponent('../../'+'weather.mp3'));
  await state('idle');
  assert.equal(await page.locator('.af-dial').getAttribute('data-station'),'sun');
  assert.equal(requests.length,3);
  assert.deepEqual(issue,[]);
  console.log('Cancelled original, rejected damaged bytes, serialized repeated decoder starts, ignored foreign fragment',width,aborts);
}finally{
  pending?.destroy();
  await browser.close();srv.close();
}
