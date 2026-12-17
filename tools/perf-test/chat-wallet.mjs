import assert from 'node:assert/strict';

// Exercise the real nested wallet, ledger filters and navigation. Only the
// remote account boundary is replaced. The fixture never starts an order.
export async function verifyWallet(page,chat) {
  await page.evaluate(()=>{
    const now=Date.now();
    window.fixture={reads:[],coins:5380,net:45,orders:0};
    window.YWOfficial={...window.YWOfficial,base:location.origin,signedIn:true,
      plans:async()=>null,quota:async()=>({items:[]}),status:async()=>({ready:true}),
      tasks:async()=>({tasks:[]}),
      order:async()=>{fixture.orders++;throw Error('unexpected order');},
      wallet:async n=>{
        fixture.reads.push(n);
        if(n===1 && fixture.hold)return new Promise(resolve=>{fixture.resume=()=>resolve({coins:1,tx:[]});});
        const entry=(kind,amount,ref,offset)=>({kind,amount,ref,created_at:new Date(now-offset).toISOString(),balance:fixture.coins});
        const result={coins:fixture.coins,tx:[
          ...(fixture.added ? [entry('chat',-fixture.net,'chat:4',0)] : []),
          entry('refund',55,'chat:3',100),{...entry('chat',-100,'chat:3',300),balance:5280},
          entry('voice',-250,'voice:7',325),entry('chat',-250,'flow:2',350),
          entry('refund',12,'voice:6',400),entry('topup',1000,'topup:5',500)
        ]};
        if (fixture.variant==='orphan') result.tx=[entry('refund',55,'chat:9',100),entry('chat',-100,'chat:10',300)];
        if (fixture.variant==='full') result.tx=[entry('refund',100,'chat:8',100),entry('chat',-100,'chat:8',300)];
        if (fixture.variant==='empty') result.tx=[entry('refund',100,'flow:5',100)];
        if (n===200 && fixture.holdLedger)return new Promise(resolve=>{fixture.release=()=>resolve(result);});
        if (n===200 && fixture.fail)throw Error('offline');
        return result;
      }
    };
    window.paidEvent=coins=>dispatchEvent(new CustomEvent('yw-len-paid',{detail:{coins}}));
    paidEvent(fixture.coins);
  });
  const chip=chat.locator('.xp-coinchip'), open=chip.locator('.xp-coin-open'), fold=chip.locator('.xp-coin-fold');
  const shot=async name=>{if(process.env.WALLET_SHOTS)await page.screenshot({animations:'disabled',path:process.env.WALLET_SHOTS+'/'+name+'.png'});};
  await open.waitFor({state:'visible'});
  assert.equal(await open.innerText(),'5,380');
  await chat.waitForFunction(()=>{
    const b=document.querySelector('.xp-coin-fold'),rect=b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2));
  });
  const dismiss=chat.locator('.xm-banner [data-ban="x"]');
  if(await dismiss.isVisible()){
    const initial=(await chip.boundingBox()).y;
    await dismiss.click();
    await chat.waitForFunction(()=>document.querySelector('.xp-coinchip').getBoundingClientRect().top <
      document.querySelector('.cr-top').getBoundingClientRect().bottom+15);
    assert.ok((await chip.boundingBox()).y < initial);
  }
  await shot('balance');
  await fold.click();
  assert.equal(await open.isVisible(),false);
  assert.equal(await fold.getAttribute('aria-expanded'),'false');
  assert.equal(await chat.locator('.wos-nest.on').count(),0);
  await shot('docked');
  const saved=await chat.evaluate(()=>localStorage.getItem('warmth.chat.coinDock.'+WOS.draftOwner()));
  assert.equal(saved,'true');
  await page.evaluate(()=>{fixture.coins=5335;paidEvent(fixture.coins);});
  assert.equal(await open.isVisible(),false);
  await fold.click();
  assert.equal(await open.innerText(),'5,335');
  assert.equal(await chat.locator('.wos-nest.on').count(),0);
  const draft=chat.locator('#draft');
  await draft.fill('這一句還沒有送出');
  // Scroll like a reader. A programmatic scrollTop during composer resizing can still be following the tail.
  const list=chat.locator('#msglist');
  await chat.waitForFunction(()=>WOS.chatScroll?.atLatest() && Math.abs(WOS.chatScroll.state().gap)<3);
  await list.hover();
  await page.mouse.wheel(0,-270);
  // WebKit spreads the wheel delta across frames. Sample only after all 270px have landed.
  await chat.waitForFunction(()=>!WOS.chatScroll.state().stick && Math.abs(WOS.chatScroll.state().gap-270)<3);
  // Absolute scrollTop alone can't tell us whether the same message is
  // still being read. Check its location and the offscreen row styles too.
  const read=()=>list.evaluate(el=>{
    const bounds=el.getBoundingClientRect(), scale=bounds.height/el.offsetHeight;
    const i=WOS.instance(), messages=i.state.threads[i.state.who];
    let anchor;
    for(const row of el.querySelectorAll('.cr-row')) {
      const y=row.getBoundingClientRect().top-bounds.top;
      if(y<bounds.height/3 || y>bounds.height*2/3) continue;
      const mid=row.querySelector('[data-xmid]')?.dataset.xmid;
      const sid=messages.find(m=>String(m.id)===mid)?.sid;
      if(sid){anchor={sid,offset:y/scale};break;}
    }
    const stub=el.querySelector('[data-window-mid]');
    const sized=!stub || (getComputedStyle(stub).flexShrink==='0' &&
      Math.abs(stub.offsetHeight-parseFloat(stub.style.getPropertyValue('--row-h')))<1);
    return {y:el.scrollTop,height:el.scrollHeight,viewport:el.clientHeight,anchor,sized};
  });
  const before=await read();
  const nested=chat.locator('.wos-nest.on.ready iframe[title="Wallet"]');
  // The delayed shell check must not interpret the now-covered chat back button as missing.
  async function checkBack(phase){
    const nav=await chat.evaluate(()=>({
      handled:WOS.hasBack(),
      hidden:window.frameElement.closest('.wos-win').querySelector('.wos-crumb').hidden
    }));
    assert.deepEqual(nav,{handled:true,hidden:true},phase);
    console.log('Wallet navigation',phase,JSON.stringify(nav));
  }
  async function enter(){
    await open.click();
    await nested.waitFor({state:'visible'});
    const store=await (await nested.elementHandle()).contentFrame();
    await store.waitForFunction(()=>window.__st?.S.tab==='topup' && document.querySelector('#stchatbill small')?.innerText.includes(String(top.fixture.net)) &&
      document.querySelector('#stcenter small')?.innerText.includes(top.fixture.coins.toLocaleString('en-US')));
    await store.waitForFunction(()=>{
      const rect=document.querySelector('#stchatbill').getBoundingClientRect();
      return rect.top>0 && rect.bottom<innerHeight;
    });
    return store;
  }
  const store=await enter();
  await checkBack('first open');
  const soundtrack=async screen=>{
    const state=await page.evaluate(()=>{
      const {page,id,playing,level}=WarmthOST.state;
      return {page,id,expected:WarmthOST.trackFor(page),playing,level};
    });
    assert.equal(state.page,screen);
    assert.equal(state.id,state.expected);
    console.log('Soundtrack',JSON.stringify(state));
  };
  await soundtrack('Wallet');
  await shot('topup');
  assert.equal(await page.evaluate(()=>fixture.reads.filter(n=>n===200).length),1);
  await store.locator('#stchatbill').click();
  const detail=store.locator('#sttxl');
  await detail.locator('.st-li.tx').first().waitFor();
  assert.equal(await detail.locator('.st-li.tx').count(),2);
  assert.match(await detail.innerText(),/−100/);
  assert.match(await detail.innerText(),/\+55/);
  await store.waitForFunction(()=>/净扣 45|淨扣 45/.test(document.querySelector('#sttxl')?.innerText));
  assert.equal(await store.evaluate(()=>WOS.hasBack()),true,'The wallet owns its back button even with the bill open');
  await checkBack('bill');
  await shot('bill');
  await store.locator('[data-s="txf"][data-k="all"]').click();
  assert.equal(await detail.locator('.st-li.tx').count(),6);
  await store.locator('[data-s="txf"][data-k="chat"]').click();
  assert.equal(await detail.locator('.st-li.tx').count(),2);
  // A new charge during a slow ledger refresh must win even if the old read finishes later.
  const recheck=store.locator('[data-s="txretry"]');
  await page.evaluate(()=>{fixture.holdLedger=true;});
  await recheck.click();
  await page.waitForFunction(()=>!!fixture.release);
  await page.evaluate(()=>{fixture.added=true;fixture.net=100;fixture.coins=5235;paidEvent(fixture.coins);fixture.holdLedger=false;fixture.release();});
  await store.waitForFunction(()=>document.querySelectorAll('#sttxl .st-li.tx').length===3 &&
    document.querySelector('#stcenter small')?.innerText.includes('5,235'));
  assert.equal(await page.evaluate(()=>fixture.reads.filter(n=>n===200).length),3);
  await page.evaluate(()=>{fixture.fail=true;});
  await recheck.click();
  await detail.locator('[role="alert"]').waitFor();
  assert.equal(await detail.locator('.st-li.tx').count(),3);
  await page.evaluate(()=>{fixture.fail=false;});
  await recheck.click();
  await detail.locator('[role="alert"]').waitFor({state:'hidden'});
  for(const [variant,expected] of [['orphan',/退回 55/],['full',/[淨净]扣 0/],['empty',/200/]]){
    await page.evaluate(v=>{fixture.variant=v;},variant);
    await recheck.click();
    await store.waitForFunction(()=>!document.querySelector('[data-s="txretry"]').disabled);
    assert.match(await store.locator('#stchatbill small').innerText(),expected);
    if(variant==='empty')assert.equal(await detail.locator('.st-li.tx').count(),0);
    if(variant==='orphan')assert.doesNotMatch(await detail.innerText(),/[淨净]扣/);
  }
  await page.evaluate(()=>{fixture.variant='';});
  await store.locator('.st-sheet [data-s="close"]').last().click();
  await detail.waitFor({state:'hidden'});
  await store.locator('.st-tabs [data-t="shop"]').click();
  await checkBack('return to chat');
  await page.evaluate(()=>{fixture.hold=true;});
  await store.locator('[data-s="back"]').click();
  await nested.waitFor({state:'hidden'});
  await page.waitForFunction(()=>!!fixture.resume);
  await page.evaluate(()=>{fixture.coins=5180;paidEvent(fixture.coins);fixture.hold=false;fixture.resume();});
  assert.equal(await open.innerText(),'5,180');
  assert.equal(await draft.inputValue(),'這一句還沒有送出');
  await soundtrack('Main');
  const after=await read();
  assert.ok(before.sized && after.sized,JSON.stringify({before,after}));
  assert.ok(before.anchor && before.anchor.sid===after.anchor?.sid &&
    Math.abs(after.anchor.offset-before.anchor.offset)<3,JSON.stringify({before,after}));
  assert.ok(Math.abs(after.y-before.y)<3,JSON.stringify({before,after}));
  console.log('Wallet return',JSON.stringify({before,after}));
  assert.equal(await enter(),store);
  await checkBack('cached reopen');
  await store.locator('[data-s="back"]').click();
  await nested.waitFor({state:'hidden'});
  // Open the saved error card through the normal SQLite history mapper.
  await chat.evaluate(()=>WOS.instance().__openConv('room_2'));
  const card=chat.locator('.xe-billing_pending');
  await chat.waitForFunction(()=>WOS.instance().__viewingConv()==='room_2' && WOS.instance().state.threads[WOS.instance().state.who]?.length);
  await card.waitFor({state:'visible'});
  await card.scrollIntoViewIfNeeded();
  assert.equal(await card.locator('[data-xe="retry"],[data-xe="continue"],[data-xe="topup"]').count(),0);
  assert.doesNotMatch(await card.innerText(),/已退回|[没沒]有扣[点點]/);
  await shot('unconfirmed');
  const initialReads=await page.evaluate(()=>fixture.reads.filter(n=>n===200).length);
  await card.locator('[data-xe="ledger"]').click();
  await nested.waitFor({state:'visible'});
  await detail.locator('.st-li.tx').first().waitFor();
  await store.waitForFunction(()=>document.querySelector('[data-s="txf"][data-k="chat"]')?.getAttribute('aria-pressed')==='true'
    && !document.querySelector('[data-s="txretry"]')?.disabled);
  assert.ok(await page.evaluate(n=>fixture.reads.filter(x=>x===200).length>n,initialReads));
  assert.equal(await detail.locator('.st-li.tx').count(),3);
  await shot('recheck');
  await store.locator('.st-sheet [data-s="close"]').last().click();
  await detail.waitFor({state:'hidden'});
  await store.locator('[data-s="back"]').click();
  await nested.waitFor({state:'hidden'});
  await card.waitFor({state:'visible'});
  assert.equal(await chat.evaluate(()=>WOS.instance().__viewingConv()),'room_2');
  console.log('✓ 交易待確認的聊天卡只查閱明細，重新讀取聊天帳單，返回原對話');
  assert.equal(await page.evaluate(()=>fixture.orders),0);
  await page.evaluate(()=>{fixture.coins=0;paidEvent(0);});
  assert.equal(await open.innerText(),'0');
  await page.evaluate(()=>{YWOfficial.signedIn=false;dispatchEvent(new CustomEvent('yw-official-account'));});
  await chip.waitFor({state:'hidden'});
  console.log('Wallet dock, safe expand, live balance, recharge, chat debits/refunds/net cost, cached return, draft, scroll, live ledger, zero balance, unmatched/full refund, empty, offline retry, stale reply and logout passed. No orders.');
}
