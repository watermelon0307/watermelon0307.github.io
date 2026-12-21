// Rebuild with node tools/air-test/record.mjs --write (Chromium + FFmpeg).
// The recording is never preloaded. It is a native audio fallback on phones
// that open HTML attachments as text or restrict Web Audio and downloads.
import {constants} from 'node:fs';
import {fromCode,listCode} from '../../os/air/album-list.mjs';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdtemp,rm,stat,copyFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {trackNames,lengthMs} from '../../os/air/music.mjs';

// --example renders the four selections straight from the synth as a
// separate attachment. Do not transcode the already compressed album.
const example=process.argv.includes('--example')?
  JSON.parse(await readFile(new URL('../../docs/angel-fm-example.fm.json',import.meta.url),'utf8')):null;
// A short listening code carries no source file title, profile or text.
// Always render a separate copy, never replace the album or an earlier mix.
const mixed=process.argv.includes('--mix');
const selected=mixed?fromCode(process.argv[process.argv.indexOf('--mix')+1]):null;
if(mixed)assert(selected&&!example,'Use --mix FM1-91 with one to nine distinct digits.');
const title=mixed?'晴雨之間 · '+listCode(selected):example?example.title:'晴雨之間';
const target=mixed?process.env.FM_MIX_FILE:example?process.env.FM_EXAMPLE_FILE:fileURLToPath(new URL('../../docs/angel-fm.mp3',import.meta.url));
if(mixed)assert(target?.endsWith('.mp3')&&!/(?:^|[\\/])angel-fm\.mp3$/.test(target),'Set FM_MIX_FILE to a separate MP3 path.');
if(example){
  assert(target?.endsWith('.mp3')&&!target.endsWith('/angel-fm.mp3'));
  assert.equal(title,'潮線郵局');
  assert.equal(example.parts.length,4);
}
const tracks=selected||(example?example.parts.map(p=>p.score):Object.keys(trackNames)),rate=44100;
assert.equal(new Set(tracks).size,tracks.length);
assert(tracks.every(k=>Object.hasOwn(trackNames,k)));
const seconds=lengthMs/1000,size=rate*seconds*4;
const directory=await mkdtemp(join(tmpdir(),'originals-'));
const tool=(name,args)=>{
  const r=spawnSync(name,args,{encoding:'utf-8',maxBuffer:1048576});
  if(r.error)throw r.error;
  if(r.status!==0)throw Error(name+' failed: '+r.stderr.slice(-640));
  return r.stdout;
};
async function render(){
  const {chromium}=createRequire(import.meta.url)('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const raw=join(directory,'songs.pcm');
  try{
    const ctx=await browser.newContext({offline:true});
    const page=await ctx.newPage();
    await ctx.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!=='http://127.0.0.1:19021')return route.abort();
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'});
      if(!['/music.mjs','/wav.mjs'].includes(url.pathname))return route.abort();
      const body=await readFile(new URL('../../os/air'+url.pathname,import.meta.url));
      return route.fulfill({contentType:'application/javascript',body});
    });
    await page.goto('http://127.0.0.1:19021/');
    let bytes=0;
    await page.exposeFunction('recordFrame',async data=>{
      const buffer=Buffer.from(data,'base64');
      await writeFile(raw,buffer,{flag:'a'});
      bytes+=buffer.length;
    });
    for(const track of tracks){
      // Stream the actual WAV samples to the encoder in bounded chunks.
      await page.evaluate(async key=>{
        const album=await import('./wav.mjs');
        const file=await album.makeWav(key);
        const pcm=new Uint8Array(await file.arrayBuffer(),44);
        for(let i=0;i<pcm.length;i+=49152){
          await window.recordFrame(btoa(String.fromCharCode(...pcm.subarray(i,i+49152))));
        }
      },track);
      assert.equal(bytes,(tracks.indexOf(track)+1)*size);
      console.log('Rendered',trackNames[track],seconds+'s');
    }
  }finally{await browser.close();}
  const tags=join(directory,'tracks.txt');
  const header=';FFMETADATA1\ntitle='+title+'\nalbum=晴雨之間\nartist=ANGEL FM\ngenre=Instrumental\n';
  await writeFile(tags,header+tracks.map((key,i)=>'[CHAPTER]\nTIMEBASE=1/1000\nSTART='+i*lengthMs+
    '\nEND='+(i+1)*lengthMs+'\ntitle='+trackNames[key]+'\n').join(''));
  const output=join(directory,'angel-fm.mp3');
  tool('ffmpeg',['-v','error','-f','s16le','-ar',String(rate),'-ac','2','-i',raw,'-f','ffmetadata',
    '-i',tags,'-map','0:a','-map_metadata','1','-map_chapters','1','-id3v2_version','3','-c:a','libmp3lame','-q:a','3',output]);
  return output;
}
async function verify(path){
  const info=JSON.parse(tool('ffprobe',['-v','error','-show_streams','-show_format','-show_chapters','-of','json',path]));
  const [audio]=info.streams;
  assert.equal(audio.codec_name,'mp3');
  assert.equal(+audio.sample_rate,rate);
  assert.equal(audio.channels,2);
  assert.equal(info.format.tags.title,title);
  assert.equal(info.format.tags.artist,'ANGEL FM');
  assert(Math.abs(+info.format.duration-tracks.length*seconds)<.1);
  assert.equal(info.chapters.length,tracks.length);
  for(const [i,key] of tracks.entries()){
    const chapter=info.chapters[i];
    assert.equal(+chapter.start_time,seconds*i);
    assert.equal(+chapter.end_time,seconds*(i+1));
    assert.equal(chapter.tags.title,trackNames[key]);
  }
  // Decode again. Check both channels and every second for clipped or
  // missing samples, including the boundaries between selections.
  const decoded=join(directory,'check.pcm');
  tool('ffmpeg',['-v','error','-i',path,'-f','s16le',decoded]);
  const pcm=await readFile(decoded);
  assert.equal(pcm.length,size*tracks.length);
  let peak=0,quiet=Infinity,at=0;
  const bars=new Array(tracks.length*16).fill(0);
  for(let i=0;i<pcm.length;i+=rate*4){
    for(let ch=0;ch<2;ch++){
      let energy=0;
      for(let j=i+ch*2;j<i+rate*4;j+=4){
        const value=pcm.readInt16LE(j);
        energy+=value*value;peak=Math.max(peak,Math.abs(value));
      }
      bars[Math.floor(i/(rate*4*3))]+=energy/(rate*6);
      const rms=Math.sqrt(energy/rate);
      const second=i/(rate*4);
      // The final note deliberately fades away. Its last second can
      // fall to -53 dBFS but must never be completely silent.
      assert(rms>(second%seconds===seconds-1?35:120),JSON.stringify({second,ch,rms}));
      if(rms<quiet){quiet=rms;at=second;}
    }
  }
  const quietBar=Math.sqrt(Math.min(...bars));
  console.log({at,quiet,peak,quietBar});
  assert(quietBar>650&&peak<32767,JSON.stringify({quiet,peak,quietBar,at}));
  const bytes=(await stat(path)).size;
  assert(bytes<8000000);
  console.log({seconds:pcm.length/rate/4,chapters:tracks.length,peak,quiet,bytes});
}
try{
  if(process.argv.includes('--write')){
    const output=await render();
    await verify(output);
    await copyFile(output,target,mixed?constants.COPYFILE_EXCL:0);
  }else await verify(target);
}finally{
  await rm(directory,{recursive:true,force:true});
}
