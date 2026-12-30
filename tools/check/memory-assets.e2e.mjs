// Break the initial vector script and the first explicit recovery. The
// archive must remain readable, with no second engine running in Memory.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
const requests={script:0,viewer:[]};
await withAngel(async page=>{
  await page.evaluate(()=>{
    const db=YWVecMemApp.db, now=Date.now();
    db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES('test_hall','custom','落葉','{\"proactiveOff\":true}',?,?)",now,now);
    db.run("INSERT INTO memories(id,character_id,content,created_at) VALUES('leaf','test_hall','葉子做的書籤',?)",now);
    sessionStorage.setItem('warmth.memory.char','test_hall');
    WarmthOS.nav('Memory.html',{});
  });
  const selector='.wos-win.top.ready[data-page=Memory] iframe';
  const hall=await (await page.waitForSelector(selector)).contentFrame();
  await hall.waitForFunction(()=>window.MM?.S.active[0]?.id==='leaf' && !MM.S.loading);
  assert.deepEqual(requests,{script:1,viewer:[]});
  await hall.evaluate(()=>MM.go('control'));
  const retry=hall.getByRole('button',{name:'重新載入',exact:true});
  await retry.waitFor();
  assert.equal(requests.script,2);
  await retry.click();
  await hall.locator('#mvec [data-vm=on]').waitFor();
  assert.deepEqual(await hall.evaluate(()=>[YWVecMem===top.YWVecMem,MM.byId('leaf').content]),[true,'葉子做的書籤']);
  await hall.evaluate(()=>{
    MM.go('gallery');MM.go('control');
    return Promise.all(Array.from({length:8},async()=>await top.__ywEnsureVector()===top.YWVecMem));
  }).then(v=>assert.deepEqual(v,Array(8).fill(true)));
  assert.deepEqual(requests,{script:3,viewer:[]});
  // A stale handoff cannot start an edit. Messages in a reused window
  // should reflect the current language even without opening Settings.
  for(const [lang,match] of [['en',/memory/i],['ja',/記憶/],['ko',/기억/],['zh-Hans',/记忆/],['zh-Hant',/記憶/]]){
    await hall.evaluate(code=>{
      top.localStorage.setItem('warmth.lang',code);
      window.dispatchEvent(new Event('wos:cover'));
      top[Symbol.for('warmth.core.memory.v1')]='{}';
      window.dispatchEvent(new Event('wos:uncover'));
    },lang);
    await hall.locator('#mtoast').filter({hasText:match}).waitFor({state:'attached'});
  }
  assert.deepEqual(requests,{script:3,viewer:[]});
  assert.equal(await page.evaluate(()=>sim.calls),0);
},undefined,async page=>{
  await page.route(/\/os\/(?:vecmem|i18n)\.js(?:[?#].*)?$/,route=>{
    if(route.request().frame().url().includes('/os/Memory.html'))requests.viewer.push(route.request().url());
    if(route.request().url().includes('vecmem.js') && ++requests.script<=2)
      return route.fulfill({status:503,headers:{'Cache-Control':'no-store'},body:'offline'});
    return route.continue();
  });
});
console.log('Memory • own archive survives missing vector index, retry shares shell instance, five receipt languages');
