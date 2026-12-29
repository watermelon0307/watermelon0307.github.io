import assert from 'node:assert/strict';

export async function verifyVisit(frame,select) {
  await frame.evaluate(()=>{
    const send=WOS.api;
    window.visitProbe={reads:[],settle:()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))};
    WOS.api=async function(path,opts) {
      if (!path.endsWith('/burst') || opts?.body) return send.apply(this,arguments);
      const hit={path,signal:opts?.signal};
      visitProbe.reads.push(hit);
      if (path.includes('/room_3/') && !visitProbe.unavailable) {
        visitProbe.unavailable=true;
        throw Object.assign(Error('暫時讀不到'),{status:503});
      }
      const result=await send.apply(this,arguments);
      if (path.includes('/room_2/')) await new Promise(resolve=>{hit.release=resolve;});
      hit.done=true;
      return result;
    };
  });
  const enter=async n=>{
    await select(frame,n);
    await frame.waitForFunction(()=>{
      const i=WOS.instance();
      return WOS.chatScroll.readyFor(i.state.who) && i.__threadLoaded(i.state.who);
    });
    await frame.evaluate(()=>visitProbe.settle());
  };
  await enter(1);
  const before=await frame.evaluate(async()=>{
    const i=WOS.instance();
    const count=()=>i.renderVals().msgs.filter(v=>v.xlCls==='xm-rise').length;
    const load=count();
    const added=await i.__loadOlder(i.state.who);
    await visitProbe.settle();
    const old=i.renderVals().msgs.slice(0,added).filter(v=>v.xlCls==='xm-rise').length;
    i.setState({view:'inbox'});
    await visitProbe.settle();
    return {load,old,added};
  });
  await frame.waitForFunction(()=>WOS.instance().state.view==='inbox');
  await enter(1);
  const after=await frame.evaluate(async()=>{
    const i=WOS.instance();
    for(let n=0;n<10;n++)i.renderVals();
    await visitProbe.settle();
    return visitProbe.reads.map(r=>r.path.split('/')[3]);
  });
  console.log('history animation, re-entry reads',before,after);
  assert.equal(before.added,40);
  assert.deepEqual(after,['room_1','room_1'],'returning from the inbox refreshes the same room only once');
  assert.equal(before.load,0,'the initial page should never play arrival animations');
  assert.equal(before.old,0,'history is not an incoming message');
  await enter(2);
  await frame.waitForFunction(()=>!!visitProbe.reads[2]?.release);
  await enter(3);
  await frame.waitForFunction(()=>visitProbe.reads[4]?.done);
  const stop=await frame.evaluate(async()=>{
    const old=visitProbe.reads[2];
    old.release();
    await visitProbe.settle();
    return {stopped:old.signal?.aborted,rooms:visitProbe.reads.map(r=>r.path.split('/')[3])};
  });
  assert.deepEqual(stop,{stopped:true,rooms:['room_1','room_1','room_2','room_3','room_3']});
  console.log('PASS cancel superseded read, delayed response, one retry for service unavailable');
  console.log('PASS same-room resume, coalesced renders, no animations on older pages');
}
