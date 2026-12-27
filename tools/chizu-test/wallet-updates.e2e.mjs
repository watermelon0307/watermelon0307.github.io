// 在兩個真實分頁間切換同一作用域的 worker。只允許按下確認的分頁自動重開。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withBrowser,SIZES,overflow} from './browser.mjs';

// 正式網站的 files.js 會快取十分鐘。模擬只更新版本清單、sw.js 完全不變的一次發版。
let manifest=readFileSync(new URL('../../chizu/files.js',import.meta.url),'utf8'),reads=0;
const version=manifest.match(/"v":"([a-f0-9]{12})"/)[1];
const newer=(version.startsWith('f')?'0':'f')+version.slice(1);
await withBrowser(async({browser,url})=>{
  const options={...SIZES.phone,locale:'zh-TW',timezoneId:'Asia/Taipei'};
  if(browser.browserType().name()==='firefox')delete options.isMobile;
  const ctx=await browser.newContext(options);
  const errors=[];
  ctx.setDefaultTimeout(150000);
  const open=async path=>{
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url+'/chizu/money.html?sw#/ledger'+path);
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const status=await p.evaluateHandle(async()=>(await import('/chizu/shell/state.mjs')).offline);
    await p.waitForFunction(s=>s.value?.state==='ready',status);
    return p;
  };
  try{
    const draft=await open('');
    const line=draft.getByLabel('記一筆，用一句話',{exact:true});
    await line.fill('午餐 49');
    const origin=p=>p.evaluate(()=>performance.timeOrigin);
    const kept=await origin(draft);
    const p=await open('/me'),before=await origin(p);
    await p.getByRole('button',{name:/獨立錢包.*可離線使用/}).click();
    await p.locator('.le-offline').waitFor();
    assert.ok(await p.locator('.le-standalone .le-draft-title').evaluate(row=>
      row.querySelector('small').offsetTop>=row.querySelector('strong').offsetTop+row.querySelector('strong').offsetHeight
    ),'獨立錢包的英文副標另起一行');
    const original=await draft.evaluateHandle(()=>navigator.serviceWorker.controller);
    const check=p.locator('.le-offline').getByRole('button',{name:'檢查更新'});
    if(browser.browserType().name()==='chromium'){
      await check.waitFor();
      await ctx.setOffline(true);
      await check.waitFor({state:'detached'});
      assert.match(await p.locator('.le-offline').innerText(),/可離線使用/);
      await ctx.setOffline(false);
    }
    await check.click();
    await p.getByText('未發現新版本',{exact:true}).waitFor();
    assert.deepEqual(await overflow(p),[]);
    const previous=reads;
    manifest=manifest.replace('"v":"'+version+'"','"v":"'+newer+'"');
    if(browser.browserType().name()==='chromium'){
      // 新版有一個檔案無法下載。原來的 worker 必須保持可用，補齊後可重試同一版。
      const next=manifest;
      manifest=next+'\nself.FILES.list["test-unavailable.mjs"]="1234567890";';
      await check.click();
      await p.locator('.le-offline').getByText('更新中斷，仍可離線使用',{exact:true}).waitFor();
      assert.equal(await draft.evaluate(prev=>navigator.serviceWorker.controller===prev,original),true);
      assert.equal(await line.inputValue(),'午餐 49');
      manifest=next;
    }
    await check.click();
    const install=p.locator('.le-offline').getByRole('button',{name:'套用更新'});
    await install.waitFor();
    assert.ok(reads>previous,'要重新核對版本清單');
    assert.deepEqual(await p.evaluate(()=>caches.keys().then(xs=>xs.filter(x=>/^chizu-[a-f0-9]+$/.test(x)).sort())),
      ['chizu-'+version,'chizu-'+newer].sort());
    assert.deepEqual(await overflow(p),[]);
    await install.click();
    await p.locator('.cz-ask').getByRole('button',{name:'取消'}).click();
    await install.waitFor();
    assert.equal(await origin(p),before);
    assert.equal(await draft.evaluate(prev=>navigator.serviceWorker.controller===prev,original),true);
    await install.click();
    await p.locator('.cz-ask').getByRole('button',{name:'套用更新'}).click();
    await p.waitForFunction(prev=>performance.timeOrigin!==prev&&!!navigator.serviceWorker.controller,before);
    await p.locator('.le-profile').waitFor();
    await draft.waitForFunction(prev=>navigator.serviceWorker.controller!==prev,original);
    assert.deepEqual(await p.evaluate(()=>caches.keys().then(xs=>xs.filter(x=>/^chizu-[a-f0-9]+$/.test(x)))),['chizu-'+newer]);
    assert.equal(await origin(draft),kept);
    assert.equal(await line.inputValue(),'午餐 49');
    await line.press('Enter');
    const data=await draft.evaluateHandle(()=>import('/chizu/modules/ledger/data.mjs'));
    await draft.waitForFunction(m=>m.pick({}).length===1,data);
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
},{manifest:()=>{reads++;return manifest;}});
console.log('✓ 新版本可暫緩或確認，另一分頁保留草稿並且仍可記帳');
