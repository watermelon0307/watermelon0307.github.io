import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readTake,renderWithTakes,takeSection} from '../../os/air/voiceover.mjs';
import {programme} from '../../os/air/program-file.mjs';
import {wavFormat} from '../../os/air/wav.mjs';

function voice(rate=24000,channels=1,ms=500,hz=380){
  const frames=Math.round(rate*ms/1000);
  const data=new DataView(new ArrayBuffer(44+frames*channels*2));
  new Uint8Array(data.buffer).set(new Uint8Array(wavFormat(true).header(ms)));
  data.setUint32(4,data.byteLength-8,true);data.setUint32(40,data.byteLength-44,true);
  data.setUint16(22,channels,true);data.setUint32(24,rate,true);data.setUint32(28,rate*channels*2,true);
  data.setUint16(32,channels*2,true);
  for(let i=0;i<frames;i++)for(let k=0;k<channels;k++)
    data.setInt16(44+2*(channels*i+k),Math.round(15000*Math.sin(2*Math.PI*i*hz*(k+1)/rate)),true);
  return new Blob([data.buffer]);
}
const fails=(input,code,ms=3500)=>assert.rejects(readTake(input,ms),{code});
test('Parse strict PCM WAV before use and retain only sample frames',async()=>{
  const raw=voice(44100,2);
  const copy=new Uint8Array(await raw.arrayBuffer());
  const wrapped=new Uint8Array(copy.length+12);
  wrapped.set(copy.subarray(0,36));
  wrapped.set([74,85,78,75,3,0,0,0,88,89,90,0],36); // odd JUNK chunk, aligned
  wrapped.set(copy.subarray(36),48);
  new DataView(wrapped.buffer).setUint32(4,wrapped.length-8,true);
  const result=await readTake(new Blob([wrapped]),3500);
  assert.equal(result.ms,500);
  assert.equal(result.rate,44100);
  assert.equal(result.channels,2);
  assert.equal(result.pcm.size,raw.size-44);
  assert.deepEqual(await result.pcm.arrayBuffer(),await raw.slice(44).arrayBuffer());
  await fails(new Blob(['bad']),'format');
  await fails(raw.slice(0,500),'format');
  await fails({size:16777217,arrayBuffer(){throw Error('should not load');}},'large');
  for(const p of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
    const bytes=copy.slice();bytes[p]^=63;
    await fails(new Blob([bytes]),'format');
  }
  await fails(voice(8000,1,10),'short');
  await fails(voice(24000,1,3501),'long');
  await fails(voice(24000,1,300,0),'silent');
  await fails(voice(96000),'format');
});
const timeline=programme({title:'私密測試',parts:[{text:'開場',score:''},{text:'旁白時間',score:''}]});
const track=(take,delay=200)=>new Map([[1,{take,delay,under:35}]]);
test('Voice-only episode keeps the time axis, fades the take, preserves silent regions and both channels',async()=>{
  for(const rate of [8000,24000,44100,48000])for(const compact of [false,true]){
    const src=await readTake(voice(rate,2),3500);
    const file=await renderWithTakes(timeline,track(src),{compact});
    const format=wavFormat(compact);
    const samples=new DataView(await file.arrayBuffer());
    assert.equal(samples.byteLength,44+format.bytes(7000));
    assert.equal(samples.getUint32(24,true),format.rate);
    assert.equal(samples.getUint16(22,true),format.channels);
    assert.equal(samples.getUint32(40,true),format.bytes(7000));
    let active=0,max=0,stereo=0;
    for(let n=0;n<format.rate*7;n++){
      const p=44+n*format.stride;
      const value=samples.getInt16(p,true);
      if(value){
        active++;
        assert(n>format.rate*3.7&&n<format.rate*4.2);
        max=Math.max(max,Math.abs(value));
      }
      if(!compact&&samples.getInt16(p+2,true)!==value)stereo++;
    }
    assert(max>11000&&max<=15100);
    assert(active>format.rate*.47);
    if(!compact)assert(stereo>format.rate*.47);
  }
});
test('Reject overrun and stale layers, recover cancellation with a fresh mix',async()=>{
  const take=await readTake(voice(),3500);
  const before=JSON.stringify(timeline);
  await assert.rejects(renderWithTakes(timeline,track(take,3001)),{code:'long'});
  await assert.rejects(renderWithTakes(timeline,new Map([[5,track(take).get(1)]])),{code:'duration'});
  const job=new AbortController();
  await assert.rejects(renderWithTakes(timeline,track(take),{signal:job.signal,progress(){job.abort();}}),{name:'AbortError'});
  assert.equal((await renderWithTakes(timeline,track(take,3000))).size,44+7*48000);
  assert.equal(JSON.stringify(timeline),before);
});

