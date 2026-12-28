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
  const current=deck.locator('.le-acc-h:not([aria-hidden]) button');
  const keyTo=async(key,title)=>{
    await p.keyboard.press(key);
    await p.waitForFunction(name=>{
      const card=document.querySelector('.le-card-track .le-acc-h:not([aria-hidden])');
      if(card?.querySelector('b')?.textContent!==name||!card.contains(document.activeElement))return false;
      const el=card.parentElement;
      return Math.abs(el.scrollLeft-(card.offsetLeft-el.firstElementChild.offsetLeft))<2;
    },title);
  };
  const openTab=name=>p.getByRole('tab',{name,exact:true}).first().click();
  await deck.waitFor();
  assert.match(await picked(),/儲蓄/);
  // 切換後上一張會變成 inert。焦點必須落在新卡上，下一次按鍵才能繼續。
  await current.focus();
  await keyTo('ArrowRight','生活卡');
  await keyTo('ArrowRight','旅行');
  await keyTo('ArrowLeft','生活卡');
  await keyTo('End','旅行');
  await p.keyboard.press('Enter');
  const editor=p.locator('.le-card-form');
  await editor.locator('.le-card-preview b').filter({hasText:'旅行'}).waitFor();
  await editor.getByRole('button',{name:'取消',exact:true}).click();
  await editor.waitFor({state:'detached'});
  await current.focus();
  await keyTo('Home','儲蓄');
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
  // 保留八個滑動位置。未滑到的相片不能在首屏就被全部打開。
  await p.evaluate(async()=>{
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const L=await import('/chizu/modules/ledger/data.mjs');
    const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
    canvas.width=158;canvas.height=100;
    const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    window.livePhotos=new Set();
    URL.createObjectURL=file=>{
      const u=create(file);
      if(file.type==='image/jpeg')window.livePhotos.add(u);
      return u;
    };
    URL.revokeObjectURL=u=>{window.livePhotos.delete(u);revoke(u);};
    for(let i=4;i<=8;i++){
      g.fillStyle='rgb('+(i*25)+',50,85)';g.fillRect(0,0,158,100);
      const blob=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg'));
      const img=await blobs.put(blob,{private:true,name:'示範卡.jpg'});
      const a=L.saveAcc(null,{type:'bank',title:'相片卡 '+i,now:300,look:{img,ratio:1.58}});
      L.save({account:a.id,category:'study',type:'out',amount:10,title:'課本 '+i});
    }
  });
  await button('第 8 張卡').waitFor();
  assert.equal(await deck.locator('.le-acc-h').count(),8);
  assert.equal(await deck.locator('.le-wallet-face').count(),2);
  assert.equal(await deck.locator('img').count(),0);
  await p.setViewportSize({width:320,height:668});
  await aligned(0);
  const sizes=await p.locator('.le-card-dot').evaluateAll(nodes=>nodes.map(el=>{
    const r=el.getBoundingClientRect();return [r.width,r.height,r.left,r.right];
  }));
  assert.equal(sizes.length,8);
  assert.ok(sizes.every(([w,h,x,end])=>w>=24&&h>=24&&x>=0&&end<=320),JSON.stringify(sizes));
  await button('第 7 張卡').click();
  await aligned(6);
  await current.locator('img').evaluate(im=>im.decode());
  assert.equal(await deck.locator('.le-wallet-face').count(),3);
  await p.waitForFunction(()=>window.livePhotos.size===3);
  const latest=p.locator('.le-bank-page .le-day');
  await latest.getByText('課本 7',{exact:true}).waitFor();
  await current.focus();
  await keyTo('End','相片卡 8');
  await aligned(7);
  await latest.getByText('課本 8',{exact:true}).waitFor();
  assert.doesNotMatch(await latest.innerText(),/課本 7/);
  assert.equal(await deck.locator('.le-wallet-face').count(),2);
  await p.waitForFunction(()=>window.livePhotos.size===2);
  await keyTo('Home','儲蓄');
  await aligned(0);
  assert.equal(await deck.locator('img').count(),0);
  assert.doesNotMatch(await latest.innerText(),/課本 8/);
  await p.waitForFunction(()=>window.livePhotos.size===0);
  // 捲到遠端後立刻碰一下，仍應該完成上一個手勢的選取。
  await deck.evaluate(el=>{
    el.scrollLeft=el.scrollWidth;
    el.dispatchEvent(new Event('scroll'));
    el.dispatchEvent(new Event('pointerdown',{bubbles:true}));
  });
  await latest.getByText('課本 8',{exact:true}).waitFor();
  await aligned(7);
  await current.locator('img').evaluate(im=>im.decode());
  assert.equal(await current.evaluate(el=>el===document.activeElement),true);
  await openTab('列表');
  assert.match(await active.innerText(),/相片卡 8/);
  await p.waitForFunction(()=>window.livePhotos.size===0);
  await openTab('滑動卡片');
  await aligned(7);
  assert.match(await picked(),/相片卡 8/);
  await current.locator('img').evaluate(im=>im.decode());
  // 總覽保留長卡疊的所有按鈕。離開可見範圍後，舊卡面的照片網址應釋放。
  await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const {store}=await import('/chizu/core/store.mjs');
    const {img,ratio}=L.accounts().find(a=>a.title==='相片卡 8').look;
    store.tx('測試卡疊',()=>{
      for(let i=9;i<=32;i++)L.saveAcc(null,{type:'bank',title:'相片卡 '+i,now:0,look:{img,ratio}});
    });
    location.hash='#/ledger/accounts';
  });
  const tiles=p.locator('.le-stack .le-tile[data-id]');
  const checkRange=async(i,away)=>{
    const tile=tiles.nth(i);
    await tile.scrollIntoViewIfNeeded();
    await tile.locator('img').evaluate(im=>im.decode());
    await tiles.nth(away).locator('img').waitFor({state:'detached'});
    assert.equal(await tiles.count(),32);
    assert.ok(await tiles.locator('img').count()<24);
  };
  await checkRange(31,3);
  await checkRange(3,31);
  await p.evaluate(()=>location.hash='#/ledger/bank');
  await deck.waitFor();
  await p.waitForFunction(()=>window.livePhotos.size<=3);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 滑動、方向鍵與首尾切換、照片載入、列表和近期交易');
});
