// 只在目前頁提早載入語音元件。其他模組仍未回應時，可以先輸入或修改偏好。
import assert from 'node:assert/strict';
import {withBrowser,SIZES,overflow} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const size={...SIZES.phone};
  if(process.env.CHIZU_BROWSER==='firefox')delete size.isMobile;
  const ctx=await browser.newContext({...size,serviceWorkers:'block',locale:'zh-TW',reducedMotion:'reduce'});
  await ctx.addInitScript(()=>{
    window.micRequests=0;
    window.languageRequests=0;
    const reject=()=>{window.micRequests++;return Promise.reject(Error('沒有要求開啟麥克風'));};
    if(navigator.mediaDevices)Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:reject});
    class Stub{static available(){window.languageRequests++;return 'unavailable';}start(){window.micRequests++;}abort(){}stop(){}}
    Object.defineProperty(window,'SpeechRecognition',{value:Stub});
    Object.defineProperty(window,'webkitSpeechRecognition',{value:Stub});
  });
  const blocked='**/modules/pets/module.mjs';
  const errors=[],remote=[];
  try{
    for(const path of ['settings/voice','voice']){
      const p=await ctx.newPage();
      p.setDefaultTimeout(32000);
      let release;
      const gate=new Promise(done=>{release=done;});
      p.on('pageerror',e=>errors.push(e.message));
      p.on('request',r=>{
        if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)remote.push(r.url());
      });
      try{
        await p.route(blocked,async r=>{await gate;await r.continue();});
        const waiting=p.waitForRequest(blocked);
        await p.goto(url+'/chizu/#/'+path,{waitUntil:'domcontentloaded'});
        await waiting;
        const ready=p.locator('html[data-ready]');
        const review=p.getByRole('switch',{name:'送出前確認',exact:true});
        const body=p.locator('.vs-page').getByRole('textbox',{name:'逐字稿',exact:true});
        const content='待辦 整理研究紀錄\n開會前先確認圖表';
        if(path==='voice'){
          await body.fill(content);
          assert.equal(await p.locator('.vs-page').getByRole('button',{name:'分行整理',exact:true}).isEnabled(),true);
        }else{
          await review.click();
          assert.equal(await review.getAttribute('aria-checked'),'true');
        }
        assert.equal(await ready.count(),0);
        release();
        await ready.waitFor({state:'attached'});
        if(path==='voice'){
          assert.equal(await body.inputValue(),content);
          assert.equal(await p.evaluate(()=>document.activeElement.tagName),'TEXTAREA');
        }else{
          assert.equal(await review.getAttribute('aria-checked'),'true');
          assert.equal(await p.evaluate(async()=>(await import('./core/settings.mjs')).settings.peek('voice.review')),true);
        }
        assert.deepEqual(await overflow(p),[]);
        assert.equal(await p.evaluate(()=>window.micRequests),0);
        assert.equal(await p.evaluate(()=>window.languageRequests),0);
      }finally{release();await p.close();}
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(remote,[]);
    console.log('✓ 語音設定和逐字稿可先操作，背景載入不重設開關、文字或焦點，未啟動錄音、聽寫或連外');
  }finally{await ctx.close();}
});
