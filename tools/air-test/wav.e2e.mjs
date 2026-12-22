// Exercise the maximum programme through the actual reusable Web Audio encoder.
// Read small slices, as on a low-memory phone, never a full decoded episode.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.env.CHECK_WEBKIT==='1';
const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.CHROMIUM_PATH});
try{
  const ctx=await browser.newContext({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
  const page=await ctx.newPage(),unexpected=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{unexpected.push(r.request().url());return r.abort();});
  const module=async name=>readFile(new URL('../../os/air/'+name+'.mjs',import.meta.url),'utf8');
  const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
  const entry=url((await module('wav')).replace('./music.mjs',url(await module('music'))));
  const result=await page.evaluate(async code=>{
    const {wavFormat,makeWav,renderWav}=await import(code);
    let active=0,peak=0,contexts=0;
    const start=OfflineAudioContext.prototype.startRendering;
    OfflineAudioContext.prototype.startRendering=async function(...args){
      contexts++;peak=Math.max(++active,peak);
      try{return await start.apply(this,args);}
      finally{active--;}
    };
    const controller=new AbortController();
    const a=makeWav('paper',{compact:true,signal:controller.signal});
    const b=makeWav('pool',{compact:true});
    await Promise.resolve();
    controller.abort();
    const pair=await Promise.allSettled([a,b]);
    const recovered=pair[0].reason?.name==='AbortError'&&pair[1].status==='fulfilled';
    const scores=['orbit','paper','signal','sunrise','pool','rain','kite','garden','midnight','paper','pool','rain'];
    const chapters=scores.map((score,i)=>({from:i*48000,to:(i+1)*48000,i,score}));
    const progress=[];
    contexts=0;
    const file=await renderWav({chapters,total:576000},{progress:(i,n)=>progress.push([i,n])});
    const format=wavFormat(true);
    const header=new DataView(await file.slice(0,44).arrayBuffer());
    const scans=[];
    for(let i=0;i<12;i++){
      const start=44+format.bytes(i*48000+250);
      const data=new Int16Array(await file.slice(start,start+format.bytes(3000)).arrayBuffer());
      let sum=0;
      for(const v of data)sum+=Math.abs(v);
      scans.push(sum);
    }
    const before=contexts;
    const control=new AbortController();
    const err=await renderWav({chapters,total:576000},{signal:control.signal,progress(i){if(i===3)control.abort();}})
      .then(()=>'',e=>e.name);
    return {size:file.size,header:header.getUint32(40,true),scans,peak,before,progress,err,recovered,
      extra:contexts-before};
  },entry);
  assert(result.recovered);assert.equal(result.peak,1);
  assert.equal(result.size,576*48000+44);
  assert.equal(result.header,result.size-44);
  assert.equal(result.before,9);assert.equal(result.extra,2);
  assert.equal(result.err,'AbortError');
  assert.deepEqual(result.progress,Array.from({length:12},(_,i)=>[i+1,12]));
  assert(result.scans.every(level=>level>0));
  assert.deepEqual(result.scans.slice(-3),[result.scans[1],result.scans[4],result.scans[5]]);
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log(browser.version(),'576 seconds,',result.size,'bytes, 12 cues, 9 renders, one context at a time. Both cancellation paths passed.');
}finally{await browser.close();}
