// Reuse the disposable launcher. A final pointerup can be the only sample at
// its coordinates, so dispatch it separately from the usual browser moves.
import assert from 'node:assert/strict';

export async function verifyHomeFlow({open,home,page,wait,stored,input,tick,stop,snapshot,errors}) {
  const fid='fd901', initial=await snapshot(), ids=initial.L.pages[0].slice(0,2);
  let requests=0;
  await page.route('**/desk/folders.mjs*',route=>{ requests++;return route.abort(); });
  await home().evaluate(fid=>{
    const i=WOS.instance(), {L,F,lib}=i.state, pages=L.pages.map(p=>[...p]);
    const apps=pages[0].splice(0,2,fid);
    i.saveLay({...L,pages},{...F,[fid]:{n:'常用',apps}},lib,901);
  },fid);
  await open();
  const before=await stored();
  await home().locator('[data-app="'+fid+'"] .app').click();
  await wait(()=>!!WOS.instance().state.fo);
  assert.equal(await home().evaluate(()=>!!WOS.instance().pressFolder),true);
  const anchor=await home().evaluate(async()=>{
    const node=document.getElementById('fdwell'), i=WOS.instance();
    const to=i.xy(i.where(i.state.L,i.state.fo),i.state.L);
    const [x,y]=getComputedStyle(node).transformOrigin.split(' ').map(parseFloat);
    await Promise.allSettled(node.getAnimations().map(a=>a.finished));
    return Math.hypot(node.offsetLeft+node.offsetWidth*.1+x*.8-to.x-44,
                      node.offsetTop+node.offsetHeight*.1+y*.8-to.y-31);
  });
  assert.ok(anchor<1,'folder scales from the icon');
  const tile=home().locator('[data-fd-id="'+ids[0]+'"] .tile');
  const b=await tile.boundingBox(), p={x:b.x+b.width/2,y:b.y+b.height/2};
  await input('Start',p);
  await wait(()=>WOS.instance().g?.mode==='arrange');
  await input('Move',{x:p.x,y:p.y+148});
  await wait(()=>WOS.instance().g?.mode==='drag');
  await input('Cancel',{x:p.x,y:p.y+148});
  await stop();
  assert.equal((await snapshot()).fo,fid);
  assert.equal(await stored(),before);
  assert.equal(requests,0,'the first folder press does not wait for an import');
  console.log('✓ Cold first press, folder origin and interrupted detachment');

  for (const y of [747,618]) {
    await home().locator('#fdwell').evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
    await tile.evaluate(el=>{
      const r=el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',pointerId:61,isPrimary:true,
        bubbles:true,button:0,clientX:r.left+r.width/2,clientY:r.top+r.height/2}));
    });
    await wait(()=>WOS.instance().g?.mode==='arrange');
    await home().locator('#hmfolder').evaluate((el,y)=>{
      const r=el.getBoundingClientRect(), k=r.width/el.offsetWidth;
      el.dispatchEvent(new PointerEvent('pointerup',{pointerType:'touch',pointerId:61,isPrimary:true,
        bubbles:true,button:0,clientX:r.left+325*k,clientY:r.top+y*k}));
    },y);
    await stop();
    if (y>700) {
      assert.equal((await snapshot()).fo,fid,'full Dock restores the original folder');
      assert.equal(await stored(),before);
    }
  }
  const after=await snapshot();
  assert.equal(after.F[fid],undefined);
  assert.equal(after.L.pages[0][0],ids[1]);
  assert.equal(after.L.pages[0].at(-1),ids[0]);
  assert.deepEqual(after.L.pages.flat().sort(),initial.L.pages.flat().sort());
  await open();
  assert.deepEqual((await snapshot()).L,after.L);
  console.log('✓ A release outside the folder restores or commits once, including reload');

  // Stop the compositor at a known instant instead of relying on the speed
  // of a CI machine. Re-grabbing should use the painted position.
  const release=async()=>home().evaluate(async()=>{
    const i=WOS.instance(), set=patch=>new Promise(ok=>i.setState(patch,()=>ok()));
    await set({edit:true,page:0});
    const {L}=i.state, id=L.pages[0][0], pt=i.xy(i.where(L,id),L);
    const root=document.getElementById('hmroot'), r=root.getBoundingClientRect(), k=r.width/root.offsetWidth;
    const el=()=>root.querySelector('[data-app="'+id+'"]');
    const ev=(type,x=pt.x,y=pt.y)=>({type:'pointer'+type,pointerType:'mouse',pointerId:71,button:0,
      isPrimary:true,clientX:r.x+k*(x+44),clientY:r.y+k*(y+31),target:el()});
    const land=i.landIcon;
    i.landIcon=function(g){
      land.call(this,g);
      const a=this._landing?.animation;
      if (a) { a.pause();a.currentTime=0; }
    };
    const previous=localStorage.getItem('warmth.home.layout'), undo=i._deskUndo={};
    i.hpd(ev('down'));i.longPress();
    await set({});
    i.hpu(ev('up'));await set({});
    const idle=previous===localStorage.getItem('warmth.home.layout') && i._deskUndo===undo;
    const x=pt.x+264,y=pt.y-105;
    i.hpd(ev('down'));i.hpm(ev('move',pt.x+12));
    await set({});
    const expected=i.targetAt(x+44,y+31,id);
    i.hpu(ev('up',x,y));
    await set({});
    const got=i.where(i.state.L,id), a=i._landing?.animation;
    let error;
    if (a) {
      const bounds=el().getBoundingClientRect();
      const px=(bounds.left+bounds.width/2-r.x)/k-44, py=(bounds.top+bounds.height/2-r.y)/k-45;
      i.hpd(ev('down',px,py));i.hpm(ev('move',px+10,py));
      error=Math.max(Math.hypot(px-x,py-y),Math.hypot(i.g.pos.x-px,i.g.pos.y-py));
      i.cancelHomePointer();
      await set({});
    }
    i.landIcon=land;
    return {idle,got,expected,animated:!!a,enabled:WarmthMotion.gestures(),error};
  });
  for (const mode of ['no-preference','reduce']) {
    await page.emulateMedia({reducedMotion:mode});
    await tick();
    const result=await release();
    assert.equal(result.idle,true,'a stationary press must not invalidate Undo');
    assert.deepEqual(result.got,result.expected);
    assert.equal(result.animated,result.enabled);
    if (result.animated) assert.ok(result.error<1,JSON.stringify(result));
    if (mode==='reduce') assert.equal(result.animated,false);
  }
  console.log('✓ Stationary hold, final release sample, interruption and reduced motion');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await open();
  await verifyIconExits(home());
  await verifyLargeDesktop(home());
  await verifyEmptyPage(home());
  assert.deepEqual(errors,[]);
}

