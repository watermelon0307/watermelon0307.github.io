// Store-build UI with local fixtures only. Never create orders or spend a balance.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    const params=new URLSearchParams(location.search);
    if(params.has('bridge')) window.YWNative={storeBuild:true};
    else window.__YW_STORE_BUILD__=true;
    window.accountItems=[];
    const coins=params.has('empty')?0:100000;
    window.cashCalls=0;
    const forbidden=async()=>{cashCalls++;throw Error('Unexpected transaction')};
    window.YWOfficial={
      base:'local',signedIn:true,statusMessage:()=>'',plans:async()=>null,status:async()=>({ready:true}),
      quota:async()=>({items:[],tier:'free',limits:{},pack:0}),
      wallet:async()=>({coins,bonus:0,paid:coins,tx:[],pay:{alipay:true,wechat:true,stripe:true}}),
      orders:async()=>({orders:[],items:accountItems,coins}),order:forbidden,spend:forbidden,redeem:forbidden
    };
  });
  const view=page.locator('#stview'),dialog=page.locator('#stsheet');
  const openTab=t=>page.locator('nav [data-t="'+t+'"]').tap();
  const assertNoOffers=async scope=>{
    assert.doesNotMatch(await scope.innerText(),/去充值|充值中心|支付寶|微信支付|首充雙倍|先充值|¥|兌換碼|QR Code/);
    assert.equal(await scope.locator('.st-tier,.st-pay,[data-kind=coins],[data-kind=bundle],[data-s=exchange],[data-c=wechat],[data-c=alipay]').count(),0);
  };
  for(const query of ['?bridge','?empty']){
    await page.goto(base+'/os/Store.html'+query+'#topup');
    await page.waitForFunction(()=>window.__st?.S.wallet && __st.S.q);
    await assertNoOffers(view);
    assert.equal(await page.locator('#ststarter').innerHTML(),'');
    assert.equal(await view.locator('[data-s=limits]').count(),1);
    for(const [width,height] of [[320,568],[568,320],[820,1024],[390,844]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1);
      assert(await view.evaluate(v=>v.scrollWidth<=v.clientWidth+2),'wallet '+width);
    }
    await page.evaluate(()=>{
      accountItems.push({sku:'bundle-starter'});
      window.dispatchEvent(new Event('wos:cover'));
      window.dispatchEvent(new Event('wos:uncover'));
    });
    await page.locator('#ststarter [data-t=me]').waitFor();
    assert.match(await page.locator('#ststarter').innerText(),/已購買/);
    await assertNoOffers(view);
    await openTab('member');
    await assertNoOffers(view);
    await openTab('shop');
    await assertNoOffers(view);
    await view.locator('[data-s=item]').first().tap();
    const item=dialog.locator('[data-item-action]');
    await item.waitFor();
    await assertNoOffers(dialog);
    assert.match(await item.innerText(),/虹幣/);
    await item.tap();
    await dialog.getByText('確認使用虹幣',{exact:true}).waitFor();
    await assertNoOffers(dialog);
    assert.equal(await dialog.locator('#stpaybtn').count(),query==='?empty'?0:1);
    assert.match(await dialog.innerText(),query==='?empty'?/不足/:/使用後剩餘/);
    await dialog.locator('button[data-s=close]').tap();await dialog.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>cashCalls),0);
  }
  await page.goto(base+'/os/Store.html#code=EXAMPLE');
  await page.waitForFunction(()=>!!window.__st?.S.wallet);
  // The legacy web route opens its exchange form on a delayed callback.
  await page.waitForTimeout(410);
  assert(await dialog.isHidden());
  assert.deepEqual(errors,[]);
  console.log('✓ 商店版不顯示外部付費、加值或禮包購買入口，保留既有權益、餘額和消費保護');
} finally {await browser.close();srv.close()}
