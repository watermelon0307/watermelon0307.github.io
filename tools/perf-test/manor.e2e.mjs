// 餘溫宅邸：從主畫面進入不同房間、點擊家具，再返回原處。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  const errors = [];
  page.on('response', r => {
    if (r.url().includes('/manor/') && !r.ok()) errors.push(r.url());
  });
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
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
  page.setDefaultTimeout(20000);
  const home = page.frameLocator('iframe[src*="Home.dc"]');
  const capture = async name => {
    if (!process.env.MANOR_CAPTURE) return;
    await page.waitForTimeout(560);
    await page.screenshot({path:resolve(process.env.MANOR_CAPTURE,name+'.jpg')});
  };
  await home.locator('.hl-manor').waitFor();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await capture('entrance');
  await home.locator('.hl-manor').click();
  const room = page.frameLocator('iframe[src*="Manor.html"]');
  await room.locator('canvas').waitFor();
  const settle = depth => page.waitForFunction(d=>WarmthOS.depth===d && !document.querySelector('.wos-moving,.wos-slash'),depth);
  await settle(1);
  // Test navigation on the mesh itself, without clicking a projected label.
  await page.emulateMedia({reducedMotion:'reduce'});
  const canvas=room.locator('canvas');
  const redraw=()=>canvas.evaluate(c=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  await redraw();
  const views=room.locator('#views button');
  const manor=room.locator('#manor');
  assert.equal(await manor.getAttribute('data-room'),'frost');
  await capture('frost');
  // The upholstered chair itself must remain clickable when the user hides labels.
  await room.locator('#hints').click();
  await canvas.click({position:{x:249,y:545}});
  await settle(2);
  await page.locator('.wos-win.ready iframe[src*="Main.dc.html"]').waitFor();
  await page.evaluate(()=>WarmthOS.back());
  await settle(1);
  await room.locator('#hints').click();
  await room.locator('#light').click();
  await redraw();
  assert.equal(await manor.getAttribute('data-tone'),'night');
  await capture('city');
  await page.mouse.move(302,217);
  await page.mouse.down();
  await page.mouse.move(98,219,{steps:3});
  await page.mouse.up();
  await redraw();
  assert.equal(await views.nth(2).getAttribute('aria-pressed'),'true');
  await room.locator('#light').click();
  await redraw();
  assert.equal(await views.nth(2).getAttribute('aria-pressed'),'true');
  assert.equal(await manor.getAttribute('data-tone'),'day');
  const suites=[
    ['frost',[[1,2],[0,3,4,5],[6,7,8]]], ['tide',[[0,1],[2,3,4],[5,6]]]
  ];
  for(const [id,sections] of suites){
    await room.locator('[data-id="'+id+'"]').click();
    await redraw();
    assert.equal(await room.locator('.pin').count(),sections.flat().length);
    for(const [index,links] of sections.entries()){
      await views.nth(index).click();
      await redraw();
      await capture(id+index);
      for(const i of links){
        const link=room.locator('.pin').nth(i);
        const href=await link.getAttribute('href');
        console.log(id,index,href);
        await link.click();
        await settle(2);
        await page.locator('.wos-win.ready iframe[src*="'+href+'"]').waitFor();
        await page.evaluate(()=>WarmthOS.back());
        await settle(1);
        assert.equal(await manor.getAttribute('data-room'),id);
        assert.equal(await views.nth(index).getAttribute('aria-pressed'),'true');
      }
    }
  }
  await canvas.click({position:{x:164,y:679}});
  await room.locator('.stick').waitFor();
  await room.locator('.overview').click();
  await room.locator('[data-id="study"]').click();
  await redraw();
  const bounds=await canvas.boundingBox();
  const shelf=await room.locator('[href="Read.html"].pin').boundingBox();
  await room.locator('#hints').click();
  await page.mouse.click(shelf.x+shelf.width/2,shelf.y+shelf.height/2);
  await settle(2);
  await page.locator('.wos-win.ready iframe[src*="Read.html"]').waitFor();
  await page.evaluate(()=>WarmthOS.back());
  await settle(1);
  await room.locator('#hints').click();
  await canvas.click({position:{x:bounds.width/2,y:bounds.height*.66}});
  await room.locator('.stick').waitFor();
  await redraw();
  assert.ok(await room.locator('.pin[hidden]').count()>0);
  await capture('walking');
  await page.mouse.move(bounds.x+130,bounds.y+260);
  await page.mouse.down();
  await page.mouse.move(bounds.x+340,bounds.y+260,{steps:5});
  await page.mouse.up();
  await redraw();
  await capture('turned');
  await room.locator('.overview').click();
  await redraw();
  assert.equal(await room.locator('.pin[hidden]').count(),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  for (const id of ['study','garden','hall']) {
    await room.locator('[data-id="'+id+'"]').click();
    await capture(id);
    assert.equal(await room.locator('.pin').count(),5);
    for (const link of await room.locator('.pin').all()) {
      const href = await link.getAttribute('href');
      console.log(id,href);
      await link.click();
      await settle(2);
      await page.locator('.wos-win.ready iframe[src*="'+href+'"]').waitFor();
      await page.evaluate(()=>WarmthOS.back());
      await settle(1);
      assert.equal(await room.locator('#manor').getAttribute('data-room'),id);
    }
  }
  await room.locator('#hints').click();
  assert.equal(await room.locator('#hints').getAttribute('aria-pressed'),'false');
  await room.locator('#hints').click();
  for (const [width, height, name] of [[568,320,'short'],[320,568,'small'],[1100,760,'wide']]) {
    await page.setViewportSize({width,height});
    await capture(name);
    for (const id of ['study','garden','hall']) {
      await room.locator('[data-id="'+id+'"]').click();
      await redraw();
      const usable = await room.locator('.pin').evaluateAll(pins=>pins.every(pin=>{
        const b=pin.getBoundingClientRect();
        const t=pin.querySelector('span').getBoundingClientRect();
        return t.left>=0 && t.right<=innerWidth && t.bottom<=innerHeight &&
          pin.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
      }));
      assert.ok(usable, name+' '+id);
    }
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const [id,sections] of suites){
    await room.locator('[data-id="'+id+'"]').click();
    for(const [width,height] of [[568,320],[320,568],[768,1024],[1100,760]]){
      await page.setViewportSize({width,height});
      for(const [index,links] of sections.entries()){
        await views.nth(index).click();
        await redraw();
        const active=await room.locator('.pin').evaluateAll(pins=>pins.flatMap((pin,i)=>{
          if(pin.hidden)return [];
          const hit=el=>{
            const b=el.getBoundingClientRect();
            return pin.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
          };
          return hit(pin)&&hit(pin.querySelector('span'))?[i]:[];
        }));
        assert.deepEqual(active,links,id+' '+width+' '+index);
      }
    }
  }
  await room.locator('[data-id="hall"]').click();
  await room.locator('#leave').click();
  await settle(0);
  await home.locator('.hl-btn:not(.hl-manor)').click();
  await home.locator('.hl-q input').fill('初雪公寓');
  await home.locator('[data-id="sc_manor"]').click();
  await settle(1);
  await room.locator('#manor[data-room="hall"]').waitFor();
  assert.equal(await page.locator('iframe[src*="Manor.html"]').count(),1);
  // A lost GPU context must still expose every route through the static view.
  await canvas.evaluate(c=>c.dispatchEvent(new Event('webglcontextlost')));
  for(const [id,sections] of suites){
    await room.locator('[data-id="'+id+'"]').click();
    await room.locator('.scene img').evaluate(img=>img.decode());
    assert.equal(await room.locator('.scene .pin:visible').count(),sections.flat().length);
    assert.equal(await room.locator('#light').isVisible(),false);
    assert.equal(await room.locator('#views').isVisible(),false);
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); srv.close(); }