// Undo must be able to reclaim the fading icon. An old timer must neither
// delete the restored node nor wake a desktop that another app has covered.
async function verifyIconExits(frame) {
  const result=await frame.evaluate(async()=>{
    const i=WOS.instance(), commit=()=>new Promise(ok=>i.setState({},()=>ok()));
    const id=i.state.L.pages[0].find(key=>i.A[key]);
    const icon=()=>document.querySelector('#hmgrid [data-app="'+id+'"]');
    const original=icon(), layout=JSON.stringify(i.state.L);
    const ms=WarmthMotion.ms('page');
    const remove=async()=>{
      const saved=i.deskApply([],[id]);
      await commit();
      return saved;
    };
    const first=await remove();
    const inactive=ms>0 ? icon()===original && original.inert : !icon();
    const undo=i.deskUndo(first);
    await commit();
    const recovered=!!icon() && (!ms || original===icon()) && !icon().inert && !i._iconTimer;
    const second=await remove();
    const root=document.documentElement;
    root.classList.add('wos-covered');
    document.dispatchEvent(new Event('wos:covered'));
    const revision=i.state.iconRevision;
    await new Promise(resolve=>setTimeout(resolve,ms+140));
    const paused=i.state.iconRevision===revision && !i._iconTimer;
    root.classList.remove('wos-covered');
    document.dispatchEvent(new Event('wos:uncovered'));
    await commit();
    const gone=!icon(), lateUndo=i.deskUndo(second);
    await commit();
    const restored=JSON.stringify(i.state.L)===layout && !!icon() && !icon().inert;
    return {inactive,undo,recovered,paused,gone,lateUndo,restored};
  });
  assert.deepEqual(result,{inactive:true,undo:true,recovered:true,paused:true,gone:true,lateUndo:true,restored:true});
  console.log('✓ Undo during removal, covered desktop, late Undo and original position');
}

