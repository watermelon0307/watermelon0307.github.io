// Run the existing Weather page with controlled responses and no network.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {resolve,sep} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
  page.setDefaultTimeout(8000);
  const host='https://weather.warmth.test';
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()), path=resolve(root,'.'+url.pathname);
    if (url.origin!==host || !path.startsWith(root+sep)) return route.abort();
    try { await route.fulfill({path}); } catch { await route.abort(); }
  });
  await page.addInitScript(()=>{
    localStorage.setItem('warmth.bottle.v1',JSON.stringify({
      city:{name:'測試 A',lat:12.31,lon:45.67},quality:'2d',src:'real',motion:false
    }));
    localStorage.setItem('warmth.coins','150');
    const native=window.fetch.bind(window);
    window.jobs=[];
    window.positions=[];
    const add=window.addEventListener, remove=window.removeEventListener;
    window.motionHandlers=new Set();
    window.addEventListener=function(k,f,...options) {
      if (k==='devicemotion') motionHandlers.add(f);
      return add.call(this,k,f,...options);
    };
    window.removeEventListener=function(k,f,...options) {
      if (k==='devicemotion') motionHandlers.delete(f);
      return remove.call(this,k,f,...options);
    };
    Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok,fail) {
      positions.push({ok,fail});
    }}});
    window.fetch=(input,init)=>{
      const url=new URL(input,location.href);
      if (!url.hostname.endsWith('.open-meteo.com')) return native(input,init);
      // Resolve these on demand even after abort, to exercise stale response guards.
      return new Promise(resolve=>jobs.push({q:url.searchParams.get('name')||'',init,
        respond:(data,status=200)=>resolve(new Response(JSON.stringify(data),{status}))}));
    };
  });
  await page.goto(host+'/os/Weather.html');
  await page.waitForFunction(()=>window.__wx?.b1?.() && window.jobs.length);
  const q=page.locator('#wx-q'), results=page.locator('#wx-results');
  const show=async()=>{ await page.locator('#wx-place').click(); await q.waitFor(); };
  const send=async text=>{
    await q.fill(text);
    await q.press('Enter');
    await page.waitForFunction(text=>window.jobs.some(j=>j.q===text),text);
  };
  const resolveQuery=async (q,name)=>page.evaluate(([q,name])=>jobs.find(j=>j.q===q).respond({
    results:[{name,latitude:12.3,longitude:45.6}]
  }),[q,name]);
  await show();
  await send('一');
  await q.fill('');
  assert.ok(await page.evaluate(()=>jobs.find(j=>j.q==='一').init.signal.aborted));
  await resolveQuery('一','舊資料');
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r(true))));
  assert.equal(await results.innerText(),'');
  await send('二');
  await send('三');
  await resolveQuery('三','現在的結果');
  await results.getByText('現在的結果').waitFor();
  await resolveQuery('二','前次結果');
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r(true))));
  assert.equal((await results.innerText()).trim(),'現在的結果');
  await send('四');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>jobs.find(j=>j.q==='四').init.signal.aborted);
  await show();
  await resolveQuery('四','已關閉的查詢');
  await q.evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
    el.value='字';
    el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}));
  });
  assert.ok(!await page.evaluate(()=>jobs.some(j=>j.q==='字')));
  await q.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})));
  await page.waitForFunction(()=>jobs.some(j=>j.q==='字'));
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:park')));
  // The response for 三 had already completed before parking.
  assert.ok(await page.evaluate(()=>jobs.filter(j=>j.q!=='三').every(j=>j.init.signal.aborted)));
  assert.match(await results.innerText(),/已暫停/);
  await q.press('Enter');
  assert.equal(await page.evaluate(()=>jobs.filter(j=>j.q==='字').length),1);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:unpark')));
  await q.press('Enter');
  await page.waitForFunction(()=>jobs.filter(j=>j.q==='字').length===2);
  await page.evaluate(()=>jobs.filter(j=>j.q==='字').at(-1).respond({error:true},429));
  await results.getByText(/上限/).waitFor();
  assert.equal(await results.getAttribute('aria-busy'),null);
  assert.ok(await page.evaluate(()=>jobs.every(j=>j.init.credentials==='omit' && j.init.referrerPolicy==='no-referrer')));
  // 自動定位（完整流程在 tools/percept-test/auto-locate.e2e.mjs）：單獨開這一頁也能用；關掉後晚到的座標不收、選過的城市不動
  const auto=page.locator('#wx-loc-panel [data-yl="on"]'), again=page.locator('#wx-loc-panel [data-yl="again"]');
  const city=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.bottle.v1')).city);
  const spot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.local.locate.v1')));
  const initial=await city();
  const position=i=>page.evaluate(i=>positions[i].ok({coords:{latitude:10.2283,longitude:23.5557}}),i);
  assert.equal(await page.evaluate(()=>positions.length),0);
  await auto.click();
  await page.waitForFunction(()=>positions.length===1);
  await again.click();
  assert.equal(await page.evaluate(()=>positions.length),1,'同時間只有一個請求');
  await auto.click();
  await position(0);
  await page.evaluate(()=>new Promise(r=>setTimeout(r,200)));
  assert.equal((await spot()).city,undefined);
  await auto.click();
  await page.evaluate(()=>positions[1].fail({code:1}));
  await page.locator('#wx-loc-panel .yl-help').waitFor();
  await again.click();
  await position(2);
  await page.getByText('目前位置附近').first().waitFor();
  assert.deepEqual((await spot()).city,{name:'目前位置附近',lat:10.2,lon:23.6,vague:true});
  assert.deepEqual(await city(),initial);
  await page.locator('#wx-loc-panel [data-yl="mine"]').click();
  await page.waitForFunction(()=>/測試 A/.test(document.querySelector('#wx-place').innerText));
  await page.keyboard.press('Escape');
  const dual=page.locator('#wx-dual');
  await dual.click();
  await q.waitFor();
  await send('分區');
  await resolveQuery('分區','第二地點');
  await results.getByText('第二地點').click();
  await page.waitForFunction(()=>window.__wx.b2() && WeatherBottle.count()===2);
  assert.equal(await dual.getAttribute('aria-checked'),'true');
  assert.equal(await page.locator('#wx-stage').getAttribute('data-dual'),'1');
  assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.bottle.v1')).dual));
  for (let i=0;i<5;i++) {
    await dual.click();
    await page.waitForFunction(()=>!window.__wx.b2() && WeatherBottle.count()===1);
    assert.equal(await page.locator('#wx-b2 canvas').count(),0);
    if (i<4) {
      await dual.click();
      await page.waitForFunction(()=>window.__wx.b2() && WeatherBottle.count()===2);
    }
  }
  await page.locator('[data-skin="potion"]').click();
  const buy=page.locator('[data-act="buy"]');
  const wallet=()=>page.evaluate(()=>({
    coins:localStorage.getItem('warmth.coins'),
    log:JSON.parse(localStorage.getItem('warmth.coinlog')||'[]').length,
    owned:!!JSON.parse(localStorage.getItem('warmth.bottle.v1')).own?.potion
  }));
  const initialWallet=await wallet();
  assert.deepEqual(initialWallet,{coins:'150',log:0,owned:false});
  await page.evaluate(()=>new Promise(done=>{
    window.pending=navigator.locks.request('warmth.local.coins',()=>new Promise(resolve=>{
      window.releaseLock=resolve; done();
    }));
  }));
  await buy.click();
  await page.waitForFunction(()=>!document.querySelector('[data-act="buy"]').disabled);
  assert.deepEqual(await wallet(),initialWallet);
  await page.evaluate(()=>{releaseLock();return pending;});
  await page.evaluate(()=>{
    const set=Storage.prototype.setItem;
    window.restoreStorage=()=>{Storage.prototype.setItem=set};
    Storage.prototype.setItem=function(k,v){
      if (k==='warmth.coinlog') throw new DOMException('full','QuotaExceededError');
      return set.call(this,k,v);
    };
  });
  await buy.click();
  await page.waitForFunction(()=>!document.querySelector('[data-act="buy"]').disabled);
  assert.deepEqual(await wallet(),initialWallet);
  await page.evaluate(()=>restoreStorage());
  await buy.evaluate(button=>{button.click(); button.click();});
  await page.waitForFunction(()=>document.querySelector('[data-skin="potion"]').getAttribute('aria-pressed')==='true');
  assert.deepEqual(await wallet(),{coins:'30',log:1,owned:true});
  await page.locator('[data-skin="potion"]').click();
  assert.deepEqual(await wallet(),{coins:'30',log:1,owned:true});
  await page.locator('#wx-chips [data-s]').first().click();
  const keep=page.locator('#wx-keep'), saved=page.locator('[data-shot]');
  await keep.evaluate(el=>{el.click();el.click();});
  await saved.first().waitFor();
  assert.equal(await saved.count(),1);
  const stress=await page.evaluate(async()=>{
    const sink=WBCore.makeShots(indexedDB);
    const [shot]=await sink.list();
    const results=await Promise.allSettled(Array.from({length:25},()=>sink.add(shot)));
    const before=await sink.list();
    const first=before.at(-1);
    const statuses=await Promise.allSettled([sink.add(shot,first.id),sink.add(shot,first.id)]);
    const remaining=await sink.list();
    // Abort after deletion has been queued. IndexedDB must keep the old
    // snapshot, and the failed write must not leave the save promise pending.
    const proto=IDBObjectStore.prototype, add=proto.add;
    proto.add=function(...args) {
      const req=add.call(this,...args);
      if (this.name==='shots') this.transaction.abort();
      return req;
    };
    let aborted=false;
    try { await sink.add(shot,remaining.at(-1).id); } catch { aborted=true; }
    finally { proto.add=add; }
    const intact=(await sink.list()).map(x=>x.id).join()===remaining.map(x=>x.id).join();
    sink.close();
    return {full:results.filter(r=>r.reason?.message==='full').length,
      size:before.length,stale:statuses.filter(r=>r.reason?.message==='changed').length,
      left:remaining.length,aborted,intact};
  });
  assert.deepEqual(stress,{full:2,size:24,stale:1,left:24,aborted:true,intact:true});
  await keep.click(); // Stale local list must refresh without deleting another shot.
  await page.waitForFunction(()=>document.querySelectorAll('[data-shot]').length===24);
  const previous=await saved.evaluateAll(items=>items.map(item=>item.dataset.shot));
  await keep.click();
  await page.locator('[data-act="replace"]').waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual(await saved.evaluateAll(items=>items.map(item=>item.dataset.shot)),previous);
  await page.locator('[data-act="replace"]').waitFor({state:'detached'});
  await keep.click();
  await page.locator('[data-act="replace"]').click();
  await page.waitForFunction(id=>![...document.querySelectorAll('[data-shot]')].some(s=>s.dataset.shot===id),previous.at(-1));
  assert.equal(await saved.count(),24);
  await saved.first().click();
  const del=page.locator('[data-act="del-shot"]');
  await del.click(); assert.equal(await saved.count(),24);
  await del.click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-shot]').length===23);
  await page.locator('#wx-b1').scrollIntoViewIfNeeded();
  await page.evaluate(()=>__wx.b1().motion(true));
  await page.waitForFunction(()=>motionHandlers.size===1);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:park')));
  assert.equal(await page.evaluate(()=>motionHandlers.size),0);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:unpark')));
  await page.waitForFunction(()=>motionHandlers.size===1);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:discard')));
  assert.deepEqual(await page.evaluate(()=>[WeatherBottle.count(),motionHandlers.size]),[0,0]);
  assert.deepEqual(errors,[]);
  console.log('✓ 天氣頁清空、切換查詢、關閉、輸入法、停駐、手動重試、429、定位失效與座標取整、無憑證及來源頁、雙地點回收、鎖定、低容量與重複兌換、收藏容量與回滾、釋放感應器');
} finally { await browser.close(); }
