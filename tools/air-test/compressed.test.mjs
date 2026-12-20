import {strict as assert} from 'node:assert';
import test from 'node:test';
import {compressedClip,clipWindow} from '../../os/air/compressed.mjs';
import {encode,duration,samples} from './encoded-samples.mjs';

test('Reject unsupported input before invoking a native decoder',()=>{
  for(const b of [new Uint8Array(),new Uint8Array(4096),Buffer.from('ID3'),Buffer.from('http://127.0.0.1/a.mp3')])
    assert.throws(()=>compressedClip(new Uint8Array(b),5000),{code:'format'});
});

for(const row of samples)test('Frames '+JSON.stringify(row),()=>{
  const data=encode(row);
  assert(data.includes('private audio metadata'));
  const src=new Uint8Array(data);
  const info=compressedClip(src,duration);
  assert.equal(info.channels,row.channels);
  assert.equal(info.rate,row.rate);
  assert.equal(info.frames,duration*row.rate/1000);
  assert.equal(info.kind,row.ext.toUpperCase());
  assert(!Buffer.from(info.body).includes('private audio metadata'));
  assert.throws(()=>compressedClip(src,duration-1),{code:'long'});
  assert.throws(()=>compressedClip(src.slice(0,-5),duration));
  assert.deepEqual(clipWindow(info,info.frames),{start:0,frames:info.frames});
  assert.deepEqual(clipWindow(info,info.raw),{start:info.trim,frames:info.frames});
  assert.throws(()=>clipWindow(info,info.raw*2),{code:'decode'});
  if(info.kind==='M4A'){
    assert.deepEqual(clipWindow(info,info.raw-info.block),{start:info.trim-info.block,frames:info.frames});
    for(const box of ['mdat','mp4a','soun','stsz','stco','stsc','url ']){
      const i=data.indexOf(box);assert(i>0);
      const copy=src.slice();
      copy[i]=0;
      assert.throws(()=>compressedClip(copy,duration),{code:'format'});
    }
    const external=src.slice();
    external[data.indexOf('url ')+7]=0;
    assert.throws(()=>compressedClip(external,duration),{code:'format'});
  }else{
    assert.deepEqual(clipWindow(info,info.raw+info.block),{start:info.trim+info.block,frames:info.frames});
  }
});
