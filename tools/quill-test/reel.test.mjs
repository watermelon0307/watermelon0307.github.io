import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as m from '../../os/quill/reel-model.mjs';

const video={kind:'video',hash:'1'.repeat(64),ticks:57,bytes:82000};
const audio={...video,kind:'audio',hash:'2'.repeat(64),ticks:150};
const photo={...video,kind:'photo',hash:'3'.repeat(64),ticks:m.limit};
const fresh=m.create('夜車');
let doc=m.edit(fresh,'add',0,{...m.frame(video,'夜行'),from:11,to:46,fade:5});
doc=m.edit(doc,'add',0,m.frame(photo,'早安 <彩虹>'));
doc=m.edit(doc,'add',0,m.frame(null,'到站'));
doc=m.edit(doc,'music',0,{media:audio,volume:30,start:10,offset:6});
test('one clock serves trim, ordering, captions, fades and split source offsets',()=>{
  assert.equal(m.duration(doc),95);
  const plan=m.scenes(doc);
  assert.equal(m.locate(plan,34.99).i,0);
  assert.equal(m.locate(plan,35).position,0);
  assert.equal(m.locate(plan,17).position,28);
  assert.throws(()=>m.locate(plan,95),/CUT_TRIM/);
  assert.deepEqual([0,2.5,8,32.5,35].map(t=>m.opacity(doc.clips[0],t)),[0,.5,1,.5,0]);
  const split=m.edit(doc,'split',0,15);
  assert.equal(m.duration(split),95);
  for(const [i,item] of split.clips.entries()){
    if(i===0)assert.deepEqual([item.from,item.to,item.fade],[11,26,0]);
    if(i===1)assert.deepEqual([item.from,item.to,item.fade],[26,46,0]);
  }
  const move=m.edit(split,'move',3,0);
  assert.equal(move.clips[0].caption,'到站');
  const copy=m.edit(move,'copy',1);
  assert.equal(m.assets(copy).size,3);
  assert.deepEqual(m.edit(copy,'remove',1),move);
  const srt=m.subtitles(doc);
  assert.match(srt,/00:00:03,500 --> 00:00:06,500\r\n早安 &lt;彩虹&gt;/);
  assert.equal(m.clock(2431),'04:03.1');
  assert.equal(doc.clips.length,3);
  assert.equal(fresh.clips.length,0);
  for(const i of [1,2]){
    const d=m.edit(doc,'split',i,7);
    assert.equal(m.duration(d),95);assert.equal(d.clips[i+1].from,0);
  }
});
test('decisions round trip without files, owner identity, active markup or URLs',()=>{
  const wire=m.serialize(doc);
  assert.deepEqual(m.parse(wire),doc);
  assert.doesNotMatch(wire,/file:|blob:|base64|owner|localStorage/);
  const item=doc.clips[0];
  for(const value of [{title:''},{format:'warmth.cut/2'},{sidecar:'anything'},{palette:'__proto__'},
    {canvas:'toString'},{canvas:['wide']},{title:'A\u202eB'},{title:'x'.repeat(49)},{clips:Array(49).fill(item)},
    {clips:[null]},{clips:[{...item,caption:'x\ny'}]},{clips:[{...item,caption:'a'.repeat(81)}]},
    {music:{...doc.music,media:video}},{music:{...doc.music,start:'5'}},{music:{...doc.music,offset:151}}])
    assert.throws(()=>m.parse(JSON.stringify({...doc,...value})),/CUT_/);
  for(const patch of [{hash:audio.hash},{kind:'image'},{ticks:0},{ticks:57.01},{ticks:3001},{hash:'a'},
      {bytes:0},{bytes:999999999},{url:'https://example.invalid'},{bytes:'100'}])
    assert.throws(()=>m.edit(doc,'add',0,{...item,media:{...video,...patch}}),/CUT_/);
  assert.throws(()=>m.parse('no data'),/CUT_/);
  assert.throws(()=>m.parse(' '.repeat(98305)),/CUT_/);
});
test('a cut cannot read beyond a source, a hard boundary or the shared budget',()=>{
  assert.throws(()=>m.edit(doc,'split',0,33),/CUT_TRIM/);
  assert.throws(()=>m.edit(doc,'move',0,-1),/CUT_TRIM/);
  const item=doc.clips[0];
  for(const patch of [{from:12.5},{from:12,to:14},{to:58},{fade:18},{volume:105},{volume:NaN},
    {media:null,from:0,volume:1},{media:null,from:0,caption:''},{from:-1},{from:44,to:9},{volume:-1},{fit:'stretch'}])
    assert.throws(()=>m.edit(doc,'add',0,{...item,...patch}),/CUT_/);
  const end=m.edit(fresh,'add',0,{...m.frame(null,'字卡'),to:3000});
  assert.equal(m.duration(end),3000);
  assert.throws(()=>m.edit(end,'copy',0),/CUT_LIMIT/);
  assert.throws(()=>m.normalize({...doc,clips:[0,1,2,3].map(i=>({...item,media:{
    ...video,hash:String(i+4).repeat(64),bytes:64*1024*1024}}))}),/CUT_LIMIT/);
  const changed=m.edit(doc,'settings',0,{title:'遠行',canvas:'tall',palette:'sea'});
  assert.equal(changed.title,'遠行');assert.equal(changed.canvas,'tall');
  assert.deepEqual(changed.clips,doc.clips);
});

import {add,clips,unit,wave,rate} from '../../os/quill/reel-mix.mjs';
import {mime} from '../../os/quill/reel-media.mjs';
test('sound starts and ends on selected frames, never using neighbouring samples',async()=>{
  const pcm=new Float32Array(unit*10),src=new Float32Array(unit*16).fill(-.8);
  src.fill(.5,2*unit,7*unit);
  add(pcm,[src,src],{start:3,offset:2,wanted:5,fade:1,volume:50});
  assert(pcm.every(x=>x>=0&&x<=.25));
  assert.equal(pcm[4*unit],.25);assert.equal(pcm[3.5*unit],.125);
  assert.equal(pcm[8*unit],0);
  assert(pcm.slice(0,unit*3).every(x=>!x)&&pcm.slice(unit*8).every(x=>!x));
  const a=clips(doc);assert.equal(a.length,1);assert.equal(a[0].media.kind,'audio');
  assert.equal(a[0].segments[0].wanted,85);
  const bytes=new DataView(await wave(pcm).arrayBuffer());
  assert.equal(bytes.getUint32(24,true),rate);
  assert.equal(bytes.getUint32(40,true),2*pcm.length);
  assert.equal(bytes.getInt16(44+8*unit,true),8192);
});
test('media type ignores extensions, text playlists and active content',()=>{
  for(const body of ['<svg>', '#EXTM3U','https://example.invalid/file.mp3','<html>']){
    for(const type of ['photo','video','audio'])assert.equal(mime(Buffer.from(body),type),'');
  }
  assert.equal(mime(Buffer.from('RIFFabcdWAVE'),'audio'),'audio/wav');
  assert.equal(mime(Buffer.from('RIFFabcdWEBP'),'audio'),'');
});
