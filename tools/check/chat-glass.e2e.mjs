/* 液態排版的玻璃（瀏覽器裡跑）：node tools/check/chat-glass.e2e.mjs
   每顆泡泡的模糊影子要對準自己後面那一塊（整頁放大時也一樣）；換桌布會做出自己的模糊小圖、換掉就釋放；讀不到的桌布與低階機退回半透明膜；
   六顆按鈕按得到；使用者自己選的泡泡顏色不蓋掉；換到別的排版要拿得乾乾淨淨。 */
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
const row = (who, bg, ink) => `<div class="cr-row cr-${who} g-first g-last" style="display:flex;${who === 'mine' ? 'align-self:flex-end' : ''}"><span class="cr-col" style="display:flex;flex-direction:column"><button class="xp-bub" style="padding: 9px 14px; background: ${bg}; color: ${ink}; border: 0">一則訊息</button></span></div>`;
const PAGE = `<!doctype html><html data-chat-style="liquid"><head><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}</style>
<link rel="stylesheet" href="chat-styles.css"><link rel="stylesheet" href="chat-styles/liquid.css"></head>
<body style="height:100vh"><div class="cr-room" style="position:relative;height:100%;display:flex;flex-direction:column;overflow:hidden">
<div id="wall" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none;filter: blur(0px);opacity: 0"></div>
<div class="cr-top" style="position:relative;z-index:3;display:flex">${['cr-back', 'cr-who', 'cr-aff', 'cr-look', 'cr-call', 'cr-video'].map((c) => `<button class="${c}"${c === 'cr-who' ? ' style="flex:1"' : ''}>${c === 'cr-who' ? '<span class="cr-who-av"></span><span><span class="cr-who-n">名字</span></span>' : '·'}</button>`).join('')}</div>
<div id="msglist" class="cr-list" data-shape="def" style="position:relative;flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column">${(row('their', 'var(--cr-their)', 'var(--cr-their-ink)') + row('mine', 'var(--cr-mine)', 'var(--cr-mine-ink)')).repeat(14)}${row('their', '#FFE08A', '#402A00')}${row('mine', '#123456', '#FFFFFF')}</div>
<div class="cr-foot"><textarea id="draft" class="cr-input" rows="1" style="border:0"></textarea></div></div>
<script>window.made=0;window.freed=0;var mk=URL.createObjectURL,rv=URL.revokeObjectURL;URL.createObjectURL=function(b){made++;return mk.call(URL,b)};URL.revokeObjectURL=function(u){freed++;return rv.call(URL,u)};
var fit=null;window.WOS={adapt:function(n,f){fit=f},onVisibility(f){window.showGlass=f;f(true)}}</script><script src="chat-glass.js"></script>
<script>var inst={state:{who:'a',unread:{a:2,b:3,c:4}},ORDER:['a','b','c'],setState:function(){this.renderVals()},renderVals:function(){return {dz:{meBg:'#FED',meInk:'#321',meMark:'我'}}}};
fit(inst);var l=document.getElementById('msglist');l.scrollTop=l.scrollHeight;
window.wall=function(bg){var w=document.getElementById('wall');w.style.backgroundImage=bg||'none';w.style.backgroundSize='cover';w.style.opacity=bg?'1':'0';inst.renderVals()};</script></body></html>`;
const srv = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  if (p === '/os/t.html') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE); return; }
  try { const b = readFileSync(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const browser = process.env.CHECK_WEBKIT==='1' ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/os/t.html');
  const mode = (m) => page.waitForFunction((m) => document.documentElement.getAttribute('data-lg') === m, m, { timeout: 5000 });
  /* 每顆看得見的泡泡：--gx／--gy 要等於「底圖左上角」減「泡泡左上角」（同一個單位），差距不超過 4px */
  const off = () => page.evaluate(() => {
    const R = document.documentElement, room = document.querySelector('.cr-room'), r = room.getBoundingClientRect(), k = r.width / room.offsetWidth, n = (v) => parseFloat(R.style.getPropertyValue(v)); let bad = 0, seen = 0;
    document.querySelectorAll('.xp-bub').forEach((e) => { const b = e.getBoundingClientRect(); if (b.bottom < r.top || b.top > r.bottom) return; seen++; bad = Math.max(bad, Math.abs(parseFloat(e.style.getPropertyValue('--gx')) - (n('--gox') - (b.left - r.left) / k)), Math.abs(parseFloat(e.style.getPropertyValue('--gy')) - (n('--goy') - (b.top - r.top) / k))); });
    return { bad: Math.round(bad), seen, cover: n('--gw') >= room.clientWidth - 1 && n('--gh') >= room.clientHeight - 1 };
  });
  const aligned = async (n) => { await page.waitForTimeout(700); const o = await off(); assert.ok(o.seen > 4 && o.cover && o.bad <= 4, n + '：模糊影子沒有對準 ' + JSON.stringify(o)); };
  await mode('on'); await aligned('停在最新');
  await page.evaluate(() => { l.scrollTop -= 333; }); await aligned('往上捲');
  await page.evaluate(() => { document.body.style.zoom = '1.3'; dispatchEvent(new Event('resize')); }); await aligned('整頁放大');
  await page.evaluate(() => { document.body.style.zoom = ''; dispatchEvent(new Event('resize')); }); await aligned('放回原本大小');
  // 真的未讀數（不算正在看的這一位）、兩個人的頭像、按鈕
  assert.deepEqual(await page.evaluate(() => [document.querySelector('.cr-back').getAttribute('data-n'), document.querySelector('.cr-who').getAttribute('data-me')]), ['7', '我']);
  assert.deepEqual(await page.evaluate(() => ['cr-back', 'cr-who', 'cr-aff', 'cr-look', 'cr-call', 'cr-video'].filter((c) => { const e = document.querySelector('.' + c), r = e.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width < 34 || r.height < 44 || !e.contains(h); })), [], '頂上的按鈕都按得到');
  // 自己選過的泡泡顏色不蓋掉
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.xp-bub')].slice(-2).map((x) => { const s = getComputedStyle(x); return [s.backgroundColor, s.backgroundImage, s.color]; })), [['rgb(255, 224, 138)', 'none', 'rgb(64, 42, 0)'], ['rgb(18, 52, 86)', 'none', 'rgb(255, 255, 255)']], '自己選的泡泡顏色');
  // 換桌布：做出自己的模糊小圖；再換一張，前一張要釋放；讀不到就退回半透明膜
  const wb = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--l-wb'));
  await page.evaluate(() => wall('url("chat-styles/img/liquid-night-p.webp")')); await page.waitForFunction(() => /blob:/.test(document.documentElement.style.getPropertyValue('--l-wb')), null, { timeout: 5000 }); await mode('on'); await aligned('自己的桌布');
  const first = await wb(); await page.evaluate(() => wall('url("chat-styles/img/liquid-day-w.webp")')); await page.waitForFunction((f) => { const v = document.documentElement.style.getPropertyValue('--l-wb'); return /blob:/.test(v) && v !== f; }, first, { timeout: 5000 });
  assert.deepEqual(await page.evaluate(() => [made, freed]), [2, 1], '換掉的模糊小圖要釋放');
  await page.evaluate(() => wall('linear-gradient(rgb(1, 2, 3), rgb(200, 210, 220))')); await mode('on grad');
  await page.evaluate(() => wall('url("chat-styles/img/no-such.webp")')); await mode('film');
  await page.evaluate(() => wall('')); await mode('on'); assert.equal(await wb(), '', '拿掉桌布就用回主題自己的底');
  await page.evaluate(() => { document.documentElement.classList.add('wk-lite'); inst.renderVals(); }); await mode('film');
  await page.evaluate(() => { document.documentElement.classList.remove('wk-lite'); inst.renderVals(); }); await mode('on');
  // 換到別的排版：屬性、變數、小圖都不留
  await page.evaluate(() => { wall('url("chat-styles/img/liquid-day-p.webp")'); }); await page.waitForFunction(() => /blob:/.test(document.documentElement.style.getPropertyValue('--l-wb')));
  // Let the last geometry change settle before sending a burst. Observe
  // pending callbacks as well as actual measurements in this isolated page.
  const burst = await page.evaluate(async()=>{
    const native=window.setTimeout, clear=window.clearTimeout;
    const open=window.checks=new Set();
    window.setTimeout=function(fn,ms,...args){
      if(ms!==460)return native(fn,ms,...args);
      const id=native(()=>{open.delete(id);fn(...args);},ms);
      open.add(id);
      return id;
    };
    window.clearTimeout=function(id){open.delete(id);clear(id);};
    const b=l.querySelector('.xp-bub').firstChild;
    for(let j=0;j<120;j++){b.data='文字串流 '+j;await Promise.resolve();}
    return {pending:open.size,last:b.data};
  });
  console.log('Stream updates and pending layout checks',burst);
  assert.deepEqual(burst,{pending:1,last:'文字串流 119'});
  await aligned('串流結束');
  assert.equal(await page.evaluate(()=>checks.size),0);
  // A delta that stays on the same line should not cause a full geometry
  // pass. Count actual bubble reads, without overriding their measurements.
  const stable=await page.evaluate(async()=>{
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const cells=[...l.querySelectorAll('.xp-bub')], bubble=cells.at(-3);
    let reads=0;
    try{
      for(const el of cells) {
        const measure=el.getBoundingClientRect;
        el.getBoundingClientRect=function(){reads++;return measure.call(this);};
      }
      for(let n=0;n<24;n++){
        bubble.firstChild.data=n%2?'一則訊息':'一條訊息';
        await tick();
      }
      return {rows:cells.length,reads};
    }finally{
      for(const el of cells)delete el.getBoundingClientRect;
    }
  });
  console.log('Bubble geometry reads over 24 single-line updates',stable);
  assert.ok(stable.rows>=24 && stable.reads < 10*stable.rows);
  await page.evaluate(()=>{l.querySelector('.xp-bub').firstChild.data='多行訊息'.repeat(30);});
  await aligned('多行換行之後');
  // A covering app must release the preview and observers synchronously,
  // even if the browser stops rAF and timers in this frame.
  const paused=await page.evaluate(async()=>{
    l.querySelector('.xp-bub').firstChild.data='下一句';
    await Promise.resolve();
    showGlass(false);
    const before=made;
    for(let n=0;n<10;n++){
      l.querySelector('.xp-bub').firstChild.data='背景 '+n;
      l.dispatchEvent(new Event('scroll'));
      inst.renderVals();
      await Promise.resolve();
    }
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    return [checks.size,document.documentElement.hasAttribute('data-lg'),made-freed,made-before,
      document.querySelectorAll('[style*="--gx"]').length];
  });
  assert.deepEqual(paused,[0,false,0,0,0]);
  await page.evaluate(()=>showGlass(true));
  await mode('on'); await aligned('回到聊天室');
  assert.equal(await page.evaluate(()=>made-freed),1);
  for(const pref of ['data-fluid-clear','data-fluid-lite']){
    await page.evaluate(k=>document.documentElement.setAttribute(k,''),pref);
    await mode('film');
    assert.equal(await wb(),'');
    assert.deepEqual(await page.evaluate(()=>[made-freed,document.querySelector('.cr-back').dataset.n,document.querySelector('.cr-who').dataset.me]),[0,'7','我']);
    await page.evaluate(k=>document.documentElement.removeAttribute(k),pref);
    await mode('on');
  }
  await page.evaluate(()=>{
    window.beforeEncode=HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob=function(cb,...args){
      beforeEncode.call(this,b=>{window.latePreview=()=>cb(b);},...args);
    };
    wall('url("chat-styles/img/liquid-night-p.webp")');
  });
  await page.waitForFunction(()=>window.latePreview);
  await page.evaluate(()=>{
    showGlass(false);
    HTMLCanvasElement.prototype.toBlob=beforeEncode;
    showGlass(true);
  });
  await mode('on');
  const latest=await wb();
  assert.ok(/blob:/.test(latest));
  await page.evaluate(()=>latePreview());
  await aligned('舊縮圖延遲回來');
  assert.equal(await wb(),latest);
  assert.equal(await page.evaluate(()=>made-freed),1);
  await page.evaluate(()=>{inst.state.view='inbox';inst.renderVals();});
  await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-lg'));
  assert.equal(await page.evaluate(()=>made-freed),0);
  await page.evaluate(()=>{inst.state.view='chat';inst.renderVals();});
  await mode('on');
  // Reattach without ResizeObserver. An older device must keep full
  // alignment even if every update replaces text nodes rather than .data.
  await page.evaluate(()=>{
    showGlass(false);
    window.ResizeObserver=undefined;
    showGlass(true);
  });
  await mode('on');
  await page.evaluate(()=>{ l.querySelector('.xp-bub').textContent='沒有尺寸觀察器'.repeat(9); });
  await aligned('尺寸觀察器不可用');
  await page.evaluate(()=>{
    window.leaving=[...l.querySelectorAll('.xp-bub')].find(el=>el.style.getPropertyValue('--gx'));
    leaving.replaceChildren(document.createElement('span'));
    leaving.style.display='none';
  });
  await page.waitForFunction(()=>!leaving.style.getPropertyValue('--gx') && !leaving.style.getPropertyValue('--gy'));
  console.log('PASS liquid wallpaper suspension, same-image race, energy mode, return to inbox');
  await page.evaluate(() => { document.documentElement.setAttribute('data-chat-style', 'mono'); dispatchEvent(new Event('wcs:change')); });
  assert.deepEqual(await page.evaluate(() => [document.documentElement.hasAttribute('data-lg'), /--(?:g|l-|lg-)/.test(document.documentElement.getAttribute('style') || ''), document.querySelectorAll('[style*="--g"], .cr-back[data-n], .cr-who[data-me]').length, made - freed]), [false, false, 0, 0], '換走要拿乾淨');
  assert.deepEqual(errs, []); console.log('液態排版的玻璃：通過');
} finally { await browser.close(); srv.close(); }
