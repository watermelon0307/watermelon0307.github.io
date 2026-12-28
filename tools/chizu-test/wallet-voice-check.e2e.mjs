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
  const p=await open({path:'/chizu/money.html#/ledger',size:'phone',reduced:true,init});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const cap=p.locator('.le-cap').first(),box=cap.getByLabel('記一筆，用一句話');
  const start=()=>cap.getByRole('button',{name:'語音記帳',exact:true}).click();
  const stats=()=>p.evaluate(()=>[voiceTest.requests,voiceTest.starts,voiceTest.aborts]);
  const say=(phrase,final=false)=>p.evaluate(([t,f])=>voiceTest.mic.say(t,f),[phrase,final]);
  const tab=name=>p.locator('.le-bottom').getByRole('button',{name,exact:true}).click();
  const total=()=>p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.count('expense'));
  const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));

  await start();
  await p.waitForFunction(()=>voiceTest.requests===1);
  await cap.getByRole('button',{name:'取消準備',exact:true}).click();
  assert.deepEqual(await stats(),[1,0,0]);
  await start();
  await p.waitForFunction(()=>voiceTest.requests===2);
  await tab('分析');
  await cap.waitFor({state:'detached'});
  await p.evaluate(()=>voiceTest.release());
  await frame();
  assert.deepEqual(await stats(),[2,0,0]);
  assert.equal(await total(),0);
  await tab('首頁');
  await start();
  await p.waitForFunction(()=>voiceTest.starts===1);
  await say('下午茶 65');
  await p.waitForFunction(()=>document.querySelector('.le-cap input')?.value==='下午茶 65');
  await box.fill('下午茶 75');
  await say('不再接收的片段 211',true);
  await frame();
  assert.equal(await box.inputValue(),'下午茶 75');
  assert.deepEqual(await stats(),[3,1,1]);
  await box.fill('');
  await start();
  await p.waitForFunction(()=>voiceTest.starts===2);
  await say('書本 310');
  const hide=name=>p.locator('.le-wallet').getByRole('button',{name,exact:true}).click();
  await hide('遮住金額');
  await p.waitForFunction(()=>voiceTest.aborts===2);
  await say('不再顯示的片段 310',true);
  await frame();
  assert.equal(await box.inputValue(),'');
  assert.equal(await p.locator('.le-bat').count(),0);
  assert.deepEqual(await stats(),[4,2,2]);
  await hide('顯示金額');
  await start();
  await p.waitForFunction(()=>voiceTest.starts===3);
  await say('今天午餐一百二十元搭車四十五元買了一杯六十五元的奶茶合計兩百三十元',true);
  const batch=p.locator('.le-bat');
  await batch.waitFor();
  assert.equal(await batch.locator('li input[aria-label$=金額]').count(),3);
  assert.match(await batch.locator('.le-stated [role=status]').innerText(),/230.*3 筆相符/s);
  assert.equal(await total(),0);
  await batch.getByRole('button',{name:'存到待確認'}).click();
  await batch.waitFor({state:'detached'});
  assert.equal(await total(),0);
  assert.equal(await p.evaluate(async()=>(await import('/chizu/modules/ledger/review-data.mjs')).pending().length),3);
  assert.equal(await box.inputValue(),'');
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/speech.mjs')).listening.peek()),null);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 小金庫等候聽寫時離開不啟動，改字及遮住金額會取消，口述合計只核對');
});
