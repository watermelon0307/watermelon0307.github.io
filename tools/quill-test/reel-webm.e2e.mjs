// Use installed codecs and a local database. No camera or sample uploads.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
import {inputs} from './reel-fixture.mjs';

const {browser,base,srv,page}=await localBrowser({width:365,height:730},[],{serve(req,res,path){
  if(path!=='test.html')return;
  res.writeHead(200,{'content-type':'text/html'}).end('<main></main>');
  return true;
}});
try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/test.html');
  const result=await page.evaluate(async audio=>{
    const m=await import('/os/quill/reel-model.mjs');
    const {available}=await import('/os/quill/reel-compact.mjs');
    const {render}=await import('/os/quill/reel-play.mjs');
    const {openMedia,seek,inspect}=await import('/os/quill/reel-media.mjs');
    const {verify,timings}=await import('/os/quill/reel-verify.mjs');
    const {library}=await import('/os/quill/reel-store.mjs');
    const store=library({owner:'editor',live:()=>true,writable:()=>true});
    const signal=new AbortController().signal;
    const cuts=(shape,length)=>m.edit(m.create('夜行',shape),'add',0,{...m.frame(null,'雨後的車站'),to:length});
    const issue=async run=>{
      try{await run();return null;}catch(e){return e.message;}
    };
    const list=[];
    const source=await inspect(new Blob([Uint8Array.from(atob(audio),s=>s.charCodeAt(0))]),'audio',signal);
    for(const [shape,length,sound] of [['tall',3,false],['wide',121,false],['square',423,true]]){
      let doc=cuts(shape,length);
      if(sound)doc=m.edit(doc,'music',0,{media:source.media,start:0,offset:0,volume:80});
      if(!await available(doc))continue;
      const row=await store.save(null,doc,sound?source:null,signal);
      const bad=new AbortController();
      const stop=await issue(()=>render(store,row,bad.signal,(code,n)=>{
        if(code==='frame'&&n===2)bad.abort();
      },true));
      let progress=0;
      const movie=await render(store,row,signal,(code,n)=>{if(code==='frame')progress=n;},true);
      const tracks=await timings(movie,signal);
      const short=await issue(()=>verify(movie,length*100+900,sound,signal));
      const broken=await issue(()=>timings(movie.slice(0,-1),signal));
      const info=await openMedia(movie,'video',signal);
      const positions=[];
      try{
        for(const at of [length-1,1,Math.floor(length/2)]){
          await seek(info.el,at/10,signal);
          positions.push(Math.round(info.el.currentTime*10));
        }
      }finally{info.close();}
      const original=await store.confirm(row,signal);
      list.push({shape,stop,short,broken,progress,tracks,positions,frames:info.frames,bytes:movie.size,
        size:[info.width,info.height],same:original.rev===row.rev});
    }
    return list;
  },inputs().audio);
  if(process.env.CHECK_WEBKIT!=='1')assert.equal(result?.length,3);
  for(const item of result){
    console.log(item);
    const i=item.shape==='square',n=i?423:item.shape==='tall'?3:121;
    assert.equal(item.stop,'CUT_SCOPE');
    assert.equal(item.short,'CUT_SLOW');
    assert.equal(item.broken,'CUT_RECORDER');
    assert.equal(item.same,true);
    assert.equal(item.frames,n);
    assert.equal(item.progress,n);
    assert.deepEqual(item.size,i?[900,900]:item.shape==='tall'?[720,1280]:[1280,720]);
    assert.deepEqual(item.positions,[n-1,1,Math.floor(n/2)]);
    assert.equal(item.tracks.length,i?2:1);
    assert.equal(item.tracks[0].count,n);
    assert.equal(item.tracks[0].last,(n-1)*100);
    if(i)assert.equal(item.tracks[1].count,n*5+1);
  }
  assert.equal(await page.evaluate(async()=>{
    const m=await import('/os/quill/reel-model.mjs');
    const {available}=await import('/os/quill/reel-compact.mjs');
    Object.defineProperty(window,'VideoEncoder',{value:undefined,configurable:true});
    return available(m.create('軟體備援'));
  }),false);
  assert.deepEqual(errors,[]);
  if(!result.length)console.log('VP8 export unavailable for these canvas shapes.');
}finally{await browser.close();srv.close();}
