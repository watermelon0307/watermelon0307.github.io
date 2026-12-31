// 轉場與手勢的流暢度：樣板原稿不被搶先改動、返回時底下那一頁晚兩幀才接著動、上滑回主畫面不逐格重畫。
// 用法：node tools/perf-test/smooth.e2e.mjs（找不到 Playwright 時：PLAYWRIGHT_MODULE=…/playwright/index.mjs）
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp','.wasm':'application/wasm','.json':'application/json'};
// 一張假的頁面：<x-dc> 裡是還沒畫出來的樣板原稿，外面是已經畫出來的同一份
const PROBE = '<!doctype html><meta charset="utf-8"><body>' +
  '<x-dc><div id="tplCap" data-wk-capsule="t"><button class="on">甲</button><button>乙</button></div><div id="tplWb" class="wbt" data-wb="1" data-wb-size="s"></div></x-dc>' +
  '<div id="liveCap" data-wk-capsule="l"><button class="on">甲</button><button>乙</button></div><div id="liveWb" class="wbt" data-wb="1" data-wb-size="s" style="width:160px;height:160px"></div>' +
  '<script src="skin/motion.js"></script><script src="weather-bottle/home-widget.js"></script></body>';
const srv = createServer(async (req, res) => {
  const url = new URL(req.url,'http://localhost');
  if (url.pathname === '/os/__smooth_probe.html') return res.writeHead(200, {'content-type':'text/html'}).end(PROBE);
  const path = resolve(root, '.' + url.pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const ctx = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  await ctx.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());

  // ---- 1. 樣板原稿（<x-dc>）不能被動到：慢的裝置上會搶在樣板被讀走之前改到，之後整頁重新編譯、重畫一次
  const probe = await ctx.newPage();
  await probe.goto(base + '/os/__smooth_probe.html');
  const before = await probe.evaluate(() => document.querySelector('x-dc').innerHTML);
  await probe.waitForFunction(() => document.getElementById('liveCap').classList.contains('wk-capbox') && document.querySelector('#liveWb .wbt-b'), null, {timeout: 8000});
  await sleep(400);
  const tpl = await probe.evaluate(() => ({ html: document.querySelector('x-dc').innerHTML, cap: document.getElementById('tplCap').className, wb: document.getElementById('tplWb').childElementCount }));
  assert.equal(tpl.html, before, '樣板原稿被改了：' + JSON.stringify(tpl));
  await probe.evaluate(()=>{
    const box=window.hiddenBox=document.createElement('div');
    box.hidden=true;
    box.dataset.wkCapsule='constructor';
    box.innerHTML='<button class="on">甲</button><button>乙</button>';
    document.body.appendChild(box);
    WKMotion.scan();
  });
  await probe.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await probe.evaluate(()=>!!hiddenBox.__wkcap),false);
  await probe.evaluate(()=>{ hiddenBox.hidden=false; });
  await probe.waitForFunction(()=>hiddenBox.querySelector('.wk-cap-cur') && !!hiddenBox.__wkcap);
  assert.deepEqual(await probe.evaluate(()=>{
    const first=hiddenBox.__wkcap;
    hiddenBox.remove();
    WKMotion.scan();
    const cleaned=!hiddenBox.__wkcap && !hiddenBox.querySelector('.wk-cap,.wk-cap-cur');
    document.body.appendChild(hiddenBox);
    WKMotion.scan();
    const original=document.querySelector('#tplCap');
    return {cleaned,manual:WKMotion.capsule(hiddenBox),fresh:first!==hiddenBox.__wkcap,
      template:WKMotion.capsule(original)};
  }),{cleaned:true,manual:true,fresh:true,template:false});
  await probe.evaluate(()=>{
    const buttons=hiddenBox.querySelectorAll('button');
    buttons[0].classList.remove('on');
    buttons[1].classList.add('on');
  });
  await probe.waitForFunction(()=>hiddenBox.querySelector('.wk-cap-cur')?.textContent==='乙');
  assert.equal(await probe.evaluate(()=>hiddenBox.querySelectorAll('.wk-cap').length),1);
  assert.equal(await probe.evaluate(()=>document.querySelector('x-dc').innerHTML),before);
  await probe.close();
  console.log('樣板原稿沒被動到（膠囊和天氣瓶只裝在畫出來的那一份上）');

  // ---- 2、3. 外殼
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v2','1');
    localStorage.setItem('warmth.intro.seen','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  const settle = depth => page.waitForFunction(depth=>WarmthOS.depth===depth && !document.querySelector('.wos-moving,.wos-slash'),depth,{timeout:9000});
  await settle(0);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, y, x=195) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: ['touchEnd','touchCancel'].includes(type) ? [] : [{x, y}]});
  const home = page.frames().find(f=>f.url().includes('/Home.dc.html'));
  await home.waitForSelector('#hmgrid [data-app]');
  await home.evaluate(()=>{
    const inst=WOS.instance(), original=inst.setState, root=document.getElementById('hmroot');
    const rect=root.getBoundingClientRect;
    const stats=window.swipeStats={reads:0,updates:0};
    root.getBoundingClientRect=function(){stats.reads++; return rect.call(this);};
    inst.setState=function(change,...args){
      if (change && ['sw','swiping','csPar','page'].some(k=>Object.hasOwn(change,k))) stats.updates++;
      return original.call(this,change,...args);
    };
    window.restoreSwipe=()=>{inst.setState=original;root.getBoundingClientRect=rect;};
  });
  const positions=()=>home.evaluate(()=>{
    const inst=WOS.instance(), left=selector=>document.querySelector(selector).getBoundingClientRect().left;
    const icon=id=>left('[data-app="'+id+'"]');
    return {page:inst.state.page,grid:icon(inst.state.L.pages[0][0]),dock:icon(inst.state.L.dock[0]),
      widgets:left('#hmwidgets'),par:left('#hmpar'),...window.swipeStats};
  });
  const backAt=async pg=>{
    await home.waitForFunction(pg=>{
      const w=document.querySelector('#hmwidgets');
      return WOS.instance().state.page===pg && Math.abs(w.getBoundingClientRect().left+390*pg)<.1 &&
        ['hmgrid','hmpar','hmwidgets'].every(id=>!document.getElementById(id).style.willChange);
    },pg,{timeout:3000});
  };
  const start=await positions();
  const slide=async (from,to)=>{
    await touch('touchStart',440,from);
    for(let n=1;n<=8;n++) await touch('touchMove',440,from+(to-from)*n/8);
    await home.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  };
  await slide(315,155);
  const mid=await positions();
  assert.equal(mid.page,0);
  assert.equal(mid.updates,0,'移動中不能逐筆更新桌面狀態');
  assert.equal(mid.reads,1,'一個手勢只量一次桌面尺寸');
  assert.ok(mid.widgets < -100 && Math.abs(mid.grid-start.grid-mid.widgets)<1 && Math.abs(mid.par-mid.widgets*.06)<1,JSON.stringify(mid));
  assert.equal(mid.dock,start.dock);
  await touch('touchEnd');
  await backAt(1);
  assert.equal((await positions()).updates,1);
  await slide(75,255);
  await touch('touchCancel');
  await backAt(1);
  await slide(75,255);
  await touch('touchEnd');
  await backAt(0);
  await slide(75,175);
  const edge=await positions();
  assert.ok(edge.widgets>0 && edge.widgets<40,'第一頁邊界有阻力');
  await touch('touchEnd');
  await backAt(0);
  await home.evaluate(()=>window.restoreSwipe());
  console.log('桌面左右滑動、取消與邊界回彈正常，Dock 固定，拖動時不重建桌面');

  // 同一幀滑動後中斷，不能讓舊的動畫回呼把畫面拉回半途。
  await home.evaluate(()=>{
    const root=document.querySelector('#hmroot');
    for(const [type,x] of [['pointerdown',300],['pointermove',180],['pointercancel',180]]){
      root.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:78,pointerType:'touch',clientX:x,clientY:440}));
    }
  });
  await home.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  await backAt(0);
  assert.equal(await home.evaluate(()=>getComputedStyle(document.querySelector('#cvroot .breathe')).animationPlayState),'paused');

  // 長按空白進入整理，再拖曳第一個圖示。拿起圖示時同排其他 App 不應換成另一個 DOM 節點。
  // The first page changes with the chosen layout. A long press on an
  // icon opens its shortcut menu. Find a real empty touch target instead.
  const blank=await home.evaluate(()=>{
    const root=document.getElementById('hmroot');
    function empty(x,y) {
      const el=document.elementFromPoint(x,y);
      return !!el && root.contains(el) &&
        !el.closest('[data-app],[data-wg],[data-nog],[data-x],button,a,input,textarea,[role=button]');
    }
    for(let y=200;y<640;y+=18) for(let x=54;x<345;x+=18) {
      if ([-18,0,18].every(dx=>[-18,0,18].every(dy=>empty(x+dx,y+dy)))) return {x,y};
    }
  });
  assert.ok(blank,'桌面要有不會誤觸圖示、按鈕或小組件的長按位置');
  await touch('touchStart',blank.y,blank.x);
  await home.waitForFunction(()=>WOS.instance().state.edit,null,{timeout:2500});
  await touch('touchEnd');
  const item=await home.evaluate(()=>{
    const [id,other]=WOS.instance().state.L.pages[0];
    const r=document.querySelector('[data-app="'+id+'"]').getBoundingClientRect();
    window.otherIcon=document.querySelector('[data-app="'+other+'"]');
    return {id,x:r.x+44,y:r.y+32};
  });
  await touch('touchStart',item.y,item.x);
  await touch('touchMove',item.y,item.x+18);
  await touch('touchMove',item.y,item.x+32);
  await home.waitForFunction(id=>WOS.instance().state.dr?.id===id,item.id,{timeout:2500});
  assert.ok(await home.evaluate(()=>window.otherIcon.isConnected));
  await touch('touchEnd');
  await home.waitForFunction(()=>!WOS.instance().state.dr,null,{timeout:2500});
  // The open folder and the launcher both have a Done action. The launcher's
  // caption follows the current language, even in an English browser.
  const done=home.locator('button.ebd');
  assert.ok((await done.innerText()).trim());
  await done.click({timeout:3000});
  await home.waitForFunction(()=>!WOS.instance().state.edit,null,{timeout:2500});
  console.log('中斷、來電層暫停和桌面長按整理正常');

  const covered=()=>home.evaluate(()=>document.documentElement.classList.contains('wos-covered'));
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await settle(1);
  await page.evaluate(()=>localStorage.setItem('warmth.ui.tone','sakura'));
  await page.waitForFunction(()=>document.querySelector('.wos-win[data-page="Home"] iframe').contentDocument.documentElement.dataset.wosTone==='sakura');
  const homePaint=()=>home.evaluate(()=>getComputedStyle(document.querySelector('.hroot')).contentVisibility);
  for(const action of ['touchCancel','touchEnd']){
    assert.equal(await homePaint(),'hidden','完整遮住的首頁暫停子樹繪製');
    await touch('touchStart',440,4);
    await touch('touchMove',440,85);
    await touch('touchMove',440,185);
    await sleep(180);
    assert.ok(await covered(),'側滑預覽時不應喚醒底下的桌面');
    assert.equal(await homePaint(),'visible','手指放開前就必須顯示首頁預覽');
    assert.ok(await home.evaluate(()=>document.querySelector('#hmgrid [data-app]').checkVisibility()),
      '配色變更後仍能預覽桌面圖示');
    await touch(action);
    await settle(action==='touchCancel'?1:0);
    assert.equal(await covered(),action==='touchCancel');
    assert.equal(await homePaint(),action==='touchCancel'?'hidden':'visible');
  }
  await page.evaluate(()=>localStorage.removeItem('warmth.ui.tone'));
  console.log('側滑取消保留原視窗，確認返回後才恢復桌面動畫');
  const quick=await page.evaluate(()=>{
    localStorage.removeItem('warmth.fx.trans');
    WarmthOS.nav('Settings.dc.html');
    return !document.querySelector('.wos-slash');
  });
  assert.ok(quick);
  await settle(1);
  assert.ok(await page.evaluate(()=>{WarmthOS.home();return !document.querySelector('.wos-slash');}));
  await settle(0);
  for (const mode of ['veil','classic']) {
    await page.evaluate(mode => { localStorage.setItem('warmth.fx.trans',mode); WarmthOS.nav('Settings.dc.html'); }, mode);
    await settle(1);
    await page.waitForFunction(()=>document.querySelector('.wos-win[data-page="Home"] iframe').contentDocument.documentElement.classList.contains('wos-covered'));
    // 返回：轉場的第一格先出去，主畫面晚兩幀才把停住的動畫接回去（整頁重算樣式不擋第一格）；之後一定會接回去
    const stillCovered = await page.evaluate(() => { WarmthOS.home(); return document.querySelector('.wos-win[data-page="Home"] iframe').contentDocument.documentElement.classList.contains('wos-covered'); });
    assert.ok(stillCovered, mode + '：按下返回的那一刻就叫醒了主畫面');
    await page.waitForFunction(()=>!document.querySelector('.wos-win[data-page="Home"] iframe').contentDocument.documentElement.classList.contains('wos-covered'), null, {timeout: 1500});
    await settle(0);
  }
  console.log('返回時主畫面晚兩幀接著動，轉場結束前已經叫醒');

  // 上滑回主畫面：手指跟著縮小的那兩張先標成「只會變形」（不然每一格整張重畫），結束後收掉
  const styles = () => page.evaluate(() => [...document.querySelectorAll('.wos-win')].filter(w => !w.classList.contains('warm')).map(w => w.dataset.page + ':' + (w.style.willChange || '-') + ':' + (w.style.transform ? 'T' : '-') + ':' + (w.style.clipPath ? 'C' : '-')).join(' '));
  for (const [name, ys, depth, want] of [['推一點又放回去', [838, 820, 800, 820, 837], 1, 'Home:-:-:- Settings:-:-:-'], ['往上推', [838, 800, 760, 720, 680, 640], 0, 'Home:-:-:-']]) {
    await page.evaluate(() => { localStorage.setItem('warmth.fx.trans','veil'); if (WarmthOS.depth === 0) WarmthOS.nav('Settings.dc.html'); });
    await settle(1);
    await touch('touchStart', ys[0]);
    for (const y of ys.slice(1, 4)) { await sleep(30); await touch('touchMove', y); }
    assert.equal(await styles(), 'Home:transform:T:- Settings:transform:T:C', name + '：手勢中');
    for (const y of ys.slice(4)) { await sleep(30); await touch('touchMove', y); }
    await sleep(160);   // 停一下再放開，不算「甩」
    assert.ok(await covered(),'上滑預覽時不應喚醒底下的桌面');
    await touch('touchEnd');
    await settle(depth);
    await sleep(400);   // 關掉的 App 晚一點才收起來
    assert.equal(await styles(), want, name + '：手勢結束後');
  }
  assert.deepEqual(errors,[]);
  console.log('上滑回主畫面：手勢中不逐格重畫，完成與取消後都收乾淨');
} finally { await browser.close(); srv.close(); }
