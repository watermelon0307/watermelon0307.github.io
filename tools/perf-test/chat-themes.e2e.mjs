// 聊天主題庫：插畫、底紋、套用與儲存。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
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
  page.on('pageerror', e => errors.push(e.message));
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
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html',{}));
  const main = page.frameLocator('iframe[src*="Main.dc.html"]');
  await main.locator('[data-wx="themes"]').first().click({timeout:9000});
  const frame = page.frames().find(f=>f.url().includes('Main.dc.html'));
  await main.locator('[data-wx="th-cs-seg"][data-p="theme"]').click();
  const ids = ['aquafin','citrus','bamboo','orbital','mixtape','origami','morpho','catnap','breeze','nautical'];
  assert.equal(await main.locator('[data-wx="th-pick"]').count(),34);
  if (process.env.GALLERY_CAPTURE) await page.screenshot({path:process.env.GALLERY_CAPTURE});
  for (const id of ids) {
    const card = main.locator('[data-wx="th-pick"][data-p="'+id+'"]');
    assert.equal(await card.locator('.pv').getAttribute('data-shape'),await frame.evaluate(id=>WXT.get(id).chat.shape,id));
    await card.click({timeout:5000});
    await frame.waitForFunction(id=>WXT.current().id===id && WOS.instance().state.look.pk==='wxt_'+id,id,{timeout:4000});
    assert.equal(await card.getAttribute('aria-pressed'),'true');
    assert.ok(await frame.evaluate(async id=>{
      const t = WXT.get(id);
      for (const css of [WXT.art(id),WXT.tex(id)]) {
        const image = new Image();
        image.src = css.slice(5,-2);
        await image.decode();
      }
      const row = WOS.instance().CTWALL.find(w=>w[0]==='wxw_'+id);
      return row[2].includes(WXT.tex(id)) && CSS.supports('background',row[2]) &&
        WXT.momentsRow(id)[0]==='wxt_'+id && !WXT.locked(id) &&
        t.chat.mine[0]!==t.chat.theirs[0];
    },id));
  }
  await main.locator('[data-wx="th-pick"][data-p="dune"]').click();
  await frame.waitForFunction(()=>WXT.current().id==='dune' && WOS.instance().state.look.pk==='wxt_dune');
  assert.deepEqual(errors,[]);
  console.log('10 chat themes, artwork, wallpapers, selection and Moments passed');
} finally { await browser.close(); srv.close(); }
