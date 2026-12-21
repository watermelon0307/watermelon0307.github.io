import {test} from 'node:test';
import assert from 'node:assert/strict';
import {storyList} from '../../os/air/letters.mjs';
import {repeatSpan,nearestLine,markedSpans} from '../../os/air/repeat.mjs';

test('Use exact original cue boundaries, including adjacent cues and the last voice of each episode',()=>{
  for(const {cues,total} of storyList()){
    assert.equal(nearestLine(cues,0),0);
    assert.equal(nearestLine(cues,total),cues.length-1);
    for(const [i,a] of cues.entries()){
      assert.equal(nearestLine(cues,a.from),i);
      assert.equal(nearestLine(cues,a.to-1),i);
      for(let j=i;j<cues.length;j++){
        for(const count of [1,2,3,5])for(const gap of [0,2,5]){
          const plan=repeatSpan(cues,i,j,count,gap);
          assert.deepEqual(plan,{from:a.from,to:cues[j].to,count,gap:gap*1000});
        }
      }
    }
  }
});
test('Reject reversed ranges, unsupported counts and out-of-episode positions',()=>{
  const c=storyList()[0].cues;
  for(const args of [[1,0,1,0],[-1,2,1,0],[0,c.length,3,2],[1,1.2,5,5],[1,1,0,0],[1,1,10,2],[1,1,1,-1],[1,1,1,20]])
    assert.equal(repeatSpan(c,...args),null);
});

test('The queue accepts only ascending in-range markers. Skip every unmarked cue between the picks',()=>{
  for(const s of storyList()){
    const c=s.cues,last=c.length-1;
    assert.deepEqual(markedSpans(c,[0,2,last],2,5),[0,2,last].map(i=>({from:c[i].from,to:c[i].to,count:2,gap:5000})));
    for(const invalid of [null,[],[1,1],[4,9,3],[0,2,c.length],['1'],[1.1],[-1]])
      assert.equal(markedSpans(c,invalid,2,5),null);
  }
});
