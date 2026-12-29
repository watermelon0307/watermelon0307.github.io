// Exercise the actual transport in isolation. No real timers or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const fragment=source.slice(source.indexOf('function ywRenderWakeup('),source.indexOf('var M = fU()'));
function scenario(fault){
  const timers=new Map(),pairs=[],posted=[];
  let delivered=0,serial=0;
  class PortPair {
    constructor(){
      if(fault==='create')throw Error('port not available');
      pairs.push(this);
      this.port1={close(){this.closed=true;}};
      this.port2={close(){this.closed=true;},postMessage:()=>{
        if(fault==='send')throw Error('closed');
        posted.push(this.port1.onmessage);
      }};
    }
  }
  const create=vm.runInNewContext(fragment+';ywRenderWakeup',{MessageChannel:PortPair});
  const notify=create(()=>delivered++,(fn,ms)=>{
    timers.set(++serial,{fn,ms});
    assert.equal(timers.size,1);
    return serial;
  },id=>timers.delete(id));
  return {notify,pairs,timers,posted,get delivered(){return delivered;},tick(ms){
    const [token,{fn,ms:actual}]=timers.entries().next().value;
    assert.equal(actual,ms);
    timers.delete(token);
    fn();
  }};
}
test('normal renders reuse a port and leave no timers',()=>{
  const s=scenario();
  for(let i=0;i<10000;i++){
    s.notify();
    s.notify();
    assert.equal(s.posted.length,1);
    s.posted.shift()();
    assert.equal(s.timers.size,0);
  }
  assert.equal(s.delivered,10000);
  assert.equal(s.pairs.length,1);
});
test('a late port cannot consume a replacement wake-up',()=>{
  const s=scenario();
  s.notify();
  const late=s.posted.shift();
  s.tick(450);
  assert.equal(s.pairs[0].port1.closed&&s.pairs[0].port2.closed,true);
  s.notify();
  late();
  assert.equal(s.delivered,1);
  assert.equal(s.timers.size,1);
  s.posted.shift()();
  assert.equal(s.delivered,2);
  s.notify();
  s.tick(450);
  s.notify();
  assert.equal(s.pairs.length,3,'delivered wake-up must reset the failure count');
  s.tick(450);
  s.notify();
  s.tick(0);
  assert.equal(s.pairs.length,3);
  assert.equal(s.delivered,5);
  assert.equal(s.timers.size,0);
});
for(const fault of ['create','send'])test(fault+' failure never re-enters render',()=>{
  const s=scenario(fault);
  for(let i=0;i<20;i++){
    s.notify();
    assert.equal(s.delivered,i);
    s.tick(0);
  }
  assert.equal(s.delivered,20);
  assert.equal(s.timers.size,0);
  assert.equal(s.pairs.length,fault==='create'?0:2);
});
