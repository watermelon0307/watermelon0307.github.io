// Probe and decode the actual episode. A truncated MP3 can still have all
// the original chapter markers and a plausible-looking duration.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {letters,weather,platform,storyById,adjacentStory} from '../../os/air/letters.mjs';
import {validMarks} from '../../os/air/story.mjs';
for(const recording of [letters,weather,platform])test(recording.title+' has gapless audio, original score timings and four chapter tags',()=>{
  const path=fileURLToPath(new URL('../../os/air/'+recording.src,import.meta.url));
  const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-show_chapters','-show_format','-show_streams','-of','json',path]));
  assert.equal(meta.format.tags.title,recording.title);
  assert.equal(meta.format.tags.artist,'ANGEL FM');
  assert.equal(meta.streams.length,1);
  const stream=meta.streams[0];
  assert.equal(stream.codec_name,'mp3');
  assert.equal(Number(stream.bit_rate),160000);
  assert.equal(Number(stream.sample_rate),44100);
  assert.equal(stream.channels,2);
  assert.equal(meta.chapters.length,4);
  assert.deepEqual(meta.chapters.map(c=>({from:Math.round(c.start_time*1000),name:c.tags.title})),recording.chapters);
  const pcm=execFileSync('ffmpeg',['-v','error','-xerror','-i',path,'-f','s16le','pipe:1'],{maxBuffer:40*1024*1024});
  assert.equal(pcm.length,192*4*44100);
  let peak=0;
  for(let p=0;p<pcm.length;p+=44100*4){
    for(let channel=0;channel<2;channel++){
      let sum=0;
      for(let i=p+channel*2;i<p+44100*4;i+=4){
        const sample=pcm.readInt16LE(i);
        sum+=sample*sample;
        peak=Math.max(peak,Math.abs(sample));
      }
      assert(Math.sqrt(sum/44100)>28,'silent channel in second '+p/176400);
    }
  }
  assert(peak<31500&&peak>12000);
});
test('Only an explicit playhead and ordered unique sentence marks can be restored',()=>{
  const base={v:1,rev:3,point:null,marks:[]};
  assert(validMarks(base));
  assert(validMarks({...base,point:0,marks:[0,5,11]}));
  assert(validMarks({...base,point:191999,marks:[11]}));
  for(const record of [{v:2},{rev:-1},{point:''},{point:192000},{point:.3},{point:-1},{track:1},
    {marks:null},{marks:[1,1]},{marks:[11,0]},{marks:[12]},{marks:[-1]},{marks:['1']},{id:'foreign'}])
    assert(!validMarks({...base,...record}));
});
test('Each edition has bounded, independent cue numbers and bounded neighbours',()=>{
  const first={v:1,rev:2,marks:[0,1,11],point:167042};
  const second={...first,marks:[0,10,11,28,29]};
  assert(validMarks(first,'tide1'));assert(!validMarks(second,'tide1'));assert(validMarks(second,'tide2'));
  for(const bad of ['tide4','tide03','__proto__','constructor','tide2/external.mp3',null]) {
    assert.equal(storyById(bad),null);
    for(const dir of [-1,1])assert.equal(adjacentStory(bad,dir),null);
    assert(!validMarks(first,bad));
  }
  assert(!validMarks({...first,marks:[0,30]},'tide2'));
  assert.equal(adjacentStory('tide2',-1),letters);assert.equal(adjacentStory('tide1',1),weather);
  assert.equal(adjacentStory('tide3',-1),weather);assert.equal(adjacentStory('tide2',1),platform);
  assert.equal(adjacentStory('tide1',-1),null);assert.equal(adjacentStory('tide3',1),null);
  assert.equal(adjacentStory('tide1',2),null);assert.equal(adjacentStory('tide2',0),null);
  assert.equal(storyById('tide3'),platform);
  assert(validMarks({...first,marks:[0,29,41]},'tide3'));
  assert(!validMarks({...first,marks:[0,42]},'tide3'));
  assert(!validMarks({...first,marks:[0,41]},'tide2'));
  assert.equal(platform.cues.length,42);assert.equal(platform.bytes,weather.bytes);
  assert.notEqual(platform.sha,weather.sha);
  for(const {from,to,role,text} of platform.cues){
    assert(['郵差','館員','廣播','音效'].includes(role));
    assert(text.startsWith(role+'｜'));
    assert(from>=0&&to-from>805&&to<192000);
  }
  assert.equal(weather.cues.length,30);
  for(const {from,to,role,text} of weather.cues){
    assert(['郵差','氣象員'].includes(role));
    assert(text.startsWith(role+'｜'));
    assert(from>=0&&to-from>805&&to<192000);
  }
});
