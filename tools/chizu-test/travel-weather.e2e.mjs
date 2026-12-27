import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/travel',fixedTime:'2026-12-30T06:00:00Z'});
  p.setDefaultTimeout(45000);
  await p.locator('.tr-body').waitFor();
  const sent=[];
  let release=null;
  await p.route('https://*.open-meteo.com/**',async route=>{
    const req=route.request(),url=new URL(req.url());
    sent.push({url,ref:req.headers().referer,cookie:req.headers().cookie});
    const geo=url.hostname.startsWith('geocoding-');
    if(url.searchParams.get('name')==='慢速'){
      await new Promise(resolve=>{release=resolve;});
    }
    const data=geo?{results:[
      {name:'新城',latitude:27.3302,longitude:123,admin1:'東區',country:'甲'},
      {name:'新城',latitude:24.1237,longitude:121.6124,admin1:'花蓮縣',country:'台灣'}
    ]}:{timezone:'Asia/Taipei',daily:{
      time:['2026-12-30','2026-12-31','2027-01-01'],weather_code:[73,61,2],
      temperature_2m_min:[0,15,18],temperature_2m_max:[2,22,28],precipitation_probability_max:[80,70,10],
      uv_index_max:[null,0,7],wind_speed_10m_max:[42,10,22]
    }};
    await route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}}).catch(()=>{});
  });
  const id=await p.evaluate(async()=>{
    const D=await import('/chizu/modules/travel/data.mjs');
    let t=D.saveTrip(null,{title:'保留在本機',destination:'新城',from:'2026-12-31',to:'2027-01-01',timezone:'Asia/Taipei',note:'不分享'});
    t=D.putPack(t,[{title:'雨傘',group:'隨身'}]);
    location.hash=D.path(t);return t.id;
  });
  const button=(name,r=p)=>r.getByRole('button',{name,exact:true}).last();
  const panel=p.locator('.tr-explore').last();
  const cities=p.locator('.tr-w-hits button');
  const items=()=>p.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.get(id).pack.map(x=>x.title),id);
  const local=on=>p.evaluate(async v=>(await import('/chizu/core/settings.mjs')).settings.set('ai.localOnly',v),on);
  await button('看天氣').click();
  await panel.waitFor();
  assert.equal(sent.length,0);
  await button('搜尋城市',panel).click();
  await cities.first().waitFor();
  assert.equal(await cities.count(),2);
  assert.equal(sent.length,1);
  assert.equal(sent[0].url.searchParams.get('name'),'新城');
  await cities.last().click();
  await panel.getByText(/只傳送所選城市/).waitFor();
  assert.equal(sent.length,1);
  await button('取得預報',panel).click();
  const days=panel.locator('.tr-w-days button');
  await days.first().waitFor();
  assert.equal(await days.count(),2);
  await p.setViewportSize({width:320,height:620});
  await p.evaluate(()=>document.documentElement.style.fontSize='130%');
  assert.deepEqual(await overflow(p),[]);
  assert.ok(await days.evaluateAll(buttons=>buttons.every(button=>{
    const r=button.getBoundingClientRect();
    return [...button.children].every(child=>{
      const b=child.getBoundingClientRect();
      return b.top>=r.top-1&&b.bottom<=r.bottom+1&&b.right<=r.right+1&&b.left>=r.left-1;
    });
  })),'大字模式的兩行預報不能重疊鄰列');
  assert.equal(sent.length,2);
  assert.equal(sent[1].url.searchParams.get('latitude'),'24.12');
  assert.equal(sent[1].url.searchParams.get('longitude'),'121.61');
  for(const {url,cookie,ref} of sent){
    assert.doesNotMatch(decodeURIComponent(url.href),/保留在本機|2026|雨傘|不分享|2027/);
    assert.equal(cookie,undefined);assert.equal(ref,undefined);
  }
  await days.last().press('Enter');
  assert.match(await panel.locator('.tr-w-sky').innerText(),/2027-01-01/);
  assert.doesNotMatch(await panel.innerText(),/防滑鞋|12\/30/);
  assert.equal(await panel.getByRole('checkbox',{name:'雨具'}).count(),0);
  await panel.getByRole('checkbox',{name:'薄外套',exact:true}).click();
  assert.deepEqual(await items(),['雨傘']);
  await button('加入行李 1 件',panel).click();
  assert.deepEqual(await items(),['雨傘','薄外套']);
  assert.deepEqual(await overflow(p),[]);
  await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.undo());
  assert.deepEqual(await items(),['雨傘']);
  await button('重選城市',panel).click();
  await panel.getByRole('textbox').fill('慢速');
  const requested=p.waitForRequest(req=>req.url().includes('geocoding-api'));
  await button('搜尋城市',panel).click();
  await requested;
  await button('停止查詢',panel).waitFor();
  await local(true);
  await p.getByText(/純本機模式下不會查詢/).waitFor();
  release?.();
  await local(false);
  await button('搜尋城市').waitFor();
  assert.equal(await cities.count(),0);
  await p.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.update(id,{locked:true}),id);
  await p.getByText(/旅程已變更/).waitFor();
  assert.equal(await p.locator('.tr-weather').count(),0);
  assert.equal(sent.length,3);
  assert.deepEqual(p.errors,[]);
  console.log('目的地預報，城市消歧、最少查詢內容、跨年、行李確認、復原、中斷和權限撤回通過');
});
