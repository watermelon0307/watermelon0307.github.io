// 同卡多幣別、卡片排序與快捷入口共用同一個帳戶。相片只用測試產生的色塊。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/bank',size:'small',reduced:true});
  p.setDefaultTimeout(36000);
  const deck=p.locator('.le-deck'), cards=deck.locator('button'), active=deck.locator('[aria-current=true]');
  const bank=p.locator('.le-bank-page');
  const tab=label=>bank.getByRole('tab',{name:label,exact:true}).click();
  const button=name=>bank.getByRole('button',{name,exact:true}).first();
  const current=async (name,key)=>{
    if(key)await p.keyboard.press(key);
    await active.locator('b').filter({hasText:name}).waitFor();
    assert.equal(await bank.locator('.le-bank-detail h2').textContent(),name);
    assert.equal(await deck.locator('.le-cov-n').count(),1);
    assert.equal(await active.locator('.le-stamp').count(),1);
    assert.deepEqual(await overflow(p),[]);
    if(key)assert.ok(await active.evaluate(el=>el===document.activeElement),key+' 應讓焦點跟著選取');
  };
  await p.locator('.le').waitFor();
  const selected=await p.evaluate(async()=>{
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const L=await import('/chizu/modules/ledger/data.mjs');
    const canvas=document.createElement('canvas');
    canvas.width=158;canvas.height=100;
    const g=canvas.getContext('2d'),loaded=new Set();
    const make=URL.createObjectURL.bind(URL),release=URL.revokeObjectURL.bind(URL);
    window.loadedCards=loaded;
    URL.createObjectURL=file=>{
      const id=make(file);if(file.type==='image/jpeg')loaded.add(id);return id;
    };
    URL.revokeObjectURL=id=>{loaded.delete(id);release(id);};
    const a=L.saveAcc(null,{type:'bank',title:'日常帳戶',currency:'TWD',now:6000,bank:{last4:'6288'}});
    L.saveAcc(null,{type:'bank',title:'同卡外幣',currency:'USD',now:70,cardGroup:a.id});
    L.saveAcc(null,{type:'card',title:'交通卡',currency:'TWD',now:-1500,bank:{last4:'9026'},close:5,due:12});
    let travel;
    for(let i=3;i<=9;i++){
      g.fillStyle='rgb(45,'+(i*20)+',70)';
      g.fillRect(0,0,canvas.width,canvas.height);
      const img=await blobs.put(await new Promise(ok=>canvas.toBlob(ok,'image/jpeg')),{private:true,name:'旅行.jpg'});
      const acc=L.saveAcc(null,{type:'bank',title:'旅行 '+i,now:3500,bank:{last4:String(1800+i)},currency:'CNY',look:{img,ratio:1.58}});
      if(i===4)travel=acc.id;
    }
    return travel;
  });
  await bank.locator('.le-carousel').waitFor();
  await tab('卡疊');
  await current('日常帳戶');
  assert.equal(await cards.count(),4);
  assert.match(await bank.locator('.le-bank-pager').innerText(),/1–4\s*\/\s*9/);
  await p.waitForFunction(()=>window.loadedCards.size===2);
  assert.equal(await deck.locator('img').count(),2);
  await cards.nth(1).click();
  await current('交通卡');await button('信用卡帳單').waitFor();
  await button('遮住金額').click();
  assert.doesNotMatch(await bank.innerText(),/6,000|1,500|6288|9026|1803|1804/);
  await button('顯示金額').click();
  assert.match(await active.innerText(),/9026/);
  await active.focus();await current('旅行 3','ArrowDown');
  await current('旅行 4','ArrowDown');
  await current('旅行 5','ArrowDown');
  await p.waitForFunction(()=>window.loadedCards.size===4&&document.querySelectorAll('.le-deck img').length===4);
  assert.match(await bank.locator('.le-bank-pager').innerText(),/5–8\s*\/\s*9/);
  await current('旅行 9','End');
  assert.equal(await cards.count(),1);
  await p.waitForFunction(()=>window.loadedCards.size===1);
  assert.equal(await button('下一頁').isDisabled(),true);
  await current('旅行 8','ArrowUp');
  await current('日常帳戶','Home');
  assert.equal(await button('上一頁').isDisabled(),true);
  await button('下一頁').click();await current('旅行 5');
  await button('上一頁').click();await current('日常帳戶');

  // 放大字級後，標題、尾號與下一張卡之間仍可辨認。卡片選取依原來的分組順序。
  await p.setViewportSize({width:320,height:754});
  await p.evaluate(()=>document.documentElement.style.setProperty('--scale','1.35'));
  const fit=await deck.evaluate(async el=>{
    await document.fonts.ready;
    return Array.from(el.children).every(x=>{
      const tag=x.querySelector('.le-card-label'),nums=tag.lastElementChild;
      const title=x.querySelector('.le-cov-h'), box=tag.getBoundingClientRect();
      const bottom=x.nextElementSibling?.getBoundingClientRect().top??x.getBoundingClientRect().bottom;
      return nums.scrollWidth<=nums.clientWidth+1&&box.top>=title.getBoundingClientRect().bottom-1&&box.bottom<bottom;
    });
  });
  assert.ok(fit);
  assert.deepEqual(await overflow(p),[]);
  await p.evaluate(()=>document.documentElement.style.removeProperty('--scale'));
  await cards.last().click();await current('旅行 4');
  await active.locator('img').waitFor();
  await active.click();
  const editor=p.locator('.le-card-form');
  await editor.locator('.le-card-preview b').filter({hasText:'旅行 4'}).waitFor();
  await editor.getByRole('button',{name:'取消',exact:true}).click();
  await editor.waitFor({state:'detached'});
  await p.locator('.le-fab').click();
  const form=p.locator('.le-add');
  for(const digit of ['6','8'])await form.locator('.le-pad').getByRole('button',{name:digit,exact:true}).click();
  await form.locator('footer .le-ok').click();
  await form.waitFor({state:'detached'});
  const record=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const list=store.all('expense');
    return list.map(r=>[r.account,r.currency,r.amount]);
  });
  assert.deepEqual(record,[[selected,'CNY',68]]);
  await tab('列表');
  assert.match(await bank.locator('.le-bank-list [aria-current=true]').innerText(),/旅行 4/);
  await p.waitForFunction(()=>!window.loadedCards.size);
  await bank.locator('.le-bank-list button').filter({hasText:'同卡外幣'}).click();
  await tab('卡疊');
  await current('同卡外幣');
  assert.equal(await cards.count(),4);
  assert.match(await active.innerText(),/USD/);
  await tab('滑動卡片');
  assert.match(await bank.locator('.le-card-track .le-acc-h:not([aria-hidden])').innerText(),/同卡外幣/);
  await tab('卡疊');await current('同卡外幣');
  await p.reload();await deck.waitFor();
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 卡疊只讀這一頁的照片，檢查鍵盤換頁、同卡外幣、遮蔽、放大、設計卡面與快速記帳');
});
