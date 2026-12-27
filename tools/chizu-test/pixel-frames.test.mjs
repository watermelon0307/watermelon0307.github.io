import test from 'node:test';
import assert from 'node:assert/strict';
import {playVisible} from '../../chizu/pixel/frames.mjs';

function device(){
  let at=0,id=0,seen,connected=false;
  const callbacks=new Map(),document=new EventTarget();
  return {
    document,performance:{now:()=>at},callbacks,
    IntersectionObserver:class{
      constructor(f){seen=f;}
      observe(){connected=true;}
      disconnect(){connected=false;}
    },
    inside(...flags){if(connected)seen(flags.map(isIntersecting=>({isIntersecting})));},
    visible(on){document.hidden=!on;document.dispatchEvent(new Event('visibilitychange'));},
    pass(ms){
      const due=at+ms;
      while(callbacks.size){
        const [key,{when,fn}]=Array.from(callbacks).sort((a,b)=>a[1].when-b[1].when)[0];
        if(when>due)break;
        callbacks.delete(key);at=when;fn(at);
      }
      at=due;
    },
    setTimeout(fn,n){callbacks.set(++id,{when:at+n,fn});return id;},
    clearTimeout(key){callbacks.delete(key);},
    requestAnimationFrame(fn){return this.setTimeout(fn,12);},
    cancelAnimationFrame(key){callbacks.delete(key);}
  };
}

test('島嶼和專注場景離開視窗時連計時也停止，回來後不補跑離開的時間',()=>{
  const env=device(),deltas=[];
  const stop=playVisible({},50,dt=>deltas.push(dt),env);
  env.pass(1200);
  assert.equal(env.callbacks.size,0);
  env.inside(false,true);env.inside(true);
  env.pass(148);assert.deepEqual(deltas,[50,50]);
  env.inside(true,false);assert.equal(env.callbacks.size,0);
  env.pass(100000);env.visible(false);env.inside(true);
  assert.equal(env.callbacks.size,0);
  env.visible(true);env.pass(50);env.visible(false);
  assert.deepEqual(deltas,[50,50,50]);assert.equal(env.callbacks.size,0);
  env.visible(true);env.pass(12);stop();env.inside(true);env.visible(true);env.pass(500);
  assert.equal(env.callbacks.size,0);assert.deepEqual(deltas,[50,50,50]);
});
test('移除畫布後取消已送出的影格，步進中離開也不會再排計時器',()=>{
  const env=device();
  let frames=0;
  const stop=playVisible({},12,()=>{frames++;env.inside(false);},env);
  env.inside(true);env.pass(100);assert.equal(frames,1);
  assert.equal(env.callbacks.size,0);env.inside(true);assert.equal(env.callbacks.size,1);
  stop();env.pass(100);assert.equal(frames,1);assert.equal(env.callbacks.size,0);
});
