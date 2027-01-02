// PERF_ONLY=stickers PERF_OUT=out.json node tools/perf-test/perf.mjs
// Local SQLite, real two-frame GIFs and the regular Main /uploads/ route.
import assert from 'node:assert/strict';

const count=480;
const before=process.env.GIF_BASELINE==='1';
const short=process.env.GIF_QUICK==='1';

export async function seedStickers(p) {
  const size=await p.evaluate(async count=>{
    // Lossless GIF89a. Repeated clear codes keep the two-colour LZW codes
    // at three bits. The two frames use opposite colours.
    const side=96;
    const gif=[71,73,70,56,57,97,side,0,side,0,128,0,0,55,120,211,245,205,158,
      33,255,11,...new TextEncoder().encode('NETSCAPE2.0'),3,1,0,0,0];
    for(let phase=0;phase<2;phase++){
      gif.push(33,249,4,0,13,0,0,0,44,0,0,0,0,side,0,side,0,0,2);
      const data=[];
      let acc=0,bits=0;
      function emit(code) {
        acc|=code<<bits;bits+=3;
        if(bits>=8){data.push(acc&255);acc>>=8;bits-=8;}
      }
      for(let y=0;y<side;y++)for(let x=0;x<side;x++){
        emit(4);
        emit(Number((x-48)**2+(y-48)**2<1050)^phase);
      }
      emit(5);if(bits)data.push(acc);
      for(let k=0;k<data.length;k+=255)gif.push(Math.min(data.length-k,255),...data.slice(k,k+255));
      gif.push(0);
    }
    gif.push(59);
    const {db,now}=YWVecMemApp;
    const {files}=__yuwenLocal;
    const dir=db.raw.key.replace(/^sqlite:/,'').replace(/\/[^/]+$/,'');
    const at=now().getTime();
    db.setSetting('angel:sim',false);
    db.run('BEGIN');
    try{
      for(let i=0;i<count;i++){
        const n=String(i).padStart(3,'0'),url='/uploads/load_'+n+'.gif';
        const bytes=Uint8Array.from(gif);
        bytes[13]=i%180;bytes[14]=80+Math.floor(i/180);
        files.set(dir+url,bytes);
        db.run('INSERT INTO stickers_ai(id, name, meaning, url, created_at) VALUES (?,?,?,?,?)',
          'gif_'+n,'色點'+n,'動態圖',url,at-i);
      }
      db.run('COMMIT');
    }catch(e){db.run('ROLLBACK');throw e;}
    const response=await fetch('/uploads/load_000.gif');
    if(!response.ok)throw Error('fixture missing in local uploads');
    const bytes=await response.arrayBuffer();
    if(window.ImageDecoder){
      const image=new ImageDecoder({type:'image/gif',data:bytes});
      await image.tracks.ready;
      if(image.tracks.selectedTrack.frameCount!==2)throw Error('not animated');
      for(let i=0;i<2;i++){
        const {image:frame}=await image.decode({frameIndex:i});
        if(frame.displayWidth!==side || frame.displayHeight!==side)throw Error('bad size');
        frame.close();
      }
      image.close();
    }
    return {fileBytes:gif.length,checkedFrames:window.ImageDecoder?2:null,width:side,height:side};
  },count);
  console.log('GIF fixture',size);
  return size;
}
function quantiles(values){
  const s=values.toSorted((a,b)=>a-b);
  const at=p=>s[Math.ceil(p*s.length)-1];
  return {n:s.length,p50:at(.5),p95:at(.95),p99:at(.99),max:s.at(-1)};
}
export async function verifyStickers({p,mf,c,errs,seed}) {
  const engine=p.context().browser();
  const out={browser:engine.browserType().name(),engine:engine.version(),count,seed,before,short,errors:errs};
  await mf.waitForFunction(()=>WOS.instance()?.__stkp);
  out.deviceMemory=await mf.evaluate(()=>navigator.deviceMemory);
  const limit=out.deviceMemory<=4?40:96;
  await mf.evaluate(({size})=>{
    const probe=window.probeGIF={issued:0,returned:0,revoked:0,alive:new Set(),peak:0,live:0,peakBytes:0,
      target:0,frames:[],frameActive:false,opens:0,paths:new Set(),reflows:0};
    const orig=top.fetch;
    top.fetch=function(url){
      if(typeof url==='string' && url.startsWith('/uploads/load_')){
        probe.issued++;probe.paths.add(url);
      }
      return orig.apply(this,arguments);
    };
    const create=URL.createObjectURL,release=URL.revokeObjectURL;
    URL.createObjectURL=function(blob) {
      const url=create.apply(this,arguments);
      if(blob.size===size){
        probe.alive.add(url);
        probe.returned++;
        probe.live+=size;
        probe.peak=Math.max(probe.peak,probe.alive.size);
        probe.peakBytes=Math.max(probe.peakBytes,probe.live);
      }
      return url;
    };
    URL.revokeObjectURL=function(url){
      if(probe.alive.delete(url)){probe.revoked++;probe.live-=size;}
      return release.apply(this,arguments);
    };
    probe.sample=function(){
      const cells=[...document.querySelectorAll('.stkc>i,.sp-cell>i,.sp-pv>i')];
      const active=cells.filter(el=>{
        const style=el.getAttribute('style')||'';
        return style.includes('blob:');
      });
      const grid=document.querySelector('.sp-mgr [data-grid]') || document.querySelector('.stkg');
      const rect=grid?.getBoundingClientRect();
      const visible=active.filter(el=>{
        const r=el.getBoundingClientRect();
        return rect && r.bottom>Math.max(rect.top,0) && r.top<Math.min(rect.bottom,innerHeight);
      });
      return {cells:cells.length,shown:active.length,inView:visible.length,issued:probe.issued,unique:probe.paths.size,
        loaded:probe.returned,retained:probe.alive.size,bytes:probe.live,peak:probe.peak,peakBytes:probe.peakBytes,revoked:probe.revoked};
    };
    probe.start=function(){
      let t=0;
      probe.frameActive=true;
      function loop(time){
        if(!probe.frameActive)return;
        if(t)probe.frames.push(+(time-t).toFixed(1));
        t=time;requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    };
  },{size:seed.fileBytes});
  const sample=()=>mf.evaluate(()=>probeGIF.sample());
  const frames=n=>mf.evaluate(async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);},n);
  const heap=async()=>{
    // The GIF request, decode, scrolling and blob lifetime tests use the
    // page directly. JS heap sizes are a Chromium-only diagnostic.
    if (!c && out.browser==='webkit')return null;
    await c.send('HeapProfiler.collectGarbage');
    const result=await c.send('Runtime.getHeapUsage');
    return {used:result.usedSize,backing:result.backingStorageSize};
  };
  out.heapStart=await heap();
  const start=await mf.evaluate(()=>performance.now());
  await mf.locator('.stkbtn[aria-label*="表情包"]').click();
  await mf.locator('.stkt [aria-label^="我的表情包"]').click();
  await mf.locator('.stkc[aria-label*="色點000"]').waitFor();
  await mf.waitForFunction(()=>probeGIF.returned>0,null,{timeout:18000});
  out.firstMs=Math.round(await mf.evaluate(()=>performance.now())-start);
  await frames(12);
  out.open=await sample();
  console.log('panel',out.open);
  assert.ok(out.open.shown>0);
  if(!before)assert.ok(out.open.issued>0 && out.open.issued<80 && out.open.shown<50);
  const grid=mf.locator('.stkg');
  await grid.waitFor();
  const geo=await grid.evaluate(el=>({h:el.clientHeight,total:el.scrollHeight,children:el.childElementCount}));
  console.log('geometry',geo);
  const ranged=await mf.locator('.stk-range').count();
  if(!before){
    assert.equal(ranged,1);
    assert.ok(out.open.cells<=55);
  }
  out.geometry=geo;
  await mf.evaluate(()=>probeGIF.start());
  const stops=short?6:Math.min(155,Math.ceil((geo.total-geo.h)/(geo.h*.88)));
  for(let i=1;i<=stops;i++){
    await grid.evaluate((el,pos)=>{el.scrollTop=(el.scrollHeight-el.clientHeight)*pos;},i/stops);
    await frames(3);
  }
  await mf.waitForFunction(()=>probeGIF.paths.has('/uploads/load_479.gif'),null,{timeout:12000});
  await frames(8);
  const times=await mf.evaluate(()=>{probeGIF.frameActive=false;return probeGIF.frames;});
  out.frame=quantiles(times); out.intervals=times;
  out.bottom=await sample();
  console.log('bottom',out.bottom,'frames',out.frame);
  if(!short)assert.equal(out.bottom.unique,count);
  if(!before){
    assert.ok(out.bottom.shown<50);
    assert.ok(out.bottom.peak<=limit);
    assert.equal(out.bottom.loaded-out.bottom.revoked,out.bottom.retained);
  }
  const last=mf.locator('.stkc[aria-label*="色點479"] i');
  await last.waitFor();
  const display=await last.evaluate(el=>getComputedStyle(el).backgroundImage);
  assert.match(display,/blob:/);
  await last.evaluate(async el=>{
    const img=new Image();
    img.src=getComputedStyle(el).backgroundImage.slice(5,-2);
    await img.decode();
    if(img.naturalWidth!==96 || img.naturalHeight!==96)throw Error('last GIF failed to decode');
  });
  await mf.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:cover')));
  out.hidden=await sample();
  if(!before)assert.equal(out.hidden.shown,0);
  await mf.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:uncover')));
  await mf.waitForFunction(()=>{
    const el=document.querySelector('.stkc[aria-label*="色點479"] i');
    return el && getComputedStyle(el).backgroundImage.includes('blob:');
  });
  await frames(4);
  out.wake=await sample();
  await mf.locator('.stkp .stks input').fill('色點079');
  await mf.waitForFunction(()=>document.querySelectorAll('.stkc[aria-label*="色點"]').length===1);
  await mf.waitForFunction(()=>getComputedStyle(document.querySelector('.stkc[aria-label*="色點079"] i')).backgroundImage.includes('blob:'));
  out.filtered=await sample();
  console.log('filtered',out.filtered);
  assert.equal(out.filtered.shown,1);
  await mf.locator('.stkp .stks input').fill('');
  await mf.locator('.stkc[aria-label^="整理我的"]').click();
  const mgr=mf.locator('.sp-mgr');
  await mgr.waitFor();
  await mf.waitForFunction(()=>probeGIF.sample().shown>0);
  await frames(8);
  out.manager=await sample();
  console.log('manager',out.manager);
  const visible=await mgr.locator('.sp-cell').count();
  if(before)assert.equal(visible,count);
  else {
    assert.ok(visible>0&&visible<=80);
    const managerGrid=mgr.locator('[data-grid]');
    await managerGrid.evaluate(el=>{el.scrollTop=el.scrollHeight});
    const tail=mgr.locator('[data-position="'+(count-1)+'"]');
    await tail.waitFor();
    // The grid also sits inside a scrollable bottom sheet on short screens.
    await tail.scrollIntoViewIfNeeded();
    await mf.waitForFunction(n=>getComputedStyle(document.querySelector('.sp-grid [data-position="'+n+'"] i')).backgroundImage.includes('blob:'),count-1);
    assert.ok(await mgr.locator('.sp-cell').count()<=80);
  }
  if(!before)assert.ok(out.manager.shown<80);
  await mgr.locator('[data-q]').fill('色點479');
  await mgr.locator('[data-id="gif_479"]').click();
  await mf.locator('.sp-ed .sp-pv i').waitFor();
  await mf.waitForFunction(()=>getComputedStyle(document.querySelector('.sp-ed .sp-pv i')).backgroundImage.includes('blob:'));
  if(before)await mf.locator('.sp-ed .xp-scrim').click({position:{x:5,y:4}});
  else await mf.getByRole('button',{name:'取消編輯',exact:true}).click();
  await mf.locator('.sp-ed').waitFor({state:'detached'});
  await mgr.locator('[data-x=close]:not(.xp-scrim)').first().click();
  await mgr.waitFor({state:'detached'});
  if(!before)await mf.waitForFunction(n=>probeGIF.alive.size<=n,limit,{timeout:12000});
  out.closed=await sample();
  out.heapClosed=await heap();
  assert.equal(out.closed.shown,0);
  await mf.locator('.stkbtn[aria-label*="表情包"]').click();
  await mf.locator('.stkt [aria-label^="我的表情包"]').click();
  await mf.waitForFunction(()=>probeGIF.sample().shown>0);
  await frames(5);
  out.reopened=await sample();
  console.log('closed',out.closed,'reopened',out.reopened);
  if(!before){
    assert.ok(out.reopened.shown<50);
    assert.ok(out.reopened.peak<=limit);
    assert.ok(out.reopened.revoked>0);
    assert.ok(out.reopened.issued-out.closed.issued<50);
  }
  if(ranged){
    const key=async (value,position)=>{
      await p.keyboard.press(value);
      await mf.waitForFunction(n=>document.activeElement?.dataset.position===String(n),position,{timeout:5000});
      await frames(3);
      const state=await grid.evaluate(el=>{
        const view=el.getBoundingClientRect(),cell=el.querySelector(':focus').getBoundingClientRect();
        return {inside:cell.top>=view.top-1&&cell.bottom<=view.bottom+1,buttons:el.querySelectorAll('.stkc').length};
      });
      assert.ok(state.inside&&state.buttons<=56,JSON.stringify(state));
      return state;
    };
    const first=mf.locator('.stkc[aria-label*="色點000"]');
    await first.focus();
    out.keyboard=[await key('ArrowDown',7),await key('End',481),await key('ArrowLeft',480),
      await key('Home',0),await key('ArrowRight',1),await key('ArrowRight',2)];
    await first.hover();
    await p.mouse.down();
    try{
      const dialog=mf.locator('.sp-ed [data-n]');
      await dialog.waitFor({timeout:6000});
      assert.equal(await dialog.inputValue(),'色點000');
    }finally{await p.mouse.up();}
    await mf.getByRole('button',{name:'取消編輯',exact:true}).click();
    await mf.locator('.sp-ed').waitFor({state:'detached'});
    out.held=true;
    await first.click();
    await mf.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.stk.mine.rec')||'[]')[0]==='gif_000',null,{timeout:6000});
    out.chosen=await mf.evaluate(()=>JSON.parse(localStorage.getItem('warmth.stk.mine.rec'))[0]);
  }
  assert.equal(errs.length,0);
  return out;
}
