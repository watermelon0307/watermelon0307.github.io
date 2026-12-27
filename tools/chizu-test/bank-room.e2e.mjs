// 在實際立體場景點選六個物件，另檢查沒有 WebGL 的裝置可從按鈕進入帳本。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const path='/chizu/money.html#/ledger/room';
  const p=await open({path,size:'phone',reduced:true});
  p.setDefaultTimeout(40000);
  const room=p.locator('.le-room'),scene=room.locator('canvas');
  const button=name=>room.getByRole('button',{name,exact:true});
  await p.waitForSelector('.le-room:not([data-mode=loading])');
  assert.equal(await room.getAttribute('data-mode'),'ready');
  await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    store.create('fund',{title:'旅行',goal:8000,logs:[{at:'2026-01-01',n:3400}]});
  });
  const box=await scene.boundingBox();
  for(const [name,x,y] of [['保險櫃',.20,.423],['手帳',.49,.76],['收據機',.71,.717],['皮夾',.193,.732],['起司貓',.49,.352],['存錢罐',.789,.439]]){
    await scene.click({position:{x:box.width*x,y:box.height*y}});
    assert.equal(await button(name).getAttribute('aria-pressed'),'true',name+' · '+await room.innerText());
  }
  assert.match(await room.innerText(),/42\.5%/);
  await button('遮住金額').click();
  assert.doesNotMatch(await room.innerText(), /42\.5|3,400|旅行/);
  await button('顯示金額').click();
  const start=await scene.screenshot();
  await scene.focus();await p.keyboard.press('ArrowRight');await button('放大場景').click();
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.ok(!(await scene.screenshot()).equals(start),'旋轉與縮放');
  await button('重設視角').click();
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.ok((await scene.screenshot()).equals(start),'還原視角');
  assert.deepEqual(await overflow(p),[]);
  await button('開啟起司存錢罐').click();
  await p.waitForSelector('.le-funds');
  assert.deepEqual(p.errors,[]);
  await p.context().close();
  const q=await open({path,size:'small',dark:true,init:()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};
  }});
  q.setDefaultTimeout(40000);
  const still=q.locator('.le-room-fallback');
  await still.waitFor();
  assert.match(await still.evaluate(el=>getComputedStyle(el).backgroundImage),/room-still\.webp/);
  assert.deepEqual(await overflow(q),[]);
  await q.locator('.le-room-panel').getByRole('button',{name:'收據機'}).click();
  await q.getByRole('button',{name:'開啟待確認帳單'}).click();
  await q.waitForSelector('.le-review');
  assert.deepEqual(q.errors,[]);
  console.log('起司銀行六種物件、儲蓄進度、金額遮罩、視角和靜態模式通過');
});
