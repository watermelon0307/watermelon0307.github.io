// 測試餘額由同源測試介面提供，沒有發生真實會員交易。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';
await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger/me',init:()=>{
    if(window!==window.top)return;
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin+'/test-plan'};
    const access_token='test.'+btoa(JSON.stringify({exp:4102444800}))+'.local';
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token,user:{id:'plan-demo'}}));
    const f=window.fetch.bind(window);
    window.usageChecks=[];
    window.fetch=(input,init)=>{
      const url=new URL(input.url||input,location.href);
      if(!url.pathname.startsWith('/test-plan/'))return f(input,init);
      const path=url.pathname.split('/').pop();
      window.usageChecks.push([path,!!init?.body]);
      return Promise.resolve(Response.json(path==='wallet'?{coins:4321}:{name:'本機測試方案',tierUntil:'2027-03-22'}));
    };
  }});
  const btn=(name,el=p)=>el.getByRole('button',{name,exact:true}).first();
  await p.waitForSelector('.le-profile');
  await p.evaluate(async()=>{
    const [{record},{settings},{me}]=await Promise.all(['ai/charges','core/settings','core/account'].map(m=>import('/chizu/'+m+'.mjs')));
    settings.set('ai.limits',{day:{tokens:800},month:{coins:501}});
    const put=(walletTask,cost,status,owner=me.value.id)=>record({
      owner,provider:{type:'warmth',id:'warmth'},cost,hold:cost,status,walletTask,purpose:'vision'
    });
    put('scan',11,'complete');
    put('report',9,'pending');
    put('report',1,'refunded');
    put('magazine',3116,'complete','previous-user');
    put('something else',4322,'complete');
  });
  await p.getByText('會員與虹幣',{exact:true}).first().click();
  const usage=p.locator('.le-wallet-usage');
  await usage.waitFor();
  const text=()=>usage.innerText();
  assert.match(await text(),/已結算 11 虹幣 · 3 次請求/);
  assert.match(await text(),/預扣 9/);
  assert.match(await text(),/已退回/);
  assert.doesNotMatch(await text(),/3,?116|4,?322/);
  const calls=()=>p.evaluate(()=>usageChecks);
  assert.equal((await calls()).filter(([q])=>q==='wallet').length,0);
  await btn('核對餘額',usage).click();
  await usage.getByText('4,321 虹幣',{exact:true}).waitFor();
  assert.match(await text(),/本機測試方案/);
  assert.deepEqual((await calls()).slice(-2).sort(),[['quota',false],['wallet',false]]);
  const input=usage.getByLabel('每日虹幣上限');
  await input.fill('57');
  await btn('儲存上限',usage).click();
  const limits=()=>p.evaluate(async()=>(await import('/chizu/core/settings.mjs')).settings.get('ai.limits'));
  assert.deepEqual(await limits(),{day:{coins:57,tokens:800},month:{coins:501}});
  await input.clear();await btn('儲存上限',usage).click();
  assert.equal((await limits()).day.coins,0);
  assert.deepEqual(await overflow(p),[]);
  await p.evaluate(async()=>(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',true));
  await usage.waitFor({state:'hidden'});
  assert.doesNotMatch(await p.locator('body').innerText(),/4,321|本機測試方案|已結算 11/);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 錢包用量不含他人費用、未結算分列、用戶主動核對、調整每日上限、隱藏金額');
});
