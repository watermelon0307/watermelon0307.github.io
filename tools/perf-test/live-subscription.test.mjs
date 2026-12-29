// Exercise retry races without a UI clock. The browser test also checks
// the real /api/events route and the restored thread in Main.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const text=code.slice(code.indexOf('function ywLiveFeed()'),code.indexOf('function GjA()'));
const sources=[],delays=[],timers=new Map(),document=new EventTarget();
let tick=0,fail=true;
class Source extends EventTarget{
  constructor(url){
    super();
    assert.equal(url,'/api/events');
    if(fail){fail=false;throw Error('initial failure');}
    sources.push(this);
  }
  close(){this.closed=(this.closed||0)+1;}
  emit(type){this.dispatchEvent(new Event(type));}
}
const listen=runInNewContext(text+';ywLiveFeed()',{
  EventSource:Source,document,
  setTimeout(run,ms){delays.push(ms);timers.set(++tick,run);return tick;},
  clearTimeout(key){timers.delete(key);}
});
function next(){
  assert.equal(timers.size,1);
  const [key,run]=timers.entries().next().value;
  timers.delete(key);run();return sources.at(-1);
}
const hellos=[],seen=[];
const drop=listen(()=>{throw Error('broken consumer');});
const off=listen(()=>seen.push('main'),retry=>hellos.push(retry));
assert.deepEqual(delays,[1500]);
const one=next();
one.emit('hello');one.emit('hello');
assert.deepEqual(hellos,[true]);
const second=listen(()=>seen.push('os'),retry=>hellos.push(retry));
assert.deepEqual(hellos,[true,false]);
one.emit('error');one.emit('error');
assert.equal(one.closed,1);assert.deepEqual(delays,[1500,3000]);
const two=next();
one.emit('ev');one.emit('hello');one.emit('error');
assert.deepEqual(seen,[]);assert.equal(timers.size,0);
two.emit('hello');two.emit('ev');
assert.deepEqual(hellos,[true,false,true,true]);
assert.deepEqual(seen,['main','os']);
second();second();two.emit('ev');
assert.deepEqual(seen,['main','os','main']);
drop();off();
assert.equal(two.closed,1);assert.equal(timers.size,0);
const stop=listen(()=>seen.push('last'));
for (const delay of [1500,3000,6000,12000,24000,30000,30000]) {
  sources.at(-1).emit('error');assert.equal(delays.at(-1),delay);
  next().emit('hello');
}
sources.at(-1).emit('ev');sources.at(-1).emit('error');
assert.equal(delays.at(-1),1500);
document.dispatchEvent(new Event('yw:writer-paused'));
assert.equal(timers.size,0);
const count=sources.length;
listen(()=>{});stop();
assert.equal(sources.length,count);assert.equal(timers.size,0);
assert.deepEqual(seen,['main','os','main','last']);
console.log('✓ One local feed, initial failure, stale events, retry cap/reset, disposal and account retirement');

const Bus=runInNewContext(code.slice(code.indexOf('class RdA {'),code.indexOf('async function FdA('))+';RdA');
const bus=new Bus(), sender='role_a',conversationId='room_a';
const signal=(on,generation)=>bus.publish({type:'typing',conversationId,sender,on,generation,prompt:'private'});
signal(true,'g1');
signal(true);
signal(false,'old');
const state=()=>JSON.parse(JSON.stringify([...bus.typing.values()]));
assert.deepEqual(state(),[{conversationId,sender,generation:'g1',waiting:true}]);
const stream={id:'line_1',turnId:'turn_1'};
bus.publish({type:'message',generation:'g1',message:{conversationId,sender,...stream,kind:'text',content:'private',meta:{}}});
assert.deepEqual(state(),[{conversationId,sender,generation:'g1',waiting:false,stream}]);
signal(false,'g1');
assert.equal(bus.typing.size,0);
console.log('✓ Only active identifiers in the handshake. No prompt, draft or message content');
