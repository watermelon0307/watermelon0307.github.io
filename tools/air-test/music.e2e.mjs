// Exercise the same Web Audio notes as the live player, without a network,
// microphone, device audio output or server. PCM export is optional.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {scores} from '../../os/air/music.mjs';

const wk=process.env.CHECK_WEBKIT==='1';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.CHROMIUM_PATH});
const dir=process.env.OFFLINE_RADIO_PCM_DIR;
try{
  const page=await browser.newPage();
  const code=readFileSync(new URL('../../os/air/music.mjs',import.meta.url)).toString('base64');
  const rendered=new Set();
  for(const key of Object.keys(scores)){
    const stats=await page.evaluate(async({code,key,save})=>{
      const {scheduleNote,bar}=await import('data:text/javascript;base64,'+code);
      const hz=save?44100:24000;
      const ctx=new OfflineAudioContext(2,hz*48,hz);
      for(let i=0;i<16;i++)for(const e of bar(key,i)){
        scheduleNote(ctx,ctx.destination,e,e.at,Math.min(48,e.at+e.hold));
      }
      const sound=await ctx.startRendering();
      const a=sound.getChannelData(0),b=sound.getChannelData(1);
      let peak=0,energy=0,diff=0,maxJump=0;
      const frames=Array(16).fill(0),pcm=save?new Int16Array(a.length*2):null;
      for(let i=0;i<a.length;i++){
        const l=a[i],r=b[i],energyNow=(l*l+r*r)/2;
        peak=Math.max(peak,Math.abs(l),Math.abs(r));
        energy+=energyNow;
        frames[Math.floor(i/(3*hz))]+=energyNow/(hz*3);
        diff+=Math.abs(l-r);
        if(i)maxJump=Math.max(maxJump,Math.abs(l-a[i-1]),Math.abs(r-b[i-1]));
        if(pcm){pcm[2*i]=Math.round(l*32767);pcm[2*i+1]=Math.round(r*32767);}
      }
      if(pcm)globalThis.samples=new Uint8Array(pcm.buffer);
      return {peak,rms:Math.sqrt(energy/a.length),quiet:Math.sqrt(Math.min(...frames)),
        diff:diff/a.length,maxJump,seconds:sound.duration};
    },{code,key,save:!!dir});
    console.log(key,JSON.stringify(Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,v.toFixed(5)]))));
    assert.equal(stats.seconds,48);
    assert(stats.peak<=.8&&stats.peak>.04&&stats.quiet>.003&&stats.rms>.012);
    assert(stats.maxJump<.09);
    if(scores[key].changes.length===8)assert(stats.diff>.001);
    rendered.add(stats.rms.toFixed(6));
    if(dir){
      const parts=[];
      for(let i=0;i<48;i+=4){
        const encoded=await page.evaluate(at=>{
          const size=44100*4;
          let text='';
          for(let pos=at*size;pos<(at+4)*size;pos+=8192)
            text+=String.fromCharCode(...globalThis.samples.subarray(pos,Math.min((at+4)*size,pos+8192)));
          return btoa(text);
        },i);
        parts.push(Buffer.from(encoded,'base64'));
      }
      const data=Buffer.concat(parts);
      assert.equal(data.length,44100*48*4);
      writeFileSync(join(dir,key+'.pcm'),data,{flag:'wx'});
    }
  }
  assert.equal(rendered.size,9);
  console.log(wk?'WebKit':'Chromium',browser.version(),'nine 48s scores, 144 bars. All audible with headroom.');
}finally{await browser.close();}
