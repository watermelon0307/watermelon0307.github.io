// Exercise the packaged OCR engine and language packs over loopback. The
// Capacitor methods are stubs. No display, photos or provider access needed.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const dist=new URL('../../native/node_modules/',import.meta.url);
const files={
  'tesseract.min.js':'tesseract.js/dist/tesseract.min.js',
  'worker.min.js':'tesseract.js/dist/worker.min.js',
  'core/tesseract-core-simd-lstm.wasm.js':'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'core/tesseract-core-lstm.wasm.js':'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'lang/chi_tra.traineddata.gz':'@tesseract.js-data/chi_tra/4.0.0_best_int/chi_tra.traineddata.gz',
  'lang/eng.traineddata.gz':'@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
};
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{
  async serve(req,res,path) {
    if (path==='ocr.html') {
      res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><meta charset="utf-8"><body></body>');
      return true;
    }
    if (!path.startsWith('vendor/tesseract/')) return;
    const name=path.slice('vendor/tesseract/'.length);
    if (!Object.hasOwn(files,name)) {res.writeHead(404).end(); return true;}
    const data=await readFile(new URL(files[name],dist));
    res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':'application/gzip'}).end(data);
    return true;
  }
});
try {
  const errors=[],remote=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if (/^https?:/.test(req.url()) && !req.url().startsWith(base+'/')) remote.push(req.url());});
  await page.goto(base+'/ocr.html');
  await page.evaluate(()=>{
    const fake={status:async()=>({capturing:false}),addListener(){},setOptions:async()=>{}};
    window.YWNative={native:true,platform:'android',plugin:()=>fake};
    window.testImage=async lines=>{
      const c=document.createElement('canvas');
      c.width=1040;
      c.height=60+lines.length*105;
      const gc=c.getContext('2d');
      gc.fillStyle='#fff';
      gc.fillRect(0,0,c.width,c.height);
      gc.fillStyle='#15191f';
      gc.font='58px "Noto Sans CJK TC", sans-serif';
      lines.forEach((line,n)=>gc.fillText(line,64,99+105*n));
      return new Promise(resolve=>c.toBlob(resolve,'image/png'));
    };
  });
  await page.addScriptTag({url:base+'/yw-screen.js'});
  await page.addStyleTag({url:base+'/yw-screen.css'});
  const read=await page.evaluate(async()=>{
    const input=await testImage(['今天是星期三','WARMTH 2026']);
    const out=await YWScreen.recognizeLocal(input);
    return {engine:out.engine,text:out.text,lines:out.lines.map(l=>l.box)};
  });
  console.log('local OCR',read.text);
  assert.equal(read.engine,'tesseract');
  assert.match(read.text.replace(/\s/g,''),/WARMTH2026/i);
  assert.match(read.text.replace(/\s/g,''),/星期/);
  assert.ok(read.lines.length>=2 && read.lines.every(box=>box.every(x=>x>=0 && x<=1)));
  if (process.env.SCREEN_SHOTS) {
    await page.evaluate(async()=>{
      const blob=await testImage(['今天是星期三','WARMTH 2026']);
      document.body.style.background='linear-gradient(165deg,#b4c6e3,#ebf5ff)';
      await YWScreen.openShare({conversationId:'local',name:'小雪',shot:{blob}});
    });
    await page.waitForSelector('[data-s=region]');
    await page.check('[data-t=textOnly]');
    await page.click('[data-m=翻譯]');
    await page.click('[data-l=英文]');
    await page.waitForTimeout(380);
    await page.screenshot({path:process.env.SCREEN_SHOTS+'/screen-ocr.png'});
    await page.evaluate(()=>YWScreen.handleBack());
    await page.waitForSelector('.yw-scr-sheet',{state:'detached'});
  }
  await page.evaluate(async()=>{
    const blob=await testImage(['Password 123456','WARMTH 2026']);
    await YWScreen.openShare({conversationId:'local',shot:{blob}});
  });
  await page.waitForSelector('[data-s=region]');
  const checked=await page.inputValue('[data-t=text]');
  assert.doesNotMatch(checked,/123456/);
  assert.ok(await page.isDisabled('[data-s=send]'));
  await page.waitForSelector('.yw-scr-ok');
  const black=await page.evaluate(async()=>{
    const img=document.querySelector('.yw-scr-pv img');
    await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    const g=canvas.getContext('2d');g.drawImage(img,0,0);
    return g.getImageData(370,80,1,1).data[0];
  });
  assert.ok(black<10);
  await page.evaluate(()=>YWScreen.handleBack());
  await page.waitForSelector('.yw-scr-sheet',{state:'detached'});
  await page.evaluate(async()=>{
    const net=window.fetch.bind(window);
    window.apiCalls=[];
    window.fetch=async (path,init)=>{
      if (!String(path).startsWith('/api/')) return net(path,init);
      if (init?.method==='POST') window.apiCalls.push(path);
      return Response.json({id:'shot-01',enabled:true});
    };
    const blob=await testImage(['顯示與文字','通知設定','語音和字幕']);
    await YWScreen.openShare({conversationId:'local',characterId:'actor',name:'小雪',shot:{blob},mode:'下一步'});
  });
  await page.waitForSelector('[data-s=region]');
  const actual=await page.inputValue('[data-t=text]');
  console.log('guide OCR',actual);
  assert.match(actual.replace(/\s/g,''),/通知設定/);
  await page.check('[data-t=guide]');
  await page.check('[data-t=textOnly]');
  await page.click('[data-s=send]');
  await page.waitForSelector('.yw-scr-guide');
  await page.evaluate(()=>YWScreen.guideReply('local','actor','shot-01','點第二列的「通知設定」。'));
  await page.waitForSelector('.yw-scr-guide i',{timeout:2200});
  assert.deepEqual(await page.evaluate(()=>apiCalls),['/api/conversations/local/messages']);
  const mid=await page.evaluate(()=>{
    const b=document.querySelector('.yw-scr-guide i').getBoundingClientRect();
    const g=document.querySelector('.yw-scr-guide').getBoundingClientRect();
    return Math.abs((b.top+b.bottom-g.top-g.bottom)/2);
  });
  assert.ok(mid<12,'highlight lands on second row');
  assert.deepEqual(errors,[]);
  assert.deepEqual(remote,[]);
  console.log('✓ Packaged Traditional Chinese and English OCR, local masking, risk confirmation and real line coordinates');
} finally { await browser.close(); srv.close(); }
