// Real IME modules and local dictionaries. A minimal host supplies the
// same keyboard interface as the app, without an account or conversation.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

let allow=false,hits=0;
const errors=[];
const {page,browser,srv,base}=await localBrowser(undefined,[],{serve(req,res,path){
  if(path==='keys.html'){
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end(
      '<!DOCTYPE html><meta charset=utf-8><div id="kbroot"></div><script src="/os/ime/ime.js"></script>');
    return true;
  }
  if(path==='os/ime/data/zh-bi.bin'){
    hits++;
    if(!allow){res.writeHead(503,{'cache-control':'no-store'}).end();return true;}
  }
  return false;
}});
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/keys.html');
  await page.evaluate(()=>{
    window.I=WarmthIME;
    window.text=[];
    window.host={
      state:{kb:{lay:'abc'},kbc:{ime:{v:1,on:['pinyin','hand','en'],cur:'pinyin',pause:300,script:'hant'}}},
      kbDown(){},kbUp(){},kbNative(){},kbGet:()=>({t:'',c:0}),kbIns:t=>text.push(t),
      kbCfg(patch){Object.assign(this.state.kbc,patch);},
      kbVals(on=true){return {on,h:245,kh:48,keys:[{cls:'key k-globe',x:0,y:100,w:40},{cls:'key k-pad',x:0,y:0,w:200}]};},
      setState(fn){Object.assign(this.state,fn(this.state));}
    };
    window.st=I.attach(host);
    I.BI_RETRY_MS=0;
    // Use wall clock offsets only for the explicit reconnect backoff.
    const now=Date.now;
    window.jump=0;
    Date.now=()=>now()+window.jump;
    host.kbVals();
  });
  const state=status=>page.waitForFunction(s=>I.bigramState()===s,status,{timeout:20000});
  await state('retry');
  for(const next of ['retry','off']){
    await page.evaluate(()=>host.kbVals());
    await state(next);
  }
  assert.equal(hits,3);
  await page.evaluate(()=>{
    for(let i=0;i<20;i++)host.kbVals();
    I.BI_RETRY_MS=20000;
    I.select(host,'en');
    for(let i=0;i<20;i++)window.dispatchEvent(new Event('online'));
    host.kbVals();
  });
  assert.equal(hits,3);
  await page.evaluate(()=>{I.select(host,'pinyin');host.kbVals(false);});
  assert.equal(hits,3);
  await page.evaluate(()=>host.kbVals());
  await state('off');
  assert.equal(hits,4);
  await page.evaluate(()=>{
    for(let i=0;i<20;i++){
      window.dispatchEvent(new Event('online'));
      host.kbVals();
    }
  });
  assert.equal(hits,4);
  allow=true;
  await page.evaluate(()=>{jump+=21000;host.kbVals();});
  await state('on');
  assert.equal(hits,5);

  const gestures=await page.evaluate(async()=>{
    const down=()=>host.kbDown({k:'globe'},null,null,{},new PointerEvent('pointerdown',{pointerId:8,isPrimary:true}));
    const send=(type,id=8)=>window.dispatchEvent(new PointerEvent(type,{pointerId:id}));
    down();send('pointerup',11);
    const other=!!st.globe;
    send('pointercancel');
    const kept=I.current(host);
    down();window.dispatchEvent(new Event('blur'));
    down();window.dispatchEvent(new Event('wos:cover'));
    await new Promise(resolve=>setTimeout(resolve,500));
    return {other,kept,menu:!!st.menu,live:!!st.globe,after:I.current(host)};
  });
  assert.deepEqual(gestures,{other:true,kept:'pinyin',menu:false,live:false,after:'pinyin'});
  await page.evaluate(()=>{I.select(host,'hand');host.kbVals();});
  await page.waitForFunction(()=>I.current(host)==='hand');
  const interrupted=await page.evaluate(async()=>{
    const pad=document.querySelector('.kime-pad'),h=st.hw;
    const draw=(type,id,x=30)=>pad.dispatchEvent(new PointerEvent(type,{
      pointerId:id,clientX:x,clientY:15,pointerType:'touch',isPrimary:id===1
    }));
    draw('pointerdown',1);
    draw('pointermove',1,60);
    draw('pointerdown',2);
    draw('pointerup',2);
    const own=h.pid===1&&h.cur?.length===2&&h.strokes.length===0;
    draw('pointercancel',1);
    draw('pointerdown',1);
    draw('lostpointercapture',1);
    const idle=!h.cur&&!h.pending&&!h.strokes.length;
    draw('pointerdown',1);draw('pointerup',1);
    draw('pointerdown',1);draw('pointercancel',1);
    await new Promise(resolve=>setTimeout(resolve,500));
    return {own,idle,kept:h.strokes.length,words:text.slice()};
  });
  assert.deepEqual(interrupted,{own:true,idle:true,kept:1,words:[]});
  assert.deepEqual(errors,[]);
  console.log('✓ 中文詞庫在斷線後限流恢復，取消手勢不切語言、不寫入草稿');
}finally{await browser.close();srv.close();}
