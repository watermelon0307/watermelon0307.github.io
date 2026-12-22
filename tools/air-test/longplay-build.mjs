// A continuous master for the system player, with independent timing checks.
// This is not a concatenation of MP3 containers. It was encoded once from
// the 3 stereo PCM session masters, without inserting silence between them.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {storyList} from '../../os/air/letters.mjs';

const path=key=>fileURLToPath(new URL('../../docs/angel-fm-tide.'+key,import.meta.url));
const sha=buf=>createHash('sha256').update(buf).digest('hex');
const mp3=await readFile(path('mp3'));
assert.equal(mp3.byteLength,11882114);
assert.equal(sha(mp3),'f195c6f9783819c507b0568600ca48c3ce541d8a1ad126fc957be170450c9ff6');
const list=storyList(),cues=[],chapters=[],toc=[];
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const clock=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000%60)).padStart(2,'0');
const stamp=ms=>new Date(ms).toISOString().slice(11,23);
let offset=0;
for(const episode of list){
  const {no,title,slug}=episode;
  assert.match(slug,/^angel-fm-[a-z]+$/);
  const rows=episode.chapters.map(({from,name},i)=>{
    const at=offset+from,index=chapters.length;
    assert.equal(at,index*48000);
    const track=episode.music[i];
    const label=no+'　'+title+' · '+(i+1)+'　'+name;
    chapters.push({at,label,track});
    return `      <li><a data-slot="${index}" href="angel-fm-tide.mp3#t=${at/1000}"><time>${clock(at)}</time><span>${escape(name)}</span>${track===name?'':'<small>♪ '+escape(track)+'</small>'}<i aria-hidden="true"></i></a></li>`;
  });
  toc.push(`  <section aria-labelledby="part-${no}">
    <div class="edition"><h2 id="part-${no}"><small>${no}</small> ${escape(title)}</h2><a href="${slug}.html">逐句聽 ↗</a></div>
    <ol>
${rows.join('\n')}
    </ol>
  </section>`);
  for(const {from,to,text} of episode.cues){
    assert(!/[\r\n]|-->/.test(text));
    assert(from>=0&&from<to&&to<=episode.total);
    assert(offset+from>=(cues.at(-1)?.to??0));
    cues.push({from:offset+from,to:offset+to,text});
  }
  offset+=episode.total;
}
assert.equal(offset,576000);assert.equal(cues.length,84);assert.equal(chapters.length,12);
const subtitles=dot=>cues.map(({from,to,text},i)=>{
  const format=ms=>stamp(ms).replace('.',dot);
  return (i+1)+'\n'+format(from)+' --> '+format(to)+'\n'+text;
}).join('\n\n')+'\n';
const template=await readFile(new URL('longplay.template.html',import.meta.url),'utf8');
const compiled=template.replace('<!--TOC-->',()=>toc.join('\n'))
  .replace('/*TRACKS*/',()=>JSON.stringify({cues,chapters,total:offset}).replaceAll('<','\\u003c'));
assert(!/<!--TOC-->|\/\*TRACKS\*\//.test(compiled));
const files={html:compiled,srt:subtitles(','),vtt:'WEBVTT\n\n'+subtitles('.')};
for(const [ext,text] of Object.entries(files)){
  if(process.argv.includes('--write'))await writeFile(path(ext),text);
  else assert.equal(text===await readFile(path(ext),'utf8'),true,'Rebuild '+ext+' with node tools/air-test/longplay-build.mjs --write');
}
if(process.argv.includes('--decode')){
  const file=path('mp3');
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams','-show_chapters',file]));
  const [sound,cover]=info.streams;
  assert.equal(info.streams.length,2);
  assert.equal(sound.codec_name,'mp3');assert.equal(+sound.sample_rate,44100);assert.equal(sound.channels,2);
  assert.equal(cover.disposition.attached_pic,1);assert.equal(cover.codec_name,'png');
  assert.equal(info.chapters.length,chapters.length);
  for(const [i,c] of info.chapters.entries()){
    assert.equal(+c.start_time*1000,chapters[i].at);
    assert.equal(+c.end_time*1000,chapters[i].at+48000);
    assert.equal(c.tags.title,chapters[i].label);
  }
  const read=(part,format)=>execFileSync('ffmpeg',['-v','error','-nostdin','-i',file,'-map','0:'+part,...format,'-'],{maxBuffer:102*1024*1024});
  assert(read('v',['-c','copy','-f','image2pipe']).equals(await readFile(path('png'))));
  const pcm=read('a',['-f','s16le']);
  assert.equal(pcm.length,offset/1000*44100*4);
  assert.equal(sha(pcm),'4ca203c34f98169231533c1ee91f50baf931eadb80af0541dd27231fbd73d163');
  console.log('All stereo samples, 12 chapter offsets and embedded cover match the approved master.');
}
console.log('ANGEL FM long play',offset/1000,'seconds,',cues.length,'captions,',chapters.length,'chapters,',mp3.length,'bytes.');
