// Inline on Home so even the first pointerdown can start a drag. Older
// cached launchers still import this URL and use the same named export.
if (globalThis.WarmthDesk) globalThis.WarmthDesk.pressFolder=press;

export function press(home,event) {
  const {fo,foP}=home.state;
  const target=event.target.closest('[data-fd-id] .app')?.closest('[data-fd-id]');
  const panel=document.getElementById('fdwell'), root=document.getElementById('hmfolder');
  if(!panel?.contains(event.target) || event.target.closest('.fd-pager') ||
     !root || event.button>0 || !event.isPrimary || home.g) return;
  // Blur commits a pending title before snapshotting a drag. Waiting for
  // the browser's default focus change would invalidate the folder identity.
  if(document.activeElement?.id==='fdname')document.activeElement.blur();
  const f=home.state.F[fo];
  if(!f)return;
  const pointer=event.pointerId;
  const box=root.getBoundingClientRect();
  // A wide launcher can show two 390px pages. Its CSS width is not its zoom.
  const width=root.offsetWidth||390, scale=box.width/width||1;
  const x0=event.clientX, y0=event.clientY;
  const sx=(x0-box.left)/scale, sy=(y0-box.top)/scale;
  const id=target?.dataset.fdId;
  const modes=['folder','arrange','swipeFolder','vertical'];
  const g=home.g={mode:'folder',pid:pointer,x0,y0,scale,wide:width>=780,sx,sy,lx:sx,ly:sy,id,lt:Date.now(),vx:0};
  const track=document;
  let bounds,slot,marker,ghost,picked,cells,page,lastClick,edge=0,edgeTimer,raf=null;
  const from=f.apps.indexOf(id);
  const cleanHover=()=>{
    if(marker) marker.removeAttribute('data-fd-to');
    if(picked) picked.removeAttribute('data-fd-pick');
    picked=marker=null;
    clearTimeout(edgeTimer);
    edge=0;
  };
  function capture() {
    try{root.setPointerCapture(pointer);}catch{}
  }
  // Suppress only the click derived from this completed gesture. A new
  // primary press or a keyboard click should be actionable immediately.
  function suppress() {
    if(lastClick) return;
    const stop=e=>{
      if(!e.detail || e.button!==0 || e.pointerId>0&&e.pointerId!==pointer)return;
      if(!root.contains(e.target) && !document.getElementById('hmroot')?.contains(e.target))return;
      e.preventDefault(); e.stopImmediatePropagation(); clear();
    };
    const clear=()=>{
      clearTimeout(lastClick);
      document.removeEventListener('click',stop,true);
      document.removeEventListener('pointerdown',clear,true);
    };
    document.addEventListener('click',stop,true);
    document.addEventListener('pointerdown',clear,true);
    lastClick=setTimeout(clear,660);
  }
  function detach() {
    const {page,L,F,wl,edit,fo,foN,foStyle,foLook}=home.state;
    const cut=home.fdDetach(id);
    if(!cut) return home.cancelHomePointer();
    g.base={page,L,F,wl,edit,fo,foN,foStyle,foLook,foP};
    g.mode='drag';
    g.ox=44;g.oy=31;
    g.pos={x:g.lx-g.ox,y:g.ly-g.oy};
    const tg=g.drop=home.targetAt(g.lx,g.ly,id,page,cut.L);
    cleanHover();ghost?.remove();
    root.removeAttribute('data-fd-held');
    home.capture(pointer);
    const desktop=document.getElementById('hmroot');
    // WebKit can lose the *pending* capture between the last RAF and
    // pointerup. In that case only the old folder receives a lost event.
    if(desktop?.hasPointerCapture?.(pointer))g.desktopCapture=desktop;
    // No storage writes until a successful drop. Even the temporary
    // dissolution of the original pair can be rolled back.
    home.setState({...cut,edit:true,fo:null,foStyle:false,dr:{id,...g.pos,tg}},()=>home.dragPaint(g));
    home.queueMove(g);
  }
  function hoverEdge(dir) {
    if(dir===edge) return;
    clearTimeout(edgeTimer);
    edge=dir;
    if(!dir)return;
    edgeTimer=setTimeout(()=>{
      if(home.g!==g || g.mode!=='arrange')return;
      const p=home.fdPage(f,home.state.foP+dir);
      if(p===home.state.foP)return;
      cleanHover();
      home.setState({foP:p},queue);
    },485);
  }
  function paint() {
    raf=null;
    if(home.g!==g)return;
    if(g.mode==='swipeFolder') {
      const dx=g.lx-sx;
      const boundary=home.fdPage(f,foP-Math.sign(dx))===foP;
      const motion=window.WarmthMotion;
      if (motion?.gestures()===false) return;
      const offset=boundary ? (motion?.rubber(dx,32) ?? dx*.13) : dx;
      panel.style.setProperty('--fd-swipe',Math.max(-160,Math.min(160,offset))+'px');
      return;
    }
    if(g.mode!=='arrange')return;
    const {left,right,top,bottom}=bounds;
    const {lx:x,ly:y}=g;
    if(x<left || x>right || y<top || y>bottom) return detach();
    ghost.style.transform='translate3d('+(x-44)+'px,'+(y-31)+'px,0) scale(1.08)';
    const col=Math.max(0,Math.min(2,Math.floor((x-left-8)*3/(right-left-16))));
    const row=Math.max(0,Math.min(2,Math.floor((y-top-11)/104)));
    const start=home.state.foP*9;
    slot=f.apps.length===2 ? Number(x>(left+right)/2) : Math.min(f.apps.length-1,start+row*3+col);
    if(page!==home.state.foP || !cells?.[0]?.isConnected) {
      page=home.state.foP;
      cells=panel.querySelectorAll('[data-fd-id]');
      picked?.removeAttribute('data-fd-pick');
      picked=cells[from-start];
      picked?.setAttribute('data-fd-pick','');
    }
    const next=cells[slot-start];
    if(marker!==next) {
      marker?.removeAttribute('data-fd-to');
      marker=next;
      if(marker!==picked) marker?.setAttribute('data-fd-to',slot<from?'before':'after');
    }
    hoverEdge(x<left+20?-1:x>right-20?1:0);
  }
  function queue(){
    if(home.g===g && raf==null) raf=requestAnimationFrame(paint);
  }
  function arrange() {
    if(home.g!==g || g.mode!=='folder' || !target?.isConnected)return;
    const tile=target.querySelector('.tile');
    if(!tile || home.state.F[fo]!==f || home.state.fo!==fo)return home.cancelHomePointer();
    // Work in the same local coordinates as the ghost. A deliberately
    // slow opening animation can still be scaling the glass at 400 ms.
    const left=panel.offsetLeft, top=panel.offsetTop;
    bounds={left,top,right:left+panel.offsetWidth,bottom:top+panel.offsetHeight};
    g.mode='arrange';
    g.base={foP};
    capture();
    slot=from;
    ghost=document.createElement('div');
    ghost.className='app fd-ghost';
    ghost.setAttribute('aria-hidden','true');
    const label=document.createElement('span');
    label.textContent=home.A[id].n;
    ghost.append(tile.cloneNode(true),label);
    root.append(ghost);
    root.setAttribute('data-fd-held','');
    try{navigator.vibrate?.(6);}catch{}
    paint();
  }
  function captureGone() {
    return g.mode==='drag' && g.desktopCapture && !g.desktopCapture.hasPointerCapture(pointer);
  }
  function move(e) {
    if(home.g!==g || e.pointerId!==pointer)return;
    if(g.mode==='drag') {
      if(captureGone())return home.cancelHomePointer();
      if(!document.getElementById('hmroot')?.contains(e.target))home.hpm(e);
      return;
    }
    const dx=(e.clientX-x0)/scale,dy=(e.clientY-y0)/scale,now=Date.now();
    g.vx=.4*g.vx+.6*(sx+dx-g.lx)/Math.max(1,now-g.lt);
    g.lx=sx+dx; g.ly=sy+dy;g.lt=now;
    if(g.mode==='folder') {
      if(Math.hypot(dx,dy)<8)return;
      clearTimeout(home.lpT);
      g.mode=Math.abs(dx)>Math.abs(dy)*1.18?'swipeFolder':'vertical';
      capture();
      if(g.mode==='swipeFolder')panel.setAttribute('data-fd-swipe','');
    }
    if(g.mode==='arrange'||g.mode==='swipeFolder')queue();
  }
  function up(e) {
    if(home.g!==g || e.pointerId!==pointer)return;
    if(e.type==='pointercancel')return home.cancelHomePointer();
    if(g.mode==='arrange'){
      // A quick release can be the first sample outside the glass.
      g.lx=sx+(e.clientX-x0)/scale;
      g.ly=sy+(e.clientY-y0)/scale;
      if(raf!=null)cancelAnimationFrame(raf);
      paint();
    }
    if(home.g!==g)return;
    if(g.mode==='drag'){
      if(!document.getElementById('hmroot')?.contains(e.target))home.hpu(e);
      return;
    }
    const active=g.mode;
    if(active!=='folder') suppress();
    home.finishPointer(g);
    if(home.state.F[fo]!==f || home.state.fo!==fo)return;
    if(active==='arrange') home.fdOrder(id,slot);
    if(active==='swipeFolder'){
      const dx=(e.clientX-x0)/scale;
      const vx=window.WarmthMotion?.gestures()!==false && Date.now()-g.lt<100 && Math.abs(dx-(g.lx-sx))<8?g.vx:0;
      if(Math.abs(dx)>58 || Math.abs(vx)>.45)home.fdPageTo(foP-Math.sign(Math.abs(vx)>.45?vx:dx));
    }
  }
  const lost=e=>{
    if(home.g===g && e.pointerId===pointer && e.target===root && (modes.includes(g.mode)||captureGone())) home.cancelHomePointer();
  };
  const more=e=>{if(e.pointerId!==pointer&&home.g===g)home.cancelHomePointer();};
  track.addEventListener('pointermove',move,true);
  track.addEventListener('pointerup',up,true);
  track.addEventListener('pointercancel',up,true);
  track.addEventListener('pointerdown',more,true);
  root.addEventListener('lostpointercapture',lost);
  g.untie=()=>{
    // WebKit may synthesize a click over the restored folder on mouseup
    // after losing desktop capture. Do not treat it as a tap on blank glass.
    if(g.mode==='drag'||g.mode==='arrange')suppress();
    track.removeEventListener('pointermove',move,true);
    track.removeEventListener('pointerup',up,true);
    track.removeEventListener('pointercancel',up,true);
    track.removeEventListener('pointerdown',more,true);
    root.removeEventListener('lostpointercapture',lost);
    cleanHover();
    if(raf!=null) cancelAnimationFrame(raf);
    panel.removeAttribute('data-fd-swipe');
    panel.style.removeProperty('--fd-swipe');
    ghost?.remove();
    root.removeAttribute('data-fd-held');
    try{if(root.hasPointerCapture(pointer)) root.releasePointerCapture(pointer);}catch{}
    g.untie=null;
  };
  if(target && from>=0)home.lpT=setTimeout(arrange,400);
}
