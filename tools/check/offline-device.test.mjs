// Fake the HTTP connection and worker only. Keep the actual decision and deadlines.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script=readFileSync(new URL('../../os/device-page.js',import.meta.url),'utf8');
const helper=script.slice(script.indexOf('  function localShortcuts('),script.indexOf('  function refreshShortcuts('));
assert.match(helper,/function checkShortcuts\(/);

function fixture({online=true,worker=true,answer=true,status=200,abort=true}={}){
  const timeouts=new Map(),calls=[],messages=[];
  let closed=0;
  class Channel {
    constructor(){
      this.port1={close(){closed++;}};
      this.port2={other:this.port1,close(){closed++;}};
    }
  }
  const ctrl={
    postMessage(request,[port]){
      messages.push(JSON.parse(JSON.stringify(request)));
      if(answer==='silent')return;
      if(answer==='error')throw Error('Worker closed');
      if(answer==='malformed')return port.other.onmessageerror();
      port.other.onmessage({data:answer});
    }
  };
  const navigator={onLine:online};
  if(worker==='blocked')Object.defineProperty(navigator,'serviceWorker',{get(){throw Error('Storage denied');}});
  else if(worker)navigator.serviceWorker={controller:ctrl};
  const check=vm.runInNewContext(helper+'\ncheckShortcuts',{
    navigator, AbortController:abort?AbortController:undefined, MessageChannel:Channel,
    setTimeout(fn,ms){timeouts.set(ms,fn);return ms;},
    clearTimeout(id){timeouts.delete(id);},
    fetch(url,opts){
      calls.push({url,opts});
      if(status==='manual')return new Promise(()=>{});
      if(status==='error')throw Error('Disconnected');
      if(status==='reject')return Promise.reject(Error('Disconnected'));
      return {ok:status>=200&&status<300,status};
    }
  });
  return {
    check, calls,
    async expire(ms){
      await new Promise(resolve=>setImmediate(resolve));
      assert.ok(timeouts.has(ms),'missing timeout '+ms);
      timeouts.get(ms)();
    },
    verify(network,local){
      assert.equal(calls.length,network);
      for(const {url,opts} of calls){
        assert.equal(url,'Shortcuts.html');
        assert.equal(opts.method,'HEAD');
        assert.equal(opts.cache,'no-store');
      }
      assert.deepEqual(messages,local?[{type:'yw-shortcuts-ready'}]:[]);
      assert.equal(closed,answer==='error'?2:local);
      assert.equal(timeouts.size,0);
    }
  };
}

for(const [status,expected,local] of [[200,true,0],[404,false,0],[403,false,0],[500,true,1],
  [503,true,1],['error',true,1],['reject',true,1]]){
  test('online probe '+status,async()=>{
    const probe=fixture({status});
    assert.equal(await probe.check(),expected);
    probe.verify(1,local);
  });
}
for(const answer of [true,false,'true',1,'error','malformed','silent']){
  test('offline worker reply '+JSON.stringify(answer),async()=>{
    const probe=fixture({online:false,answer});
    const response=probe.check();
    if(answer==='silent')await probe.expire(1000);
    assert.equal(await response,answer===true);
    probe.verify(0,1);
  });
}
for(const abort of [true,false]){
  test('bounded probe, abort support '+abort,async()=>{
    const probe=fixture({status:'manual',abort});
    const response=probe.check();
    await probe.expire(1500);
    assert.equal(await response,true);
    assert.equal(probe.calls[0].opts.signal?.aborted,abort||undefined);
    probe.verify(1,1);
  });
}
for(const worker of [false,'blocked']){
  test('a local native site can reply without a worker '+worker,async()=>{
    const probe=fixture({worker,online:false});
    assert.equal(await probe.check(),true);
    probe.verify(1,0);
    const lost=fixture({worker,online:false,status:'reject'});
    assert.equal(await lost.check(),false);
    lost.verify(1,0);
  });
}
