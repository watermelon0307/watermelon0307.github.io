// WARMTH Motion Engine. One owner per shell, shared with same-origin WOS frames.
// Positions use CSS pixels, velocities use units / second, durations use ms.
(() => {
  'use strict';
  if (window.WarmthMotion) return;
  const key = 'warmth.motion.v1', fluid = window.WarmthFluid;
  const defaults = Object.freeze({ stiffness:340, damping:26, mass:1, speed:1, spring:true, gestures:true });
  const times = Object.freeze({ press:120, page:320, open:450, close:400, folder:350,
    sheet:380, refresh:300, theme:450, notification:280 });
  const clamp = (n,a,b) => Math.max(a,Math.min(n,b));
  const rubber = (x,limit=100) => x/(1+Math.abs(x)/limit);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clear = matchMedia('(prefers-reduced-transparency: reduce)');
  function read(name) {
    try { return JSON.parse(localStorage.getItem(name)) || {}; } catch { return {}; }
  }
  function clean(data) {
    const next = {...defaults};
    for (const [k,a,b] of [['stiffness',80,700],['damping',5,55],['mass',.5,3],['speed',.5,2]])
      if (Number.isFinite(data[k])) next[k] = clamp(data[k],a,b);
    for (const k of ['spring','gestures']) if (typeof data[k] === 'boolean') next[k] = data[k];
    return Object.freeze(next);
  }
  let config = clean(read(key));
  const still = () => reduce.matches || fluid?.policy.motion === false;
  const spring = () => config.spring && !still() && !fluid?.policy.light;
  // The innermost horizontal control owns its drag. Containers must not
  // interpret a media seek or a slider adjustment as a swipe on the row.
  const gestures = target => config.gestures && !still() && !target?.closest?.(
    'input[type="range"],[role="slider"],[data-wm-swipe],.xp-voice:is(.xp-play,.xp-pause) .vk-wave'
  );
  const glass = () => !clear.matches && fluid?.policy.glass !== false;
  const ms = time => still() ? 0 : Math.round((times[time] ?? time) * (fluid?.policy.speed || 1) / config.speed);
  // Exact solution of m*x'' + c*x' + k*(x-target) = 0. Stable even after
  // a suspended frame, including critically damped and overdamped settings.
  function solve(t, x=0, v=0, target=1, params=config) {
    const {stiffness:k,damping:c,mass:m}=params;
    const d=c/(2*m), q=k/m-d*d, a=x-target, b=v+d*a;
    let y, dy;
    if (q > 1e-6) {
      const w=Math.sqrt(q), cs=Math.cos(w*t), sn=Math.sin(w*t), decay=Math.exp(-d*t);
      y=decay*(a*cs+b*sn/w);
      dy=decay*(b*cs-a*w*sn)-d*y;
    } else if (q < -1e-6) {
      const w=Math.sqrt(-q), p=(a+b/w)/2;
      const left=p*Math.exp((w-d)*t), right=(a-p)*Math.exp((-w-d)*t);
      y=left+right; dy=(w-d)*left-(w+d)*right;
    } else {
      const decay=Math.exp(-d*t);
      y=(a+b*t)*decay; dy=b*decay-d*y;
    }
    return {x:target+y,v:dy};
  }
  // Finite UI transitions must end exactly on target even with low damping.
  // Fade residual displacement to zero without a last-frame discontinuity.
  const windowSeconds=.47;
  function curve(t, velocity=0, bounded=false) {
    if (t<=0) return 0;
    if (t>=1) return 1;
    if (!spring()) return 1-(1-t)**3;
    const u=clamp((t-.52)/.48,0,1);
    // A fullscreen layer cannot bounce past the viewport. Use at least
    // critical damping instead of hitting a hard stop and uncovering it again.
    const {stiffness,damping,mass}=config;
    const params=bounded ? {stiffness,mass,damping:Math.max(damping,2*Math.sqrt(stiffness*mass))} : config;
    // Project an outward launch onto a bounded edge. Clipping the resulting
    // negative positions instead would freeze the first frames of a reversal.
    const speed=clamp(velocity,bounded?0:-10,10);
    const p=1+(solve(t*windowSeconds,0,speed,1,params).x-1)*(1-u*u*(3-2*u));
    if (bounded) return clamp(p,0,1);
    // Soften extreme user settings without a flat spot at maximum overshoot.
    if (p>1.06) return 1.06+rubber(p-1.06,.06);
    if (p<0) return rubber(p,.09);
    return p;
  }
  // Physical gesture speed (px/ms) -> initial spring speed (fraction/s).
  function release(speed,distance,time) {
    return Math.abs(distance)>1 ? clamp(speed*ms(time)/distance/windowSeconds,-10,10) : 0;
  }
  // Integrate the input in real milliseconds. A per-event moving average
  // gives the same thumb a different release at 60, 120 and 240 samples/s.
  // Raw positions never pass through this filter.
  function pointer(e) {
    const {pointerId:id,clientX:x0,clientY:y0}=e;
    let x=x0,y=y0,t=e.timeStamp,vx=0,vy=0;
    function sample(ev) {
      const dt=ev.timeStamp-t;
      if (dt<0) return;
      // Exact exponential response to a constant velocity over this segment.
      // The dt=0 limit merges samples with a rounded browser timestamp.
      const gain=-Math.expm1(-dt/14), gainPerMs=dt ? gain/dt : 1/14;
      vx=dt>=100 ? 0 : vx*(1-gain)+(ev.clientX-x)*gainPerMs;
      vy=dt>=100 ? 0 : vy*(1-gain)+(ev.clientY-y)*gainPerMs;
      x=ev.clientX;y=ev.clientY;t=ev.timeStamp;
    }
    return {
      id,x0,y0,
      get dx(){return x-x0;},get dy(){return y-y0;},
      move(ev) {
        if (ev.pointerId!==id) return false;
        // Keep the curvature of a fast reversal even if the browser only
        // forwards one pointermove per frame. Paint only the final position.
        const history=ev.getCoalescedEvents?.();
        if (history) for (const point of history) sample(point);
        if (ev.timeStamp!==t || ev.clientX!==x || ev.clientY!==y) sample(ev);
        return true;
      },
      speed(ev) {
        if (ev.type!=='pointerup' || ev.pointerId!==id) return {vx:0,vy:0};
        // A release may carry a final position with no preceding pointermove.
        if (ev.clientX!==x || ev.clientY!==y) sample(ev);
        const hold=clamp((ev.timeStamp-t-16)/58,0,1);
        const k=1-hold*hold*(3-2*hold);
        return {vx:vx*k,vy:vy*k};
      }
    };
  }
  // Share the same distance projection for the shell and nested pages.
  const backIntent=(dx,v,width)=>dx>0 && v>-.45 && (dx+v*130>width*.33 || v>.55);
  // Put more stops at the steep, curved beginning of the motion. The CSS
  // progress function and icon geometry share the exact same time grid.
  const cache=new Map();
  function samples(velocity=0,bounded=false) {
    // Keep the two default grids and at most one launch per kind. Geometry
    // and easing are requested separately during a velocity-driven close.
    const key=bounded ? (velocity?'boundLaunch':'boundSteps') : (velocity?'launch':'steps');
    const saved=cache.get(key);
    if (saved?.velocity===velocity) return saved.steps;
    const n=bounded?48:56, steps=[];
    for (let i=0;i<=n;i++) {
      const u=i/n, t=u*(.3+.7*u);
      steps.push(Object.freeze({offset:t,progress:curve(t,velocity,bounded)}));
    }
    Object.freeze(steps);
    cache.set(key,{velocity,steps});
    return steps;
  }
  function easing(velocity=0,bounded=false) {
    const fallback='cubic-bezier(.22,.8,.24,1)';
    if (!spring() || !CSS.supports('animation-timing-function','linear(0,1)')) return fallback;
    const id=bounded?'bounded':'normal';
    if (!velocity && cache.has(id)) return cache.get(id);
    const value='linear('+samples(velocity,bounded).map(s=>
      s.progress.toFixed(6)+' '+(100*s.offset).toFixed(4)+'%').join(',')+')';
    if (!velocity) cache.set(id,value);
    return value;
  }
  // Both axes are advanced together. One paint, including when two targets
  // change in the same event. Positions and input speeds are in wall time.
  const active=new Set();
  const critical={stiffness:484,damping:44,mass:1};
  function track2D(x,y,paint,profile=()=>config) {
    let vx=0,vy=0,gx=x,gy=y,last=0,frame=null,start=0,next=0;
    function stop() { if (frame!=null) cancelAnimationFrame(frame); frame=null; active.delete(finish); }
    function set(px,py,sx=0,sy=0) { stop(); x=gx=px;y=gy=py;vx=sx;vy=sy;paint(x,y); }
    function finish() { set(gx,gy); }
    function tick(now) {
      const hz=fluid?.policy.hz,dt=now-last;
      if (still() || dt>1500) return finish();
      if (dt<=0 || (hz && now+0.5<next)) { frame=requestAnimationFrame(tick);return; }
      // Carry fractional frame time forward, including when the display
      // refresh is not a multiple of the selected frame limit.
      if (hz) {
        const step=1000/hz;
        next=next===last ? now+step : next+step*(1+Math.floor((now+.5-next)/step));
      } else next=now;
      last=now;
      const settings=profile();
      const params=spring() && now-start<3200 ? settings : critical;
      const rate=settings.speed/(fluid?.policy.speed || 1),time=dt*rate/1000;
      if (x!==gx || vx) {
        const s=solve(time,x,vx/rate,gx,params);
        x=s.x;vx=s.v*rate;
      }
      if (y!==gy || vy) {
        const s=solve(time,y,vy/rate,gy,params);
        y=s.x;vy=s.v*rate;
      }
      if (Math.abs(x-gx)<.001 && Math.abs(vx)<.02 && Math.abs(y-gy)<.001 && Math.abs(vy)<.02) return finish();
      const painting=frame;
      paint(x,y);
      if (frame===painting) frame=requestAnimationFrame(tick);
    }
    function to(px,py,sx=vx,sy=vy) {
      gx=px;gy=py;vx=sx;vy=sy;start=performance.now();
      if (still()) return finish();
      if (frame!=null || (gx===x && gy===y && !vx && !vy)) return;
      active.add(finish); next=last=start;frame=requestAnimationFrame(tick);
    }
    return {set,to,stop,get x(){return x;},get y(){return y;},get vx(){return vx;},get vy(){return vy;}};
  }
  function track(x,paint) {
    const axis=track2D(x,0,paint);
    return {set:(p,v)=>axis.set(p,0,v),to:(p,v)=>axis.to(p,0,v),stop:axis.stop,
      get x(){return axis.x;},get velocity(){return axis.vx;}};
  }
  const animations=new WeakMap();
  function animate(node,frames,time,opts={}) {
    animations.get(node)?.cancel();
    if (!node.animate || !ms(time)) return null;
    const a=node.animate(frames,{duration:ms(time),easing:easing(),...opts});
    animations.set(node,a);
    const finish=()=>{try { a.finish(); } catch { a.cancel(); }};
    active.add(finish);
    const done=()=>{ active.delete(finish); if (animations.get(node)===a) animations.delete(node); };
    a.finished.then(done,done);
    return a;
  }
  // Bottom-anchored FLIP for successively wrapped lines. Read the previous
  // effect's clock, not layout. With linear Bezier time, the first control
  // value sets the initial growth speed and the last one ends at rest.
  const growing=new WeakMap();
  function grow(node,from,to,time=145) {
    const previous=animations.get(node), state=growing.get(previous);
    let slope=.6;
    if (state && state.to===from && (previous.playState==='running' || previous.playState==='paused')) {
      const {progress,duration}=previous.effect.getComputedTiming();
      const t=clamp(previous.currentTime/duration,0,1), u=1-t;
      const speed=state.delta*3*u*(state.slope*u+2*(1-state.slope)*t)/duration;
      from-=state.delta*(1-(progress??0));
      slope=clamp(speed*ms(time)/(3*(to-from)),0,1);
    }
    const a=animate(node,[{scale:'1 '+from/to,transformOrigin:'bottom'},
      {scale:'1 1',transformOrigin:'bottom'}],time,{easing:'cubic-bezier(.333333,'+slope+',.666667,1)'});
    if (a) growing.set(a,{to,delta:to-from,slope});
    return a;
  }
  function flip(node,from,time='page',to=node.getBoundingClientRect()) {
    if (still() || !from?.width || !from.height || !to.width || !to.height) return;
    const scale=to.width/node.offsetWidth || 1;
    const dx=(from.left-to.left+(from.width-to.width)/2)/scale, dy=(from.top-to.top+(from.height-to.height)/2)/scale;
    return animate(node,[{translate:dx+'px '+dy+'px',scale:from.width/to.width+' '+from.height/to.height},
      {translate:'0px 0px',scale:'1 1'}],time);
  }
  // A thumbnail is generally cropped to cover its bounds. Use one uniform
  // scale plus a shrinking crop, so faces and text keep their aspect ratio.
  const images=new WeakMap();
  function thumbnailPose(image,source) {
    const r=source.getBoundingClientRect(),base=image.getBoundingClientRect();
    const view=image.ownerDocument.defaultView;
    if (!r.width || !r.height || !base.width || !base.height || r.bottom<=0 || r.right<=0 ||
        r.left>=view.innerWidth || r.top>=view.innerHeight) return;
    const viewport=source.closest('[data-motion-viewport]')?.getBoundingClientRect();
    if (viewport && (r.bottom<=viewport.top || r.top>=viewport.bottom ||
        r.right<=viewport.left || r.left>=viewport.right)) return;
    const size=Math.max(r.width/base.width,r.height/base.height);
    const unit=base.width/image.offsetWidth || 1;
    const x=(r.left-base.left+(r.width-base.width)/2)/unit;
    const y=(r.top-base.top+(r.height-base.height)/2)/unit;
    const cutX=Math.max(0,50*(1-r.width/(base.width*size)));
    const cutY=Math.max(0,50*(1-r.height/(base.height*size)));
    const radius=parseFloat(view.getComputedStyle(source).borderTopLeftRadius)||0;
    return {transform:'translate3d('+x+'px,'+y+'px,0) scale('+size+')',
      clipPath:'inset('+cutY+'% '+cutX+'% round '+radius/size+'px)'};
  }
  const fullImage={transform:'translate3d(0,0,0) scale(1)',clipPath:'inset(0% 0% round 6px)'};
  function expandImage(image,source) {
    if (still() || fluid?.policy.light || !source?.isConnected || !image?.animate) return;
    const link={source,id:source.dataset.xmid},stage=image.parentElement;
    images.set(image,link);
    function show() {
      if (images.get(image)!==link || !image.isConnected || !image.naturalWidth ||
          !source.isConnected || still() || image.style.transform) return;
      stage.classList.add('wm-linked');
      const from=thumbnailPose(image,source);
      if (from) link.enter=animate(image,[from,fullImage],'open',{easing:easing(0,true)});
    }
    if (image.complete && image.naturalWidth) show();
    else image.addEventListener('load',show,{once:true});
  }
  function takeImage(image) {
    const link=images.get(image);
    if (!link?.enter || !['running','paused'].includes(link.enter.playState)) return;
    const view=image.ownerDocument.defaultView,css=view.getComputedStyle(image);
    const matrix=new view.DOMMatrixReadOnly(css.transform);
    const clip=css.clipPath;
    link.enter.cancel();
    image.style.transition='none';
    image.style.transform=matrix.toString();
    if (clip!=='none') animate(image,[{clipPath:clip},{clipPath:fullImage.clipPath}],'press');
    return {x:matrix.e,y:matrix.f,scale:matrix.a};
  }
  function collapseImage(image) {
    const link=images.get(image);
    if (!link) return;
    images.delete(image);
    const {source,id}=link;
    if (still() || !source.isConnected || !image.naturalWidth || source.dataset.xmid!==id) return;
    const css=image.ownerDocument.defaultView.getComputedStyle(image);
    const start={transform:css.transform==='none'?fullImage.transform:css.transform,
      clipPath:css.clipPath==='none'?fullImage.clipPath:css.clipPath};
    animations.get(image)?.cancel();
    image.style.transition='none';
    image.style.transform='';
    const end=thumbnailPose(image,source);
    if (!end) { image.style.transform=start.transform;return; }
    return animate(image,[start,end],'close',{easing:easing(0,true),fill:'both'});
  }
  // A grip is a separate hit area. Native text selection, form controls and
  // the scrolling body of a bottom sheet keep their original interactions.
  // Commit dismissal immediately, then let the owner remove its own layer.
  function dragSheet(handle,panel,dim,dismiss) {
    if (!handle || !panel || !dim) return;
    const view=panel.ownerDocument.defaultView;
    let drag=null,flight,fade,leaving=false;
    const dimTransition=dim.style.transition,dimAnimation=dim.style.animation;
    function down(e) {
      if (drag || leaving || !gestures(e.target) || e.button!==0 || !e.isPrimary ||
          e.target.closest('button,a,input,select,textarea,[contenteditable]')) return;
      drag={p:pointer(e)};
      try { handle.setPointerCapture(e.pointerId); } catch {}
    }
    function move(e) {
      const s=drag;
      if (!s || !s.p.move(e)) return;
      if (!s.on) {
        if (Math.abs(s.p.dy)<5 || Math.abs(s.p.dy)<Math.abs(s.p.dx)) return;
        const css=view.getComputedStyle(panel), matrix=new view.DOMMatrixReadOnly(css.transform);
        s.start=matrix.f + (parseFloat(css.translate?.split(' ')[1])||0);
        s.k=panel.parentElement.getBoundingClientRect().width/panel.parentElement.offsetWidth || 1;
        s.height=panel.offsetHeight+(parseFloat(css.bottom)||0);
        s.on=true;
        flight?.cancel();fade?.cancel();
        for (const a of panel.getAnimations()) {
          if (a.animationName==='hbUp' || ['opacity','transform'].includes(a.transitionProperty)) a.finish();
        }
        dim.style.transition=dim.style.animation='none';
      }
      // Resist pulling beyond the top. Preserve the displacement on re-grab.
      const y=s.start+s.p.dy/s.k;
      s.y=y<0 ? y/(1-y/22) : Math.min(s.height,y);
      s.alpha=1-clamp(s.y/s.height,0,1);
      panel.style.translate='0 '+s.y+'px';
      dim.style.opacity=s.alpha;
    }
    function up(e) {
      if (!drag || drag.p.id!==e.pointerId || e.type==='lostpointercapture' && e.target!==handle) return;
      const s=drag;drag=null;
      if (!s.on) return;
      const v=s.p.speed(e).vy/s.k;
      const go=e.type==='pointerup' && gestures() && s.p.dy>0 && v>-.4 &&
        s.y+v*125>Math.min(120,s.height*.33);
      const y=go?s.height:0, opt={easing:easing(release(v,y-s.y,'sheet'),go)};
      const from=panel.style.translate,to='0 '+y+'px';
      panel.style.translate=go?to:'';
      dim.style.opacity=go?'0':'';
      flight=animate(panel,[{translate:from},{translate:to}],'sheet',opt);
      fade=animate(dim,[{opacity:s.alpha},{opacity:go?0:1}],'sheet',opt);
      if (go) {
        leaving=true;
        panel.dataset.wmLeaving='';
        dismiss(Promise.allSettled([flight?.finished,fade?.finished]));
      }
    }
    function interrupt() {
      if (drag && !gestures()) up({pointerId:drag.p.id,type:'pointercancel'});
    }
    const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up,lostpointercapture:up};
    for (const [name,fn] of Object.entries(events)) handle.addEventListener(name,fn);
    view.addEventListener('wos:motion',interrupt);
    return ()=>{
      view.removeEventListener('wos:motion',interrupt);
      for (const [name,fn] of Object.entries(events)) handle.removeEventListener(name,fn);
      drag=null;
      if (leaving) return;
      flight?.cancel(); fade?.cancel();
      panel.style.translate='';
      dim.style.opacity='';
      dim.style.transition=dimTransition;
      dim.style.animation=dimAnimation;
    };
  }
  // Small magnetic offset for tutorial actions. Keep the original hit area
  // and pointer ownership. The two tracks share velocity across retargets.
  function magnet(scope,selector) {
    let node,rect;
    const offset=track2D(0,0,(x,y)=>{
      if (!node) return;
      node.style.translate=(x||y) && gestures() ? x.toFixed(2)+'px '+y.toFixed(2)+'px' : '';
      if (!x && !y && !rect) node=null;
    });
    function reset(){
      rect=null;
      offset.set(0,0);
      node=null;
    }
    function release(){
      if (!rect) return;
      rect=null;offset.to(0,0);
    }
    function move(e) {
      const button=e.target.closest?.(selector);
      if (!button || button.disabled || !gestures() || !e.isPrimary) return release();
      if (node!==button || !rect) {
        reset();
        node=button;rect=button.getBoundingClientRect();
      }
      offset.to(clamp((e.clientX-rect.left-rect.width/2)*.1,-4,4),
        clamp((e.clientY-rect.top-rect.height/2)*.15,-3,3));
    }
    const bindings={pointermove:move,pointerdown:move,pointerup:release,pointerleave:release,pointercancel:release};
    for (const [name,fn] of Object.entries(bindings)) scope.addEventListener(name,fn,{passive:true});
    return ()=>{
      reset();
      for (const [name,fn] of Object.entries(bindings)) scope.removeEventListener(name,fn);
    };
  }
  // Avoid invalidating every parked app for an unrelated preference, e.g.
  // changing only the gesture switch or the preferred frame rate.
  const applied=new WeakMap();
  function sync(doc) {
    const root=doc.documentElement;
    root.toggleAttribute('data-motion-still',still());
    root.toggleAttribute('data-motion-clear',!glass());
    root.toggleAttribute('data-motion-static',!gestures());
    const previous=applied.get(root),speed=still()?0:(fluid?.policy.speed || 1)/config.speed;
    const ease=easing(),bound=easing(0,true);
    if (previous?.speed!==speed)
      for (const name in times) root.style.setProperty('--wm-'+name,ms(name)+'ms');
    if (previous?.ease!==ease) root.style.setProperty('--wm-ease',ease);
    if (previous?.bound!==bound) root.style.setProperty('--wm-bound',bound);
    applied.set(root,{speed,ease,bound});
  }
  function update() {
    cache.clear();
    if (still()) [...active].forEach(f=>f());
    sync(document);
    window.dispatchEvent(new CustomEvent('warmth:motion'));
  }
  function save(patch) {
    const next=clean({...config,...patch});
    try {
      const raw=JSON.stringify(next);
      localStorage.setItem(key,raw);
      if (localStorage.getItem(key)!==raw) return false;
    } catch { return false; }
    config=next; update(); return true;
  }
  function haptic(duration=8) {
    if (read('warmth.settings').vibe!==false) {
      try { navigator.vibrate?.(duration); } catch {}
    }
  }
  window.WarmthMotion=Object.freeze({defaults,times,get config(){return config;},save,still,glass,
    gestures,spring,ms,solve,curve,release,pointer,backIntent,easing,samples,track,track2D,animate,flip,grow,dragSheet,expandImage,takeImage,collapseImage,magnet,haptic,sync,
    rubber});
  addEventListener('storage',e=>{ if (!e.key || e.key.endsWith(key)) { config=clean(read(key)); update(); } });
  addEventListener('warmth:fluid',update);
  clear.addEventListener?.('change',update);
  reduce.addEventListener?.('change',update);
  update();
})();
