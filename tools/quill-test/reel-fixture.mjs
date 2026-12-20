// Generate diagnostic solid colors and sine waves locally. FFmpeg is only
// used by the tests. No camera, account, remote media or CDN needed.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const run=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin','-threads','1','-filter_threads','1',...args],
  {maxBuffer:4*1024*1024,timeout:22000,stdio:['ignore','pipe','pipe']});
const wav=['-f','lavfi','-i','sine=frequency=554:sample_rate=24000:duration=4.5'];
export function inputs(){
  const folder=mkdtempSync(join(tmpdir(),'warmth-bars-'));
  try{
    const file=join(folder,'source.webm');
    const colors=['red','blue','lime'].flatMap(c=>['-f','lavfi','-i','color=c='+c+':s=240x136:r=30:d=1']);
    run(...colors,...wav,'-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]',
      '-map','[v]','-map','3:a','-t','3','-c:v','libvpx','-threads','1','-g','6','-c:a','libopus',file);
    return {
      audio:run(...wav,'-f','wav','-').toString('base64'),
      photo:run('-f','lavfi','-i','color=c=yellow:s=120x176','-frames:v','1','-c:v','png','-f','image2pipe','-').toString('base64'),
      video:readFileSync(file).toString('base64')
    };
  }finally{rmSync(folder,{recursive:true,force:true});}
}
export function measure(file,size=[1280,720]) {
  const doc=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',file],{encoding:'utf8'}));
  const video=doc.streams.find(i=>i.codec_type==='video'),audio=doc.streams.find(i=>i.codec_type==='audio');
  assert(video&&audio,'A movie needs both selected tracks');
  assert.deepEqual([video.width,video.height],size);
  const rgb=run('-i',file,'-vf','fps=10,crop=120:100:(iw-120)/2:ih/4,scale=1:1','-pix_fmt','rgb24','-an','-f','rawvideo','-');
  const frames=Array.from({length:rgb.length/3},(_,i)=>Array.from(rgb.subarray(3*i,3*i+3)));
  const sound=run('-i',file,'-ac','1','-ar','24000','-vn','-f','s16le','-');
  function loudness(at,duration){
    const count=Math.round(duration*24000);let sum=0;
    for(let i=0;i<count;i++)sum+=(sound.readInt16LE(2*(Math.round(at*24000)+i))/32768)**2;
    return Math.sqrt(sum/count);
  }
  const summary={container:file.split('.').at(-1),v:video.codec_name,a:audio.codec_name,
    frames:frames.length,audioSeconds:sound.length/48000,colors:frames.map(([r,g,b])=>
      b>140&&r<80&&g<80?'B':r>140&&g>140&&b<80?'Y':g>140&&r<90?'G':r>140&&g<90?'R':'.').join('')};
  console.log(summary);
  return {summary,frames,loudness};
}