async function verifyEmptyPage(frame) {
  const result=await frame.evaluate(async()=>{
    const i=WOS.instance(), set=patch=>new Promise(ok=>i.setState(patch,()=>ok()));
    const L={pages:[['me'],['forum'],['closet'],['neon'],['travel','games']],dock:[]};
    const id='forum', dr={id,x:102,y:246,tg:{z:'grid',p:2,i:0}};
    const drag={pid:81,id,mode:'drag',origin:{z:'grid',p:1,i:0},base:{L,page:1}};
    await set({L,dr,F:{},wl:[],edit:true,page:2});
    i.g={...drag,drop:dr.tg};
    i.hpu({type:'pointerup',pointerId:81});
    await set({});
    const moved=i.state.L.pages[i.state.page].includes(id);
    await set({L,dr,F:{},page:2});
    i.mergeInto(id,'closet');
    await set({});
    i.cancelFolderReveal();
    const merged=i.state.F[i.state.L.pages[i.state.page][0]]?.apps;
    await set({L,dr:{...dr,id:'travel'},F:{},page:4});
    const key='warmth.home.layout', before=localStorage.getItem(key);
    i.g={...drag,id:'travel',origin:{z:'grid',p:4,i:0},base:{L,page:4},pos:{x:337,y:267}};
    i.edgeDir=1;
    i.flipEdge(1);
    await set({});
    const added=i.state.page;
    clearTimeout(i.edgeT);
    i.flipEdge(1);
    await set({});
    const count=i.state.L.pages.length;
    i.cancelHomePointer();
    await set({});
    const cancelled=i.state.L===L && i.state.page===4 && localStorage.getItem(key)===before;
    const empty={pages:[['me'],[],['closet'],['neon']],dock:[]};
    const wl=[i.wMk('date','s',1,'w2')], dest=[{...wl[0],p:2}];
    const wdr={id:'w2',p:2,x:50,y:148,order:['w2']};
    await set({L:empty,wl:dest,wdr,page:2});
    i.wDragEnd({base:{L:empty,page:1,wl},placement:{wl:dest,wdr}});
    await set({});
    return {moved,merged,added,count,cancelled,widget:i.state.wl[0].p,page:i.state.page};
  });
  assert.deepEqual(result,{moved:true,merged:['closet','forum'],added:5,count:6,cancelled:true,widget:1,page:1});
  console.log('✓ Drops and merges follow their final page, edge drags create one reversible draft');
}

