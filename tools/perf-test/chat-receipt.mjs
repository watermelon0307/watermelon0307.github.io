import assert from 'node:assert/strict';
import {fixtureProbe} from '../check/fixture-probe.mjs';

// Real chat history, error cards, nested store and refreshes. No orders,
// access credentials, remote services or actual usage are involved.
export async function verifyReceipt(page,chat){
  const shot=async name=>{
    if(process.env.WALLET_SHOTS)await page.screenshot({path:process.env.WALLET_SHOTS+'/'+name+'.png',animations:'disabled'});
  };
  await page.evaluate(()=>{
    window.recheck={usage:0,balances:0,orders:0};
    window.YWOfficial={...YWOfficial,signedIn:true,base:location.origin,
      plans:async()=>null,status:async()=>({ready:true}),quota:async()=>({items:[],used:{chat:5},tier:'free'}),tasks:async()=>({tasks:[]}),
      orders:async()=>({orders:[],items:[],coins:20}),order:async()=>{recheck.orders++;throw Error('unexpected order');},
      usageInfo:async()=>{
        const n=++recheck.usage;
        if(n===1)throw Error('test outage');
        if(n===5)return {today:{used:0}};
        if(n===6)return {today:{limit:50,used:0},recent:[]};
        const row=tag=>({today:{limit:50,used:5},month:{limit:500,used:14},pack:9,cats:{chat:tag},
          recent:[{cat:'chat',src:'pack',at:new Date().toISOString(),cost:1}]});
        if(n===3)return new Promise(resolve=>{recheck.release=()=>resolve(row('LATE-DATA'));});
        return row('CHAT-'+n);
      },
      wallet:async n=>{
        if(n===200)recheck.balances++;
        return {coins:20,tx:[{kind:'chat',amount:-45,ref:'chat:1',created_at:new Date().toISOString(),balance:20}]};
      }
    };
  });
  const card=chat.locator('.xe-billing_pending');
  await card.waitFor({state:'visible'});
  const labels={
    'zh-Hant':['交易結果待確認','查看額度','核對明細'],
    'zh-Hans':['交易结果待确认','查看额度','核对明细'],
    ja:['取引の確認が必要です','利用状況を確認','明細を確認'],
    ko:['거래 확인 필요','사용량 확인','거래 내역 확인'],
    en:['Transaction unconfirmed','Check usage','Check statement']
  };
  const review=async(kind,lang)=>{
    const [title,quota,coins]=labels[lang];
    const label=kind==='quota'?quota:coins;
    const started=performance.now();
    await chat.evaluate(lang=>WarmthI18n.setLang(lang),lang);
    try { await chat.waitForFunction(({title,label})=>{
      const box=document.querySelector('.xe-billing_pending');
      return box?.querySelector('.xe-hd b')?.textContent===title && box?.querySelector('.xe-acts button')?.textContent===label;
    },{title,label},{timeout:4000}); }
    catch(error){
      const detail=await fixtureProbe(()=>chat.evaluate(({title,label,expected})=>{
        const box=document.querySelector('.xe-billing_pending');
        const i=WarmthI18n;
        return {languageOK:i.lang()===expected,storedOK:i.normalize(localStorage.getItem(i.KEY))===expected,hidden:document.hidden,
          title:box?.querySelector('.xe-hd b')?.textContent===title,
          label:box?.querySelector('.xe-acts button')?.textContent===label,
          matched:document.querySelectorAll('.xe-billing_pending').length,
          wantsTitle:i.t('chat.billing.pending')===title};
      },{title,label,expected:lang}));
      console.error('Receipt locale',JSON.stringify({kind,lang,ms:Math.round(performance.now()-started),detail}));
      throw error;
    }
    await card.scrollIntoViewIfNeeded();
    const a=card.locator('[data-xe="'+kind+'"]');
    await a.waitFor({state:'visible'});
    assert.equal(await card.locator('.xe-acts button').count(),1);
    assert.ok(await card.evaluate(el=>[el,...el.querySelectorAll('.xe-hd,.xe-hint,.xe-acts,.xe-btn')].every(item=>
      item.scrollWidth<=item.clientWidth+1 && item.getBoundingClientRect().right<=innerWidth+1)),lang);
    if(lang==='zh-Hant'||lang==='en')await shot(kind+'-'+lang);
  };
  const nested=chat.locator('.wos-nest.on.ready iframe[title="Wallet"]');
  const enter=async kind=>{
    await card.locator('[data-xe="'+kind+'"]').click();
    await nested.waitFor({state:'visible'});
    return (await nested.elementHandle()).contentFrame();
  };
  const leave=async store=>{
    await store.locator('[data-s="back"]').click();
    await nested.waitFor({state:'hidden'});
    await card.waitFor({state:'visible'});
  };
  await page.setViewportSize({width:320,height:692});
  for(const lang of ['zh-Hans','en','ja','ko','zh-Hant'])await review('quota',lang);
  const store=await enter('quota');
  const usage=store.locator('#stusage');
  await usage.locator('[role="alert"]').waitFor({state:'visible'});
  await shot('usage-outage');
  assert.equal(await page.evaluate(()=>recheck.usage),1,'會員狀態更新不重複查詢');
  await usage.locator('[data-s="usageretry"]').click();
  await usage.getByText('CHAT-2',{exact:true}).waitFor({state:'visible'});
  await shot('usage');
  const layout=await store.evaluate(()=>{
    const measure=s=>document.querySelector(s).getBoundingClientRect();
    return {heading:measure('#usage').top,viewport:measure('#stview').top,recent:measure('#stusage .st-h').bottom,height:innerHeight};
  });
  assert.ok(layout.heading>=layout.viewport && layout.recent<layout.height,JSON.stringify(layout));
  await leave(store);
  await enter('quota');
  await page.waitForFunction(()=>!!recheck.release);
  await leave(store);
  await enter('quota');
  await usage.getByText('CHAT-4',{exact:true}).waitFor();
  await page.evaluate(()=>recheck.release());
  await store.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  assert.match(await usage.innerText(),/CHAT-4/);
  assert.doesNotMatch(await usage.innerText(),/LATE-DATA/);
  await leave(store);
  await enter('quota');
  await usage.locator('[role="alert"]').waitFor();
  assert.doesNotMatch(await usage.innerText(),/沒有扣次|CHAT-4/);
  await usage.locator('[data-s="usageretry"]').click();
  await usage.getByText('目前沒有扣次紀錄。',{exact:true}).waitFor();
  assert.equal(await usage.locator('[role="alert"]').count(),0);
  await leave(store);
  assert.equal(await chat.evaluate(()=>WOS.instance().__viewingConv()),'room_3');
  await chat.evaluate(()=>WOS.instance().__openConv('room_2'));
  await chat.waitForFunction(()=>WOS.instance().__viewingConv()==='room_2');
  for(const lang of ['ja','ko','zh-Hans','en','zh-Hant'])await review('ledger',lang);
  await enter('ledger');
  await store.locator('#sttxl .st-li.tx').first().waitFor();
  assert.equal(await store.locator('[data-s="txf"][aria-pressed="true"]').getAttribute('data-k'),'chat');
  await shot('ledger-detail');
  await store.locator('.st-sheet [data-s="close"]').last().click();
  await store.locator('#sttxl').waitFor({state:'hidden'});
  await leave(store);
  assert.equal(await chat.evaluate(()=>WOS.instance().__viewingConv()),'room_2');
  assert.equal(await page.evaluate(()=>recheck.orders),0);
  console.log('✓ 320px 五種語言，區分用量與聊天帳單，讀取失敗重試、延遲回應、快取重開與返回');
}
