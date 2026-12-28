// 模組下載次序不影響手機版的四個捷徑與「＋」位置。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open,url})=>{
  const p=await open({size:'phone',path:'/__chizu_host.html',reduced:true});
  p.setDefaultTimeout(30000);
  let release;
  const gate=new Promise(r=>{release=r;});
  await p.route(/\/chizu\/modules\/(?:apps|me|calendar|notes)\/module\.mjs(?:\?|$)/,async route=>{
    await gate;
    await route.continue();
  });
  await p.goto(url+'/chizu/#/today',{waitUntil:'commit'});
  const bar=p.locator('.sh-bar-r'), items=bar.locator('a'), plus=bar.locator('.sh-plus');
  const names=async()=>items.evaluateAll(l=>l.map(e=>e.innerText.trim()));
  const set=order=>p.evaluate(async order=>(await import('/chizu/core/settings.mjs')).settings.set('nav.bar',order),order);
  const centre=()=>plus.evaluate(e=>e.getBoundingClientRect().left+e.offsetWidth/2);
  try{
    await bar.getByRole('link',{name:'今日'}).waitFor();
    const x=await centre();
    assert.deepEqual(await names(),['今日','日程','應用','我的']);
    await set(['notes','today','me','apps']);
    await bar.locator('[aria-busy=true]').waitFor();
    assert.deepEqual(await names(),['載入中','今日','我的','應用']);
    assert.ok(Math.abs((await centre())-x)<=1);
    await bar.getByRole('link',{name:'我的'}).click();
    await p.waitForFunction(()=>location.hash==='#/me');
  }finally{release();}
  await bar.getByRole('link',{name:'筆記',exact:true}).waitFor();
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  assert.deepEqual(await names(),['筆記','今日','我的','應用']);
  await set(undefined);
  await bar.getByRole('link',{name:'日程'}).waitFor();
  assert.deepEqual(await names(),['今日','日程','應用','我的']);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('手機底欄在延遲載入時保持順序與中央按鈕位置，捷徑就緒前可前往我的');
});
