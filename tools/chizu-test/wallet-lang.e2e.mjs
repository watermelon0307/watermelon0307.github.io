import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  for(const [lang,title,net,card] of [
    ['en','My Wallet','Net worth','Cards'],['ja','お財布','純資産','カード'],['ko','내 지갑','순자산','카드']
  ]){
    const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T14:30:00+08:00',dark:lang==='ko',language:lang,reduced:true});
    p.setDefaultTimeout(35000);
    await p.waitForSelector('.le-wallet');
    await p.evaluate(async()=>{
      const [L,{settings}]=await Promise.all(['/chizu/modules/ledger/data.mjs','/chizu/core/settings.mjs'].map(s=>import(s)));
      settings.set('ledger.currency','CNY');
      const acc=L.saveAcc(null,{title:'我的旅費',type:'bank',now:33910});
      L.save({type:'out',title:'小樹',category:'shop',amount:5260,account:acc.id});
      L.setBudget('all',7000);
    });
    // 名稱碰巧也在翻譯字典裡時，收支與卡面仍要顯示使用者的原文。
    assert.equal(await p.locator('.le-recent .le-row-t b').first().innerText(),'小樹');
    const balance=p.locator('.le-balance');
    await balance.getByText('¥28,650.00',{exact:true}).first().waitFor();
    await p.getByText(title,{exact:true}).first().waitFor();
    const text=await balance.innerText();
    for(const expected of ['2026.12',net,'¥5,260 / ¥7,000','¥348'])assert.ok(text.includes(expected),lang+' '+text);
    assert.doesNotMatch(text,/淨資產|日均可用|剩餘|CN¥/);
    assert.equal(text.match(/CNY/g)?.length,1);
    assert.ok((await p.locator('.le-favourites').innerText()).includes(card));
    assert.deepEqual(await overflow(p),[]);
    assert.equal(await p.evaluate(async()=>{
      const L=await import('/chizu/modules/ledger/data.mjs');
      return L.accounts()[0].title;
    }),'我的旅費');
    await p.evaluate(async()=>{
      const L=await import('/chizu/modules/ledger/data.mjs');
      L.saveAcc(L.accounts()[0].id,{title:'小樹'});
      L.save({title:'租車',amount:120,payer:'小樹',split:{mode:'even',parts:{me:1,小樹:1}}});
      const O=await import('/chizu/modules/ledger/order-data.mjs');
      O.saveOrder({title:'小樹的拼圖',gross:120,qty:1,payable:true,due:'2026-12-31'});
      location.hash='#/ledger/bills?t=payable';
    });
    await p.waitForSelector('.le-bill-credit');
    const pending=await p.locator('.le-bill-credit').innerText();
    assert.match(pending,/小樹/);
    assert.deepEqual(await p.locator('.le-bill-credit .le-row-t b').allTextContents(),['小樹的拼圖','小樹']);
    assert.doesNotMatch(pending,/待支付款項|分帳應付|未付款訂單|到期日/);
    assert.deepEqual(await overflow(p),[]);
    await p.evaluate(()=>{location.hash='#/ledger/bank';});
    await p.waitForSelector('.le-carousel .le-card-label');
    assert.doesNotMatch(await p.locator('.le-bank-page').innerText(),/儲蓄卡|交易明細|同卡加幣別|銀行卡包/);
    assert.equal(await p.locator('.le-carousel .le-cov-h b').first().innerText(),'小樹');
    if(lang==='en')assert.match(await p.locator('.le-card-label').first().innerText(),/Debit/);
    assert.deepEqual(await overflow(p),[]);
    await p.evaluate(()=>{location.hash='#/ledger/stats';});
    await p.waitForSelector('.le-analysis > .le-links');
    const monthly={en:'Monthly review',ja:'月次照合',ko:'월별 대조'}[lang];
    await p.locator('.le-month-review').filter({hasText:monthly}).waitFor();
    assert.equal(await p.locator('.le-month-review').getAttribute('aria-label'),monthly);
    assert.deepEqual(await overflow(p),[]);
    const lines=await p.locator('.le-analysis > .le-links button').evaluateAll(list=>list.map(btn=>{
      const r=document.createRange();r.selectNodeContents(btn.querySelector('span'));
      return new Set(Array.from(r.getClientRects(),x=>Math.round(x.top))).size;
    }));
    assert.equal(lines.length,6);
    assert.ok(lines.every(n=>n>0&&n<=2),lang+' '+lines);
    const period=p.locator('.le-analysis > .le-tabs2 .cz-seg');
    const flow={en:'Cash flow',ja:'資金の流れ',ko:'현금 흐름'}[lang];
    await period.getByText(flow,{exact:true}).waitFor();
    assert.equal(await p.locator('.le-analysis > .le-links').getByText(flow,{exact:true}).count(),0);
    const font=await p.evaluate(()=>document.documentElement.style.fontSize);
    await p.evaluate(()=>document.documentElement.style.fontSize='135%');
    for(const width of [360,320]){
      await p.setViewportSize({width,height:680});
      await p.waitForFunction(w=>window.innerWidth===w,width);
      const fit=await period.evaluate(async el=>{
        await document.fonts.ready;
        const area=el.getBoundingClientRect();
        return Array.from(el.querySelectorAll('button'),button=>{
          const r=button.getBoundingClientRect();
          return r.left>=area.left-1 && r.right<=area.right+1 && r.bottom<=area.bottom+1 &&
            button.scrollWidth<=button.clientWidth+1 && button.scrollHeight<=button.clientHeight+1;
        });
      });
      assert.deepEqual(fit,[true,true,true,true],lang+' '+width);
      const gaps=await p.locator('.le-bottom > button > span').evaluateAll(labels=>{
        const boxes=labels.map(x=>x.getBoundingClientRect());
        return boxes.slice(1).map((r,i)=>Math.floor(r.left-boxes[i].right));
      });
      assert.ok(gaps.length===4 && gaps.every(g=>g>=4),lang+' '+width+' '+gaps);
      assert.deepEqual(await overflow(p),[]);
    }
    await p.evaluate(s=>document.documentElement.style.fontSize=s,font);
    await p.evaluate(async()=>{
      const [{store},{settings}]=await Promise.all(['/chizu/core/store.mjs','/chizu/core/settings.mjs'].map(s=>import(s)));
      const e=store.all('expense')[0];
      store.create('moneyday',{date:e.date,title:'12 月手帳',stories:[{id:e.id,text:'外出',place:'花園',pin:{lat:25.05,lng:121.5}}]});
      settings.set('ledger.appearance','minimal');
      location.hash='#/ledger/map';
    });
    await p.setViewportSize({width:320,height:680});
    const label={en:'Spending map',ja:'支出マップ',ko:'소비 지도'}[lang];
    await p.locator('.le h1').filter({hasText:label}).first().waitFor();
    await p.locator('.le-local-map').waitFor();
    // 切語言後，店名、地點即使也是系統用語，畫面仍保留原文。
    assert.equal(await p.locator('.le-place-open span b').first().innerText(),'小樹');
    assert.equal(await p.locator('.le-pin-label').first().innerText(),'花園');
    await p.locator('.le-pin-label').first().click();
    assert.match(await p.locator('.le-place-current').innerText(),/花園/);
    assert.doesNotMatch(await p.locator('.le-spend-map').innerText(),/已標記|依我的|搜尋地點|未標記|所有區域/);
    assert.deepEqual(await overflow(p),[]);
    assert.deepEqual(p.errors,[]);
    // 篩選筆數與總數的位置不能對調，商家和品名保留原文。
    await p.evaluate(async()=>{
      const [L,R]=await Promise.all(['data','review-data'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
      const draft={category:'study',date:'2026-12-26',type:'out',account:L.accounts()[0].id,shop:'花園'};
      R.enqueue([{...draft,title:'小樹',amount:45},{...draft,title:'貼紙',amount:29}],'bank');
      location.hash='#/ledger/review';
    });
    const prefix={en:'To review',ja:'確認待ち',ko:'확인 대기'}[lang];
    const suffix={en:'',ja:' 件',ko:'건'}[lang];
    const count=p.locator('.le-review h2').first();
    await count.waitFor();
    assert.equal(await count.innerText(),prefix+' · 2'+suffix);
    await p.locator('.le-review input').first().fill('2026.12 小树');
    await p.locator('.le-check-row').getByText('花園',{exact:true}).first().waitFor();
    assert.equal(await count.innerText(),prefix+' · 1 / 2'+suffix);
    assert.deepEqual(await overflow(p),[]);
    assert.deepEqual(p.errors,[]);
    await p.context().close();
  }
});
