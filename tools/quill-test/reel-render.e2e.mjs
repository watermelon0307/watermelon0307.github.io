import {inputs,measure} from './reel-fixture.mjs';
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
import {writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const media=inputs();
const {browser,base,srv,page}=await localBrowser({width:390,height:800},[],{serve(req,res,path){
  if(path!=='studio.html')return;
  res.writeHead(200,{'content-type':'text/html'}).end('<canvas style="width:320px"></canvas><button>start</button>');
  return true;
}});
const dir=await mkdtemp(join(tmpdir(),'warmth-movie-')),issues=[];
try{
  page.on('pageerror',e=>issues.push(e.message));
  page.setDefaultTimeout(35000);
  await page.goto(base+'/studio.html');
  await page.exposeFunction('step',(...v)=>console.log(...v));
  const result=await page.evaluate(async media=>{
    const m=await import('/os/quill/reel-model.mjs');
    const {inspect,reader}=await import('/os/quill/reel-media.mjs');
    const {play,poster,supported,render}=await import('/os/quill/reel-play.mjs');
    const {wave,mix}=await import('/os/quill/reel-mix.mjs');
    const {library}=await import('/os/quill/reel-store.mjs');
    const {available}=await import('/os/quill/reel-compact.mjs');
    const guard=new AbortController(),signal=guard.signal;
    const store=library({owner:'editor',live:()=>true,writable:()=>true});
    const blob=k=>new Blob([Uint8Array.from(atob(media[k]),c=>c.charCodeAt(0))]);
    let row=await store.save(null,m.create('試映'));
    for(const k of ['video','photo','audio']){
      await step('Inspecting '+k);
      const a=await inspect(blob(k),k,signal);
      const c=m.frame(a.media);
      if(k==='video'){c.from=11;c.to=19;}
      if(k==='photo'){c.to=10;c.fit='cover';}
      const doc=k==='audio'?m.edit(row.doc,'music',0,{media:a.media,start:5,offset:4,volume:90}):m.edit(row.doc,'add',0,c);
      row=await store.save(row,doc,a,signal);
    }
    row=await store.save(row,m.edit(row.doc,'add',0,{...m.frame(null,'終點'),to:10}),null,signal);
    const data=await mix(row.doc,reader(store,row,signal),signal);
    const buffer=wave(data);
    const canvas=document.querySelector('canvas');
    const photos=[];
    for(const position of [3,10,24]){
      await poster(canvas,store,row,position,signal);
      photos.push(Array.from(canvas.getContext('2d').getImageData(635,290,1,1).data));
    }
    window.run=()=>{
      window.movie=(window.kind!=='live'?render(store,row,signal,()=>{},window.kind==='compact'):play(canvas,store,row,0,true,signal,()=>{})).then(async file=>{
        const body=new Uint8Array(await file.arrayBuffer());
        let s='';
        for(let i=0;i<body.length;i+=16384)s+=String.fromCharCode(...body.subarray(i,i+16384));
        return {base:btoa(s),ext:file.type.split('/')[1]};
      }).catch(e=>({error:e.message,stack:e.stack?.slice(0,290)}));
    };
    document.querySelector('button').onclick=run;
    return {photos,support:supported(row.doc),compact:await available(row.doc),sound:buffer.size};
  },media);
  console.log(result);
  assert.equal(result.sound,44+2*24000*2.8);
  assert.ok(result.photos[0][2]>200&&result.photos[1][0]>180&&result.photos[1][1]>180);
  const kinds=['mov'];
  if(result.compact)kinds.push('compact');
  if(result.support)kinds.push('live');
  for(const kind of kinds){
    const mov=kind==='mov';
    await page.evaluate(value=>{window.kind=value;},kind);
    await page.locator('button').click();
    const {base:encoded,ext,error,stack}=await page.evaluate(()=>window.movie);
    assert.equal(error,undefined,error+' '+stack);
    const out=join(dir,'result.'+(mov?'mov':ext));
    await writeFile(out,Buffer.from(encoded,'base64'));
    const {summary,loudness}=measure(out,mov?[960,540]:[1280,720]);
    if(kind!=='live'){
      assert.equal(summary.v,mov?'mjpeg':'vp8');assert.equal(summary.a,mov?'pcm_s16le':'opus');
      assert.equal(summary.frames,28);
      assert.equal(summary.colors,'BBBBBBBBYYYYYYYYYY..........');
      assert.equal(summary.audioSeconds,2.8);
    }
    assert(Math.abs(summary.frames-28)<=3&&Math.abs(summary.audioSeconds-2.8)<.35);
    assert.match(summary.colors,/^B{6,10}Y{7,13}\.+$/);
    assert(loudness(.05,.25)<.001&&loudness(.8,.5)>.025);
  }
  if(!result.support)console.log('Live encoder unavailable. Deterministic MOV export passed.');
  assert.deepEqual(issues,[]);
}finally{
  await browser.close();srv.close();await rm(dir,{recursive:true,force:true});
}
