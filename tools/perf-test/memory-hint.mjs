// A delayed room hint may run while another page sits on top of Main.
// Drive the real adapter and the bridge. Hold only the 1600 ms hint delay
// so that either timing of the on-demand menu can be exercised.
import assert from 'node:assert/strict';

export async function verifyMemoryHint(frame,select) {
  await frame.evaluate(()=>{
    const jobs=new Map(), flashes=[];
    const post=window.setTimeout, clear=window.clearTimeout;
    const key='warmth.mem.hint';
    if(localStorage.getItem(key)==='1')throw Error('expected a new chat profile');
    window.setTimeout=function(fn,ms,...args) {
      if(ms!==1600 || typeof fn!=='function')return post(fn,ms,...args);
      const id=post(()=>{},60000);
      jobs.set(id,()=>fn(...args));
      return id;
    };
    window.clearTimeout=function(id) {jobs.delete(id);clear(id);};
    const inst=WOS.instance(), flash=inst.flash;
    inst.flash=function(text) {
      if(String(text).includes('走進 TA 的記憶館'))flashes.push(inst.__viewingConv());
      return flash.apply(this,arguments);
    };
    window.hintProbe={
      run(event) {
        if(event)dispatchEvent(new Event('wos:'+event));
        for (const [id,fn] of [...jobs]) {
          if(!jobs.has(id))continue;
          clearTimeout(id);
          fn();
        }
        return {seen:localStorage.getItem(key),flashes:[...flashes]};
      },
      release() {
        for(const id of jobs.keys())clear(id);
        window.setTimeout=post; window.clearTimeout=clear;
        inst.flash=flash;
        delete window.hintProbe;
      }
    };
  });
  const fresh={seen:null,flashes:[]};
  const shown={seen:'1',flashes:['room_3']};
  const run=event=>frame.evaluate(event=>hintProbe.run(event),event);
  try {
    await select(frame,1);
    await frame.waitForFunction(()=>!!WOS.instance().__xmApi);
    await select(frame,2);
    assert.deepEqual(await run('park'),fresh,'offscreen toast while parked');
    await frame.evaluate(()=>dispatchEvent(new Event('wos:cover')));
    assert.deepEqual(await run('unpark'),fresh,'parked and still covered');
    assert.deepEqual(await run('cover'),fresh);
    await frame.evaluate(()=>dispatchEvent(new Event('wos:uncover')));
    // A different toast takes priority and must not consume this hint.
    assert.deepEqual(await frame.evaluate(()=>{
      const inst=WOS.instance();
      inst.flash('儲存完成');
      return hintProbe.run();
    }),fresh);
    await frame.waitForFunction(()=>!WOS.instance().state.toast?.on);
    assert.equal(await frame.evaluate(()=>WarmthMotion.save({gestures:false})),true);
    await select(frame,5);
    assert.deepEqual(await run(),fresh,'do not advertise a disabled gesture');
    assert.equal(await frame.evaluate(()=>WarmthMotion.save({gestures:true})),true);
    await select(frame,3);
    assert.deepEqual(await run('cover'),fresh,'offscreen toast while covered');
    assert.deepEqual(await run('uncover'),shown,'one visible hint in the surviving room');
    await select(frame,4);
    assert.deepEqual(await run(),shown,'do not repeat across rooms');
    console.log('PASS chat hint after park, nested cover, competing toast and room switch');
  } finally {await frame.evaluate(()=>hintProbe.release());}
}
