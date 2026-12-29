// 搜尋建議只能打開收支核對頁，未確認、取消或改字時不得寫入交易或其他資料。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open,url})=>{
  const p=await open({path:'/chizu/#/today',size:'phone',reduced:true});
  p.setDefaultTimeout(22000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const field=p.locator('.sh-find-in input'), sheet=p.locator('.sh-find-p');
  const options=sheet.getByRole('option'), wallet=sheet.getByRole('option',{name:/核對收支/});
  const batch=p.locator('.le-bat'), status=batch.locator('.le-stated [role=status]');
  const submit=batch.locator('button[type=submit]');
  const state=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return [store.all('expense').map(e=>e.amount).sort((a,b)=>a-b),...['task','event','inbox','moneydraft'].map(k=>store.count(k))];
  });
  const empty=[[],0,0,0,0];
  const show=async()=>{
    await p.evaluate(async()=>{(await import('/chizu/shell/palette.mjs')).openPalette();});
    await field.waitFor();
  };
  const check=async(text,amounts)=>{
    await field.fill(text);
    await wallet.waitFor();
    assert.equal(await wallet.count(),1);
    assert.doesNotMatch(await sheet.innerText(),/新增待辦|記收支|一次記好幾筆/);
    await wallet.click();
    await batch.waitFor();
    assert.deepEqual(await state(),empty);
    assert.deepEqual(await batch.locator('li input[aria-label$=金額]').evaluateAll(es=>es.map(e=>Number(e.value))),amounts);
    assert.deepEqual(await overflow(p),[]);
  };
  const back=async original=>{
    await p.keyboard.press('Escape');
    await batch.waitFor({state:'detached'});
    assert.equal(await field.inputValue(),original);
    assert.deepEqual(await state(),empty);
  };
  const day='午餐120元，搭車45元，奶茶65元';
  const wrong=day+'，總共240元';
  await show();
  for(const [s,amounts] of [['今天午餐 120 元',[120]],['收到退款 182 元',[182]],[day,[120,45,65]]]){
    await check(s,amounts);
    await back(s);
  }
  const products='3D生成 120元、A4紙 45元、牙刷 65元，共230元';
  await check(products,[120,45,65]);
  assert.deepEqual(await batch.locator('li input[aria-label$=名稱]').evaluateAll(es=>es.map(e=>e.value)),['3D生成','A4紙','牙刷']);
  assert.deepEqual(await batch.locator('.le-bat-c').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label'))),
    ['分類：專案開發','分類：學習','分類：日用']);
  assert.match(await batch.locator('.le-stated [role=status]').innerText(),/230.*3 筆相符/s);
  await back(products);

  const sample='午餐120、車費45、茶65，共240';
  await check(sample,[120,45,65]);
  assert.deepEqual(await batch.locator('.le-bat-c').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label'))),
    ['分類：餐飲','分類：交通','分類：飲料點心']);
  assert.equal(await submit.isEnabled(),false);
  await back(sample);
  const toggle=on=>p.evaluate(async flag=>{(await import('/chizu/core/registry.mjs')).setOn('ledger',flag);},on);
  await check(day,[120,45,65]);
  await toggle(false);
  await batch.waitFor({state:'detached',timeout:6000});
  assert.deepEqual(await state(),empty);
  await wallet.filter({hasText:'請先在應用中心開啟起司錢包'}).waitFor();
  assert.equal(await field.inputValue(),day);
  await toggle(true);
  await wallet.filter({hasText:'確認後入帳'}).waitFor();
  // 遮住金額時，蓋掉含原句的整個面板。再打開時不能自動復原收支。
  await check(day,[120,45,65]);
  const mask=hidden=>p.evaluate(async hidden=>{(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',hidden);},hidden);
  await mask(true);
  await batch.waitFor({state:'detached'});
  await sheet.waitFor({state:'detached'});
  assert.deepEqual(await state(),empty);
  await mask(false);
  await show();
  // 核對按鈕還沒出現時切換遮罩，也不能留下剛剛輸入的金額。
  await field.evaluate(async e=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    e.value='搭車123元';
    e.dispatchEvent(new InputEvent('input',{bubbles:true}));
    await new Promise(resolve=>requestAnimationFrame(resolve));
    settings.set('ledger.veil',true);
  });
  await sheet.waitFor({state:'detached'});
  await mask(false);
  await show();
  assert.equal(await field.inputValue(),'');
  // 選字不執行指令。搜尋結果沒有「問芝芝」時，快捷鍵也不能把收支送去聊天。
  await field.fill(wrong);
  await wallet.waitFor();
  assert.equal(await options.filter({hasText:'問芝芝'}).count(),0);
  await field.evaluate(e=>{
    for(const ime of [{isComposing:true},{keyCode:229}]) {
      e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,...ime}));
    }
  });
  assert.equal(await batch.count(),0);
  await field.press('Control+Enter');
  await batch.waitFor();
  await back(wrong);
  // 等待解析時連按快捷鍵也只能開一次核對。
  await field.fill('午餐55元');
  await field.press('Control+Enter');
  await batch.waitFor();
  assert.equal(await batch.count(),1);
  await back('午餐55元');
  await check(wrong,[120,45,65]);
  assert.match(await status.innerText(),/少.*10/);
  assert.equal(await submit.isDisabled(),true);
  await back(wrong);
  // 搜尋中變更多個項目。已上鎖的筆記不繼續顯示在搜尋與最近改過。
  const {n}=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const n=store.create('note',{title:'rainstation',excerpt:'原始摘要'}).id;
    return {n};
  });
  await field.fill('rainstation');
  const hit=sheet.getByRole('option',{name:/原始摘要/});
  await hit.waitFor();
  assert.equal(await wallet.count(),0);
  await p.evaluate(async id=>{(await import('/chizu/core/store.mjs')).store.update(id,{secret:true});},n);
  await hit.waitFor({state:'detached'});
  await options.filter({hasText:'問芝芝'}).waitFor();
  assert.doesNotMatch(await sheet.innerText(),/原始摘要/);
  await field.fill('');
  assert.doesNotMatch(await sheet.innerText(),/原始摘要/);
  await p.evaluate(async id=>{(await import('/chizu/core/store.mjs')).store.update(id,{secret:false});},n);
  await hit.waitFor();
  // 同一幀連續輸入和按 Enter，不可執行上一句的操作。
  await field.fill('新增待辦 明天交作業');
  await sheet.getByRole('option',{name:/^新增待辦/}).waitFor();
  const correct=day+'，總共230元';
  await field.fill(correct);
  await field.press('Enter');
  await batch.waitFor();
  assert.deepEqual(await state(),empty);
  assert.equal(await submit.isEnabled(),true);
  await submit.click();
  await batch.waitFor({state:'detached'});
  await sheet.waitFor({state:'detached'});
  assert.deepEqual(await state(),[[45,65,120],0,0,0,0]);
  await p.reload();
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  assert.deepEqual(await state(),[[45,65,120],0,0,0,0]);
  assert.deepEqual(p.errors,[]);
  console.log('全站搜尋核對後才入帳，取消保留文字，退款不誤建待辦，改字與上鎖不殘留舊建議');
  const cold=await open({path:'/__chizu_host.html',size:'phone',reduced:true});
  cold.setDefaultTimeout(30000);
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await cold.route('**/modules/ledger/module.mjs',async route=>{await gate;await route.continue();});
  await cold.goto(url+'/chizu/?find=1#/today',{waitUntil:'commit'});
  const blank=cold.locator('.sh-find-in input');
  try{
    await blank.waitFor();
    assert.equal(await blank.inputValue(),'');
    assert.equal(new URL(cold.url()).search,'');
    assert.equal(await cold.locator('html[data-ready]').count(),0);
    await blank.fill(wrong);
    await blank.press('Enter');
    assert.ok(!cold.url().includes('120'));
    assert.equal(await cold.locator('.le-bat').count(),0);
  }finally{release();}
  await cold.locator('.le-bat .le-stated').waitFor();
  assert.equal(await cold.locator('.le-bat button[type=submit]').isDisabled(),true);
  await cold.keyboard.press('Escape');
  await cold.locator('.le-bat').waitFor({state:'detached'});
  assert.equal(await blank.inputValue(),wrong);
  await cold.goBack();
  await blank.waitFor({state:'detached'});
  await cold.reload();
  await cold.locator('html[data-ready]').waitFor({state:'attached'});
  assert.equal(await cold.locator('.sh-find-p,.le-bat').count(),0);
  assert.equal(await cold.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.count('expense')),0);
  assert.deepEqual(cold.errors,[]);
  console.log('捷徑不帶搜尋詞，慢速啟動保留原句與確認步驟，返回與重新整理都不重開');
});
