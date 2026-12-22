import test from 'node:test';
import assert from 'node:assert/strict';
import {dialPoint} from '../../os/air/dial-point.mjs';
import {Receiver} from '../../os/air/dial-engine.mjs';

const now=Date.now(),fresh={band:'tide',ms:null,minutes:24,volume:64,until:null};
test('accept just one station and primitive controls',()=>{
  for(const band of ['sun','tide'])for(const minutes of [0,8,24,48]){
    const point={...fresh,band,minutes,ms:now-1,until:minutes?now+60000: null};
    assert.deepEqual(dialPoint({...point,room:'unrelated',name:'test',tracks:['signal'],
      url:'https://example.invalid',extra:()=>{}},now),point);
  }
  for(const alter of [
    {ms:NaN},{ms:0},{ms:now+2000},{ms:now-86400001},{ms:'0'},{band:['sun']},{band:'__proto__'},
    {band:'tide#x'},{band:'toString'},{volume:101},{volume:-1},{volume:'64'},{volume:.56},
    {until:now},{until:now+24*60000+9},{until:Infinity},{until:'x'},{minutes:0,until:now+1},
    {minutes:2},{minutes:'8'},{minutes:false}
  ])assert.throws(()=>dialPoint({...fresh,...alter},now));
  assert.throws(()=>dialPoint(null));
});
test('time spent paused counts toward a minute alarm, even after changing windows',()=>{
  const radio=new Receiver({paint(){},visible:()=>true});
  radio.accept(dialPoint({...fresh,ms:now-7000,until:now+55000}));
  radio.run={anchor:radio.held,since:null};radio.arm();
  const first=radio.point();
  assert(first.until<=now+55001&&first.ms===now-7000);
  radio.pause();
  assert(radio.left()>0&&radio.left()<=55000);
  const follow=new Receiver({paint(){},visible:()=>true});
  follow.accept(dialPoint(radio.point()));
  follow.run={anchor:null};follow.arm();
  assert(follow.left()<=55000);
  follow.pause();
  follow.cap.wall=Date.now()-1;
  follow.display();
  assert.equal(follow.status,'finished');
  assert.equal(follow.held,null);
  assert.equal(follow.left(),0);
  radio.change('tide');
  assert.equal(radio.left(),0);
  radio.destroy();follow.destroy();
});
