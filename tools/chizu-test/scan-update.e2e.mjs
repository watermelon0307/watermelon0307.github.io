// 已開啟的舊版會攔下所有 /chizu/ 導覽，包含加上查詢參數的直達連結。
// 另一個分頁要能立刻開編輯器，且只能由使用者確認更新。
import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';
import {makeScenes} from './stitch-scenes.mjs';

let legacy=true, disconnected=false;
const respond=(path,req,res)=>{
  if (disconnected) { res.writeHead(503); res.end(); return true; }
  if (!legacy || path!=='/chizu/sw.js') return false;
  res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});
  res.end(`self.addEventListener('fetch',e=>{
    if(e.request.mode==='navigate')e.respondWith(new Response(
      '<!doctype html><title>掃描儀</title>這一塊還在熟成',
      {headers:{'content-type':'text/html; charset=utf-8'}}));
  });`);
  return true;
};
await withBrowser(async({browser,url})=>{
  const context=await browser.newContext({viewport:{width:614,height:574},hasTouch:true,
    colorScheme:'dark',locale:'zh-TW',reducedMotion:'reduce'});
  const errors=[];
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  context.setDefaultTimeout(45000);
  const old=await context.newPage();
  await old.goto(url+'/__chizu_host.html');
  await old.evaluate(()=>navigator.serviceWorker.register('/chizu/sw.js',{updateViaCache:'none'}).then(()=>true));
  await old.waitForFunction(async()=>(await navigator.serviceWorker.getRegistration('/chizu/'))?.active?.state==='activated');
  await old.goto(url+'/chizu/?sw#/scan?tool=stitch');
  await old.getByText('這一塊還在熟成').waitFor();
  const source=old.url();
  await old.evaluate(()=>{window.unsaved='保留手邊的編輯';});
  legacy=false;
  const p=await context.newPage();
  // 舊的 HTTP 快取和離線版可以同時存在。未指定版本的選單及搜尋沒有新版入口。
  // 只在這個分頁重現，讓離線安裝仍可正常取得完整檔案。
  const stale=/\/chizu\/(?:shell\/app|core\/entries)\.mjs$/;
  await p.route(stale, route=>route.fulfill({contentType:'text/javascript',body:'export {};'}));
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  const launch=p.locator('.im-stitch');
  const icons=async(selector,n)=>{
    const refs=await p.locator(selector).evaluateAll(uses=>uses.map(use=>use.getAttribute('href')));
    assert.equal(refs.length,n);
    assert.ok(refs.every(h=>h.startsWith('#cz-i-')),'首屏圖示不應等候整份圖庫');
  };
  const firstScreen=async()=>{
    await launch.waitFor();
    await icons('.im-choices i svg use, .im-stitch i svg use',5);
    assert.ok(await launch.evaluate(el=>{
      const r=el.getBoundingClientRect(),x=r.left+r.width/2;
      return r.top>=0 && r.bottom<=innerHeight &&
        [r.top+6,r.bottom-6].every(y=>el.contains(document.elementFromPoint(x,y)));
    }),'拼接入口要完整露出，不能被底部導覽擋住');
  };
  await p.goto(url+'/image-tools/?sw&tool=stitch');
  await p.locator('.ls-desk').waitFor();
  await p.unroute(stale);
  // 不能為相同的程式又預載一份舊檔。實際引用也要在未套用更新前就能搜尋。
  assert.deepEqual(await p.evaluate(async()=>{
    const {PARTS}=await import('/chizu/core/entries.mjs');
    const hints=[...document.querySelectorAll('link[rel="modulepreload"]')].map(link=>new URL(link.href));
    return [PARTS.stitch?.href,hints.filter(u=>/\/(?:core\/workspace|chat\/media|voice\/transcript|scan\/module)\.mjs$/.test(u.pathname)&&!u.search).length];
  }),['#/scan?tool=stitch',0]);
  await icons('.ls-tray svg use',6);
  assert.match(p.url(),/\/image-tools\/\?sw#\/scan\?tool=stitch$/);
  // 在直達頁確實存入一組可編輯的原圖，切換版本後再從離線版開回來。
  await p.evaluate(makeScenes);
  await p.evaluate(()=>{
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:{files:stitchScene.files.slice(0,2)}});
    document.body.dispatchEvent(event);
  });
  const art=p.locator('.ls-art canvas:not([hidden])').first();
  await art.waitFor();
  await button('儲存').click();
  const panel=p.locator('.ls-form');
  await panel.getByPlaceholder('草稿名稱').fill('更新前的拼接');
  await panel.getByRole('button',{name:'儲存草稿',exact:true}).click();
  await p.locator('.cz-ask').getByRole('button',{name:'儲存草稿',exact:true}).click();
  await panel.getByText('已儲存草稿',{exact:true}).waitFor();
  await p.keyboard.press('Escape');
  await panel.waitFor({state:'detached'});
  await button('返回').click();
  await firstScreen();
  await button('更新').waitFor({timeout:150000});
  await button('更新').click();
  await button('取消').click();
  assert.equal(await p.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration('/chizu/')).waiting),true);
  await p.reload();
  await firstScreen();
  await button('更新').click();
  await button('套用更新').click();
  await p.waitForURL(url+'/chizu/?sw#/scan');
  await firstScreen();
  assert.equal(old.url(),source);
  assert.equal(await old.evaluate(()=>window.unsaved),'保留手邊的編輯');
  // 已具備拼接功能的版本轉回原本的離線入口。
  await p.goto(url+'/image-tools/?sw&tool=stitch',{waitUntil:'commit'});
  await p.waitForURL(url+'/chizu/?sw#/scan?tool=stitch');
  await p.locator('.ls-desk').waitFor();
  // Playwright 的 WebKit 模擬斷線會在導航交給 worker 之前中斷。
  // 所有引擎都停止伺服器供檔，其他引擎再同時切換瀏覽器的離線模式。
  disconnected=true;
  if (browser.browserType().name()!=='webkit') await context.setOffline(true);
  await p.reload();
  await p.locator('.ls-desk').waitFor();
  await icons('.ls-tray svg use',6);
  // 一般應用搜尋和釘選用同一個入口，不用透過外部連結。
  await p.evaluate(()=>{location.hash='#/apps';});
  const search=p.getByPlaceholder('搜尋應用與功能');
  await p.locator('.ap a[data-app="stitch"]').first().waitFor();
  await search.fill('長圖拼接');
  const result=p.locator('.ap a.ap-t');
  assert.equal(await result.first().getAttribute('href'),'#/scan?tool=stitch');
  await search.press('Enter');
  await p.locator('.ls-desk').waitFor();
  await button('草稿與相簿').click();
  const saved=panel.locator('.ls-entry button').first();
  await saved.waitFor();
  assert.match(await saved.innerText(),/更新前的拼接/);
  await saved.click();
  await art.waitFor();
  disconnected=false;
  if (browser.browserType().name()!=='webkit') await context.setOffline(false);
  assert.deepEqual(errors,[]);
  await context.close();

  // 網路慢的時候也要看得到即將開啟的工具，避免停在空白或誤顯示小金庫。
  const slow=await browser.newContext({viewport:{width:614,height:574},locale:'zh-TW',serviceWorkers:'block'});
  const tab=await slow.newPage();
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  await tab.route('**/shell/main.mjs',async route=>{await held;await route.continue();});
  try {
    await tab.goto(url+'/chizu/#/scan?tool=stitch',{waitUntil:'commit'});
    const launchTitle=tab.locator('#app > .le-start');
    await launchTitle.waitFor({timeout:30000});
    assert.equal(await launchTitle.innerText(),'長圖拼接');
    assert.ok(await tab.locator('link[rel="modulepreload"][href="modules/scan/stitch/view.mjs"]').count());
  } finally {release();}
  await tab.locator('.ls-desk').waitFor({timeout:60000});
  await slow.close();
  console.log('掃描儀舊分頁、影像工具直達、取消和確認更新、小視窗及離線重開草稿 OK');
},{respond});
