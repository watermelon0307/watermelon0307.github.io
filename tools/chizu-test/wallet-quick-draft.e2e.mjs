// 快速記帳只在這個未鎖定的錢包畫面保留原句。核對與入帳是兩個步驟。
import assert from 'node:assert/strict';
import {withBrowser, overflow, waitForModuleState} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T12:00:00+08:00',reduced:true});
  p.setDefaultTimeout(40000);
  const wallet=p.locator('.le-wallet'), form=p.locator('.le-add'), batch=p.locator('.le-bat');
  const line=wallet.getByLabel('記一筆，用一句話',{exact:true});
  const tap=(parent,name)=>parent.getByRole('button',{name,exact:true}).click();
  const tab=name=>tap(p.locator('.le-bottom'),name);
  const leave=async()=>{await p.keyboard.press('Escape');await batch.waitFor({state:'detached'});};
  const submit=async()=>{await batch.locator('button[type=submit]').click();await batch.waitFor({state:'detached'});};
  const rows=()=>p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    return L.pick({}).map(x=>[x.amount,x.account,x.currency]).sort((a,b)=>a[0]-b[0]);
  });
  const setting=(key,v)=>p.evaluate(async([key,v])=>(await import('/chizu/core/settings.mjs')).settings.set(key,v),[key,v]);
  await wallet.waitFor();
  const [cash,other]=await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    return ['現金','車票'].map(title=>L.saveAcc(null,{title,type:'cash',currency:'TWD',now:600}).id);
  });
  await setting('ledger.account',cash);
  const text='今天午餐120元，搭車45元，買了一杯65元的奶茶。';
  await line.fill(text);
  await tab('帳單');await wallet.waitFor({state:'detached'});await tab('首頁');
  assert.equal(await line.inputValue(),text);
  await line.press('Enter');await batch.waitFor();
  assert.equal(await batch.locator('li').count(),3);
  assert.match(await batch.locator('footer').innerText(),/230/);
  await leave();
  assert.equal(await line.inputValue(),text);
  assert.deepEqual(await rows(),[]);
  await line.press('Enter');await submit();
  assert.equal(await line.inputValue(),'');
  assert.deepEqual(await rows(),[45,65,120].map(n=>[n,cash,'TWD']));

  // 只輸入品名會轉到補金額表單。取消可改字，再記一筆已經寫入，不能復原原句。
  await line.fill('手作筆記本');await line.press('Enter');
  await tap(form,'關閉');await form.waitFor({state:'detached'});
  assert.equal(await line.inputValue(),'手作筆記本');
  await line.press('Enter');await tap(form.locator('.le-pad'),'9');await tap(form,'再記一筆');
  await waitForModuleState(p,'/chizu/modules/ledger/data.mjs',({mod})=>mod.pick().length===4);
  await tap(form,'關閉');await form.waitFor({state:'detached'});
  assert.equal(await line.inputValue(),'');
  assert.deepEqual((await rows())[0],[9,cash,'TWD']);

  // 輸入後才換預設帳戶、換幣或跨日，單筆也要先核對。
  await line.fill('午餐 125');await setting('ledger.account',other);
  await line.press('Enter');await batch.waitFor();
  assert.equal((await rows()).length,4);
  assert.match(await batch.innerText(),/核對.*帳戶/);
  await leave();assert.equal(await line.inputValue(),'午餐 125');
  await line.press('Enter');await submit();
  assert.deepEqual((await rows()).at(-1),[125,other,'TWD']);
  await line.fill('早餐 35');await setting('ledger.currency','CNY');
  await line.press('Enter');await batch.waitFor();
  assert.match(await batch.innerText(),/核對.*幣別/);
  assert.equal((await rows()).length,5);
  await leave();await line.fill('');await setting('ledger.currency','TWD');
  await line.fill('搭車 38');
  await p.clock.setFixedTime(new Date('2026-12-28T02:00:00+08:00'));
  await line.press('Enter');await batch.waitFor();
  assert.match(await batch.innerText(),/核對.*日期/);
  assert.equal((await rows()).length,5);
  assert.deepEqual(await overflow(p),[]);
  await batch.getByRole('button',{name:/存到待確認/}).click();
  await batch.waitFor({state:'detached'});
  assert.equal(await line.inputValue(),'');
  assert.equal((await rows()).length,5);
  assert.equal(await p.evaluate(async()=>(await import('/chizu/modules/ledger/review-data.mjs')).pending().length),1);

  // 用模擬聽寫事件，避免測試真的要求麥克風。取消再送仍要核對，切頁不保留半句。
  await p.evaluate(()=>{
    window.SpeechRecognition=class {
      start(){window.dictation=this;}
      stop(){this.onend();}
      result(text,final){
        this.onresult({resultIndex:0,results:[{0:{transcript:text},isFinal:final}]});
        if(final)this.onend();
      }
    };
  });
  const startVoice=async()=>{
    await tap(wallet.locator('.le-cap'),'語音記帳');
    await wallet.locator('.le-cap input[placeholder*="正在聽"]').waitFor();
  };
  await startVoice();
  await p.evaluate(()=>window.dictation.result('計程車 187',false));
  await p.waitForFunction(()=>document.querySelector('.le-cap input')?.value==='計程車 187');
  await tab('分析');await wallet.waitFor({state:'detached'});await tab('首頁');
  assert.equal(await line.inputValue(),'');
  await startVoice();
  await p.evaluate(()=>window.dictation.result('午餐 189',true));
  await batch.waitFor();await leave();
  assert.equal(await line.inputValue(),'午餐 189');
  await line.press('Enter');await batch.waitFor();
  assert.equal((await rows()).length,5);
  await leave();await line.fill('');

  // 遮住金額時回首頁不顯示原句，主動繼續才還原。關閉錢包不在裝置存一份。
  await line.fill('包裝紙 743');await tap(wallet,'遮住金額');
  await tab('我的');await wallet.waitFor({state:'detached'});await tab('首頁');
  assert.equal(await line.inputValue(),'');
  assert.doesNotMatch(await wallet.innerText(),/743/);
  await tap(wallet,'繼續記帳');assert.equal(await line.inputValue(),'包裝紙 743');
  await tap(wallet,'顯示金額');
  await p.reload();await wallet.waitFor();
  assert.equal(await line.inputValue(),'');
  assert.equal((await rows()).length,5);
  await p.evaluate(async()=>{await (await import('/chizu/modules/ledger/lock.mjs')).setPin('7358');});
  await line.fill('不能帶過鎖定 541');
  await p.evaluate(async()=>(await import('/chizu/modules/ledger/lock.mjs')).close());
  await p.locator('.le-gate').waitFor();
  assert.equal(await p.evaluate(async()=>(await import('/chizu/modules/ledger/lock.mjs')).tryPin('7358')),true);
  assert.equal(await line.inputValue(),'');
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 快速記帳切頁、預覽取消、確認與再記一筆，帳戶、換幣與跨日核對，語音、遮蔽、重開與上鎖');
});