async function verifyLargeDesktop(frame) {
  const report=await frame.evaluate(async()=>{
    const i=WOS.instance(), set=patch=>new Promise(ok=>i.setState(patch,()=>ok()));
    const root=document.getElementById('hmroot'), grid=document.getElementById('hmgrid');
    const pages=Array.from({length:12},(_,p)=>Array.from({length:12},(_,n)=>{
      const id='my_sample'+(12*p+n);
      i.A[id]={...i.A.forum,n:'應用 '+(12*p+n)};
      return id;
    }));
    const {wl,L}=i.state;
    await set({L:{pages,dock:L.dock},page:0,edit:true});
    const jig=Array.from(grid.querySelectorAll('.jig,.jig2'));
    const stopped=jig.every(el=>!el.closest('[inert]') && getComputedStyle(el).animationIterationCount!=='infinite');
    const hidden=grid.querySelectorAll('[inert] [data-x]').length;
    const active=grid.querySelectorAll('[data-app]:not([inert])').length;
    const dots=root.querySelectorAll('#hm-pages i').length;
    const [id,other]=pages[0], q=i.xy(i.where(i.state.L,other),i.state.L);
    const xy=i.xy;
    let calls=0, hits=0;
    i.xy=function(...a){calls++;return xy.apply(this,a);};
    i.g={mode:'drag',id};
    for(let n=0;n<120;n++) {
      if (i.hitIcon(q.x+44+n%7,q.y+31,id,true)?.id===other) hits++;
    }
    i.xy=xy;
    i.g=null;
    await set({edit:false});
    const neighbor=grid.querySelector('[data-app][inert] .app');
    const current=grid.querySelector('[data-app]:not([inert]) .app');
    neighbor.focus({preventScroll:true});
    const strayFocus=document.activeElement===neighbor;
    current.focus({preventScroll:true});
    const canFocus=document.activeElement===current;
    current.blur();
    // Hold a real animation between frames. The next press must take over
    // that exact position, including the frame before the first move.
    await set({page:1});
    const running=i._turn?.running || [];
    for (const a of running) {
      a.pause();
      a.currentTime=a.effect.getTiming().duration*.18;
    }
    const readX=()=>new DOMMatrixReadOnly(getComputedStyle(grid).transform).m41;
    const painted=readX();
    const grab=i.g={sx:190,lx:190,wide:false};
    i.startSwipe(grab);
    const grabError=Math.abs(readX()-painted);
    i.stopSwipe();
    const moves=WarmthMotion.gestures() && WarmthMotion.ms('page')>0;
    let absent=0, max=0;
    const check=()=>{
      const x=new DOMMatrixReadOnly(getComputedStyle(grid).transform).m41;
      const p=Math.max(0,Math.min(pages.length-1,Math.round(-x/390)));
      const nodes=new Set(Array.from(grid.querySelectorAll('[data-app]'),el=>el.dataset.app));
      max=Math.max(max,nodes.size);
      if (pages[p].some(key=>!nodes.has(key))) absent++;
    };
    for (const page of [1,2,3,4,5,11,0]) {
      await set({page});
      check();
      await new Promise(ok=>requestAnimationFrame(ok));
      check();
    }
    // Catch a page just after a turn starts, then swipe back across the
    // whole screen. Use a fixed starting position even on slower runners.
    let over=0;
    await set({page:6});
    for (const dir of [1,-1]) {
      const g=i.g={sx:190,lx:190+dir*360,wide:false};
      i.startSwipe(g);
      g.start=-390*(6-dir*.9);
      i.followSwipe(g);
      if (g.position==null) throw new Error('swipe did not follow the pointer');
      over=Math.max(over,Math.abs(g.position+390*6)-390);
      check();
      i.stopSwipe();
    }
    await set({page:4,edit:true,wl:Array.from({length:6},(_,n)=>({...wl[n%2],id:'w'+(n+1),p:4}))});
    const key='warmth.home.widgets', before=localStorage.getItem(key);
    const g=i.g={pid:82,wid:'w1',wide:true,base:{page:4,edit:true,wl:i.state.wl,L:i.state.L}};
    i.wDragStart('w1',104,168);
    await set({});
    let packs=0;
    const pack=i.wPack;
    i.wPack=function(...a){packs++;return pack.apply(this,a);};
    for (let n=0;n<120;n++) i.wDragMove(104+n%6,168+n%8);
    i.wPack=pack;
    i.wDragMove(532,328);
    i.finishPointer(g);
    i.wDragEnd(g);
    await set({});
    const saved=localStorage.getItem(key)===before && i.state.wl===g.base.wl;
    await set({wl,page:0,edit:false});
    return {stopped,hidden,active,dots,calls,hits,max,absent,over,packs,saved,blocked:g.blocked,
      strayFocus,canFocus,grabError,animated:running.length>0,moves};
  });
  assert.equal(report.active,12);
  assert.equal(report.hidden,0);
  assert.equal(report.stopped,true);
  assert.equal(report.strayFocus,false,'an adjacent icon cannot take focus');
  assert.equal(report.canFocus,true,'the current page remains accessible');
  assert.equal(report.animated,report.moves);
  assert.ok(report.grabError<1,'re-grabbing a turn keeps the strip under the finger');
  assert.equal(report.dots,7);
  assert.equal(report.hits,120);
  assert.ok(report.calls<=16,'no repeated measurement of the same slots');
  assert.ok(report.max<60,'mount only nearby pages');
  assert.equal(report.absent,0,'a fast page turn must keep the visible icons mounted');
  assert.ok(report.over<=12,'reversing a turn stays inside the mounted screens');
  assert.ok(report.packs<=6,'widget targets are reused within a page');
  assert.equal(report.blocked,true,'the file format only supports widgets on the first five pages');
  assert.equal(report.saved,true);
  const current=frame.locator('.pgd[aria-current="page"]');
  assert.equal(await frame.locator('.pgd[aria-current]').count(),9);
  assert.equal(await frame.locator('.pgd[tabindex="0"]').count(),1);
  for (const [key,page] of [['End',11],['ArrowLeft',10],['Home',0],['ArrowRight',1]]) {
    await current.press(key);
    await frame.waitForFunction(p=>WOS.instance().state.page===p,page);
    assert.ok(await current.evaluate(el=>el===document.activeElement));
  }
  console.log('✓ 144 shortcuts, uninterrupted page turns, keyboard navigation and widget bounds');
}
