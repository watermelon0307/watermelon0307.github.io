import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/bank',size:'small'});
  p.setDefaultTimeout(25000);
  await p.waitForSelector('.le-bank-page, .le');
  await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    L.saveAcc(null,{type:'bank',title:'儲蓄',now:50});
    L.saveAcc(null,{type:'card',title:'生活卡',now:-120});
    L.saveAcc(null,{type:'bank',title:'旅行',now:200});
  });
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  const deck=p.locator('.le-card-track');
  const picked=()=>deck.locator('.le-acc-h:not([aria-hidden])').innerText();
  const openTab=name=>p.getByRole('tab',{name,exact:true}).first().click();
  await deck.waitFor();
  assert.match(await picked(),/儲蓄/);
  // 暫停在第一張與第二張中間。停止捲動超過 125ms 不能把焦點拿回第一張。
  await deck.evaluate(el=>{
    el.style.scrollSnapType='none';
    el.scrollTo=({left})=>{
      el.scrollLeft=left/4;
      el.dispatchEvent(new Event('scroll'));
    };
  });
  await button('下一張卡').click();
  await p.waitForTimeout(220);
  assert.match(await picked(),/生活卡/);
  await openTab('列表');
  const active=p.locator('.le-bank-list [aria-current=true]');
  assert.match(await active.innerText(),/生活卡/);
  await button('遮住金額').click();await button('顯示金額').click();
  assert.match(await active.innerText(),/生活卡/);
  await openTab('滑動卡片');
  const aligned=i=>p.waitForFunction(i=>{
    const el=document.querySelector('.le-card-track');
    return el&&Math.abs(el.scrollLeft-(el.children[i].offsetLeft-el.children[0].offsetLeft))<2;
  },i);
  await aligned(1);
  await button('下一張卡').click();
  await aligned(2);
  assert.match(await picked(),/旅行/);
  await p.setViewportSize({width:620,height:402});
  await aligned(2);
  await p.waitForTimeout(220);
  assert.match(await picked(),/旅行/);
  // 按鈕切換期間主動滑動時，讓新的手勢接手。
  await button('上一張卡').click();
  await deck.evaluate(el=>{
    el.dispatchEvent(new Event('pointerdown',{bubbles:true}));
    el.scrollLeft=0;
    el.dispatchEvent(new Event('scroll'));
  });
  await p.waitForFunction(()=>document.querySelector('.le-card-track .le-acc-h:not([aria-hidden])')?.innerText.includes('儲蓄'));
  await aligned(0);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
});
