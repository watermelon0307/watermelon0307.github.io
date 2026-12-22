import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../../os/quill/reel-model.mjs';
import {add,clips,unit,wave} from '../../os/quill/reel-mix.mjs';

const title=m.edit(m.create('港邊回聲'),'add',0,{...m.frame(null,'沿著渡口前進'),to:180});
const media=(n=1,ticks=50)=>({kind:'audio',hash:n.toString(16).padStart(64,'0'),ticks,bytes:10});
const segment=(start=0,track=0,n=1)=>({start,track,media:media(n),from:5,to:45,volume:80,fadeIn:3,fadeOut:6});
const v2=(...layers)=>({...title,format:m.layerFormat,layers});
const place=(...layers)=>m.normalize(v2(...layers));

test('the first and last layers opt a project in and back out, with a stable v1 export',()=>{
  assert.equal(title.format,'warmth.cut/1');
  const original=m.serialize(title);
  const s=m.addSound(title,media(),13);
  assert.equal(s.format,'warmth.cut/2');assert.equal(s.layers[0].start,13);
  assert.deepEqual(m.parse(m.serialize(s)),s);
  assert.equal(m.serialize(m.editSound(s,'delete',0)),original);
  assert.equal(m.serialize(title),original);
  assert.equal(m.subtitles(s),m.subtitles(title));
  assert.deepEqual(m.scenes(s),m.scenes(title));
  assert.deepEqual(m.layers(title),[]);
  for(const patch of [{layers:[]},{format:m.layerFormat},{format:'warmth.cut/3'},v2(),{...s,format:m.format}])
    assert.throws(()=>m.normalize({...title,...patch}));
});
test('four lanes, half-open intervals, fixed timing, trim and split with outer envelopes only',()=>{
  const input=place(segment(0,1),segment(40,1),segment(4,2));
  for(const start of [1,39,41,79]){
    assert.throws(()=>m.editSound(input,'append',0,segment(start,1)),/CUT_OVERLAP/);
  }
  const more=m.editSound(input,'append',0,segment(80,1));
  const split=m.editSound(more,'split',1,17);
  assert.deepEqual(split.layers.slice(1,3),[
    {...segment(40,1),to:22,fadeOut:0},
    {...segment(57,1),from:22,fadeIn:0}
  ]);
  assert.throws(()=>m.editSound(input,'split',1,36),/CUT_ENVELOPE/);
  assert.throws(()=>m.editSound(input,'split',0,2),/CUT_SPLIT/);
  assert.deepEqual(m.edit(input,'set',0,{from:0,to:3,caption:'縮短',volume:0,fit:'contain',fade:0}).layers,input.layers);
  assert.deepEqual(m.editSound(input,'duplicate',0).layers.at(-1),segment(40,3));
  assert.deepEqual(m.space(input,40,80,1),{track:1,start:80});
  const full=place(...[0,1,2,3].map(track=>({...segment(0,track),from:0,to:3000,media:media(8,3000),volume:0})));
  assert.throws(()=>m.addSound(full,media(),0),/CUT_NO_SPACE/);
});
test('forbid untrusted layer metadata, dishonest media aliases, out-of-range edits and hidden collisions',()=>{
  const a=segment(10);
  for(const patch of [{track:-1},{track:4},{track:'0'},{volume:101},{volume:60.5},{volume:null},
    {start:-1},{start:Infinity},{start:2998},{from:.5},{to:51},{from:44},{to:0},{fadeIn:39},{fadeOut:100},
    {fadeIn:-1},{media:null},{url:'file:///not-accepted'},{media:{...media(),filename:'a.wav'}},
    {media:{...media(),kind:'video'}},{media:{...media(),hash:media().hash.toUpperCase().replace('0','G')}}]){
    assert.throws(()=>place({...a,...patch}),JSON.stringify(patch));
  }
  const list=Array.from({length:m.maxLayers},(_,n)=>segment(40*n,1,n+2));
  assert.equal(m.assets(place(...list)).size,24);
  assert.throws(()=>place(...list,segment(1000)),/CUT_LAYERS/);
  assert.throws(()=>place(a,{...a,track:2,media:{...a.media,ticks:55}}));
  assert.throws(()=>place(...[0,1,2,3].map(n=>({...segment(0,n),media:{...media(n+1),bytes:m.maxFile}}))),/CUT_LIMIT/);
  const withMusic={...title,music:{media:media(),offset:7,start:14,volume:80}};
  assert.throws(()=>m.editSound(withMusic,'append',0,{...a,media:{...media(),bytes:9}}));
  assert.throws(()=>m.editSound(withMusic,'append',0,{...a,track:0,muted:true}));
  assert.throws(()=>m.editSound(place(a),'delete',1),/CUT_TRACK/);
  assert.equal(m.assets(place(a,segment(10,1))).size,1);
});
test('tenth-second fields preserve exact offsets and refuse empty or fractional ticks',()=>{
  const all=place(segment());
  const fields={track:'2',volume:'61',start:'7.2',from:'0.6',to:'4.3',fadeIn:'0.2',fadeOut:'1'};
  assert.deepEqual(m.formSound(all,'layer',0,fields).layers[0],
    {...segment(72,2),volume:61,from:6,to:43,fadeIn:2,fadeOut:10});
  assert.deepEqual(m.formSound(all,'layer',0,{...fields,from:'.6',to:'4.30',volume:'61.0',start:'7.200'}),
    m.formSound(all,'layer',0,fields));
  assert.equal(m.formSound(all,'layer-split',0,{at:'1.3'}).layers[1].start,13);
  for(const value of ['',undefined,'4.33','1e1','+1',' 1','70.99']){
    assert.throws(()=>m.formSound(all,'layer',0,{...fields,start:value}));
  }
});
test('trim windows silence excluded samples, ramps are asymmetric, only audible portions are mixed',()=>{
  const doc=place(segment(10),segment(10,1),segment(160,2),segment(222,3),{...segment(120,1),volume:0});
  const groups=clips(doc);
  assert.equal(groups.length,1);
  const parts=groups[0].segments;
  assert.deepEqual(parts.map(s=>s.wanted),[40,40,20]);
  const out=new Float32Array(m.duration(doc)*unit);
  const source=new Float32Array(50*unit).fill(-1);
  source.fill(.4,5*unit,45*unit);
  for(const part of parts)add(out,[source],part);
  const near=(n,v)=>assert(Math.abs(out[n]-v)<1e-5,out[n]+' at '+n);
  assert(!out.some(n=>n<0));
  near(10*unit,0);near(11.5*unit,.32);near(14*unit,.64);near(47*unit-1,.32);
  near(50*unit,0);near(125*unit,0);near(175*unit,.32*5/6-.32/(6*unit));
  near(180*unit-1,0);
  assert.equal(wave(out).size,44+out.length*2);
});
