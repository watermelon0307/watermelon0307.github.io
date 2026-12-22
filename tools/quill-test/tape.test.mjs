import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {checkInfo,checkShelf,rate,limit,encode,decode,pack,unpack,sizeOf,seconds,dimensions,rgb565,pixels,audio} from '../../os/quill/tape.mjs';
import {record,importMedia} from '../../os/quill/take-source.mjs';
const id=randomUUID(),now=new Date().toISOString(),until=new Date(Date.parse(now)+86400000).toISOString();
const item={id,mine:true,path:'line.1.12',revision:2,at:now,frames:8,shape:'wide',sound:true,marks:[]};
const shelf={v:1,mode:'video',own:'video',peer:'video',items:[item],now,until};
const doc={tick:3,samples:shelf};
const rejected=fn=>assert.throws(fn,/LINK_STUDIO_INPUT/);
const solid=(r,g,b)=>{
  const data=new Uint8ClampedArray(4*pixels);
  for(let i=0;i<data.length;i+=4)data.set([r,g,b,255],i);
  return rgb565(data);
};
test('PCM speed, signed 16-bit clipping, frame limits and frame timing on the wire',()=>{
  for(const hz of [8000,16000,44100,48000,96000]){
    const pcm=Float32Array.from({length:hz*7},(_,i)=>[0,.5,1,1.25,-.5,-1][Math.floor(i/hz)]??.25);
    const tape=pack(pcm,hz,[],'audio'),values=audio(tape);
    assert.equal(tape.frames,limit);assert.equal(tape.data.length,192000);
    assert.equal(values.length,96000);
    const points=[0,.5,1,1,-.5,-1];
    for(let i=0;i<points.length;i++)assert(Math.abs(values[i*rate]-points[i])<.0001);
    const row={...item,path:'text.119',frames:48,shape:'audio'};
    const reply={id,bytes:encode(tape),tick:3,until};
    assert.deepEqual(decode(row,reply,doc),tape);
  }
  assert.equal(pack(new Float32Array(8000),rate,[],'audio').frames,4);
  assert.throws(()=>pack(new Float32Array(7999),rate,[],'audio'),/TAKE_SHORT/);
  assert.throws(()=>pack(null,0,[null,null,null],'wide'),/TAKE_SHORT/);
  for(const f of [2.5,3,49,NaN,Infinity])rejected(()=>sizeOf({...item,frames:f}));
  rejected(()=>sizeOf({...item,shape:'audio',sound:false}));
  assert.deepEqual([0,1,2,3,4,5,6,7,8].map(seconds),['0.0','0.125','0.25','0.375','0.5','0.625','0.75','0.875','1.0']);
});
test('all orientations, silent video and maximum size round trip with independent frame data',()=>{
  assert.deepEqual(dimensions('tall'),[90,160]);
  assert.deepEqual(dimensions('wide'),[160,90]);
  const colors=[[255,0,0],[0,255,0],[0,0,255],[255,255,255],[31,142,203]];
  const images=colors.map(c=>solid(...c));
  for(const sound of [false,true])for(const shape of ['tall','wide'])for(const frameCount of [4,5,48]){
    const pcm=sound?new Float32Array(rate*7).fill(-.5):null;
    const frames=Array.from({length:frameCount},(_,i)=>images[i%images.length]);
    const tape=pack(pcm,rate,frames,shape);
    const row={...item,frames:frameCount,shape,sound};
    assert.equal(tape.data.length,sizeOf(row));
    const bytes=encode(tape);
    const out=decode(row,{id,tick:3,until,bytes},doc);
    assert.deepEqual(out,tape);
    if(sound)assert.equal(audio(tape)[0],-.499969482421875);
    else assert.equal(audio(tape),null);
    const rgba=new Uint8ClampedArray(pixels*4);
    for(let i=0;i<frameCount;i++){
      unpack(out,i,rgba);
      const color=colors[i%images.length];
      for(let k=0;k<3;k++)assert(Math.abs(rgba[rgba.length-4+k]-color[k])<=8);
      assert.equal(rgba[3],255);
    }
    rejected(()=>unpack(out,frameCount,rgba));
    rejected(()=>unpack({...out,data:out.data.slice(1)},0,rgba));
    if(sound&&frameCount===48)assert.equal(bytes.length,2099200);
  }
});
test('malformed, oversized, renamed and stale media replies never reach a preview',()=>{
  const bytes=encode({...item,data:new Uint8Array(sizeOf(item))});
  for(const edit of [{id:randomUUID()},{until:now},{tick:2},{bytes:bytes.slice(1)},{bytes:'!'+bytes.slice(1)},{bytes:bytes+'AA=='}])
    rejected(()=>decode(item,{id,tick:3,until,bytes,...edit},doc));
  rejected(()=>encode({...item,data:new Uint8Array(3)}));
  rejected(()=>pack(null,0,Array(4).fill(new Uint8Array(3)),'wide'));
  rejected(()=>rgb565([1,2,3,4]));
  rejected(()=>audio({...item,data:new Uint8Array(4000)}));
  for(const path of ['line.3.0.1','text.-1','text.01','name','https://example.org','line.1.00',null])
    rejected(()=>checkInfo({...item,path}));
});
test('only a mutual scope and valid clock can expose a shelf. No implicit recording field',()=>{
  assert.equal(checkShelf(shelf),shelf);
  const idle={...shelf,peer:'off',mode:'off',items:[]};
  checkShelf(idle);checkShelf({...idle,own:'off',until:null});
  checkShelf({...shelf,peer:'audio',mode:'audio',items:[{...item,shape:'audio'}]});
  for(const invalid of [{v:2},{peer:'off'},{mode:'audio'},{mode:'audio',peer:'audio'},{bytes:'AA=='},
    {mode:'off',own:'off',peer:'off',items:[]},{until:null},{until:new Date(Date.parse(until)+2000).toISOString()},
    {items:[item,{...item,id:randomUUID()}]},{items:[item,{...item,mine:false}]},
    {items:[{...item,metadata:'name'}]},{items:[{...item,marks:[{frame:8,mine:true,note:'keep'}]}]}])
    rejected(()=>checkShelf({...shelf,...invalid}));
});
test('one marker at the same position per writer, eight per writer and no framing marks on audio',()=>{
  const own=Array.from({length:8},(_,frame)=>({frame,note:'keep',mine:true}));
  const both=[...own,...own.map(m=>({...m,mine:false}))];
  checkInfo({...item,marks:both});
  for(const marks of [[...own,own[0]],[...own,{...own[0],frame:8}],[{...own[0],note:'custom'}],
    [{...own[0],value:'secret'}],[{...own[0],note:'framing'}]])
    rejected(()=>checkInfo({...item,shape:'audio',frames:12,marks}));
});
test('cancellation during the permission prompt stops a late grant immediately',async t=>{
  let resolve,stops=0,opened=0;
  const getUserMedia=options=>{
    assert.equal(options.audio,false);
    opened++;
    return new Promise(done=>{resolve=done;});
  };
  const before=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia}}});
  t.after(()=>{if(before)Object.defineProperty(globalThis,'navigator',before);else delete globalThis.navigator;});
  for(const abort of [false,true]){
    const ctl=new AbortController(),stream={getTracks:()=>[{stop(){stops++;}}]};
    const input={sound:false,video:true,signal:ctl.signal,preview:{pause(){}},progress:assert.fail};
    const job=record(input);
    if(abort)ctl.abort();else job.finish();
    await assert.rejects(job.done,/RETIRED/);
    resolve(stream);
    await new Promise(r=>setImmediate(r));
    assert.equal(stops,opened);
    if(abort)assert.throws(()=>record(input),/RETIRED/);
  }
  assert.equal(opened,2);assert.equal(stops,2);
});
test('unsupported or oversized local files fail before opening any URL or reading samples',async()=>{
  const ctl=new AbortController();
  for(const file of [{size:12*1024*1024+1,type:'audio/wav'},{size:0,type:'audio/wav'},
    {size:400,type:'text/html'},{size:400,type:'video/webm'},{size:400,type:'audio/vndXwave'}])
    await assert.rejects(importMedia(file,false,ctl.signal,assert.fail),/TAKE_FILE/);
  ctl.abort();
  await assert.rejects(importMedia(null,true,ctl.signal,assert.fail),/RETIRED/);
});
