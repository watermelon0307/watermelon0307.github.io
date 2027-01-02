// Rebuild translated rows in the same turn, as chat and the desktop do.
// Counts are observable DOM reads; browser timings are diagnostic only.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',err=>errors.push(err.name));
try{
  await page.goto(base+'/offline.html');
  await page.evaluate(()=>{
    document.body.replaceChildren();
    localStorage.setItem('warmth.lang','zh-Hant');
  });
  await page.addScriptTag({url:base+'/os/i18n.js'});
  await page.addScriptTag({url:base+'/yw-hans.js'});
  const report=await page.evaluate(async()=>{
    const h=HTMLElement.prototype, native=Object.getOwnPropertyDescriptor(h,'isContentEditable');
    const sample={checks:0,reads:0,items:320,rows:[]};
    const root=document.body.appendChild(document.createElement('section'));
    const model='<article><div><div><span><b>語音訊息</b> · <i>訊息</i></span><p>早安，歡迎回來</p></div></div></article>';
    root.innerHTML=model.repeat(sample.items);
    const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
    await flush();
    Object.defineProperty(h,'isContentEditable',{...native,get(){
      const t=performance.now();const v=native.get.call(this);
      sample.checks++;sample.reads+=performance.now()-t;return v;
    }});
    try{
      for(let k=0;k<4;k++){
        sample.checks=sample.reads=0;
        const start=performance.now();
        WarmthI18n.setLang('zh-Hans');
        const set=performance.now();
        await flush();
        const end=performance.now();
        if(!Array.from(root.querySelectorAll('b')).every(b=>b.textContent==='语音消息'))throw Error('missing labels');
        const pass=[sample.checks,Math.round(sample.reads),Math.round(set-start),Math.round(end-start)];
        sample.checks=sample.reads=0;
        WarmthI18n.setLang('zh-Hant');
        await flush();
        if(!Array.from(root.querySelectorAll('b')).every(b=>b.textContent==='語音訊息'))throw Error('missing originals');
        sample.rows.push({on:pass,off:[sample.checks,Math.round(sample.reads)]});
      }
    }finally{Object.defineProperty(h,'isContentEditable',native)}
    return sample;
  });
  console.log('Label switch',JSON.stringify(report));
  for(const {on,off} of report.rows){
    // Each row has seven elements. Do not walk all enclosing elements
    // again for every text node. No wall-clock limit on a busy runner.
    assert.ok(on[0]>0 && on[0]<=8*report.items,'redundant checks on activation: '+on[0]);
    assert.ok(off[0]>0 && off[0]<=8*report.items,'redundant checks on restoration: '+off[0]);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close()}
