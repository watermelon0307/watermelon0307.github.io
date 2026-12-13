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
const browser = await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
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
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x:195, y}]});
  const styles = () => page.evaluate(() => [...document.querySelectorAll('.wos-win')].filter(w => !w.classList.contains('warm')).map(w => w.dataset.page + ':' + (w.style.willChange || '-') + ':' + (w.style.transform ? 'T' : '-') + ':' + (w.style.clipPath ? 'C' : '-')).join(' '));
  for (const [name, ys, depth, want] of [['推一點又放回去', [838, 820, 800, 820, 837], 1, 'Home:-:-:- Settings:-:-:-'], ['往上推', [838, 800, 760, 720, 680, 640], 0, 'Home:-:-:-']]) {
    await page.evaluate(() => { localStorage.setItem('warmth.fx.trans','veil'); if (WarmthOS.depth === 0) WarmthOS.nav('Settings.dc.html'); });
    await settle(1);
    await touch('touchStart', ys[0]);
    for (const y of ys.slice(1, 4)) { await sleep(30); await touch('touchMove', y); }
    assert.equal(await styles(), 'Home:transform:T:- Settings:transform:T:C', name + '：手勢中');
    for (const y of ys.slice(4)) { await sleep(30); await touch('touchMove', y); }
    await sleep(160);   // 停一下再放開，不算「甩」
    await touch('touchEnd');
    await settle(depth);
    await sleep(400);   // 關掉的 App 晚一點才收起來
    assert.equal(await styles(), want, name + '：手勢結束後');
  }
  assert.deepEqual(errors,[]);
  console.log('上滑回主畫面：手勢中不逐格重畫，完成與取消後都收乾淨');
} finally { await browser.close(); srv.close(); }
