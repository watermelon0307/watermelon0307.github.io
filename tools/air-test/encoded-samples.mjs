// Convert a small piece of the built-in synthetic narration. Keep all
// generated files within the test's own temporary directory.
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export const samples=[
  {ext:'m4a',rate:48000,channels:1},
  {ext:'mp3',rate:48000,channels:1},
  {ext:'m4a',rate:44100,channels:2},
  {ext:'mp3',rate:44100,channels:2,vbr:true},
  {ext:'m4a',rate:24000,channels:1},
  {ext:'mp3',rate:16000,channels:1}
];
const source=fileURLToPath(new URL('../../docs/angel-fm-takes/letter-1.wav',import.meta.url));
export const duration=6900;
export const reference=readFileSync(source).subarray(44+120000,44+120000+48*duration);
export function encode({ext,rate,channels,vbr}){
  const root=mkdtempSync(join(tmpdir(),'fm-audio-'));
  try{
    const file=join(root,'take.'+ext);
    const options=ext==='m4a'?['-c:a','aac','-b:a',channels===2?'128k':'72k']:
      ['-c:a','libmp3lame',...(vbr?['-q:a','3']:['-b:a','96k'])];
    execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-ss','2.5',
      '-t',String(duration/1000),'-i',source,'-map_metadata','-1',
      '-metadata','title=private audio metadata','-ar',String(rate),'-ac',String(channels),
      ...options,file],{timeout:15000});
    return readFileSync(file);
  }finally{rmSync(root,{recursive:true,force:true});}
}
