import assert from 'node:assert/strict';
import test from 'node:test';
import {mixPlan,mixSrt,blendPcm,renderMix} from '../../os/air/mixdown.mjs';
import {trackNames} from '../../os/air/music.mjs';
const keys=Object.keys(trackNames);

test('WAV sample counts, contiguous cue clocks, short selections and subtitle midpoints',()=>{
  for(let n=1;n<=9;n++)for(const compact of [true,false])for(const fade of [0,2,4]){
    const plan=mixPlan(keys.slice(0,n),fade,compact);
    const seconds=n*48-(n-1)*fade;
    assert.equal(plan.bytes,44+seconds*(compact?48000:176400));
    assert.equal(plan.total,seconds*1000);
    assert.equal(plan.chapters.length,n);
    assert.equal(plan.chapters[0].from,0);
    assert.equal(plan.chapters.at(-1).to,plan.total);
    for(let i=1;i<n;i++){
      assert.equal(plan.chapters[i-1].to,plan.chapters[i].from);
      assert.equal(plan.chapters[i].from,((48-fade)*i+fade/2)*1000);
    }
  }
  assert.equal(mixSrt(mixPlan(['signal','rain'],4)),
    '1\r\n00:00:00,000 --> 00:00:46,000\r\n海岸訊號\r\n\r\n2\r\n00:00:46,000 --> 00:01:32,000\r\n雨巷散步\r\n\r\n');
  for(const fade of [-1,3,4.5,48,Infinity,null,'2'])assert.throws(()=>mixPlan(['rain'],fade));
  for(const tracks of [[],['rain','rain'],['constructor'],['unknown'],null])assert.throws(()=>mixPlan(tracks));
});

test('full scale stereo weights are complementary per frame and exactly meet the unmodified edges',()=>{
  const n=44100*4;
  const a=new Uint8Array(n*4+8),b=new Uint8Array(a.length);
  const first=new DataView(a.buffer),second=new DataView(b.buffer);
  for(let index=4;index<=n*4;index+=4){
    first.setInt16(index,32767,true);
    first.setInt16(index+2,-32768,true);
    second.setInt16(index,-32768,true);
    second.setInt16(index+2,32767,true);
  }
  const left=a.subarray(4,-4),right=b.subarray(4,-4);
  const same=blendPcm(left,left,2);
  assert.deepEqual(new Uint8Array(same),left);
  const view=new DataView(blendPcm(left,right,2));
  assert.equal(view.byteLength,4*n);
  let prior=32767;
  for(let index=0;index<view.byteLength;index+=4){
    const x=view.getInt16(index,true),y=view.getInt16(index+2,true);
    assert(x<=prior&&Math.abs(x+y+1)<=1);prior=x;
  }
  assert.equal(view.getInt16(0,true),32767);assert.equal(prior,-32768);
  assert.throws(()=>blendPcm(left,right.subarray(2),2));
  assert.throws(()=>blendPcm(left,right,3));
});

test('cancelling before the first render produces no progress and no file',async()=>{
  const state=new AbortController();state.abort();
  await assert.rejects(renderMix(mixPlan(['paper','signal']),{signal:state.signal,progress(){assert.fail();}}),{name:'AbortError'});
});
