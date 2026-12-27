// No GL required. Exercise BFCache, older WebKit without IntersectionObserver,
// shared canvases, a late observer callback, and cleanup on the last close.
export function lifecycle(runtime, ok) {
  const doc = new EventTarget(), win = new EventTarget(), observers = [];
  class IO {
    constructor(fn) { this.targets = new Set(); this.send=fn; observers.push(this); }
    observe(target) { this.targets.add(target); }
    unobserve(target) { this.targets.delete(target); }
    disconnect() { this.targets.clear(); this.closed = true; }
    emit(target,isIntersecting) { this.send([{target,isIntersecting}]); }
  }
  const docListeners = new Map(), winListeners = new Map();
  for (const [target,map] of [[doc,docListeners],[win,winListeners]]) {
    const add = target.addEventListener.bind(target), remove = target.removeEventListener.bind(target);
    target.addEventListener=(key,fn)=>{ok(!map.has(key),'one '+key+' listener');map.set(key,fn);add(key,fn)};
    target.removeEventListener=(key,fn)=>{ok(map.get(key)===fn,'remove '+key);map.delete(key);remove(key,fn)};
  }
  const [observe,draw]=runtime(doc,win,IO);
  const a={}, b={}, log=[], frames=[];
  const state=label=>value=>log.push(label+Number(value));
  const release=observe(a,state('a')), extra=observe(a,state('x'));
  let resets=0;
  const frame=()=>{};
  const detach=draw({domElement:b,setAnimationLoop(cb){frames.push(cb)}},{reset(){resets++}},frame);
  const first=observers[0];
  ok(first.targets.size===2 && observers.length===1 && !frames.length,'one observer, defer hidden frames');
  first.emit(a,true); first.emit(b,true); first.emit(b,true);
  ok(log.join()==='a1,x1' && frames[0]===frame && frames.length===1 && resets===1,'first frame');
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pagehide'));
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
  ok(frames.length===2&&frames[1]===null,'no hidden frames');
  win.dispatchEvent(new Event('pageshow'));
  first.emit(b,false);
  ok(frames.length===4&&frames[2]===frame&&frames[3]===null&&resets===2,'restore and freeze');
  release();release();
  ok(first.targets.has(a)&&first.targets.size===2,'second watcher survives');
  extra();detach();detach();
  ok(first.closed&&!first.targets.size&&!docListeners.size&&!winListeners.size,'release last surface');
  const count=log.length;
  const next=observe(a,state('new'));
  first.emit(a,true);
  ok(count===log.length,'stale callback');
  observers[1].emit(a,true);next();
  ok(log.slice(-2).join()==='new1,new0','restore visible');
  const [fallback]=runtime(doc,win,undefined);
  const close=fallback(b,state('old'));
  close();
  ok(log.slice(-2).join()==='old1,old0'&&!docListeners.size&&!winListeners.size,'fallback without observer');
}