test('The four optional narrated takes match the original transcript and fit their episodes',async()=>{
  const read=f=>readFile(new URL('../../docs/'+f,import.meta.url));
  const timeline=programme(JSON.parse(await read('angel-fm-example.fm.json')));
  const hashes=[
    '73cbb646e54aad01f867f000797741d712ed5b91e82dbd0471937cb19df4cdfe',
    'f91026eeaebda804694d8f7fb965fc8ee5e6e780ea602c5d106bd296a485deda',
    'fce5374cec3bddffbdbb5be552af4f7112d12ce0e9f682d987ee7fe56358b1ac',
    'f5bb579dd7594dd9e6098c0d191d93a22ad21f5a15eaea3463cff38b3107aca5'
  ];
  const cues=(await read('angel-fm-story.srt')).toString().trim().split(/\r?\n\r?\n/).map(block=>{
    const [,range,line]=block.split(/\r?\n/);
    const [from,to]=range.split(' --> ').map(stamp=>Date.parse('1970-01-01T'+stamp.replace(',','.')+'Z'));
    return {from,to,line};
  });
  assert.equal(cues.length,12);
  assert.equal(timeline.chapters.length,4);
  for(const c of timeline.chapters){
    const input=await read('angel-fm-takes/letter-'+(c.i+1)+'.wav');
    assert.equal(createHash('sha256').update(input).digest('hex'),hashes[c.i]);
    const take=await readTake(new Blob([input]),c.to-c.from);
    assert.equal(take.rate,24000);assert.equal(take.channels,1);
    assert.equal(input.length,44+take.pcm.size);
    const lines=cues.filter(m=>m.from>=c.from&&m.to<=c.to);
    assert.equal(lines.length,3);
    assert.equal(lines.map(m=>m.line).join(''),c.text);
    const data=new DataView(await take.pcm.arrayBuffer());
    for(const {from,to} of lines){
      let peak=0;
      for(let i=(from-c.from)*24;i<Math.min(take.frames,(to-c.from)*24);i++)
        peak=Math.max(peak,Math.abs(data.getInt16(i*2,true)));
      assert(peak>3000&&peak<31000);
    }
  }
});

test('Chapter rehearsal starts at the voice cue and has exactly the same samples as the final file',async()=>{
  const clip=await readTake(voice(44100,2,670),3500);
  const layers=track(clip,2200);
  layers.set(0,{take:await readTake(voice(16000,1,950,510),3500),delay:500,under:60});
  const saved=JSON.stringify(timeline);
  const second=takeSection(timeline,1,layers.get(1));
  assert.equal(second.entry,2200);assert.equal(second.cue,1200);
  assert.equal(second.index,1);assert.equal(second.item.total,3500);
  assert.equal(second.item.chapters.length,1);
  assert.equal(second.item.chapters[0].text,timeline.chapters[1].text);
  assert.equal(second.item.chapters[0].from,0);
  assert.deepEqual([...second.takes.keys()],[0]);
  assert.equal(takeSection(timeline,0,layers.get(0)).cue,0);
  for(const compact of [true,false]){
    const all=await renderWithTakes(timeline,layers,{compact});
    const excerpt=await renderWithTakes(second.item,second.takes,{compact});
    const start=44+wavFormat(compact).bytes(3500);
    assert.equal(excerpt.size,start);
    assert.deepEqual(await all.slice(start).arrayBuffer(),await excerpt.slice(44).arrayBuffer());
  }
  assert.equal(JSON.stringify(timeline),saved);
  for(const key of [-1,'0',2,NaN])assert.throws(()=>takeSection(timeline,key,layers.get(1)));
  assert.throws(()=>takeSection(timeline,1));
  const job=new AbortController();
  job.abort();
  await assert.rejects(renderWithTakes(second.item,second.takes,{signal:job.signal}),{name:'AbortError'});
});
