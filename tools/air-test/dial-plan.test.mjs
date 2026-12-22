import assert from 'node:assert/strict';
import {storyList} from '../../os/air/letters.mjs';
import {trackNames,lengthMs} from '../../os/air/music.mjs';
import {dialBands,dialStep,dialAt,dialList,dialURL,dialHash,dialCaption} from '../../os/air/dial-plan.mjs';

const day=86400000,epoch=Date.UTC(2026,11,21);
const titles=Object.keys(trackNames).sort();
assert.equal(day%(titles.length*lengthMs),0);
assert.equal(day%(dialStep*3),0);
assert.equal(dialStep,storyList()[0].total+6*lengthMs);
for(const n of [-14124,-1,0,1,2,3,15000]){
  const begin=epoch+n*day;
  for(const band of Object.keys(dialBands)){
    let prior='',stories=0;
    for(let ms=begin;ms<begin+day;){
      const rotation=dialList(band,ms,band==='sun'?9:7);
      assert.deepEqual(rotation[0],dialAt(band,ms));
      const heard=[];
      for(const item of rotation){
        assert.equal(item.start,ms);
        assert.notEqual(item.title,prior);
        assert.deepEqual(item,dialAt(band,item.end-1));
        assert.deepEqual(item,dialAt(band,ms+3757));
        if(item.track){
          assert.equal(item.end-ms,lengthMs);
          assert.equal(dialCaption(item,ms),'');
          heard.push(item.track);
        }else{
          assert.equal(band,'tide');
          assert.equal(item.story,storyList()[stories++%3]);
          assert.equal(ms%dialStep,0);
          assert.equal(item.end-ms,item.story.total);
          assert(dialCaption(item,ms));
          assert.equal(dialCaption(item,item.end),'');
          for(const {from,to,text} of item.story.cues){
            assert.equal(dialCaption(item,ms+from),text);
            assert.equal(dialCaption(item,ms+to-1),text);
          }
        }
        prior=item.title;
        ms=item.end;
      }
      assert.equal(new Set(heard).size,heard.length);
      if(band==='sun')assert.deepEqual(heard.sort(),titles);
      assert(ms<=begin+day);
    }
    assert.equal(stories,band==='sun'?0:180);
    assert.notEqual(prior,dialAt(band,begin+day).title);
    assert.equal(dialHash(new URL(dialURL(band)).hash),band);
  }
}
for(const bad of ['#station=tide&uid=1','#station=TIDE','tide','#station=__proto__','',null]){
  assert.equal(dialHash(bad),'sun');
}
for(const key of ['constructor','__proto__','','sun&uid=me',null,[]]){
  assert.equal(dialURL(key),null);
  assert.throws(()=>dialAt(key,epoch),RangeError);
}
for(const bad of [-Infinity,NaN,'3',.5,Number.MAX_SAFE_INTEGER]){
  assert.throws(()=>dialAt('sun',bad),RangeError);
}
assert.throws(()=>dialList('sun',epoch,500),RangeError);
console.log('Two clock channels verified across seven full days, 1260 stories, all cue boundaries and every transition');
