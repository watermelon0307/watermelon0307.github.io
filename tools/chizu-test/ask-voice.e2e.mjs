// 模擬瀏覽器查詢離線聽寫和回傳片段，不開啟麥克風，也不連線到語音服務。
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async({open})=>{
  // 第一次載入前就掛好辨識器，避免重新整理中斷仍在下載的工具。
  const init=()=>{
    let finish;
    const delayed=new Promise(resolve=>{finish=resolve;});
    const log=window.voiceTest={requests:0,starts:0,aborts:0,release:()=>finish('available')};
    window.SpeechRecognition=class {
      processLocally=false;
      static available(){log.requests++;return delayed;}
      start(){log.starts++;log.mic=this;}
      stop(){this.onend();}
      abort(){log.aborts++;this.onend();}
      say(transcript,final=false){
        this.onresult({resultIndex:0,results:[{0:{transcript},isFinal:final}]});
        if(final)this.onend();
      }
    };
  };
  const p=await open({path:'/chizu/#/today',size:'phone',reduced:true,init});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const ask=p.locator('.sh-ask:visible').first(),box=ask.locator('input');
  const start=scope=>scope.getByRole('button',{name:'用說的',exact:true}).click();
  const stats=()=>p.evaluate(()=>[voiceTest.requests,voiceTest.starts,voiceTest.aborts]);
  const say=(phrase,final=false)=>p.evaluate(([t,f])=>voiceTest.mic.say(t,f),[phrase,final]);
  const move=hash=>p.evaluate(t=>{location.hash=t;},hash);
  const total=()=>p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.count('expense'));
  const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));

  // 打開錢包後才傳回可用，不能在新畫面啟動剛才要求的聽寫。
  await start(ask);
  await p.waitForFunction(()=>voiceTest.requests===1);
  await move('#/ledger');
  await ask.waitFor({state:'detached'});
  await p.evaluate(()=>voiceTest.release());
  await frame();
  assert.deepEqual(await stats(),[1,0,0]);

  await move('#/today');
  await start(ask);
  await p.waitForFunction(()=>voiceTest.starts===1);
  await say('午餐 120');
  await p.waitForFunction(()=>document.querySelector('.sh-ask input')?.value==='午餐 120');
  await box.fill('午餐 125 元');
  await say('午餐 999 元',true);
  await frame();
  assert.equal(await box.inputValue(),'午餐 125 元');
  assert.deepEqual(await stats(),[2,1,1]);
  await box.fill('');
  await start(ask);
  await p.waitForFunction(()=>voiceTest.starts===2);
  const sentence='今天午餐120元，搭車45元，買了一杯65元的奶茶。';
  await say(sentence,true);
  await ask.getByRole('button',{name:'送出'}).click();
  const batch=p.locator('.le-bat');
  await batch.waitFor();
  assert.equal(await batch.locator('li').count(),3);
  assert.match(await batch.locator('footer').innerText(),/230/);
  assert.equal(await total(),0);
  await p.keyboard.press('Escape');
  await batch.waitFor({state:'detached'});
  assert.equal(await box.inputValue(),sentence);
  await box.fill('');
  await start(ask);
  await p.waitForFunction(()=>voiceTest.starts===3);
  await move('#/ledger');
  await ask.waitFor({state:'detached'});
  await say('應忽略的舊語音 887',true);
  assert.deepEqual(await stats(),[4,3,2]);
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/speech.mjs')).listening.peek()),null);
  await move('#/today');
  await box.waitFor();
  assert.equal(await box.inputValue(),'');
  assert.equal(await total(),0);

  // 快速建立和快捷指令共用同一個聽寫生命週期。
  await p.locator('.sh-plus').first().click();
  const cap=p.locator('.sh-cap');
  await start(cap);
  await p.waitForFunction(()=>voiceTest.starts===4);
  await p.keyboard.press('Escape');
  await cap.waitFor({state:'detached'});
  await say('已關閉的草稿 999 元',true);
  await frame();
  assert.deepEqual(await stats(),[5,4,3]);
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/settings.mjs')).settings.peek('cap.draft')),undefined);

  await p.evaluate(async()=>{(await import('/chizu/shell/state.mjs')).helper.value='cmd';});
  const cmd=p.locator('.sh-cmd');
  await start(cmd);
  await p.waitForFunction(()=>voiceTest.starts===5);
  await cmd.locator('input[aria-label=快捷指令]').fill('買牛奶');
  await say('舊指令',true);
  await frame();
  assert.equal(await cmd.locator('input[aria-label=快捷指令]').inputValue(),'買牛奶');
  assert.deepEqual(await stats(),[6,5,4]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 延遲聽寫不跨頁啟動，改字後不被遲到的辨識結果覆蓋，語音三筆先核對');
});
