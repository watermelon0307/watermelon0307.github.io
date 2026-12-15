// 桌面分割視窗實際外殼測試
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
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
  const errors = [];
  page.on('response', r => {
    if (r.url().includes('/os/world-') && !r.ok()) errors.push(r.url());
  });
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top || !location.protocol.startsWith('http')) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}));
    localStorage.setItem('warmth.intro.seen','1');
    localStorage.setItem('warmth.create.auto','off');
    const account = localStorage.getItem('yowen_session') || JSON.stringify({id:'u_test',login:'tester',nick:'測試'});
    localStorage.setItem('yowen_session',account);
    if(location.search.includes('opening_test')){
      sessionStorage.removeItem('warmth.intro.session');
      localStorage.setItem('warmth.intro.pick','1');
      localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'christmas',intro:'short'}));
    }else sessionStorage.setItem('warmth.intro.session','1');

    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(20000);
  for(const name of ['Main.dc.html','Notes.dc.html','WorldBook.html','Album.html']){
    if(name==='Main.dc.html') await page.evaluate(name=>WarmthOS.nav(name),name)
    else {
      await page.locator('.wos-win.top .wos-tile-button').click()
      await page.locator('[data-open="'+name.split('.')[0]+'"]').click()
    }
    await page.locator('.wos-win.top.ready iframe[src*="'+name+'"]').waitFor()
    await page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  }
  async function layout(name){
    await page.locator('.wos-win.top .wos-tile-button').click()
    await page.locator('[data-layout="'+name+'"]').click()
  }
  for(const mode of ['cols','rows','grid']){
    await layout(mode)
    const rects=await page.locator('.wos-tiled').evaluateAll(els=>els.map(el=>{
      const {left,top,right,bottom}=el.getBoundingClientRect()
      return {left,top,right,bottom,interactive:getComputedStyle(el.querySelector('iframe')).pointerEvents}
    }))
    assert.equal(rects.length,mode==='grid'?4:2)
    for(const [i,a] of rects.entries()){
      assert.equal(a.interactive,'auto')
      assert.ok(a.left>=0 && a.top>=0 && a.right<=1440 && a.bottom<=960)
      for(const b of rects.slice(i+1))assert.ok(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top)
    }
    console.log('✓',mode)
  }
  await page.locator('.wos-tiled[data-page=Main] iframe').evaluate(el=>el.contentWindow.focus())
  await page.locator('.wos-tiled.top[data-page=Main]').waitFor()
  await layout('single')
  assert.equal(await page.locator('.wos-tiled').count(),0)
  const menu=page.locator('.wos-win.top .wos-tile-button')
  await menu.click()
  assert.deepEqual(await page.locator('[data-recent]').evaluateAll(items=>items.map(b=>b.dataset.recent)),['Album','WorldBook','Notes'])
  await page.locator('[data-recent=Notes]').press('Enter')
  await page.waitForFunction(()=>document.activeElement.matches('.top[data-page=Notes] .wos-tile-button'))
  await menu.click()
  await page.locator('[data-recent=Main]').click()
  await page.locator('.top[data-page=Main]').waitFor()
  await layout('free')
  const pin=page.locator('[data-pin-window]')
  await menu.click()
  await pin.press('Enter')
  await menu.click()
  await page.locator('[data-recent=Notes]').click()
  await page.locator('.top.wos-free[data-page=Notes]').waitFor()
  assert.equal(await page.locator('.wos-free').count(),4)
  console.log('✓ recent window order, keyboard focus, free switch')
  const pinned=page.locator('.wos-pinned')
  assert.equal(await pinned.getAttribute('data-page'),'Main')
  assert.equal(await page.getByRole('group',{name:/目前視窗/}).count(),1)
  assert.equal(await pinned.getByRole('button',{name:/已置頂，視窗布局/}).count(),1)
  assert.equal(await menu.getAttribute('aria-haspopup'),'dialog')
  const z=el=>Number(getComputedStyle(el).zIndex)
  assert.ok(await pinned.evaluate(z)>await page.locator('.wos-free.top').evaluate(z))
  await menu.press('Enter')
  await pin.click()
  assert.equal(await pinned.getAttribute('data-page'),'Notes')
  await menu.click()
  assert.equal(await pin.textContent(),'取消置頂')
  await pin.click()
  assert.equal(await pinned.count(),0)
  await menu.click()
  await pin.click()
  console.log('✓ pin, change focus, replace pin, unpin')
  const front=page.locator('.wos-free.top')
  const drag=front.locator('.wos-drag'), grip=front.locator('.wos-grip')
  const initial=await front.boundingBox()
  await menu.click()
  await page.locator('[data-max-window]').press('Enter')
  assert.deepEqual(await front.boundingBox(),{x:0,y:0,width:1440,height:960})
  assert.equal(await page.getByRole('group',{name:/目前視窗，已置頂，已最大化/}).count(),1)
  assert.equal(await page.getByRole('button',{name:/視窗布局/}).count(),1)
  assert.ok((await front.locator('.wos-body').boundingBox()).y>=44)
  assert.equal(await page.locator('.wos-free.hid').count(),3)
  await menu.click()
  assert.equal(await page.getByRole('dialog',{name:/，視窗布局/}).count(),1)
  await page.locator('[data-max-window]').click()
  assert.equal(await page.getByRole('group',{name:/已最大化/}).count(),0)
  console.log('✓ accessible window state, hidden controls, dialog name')
  assert.deepEqual(await front.boundingBox(),initial)
  assert.equal(await page.locator('.wos-free.hid').count(),0)
  await menu.click()
  await page.locator('[data-min-window]').click()
  await page.locator('.wos-min.hid[data-page=Notes]').waitFor({state:'attached'})
  const notesFrame=page.locator('.wos-win[data-page=Notes] iframe')
  const probe=await notesFrame.evaluateHandle(async iframe=>{
    const w=iframe.contentWindow,d=w.document
    const style=d.createElement('style')
    style.textContent='@keyframes testPulse{from{opacity:0}to{opacity:1}}'
    const node=d.createElement('i')
    node.style.cssText='position:absolute;pointer-events:none;animation:testPulse 1s infinite'
    d.head.append(style)
    d.body.append(node)
    const probe={node,style,frames:0,cancelled:0}
    w.requestAnimationFrame(()=>probe.frames++)
    w.cancelAnimationFrame(w.requestAnimationFrame(()=>probe.cancelled++))
    await new Promise(resolve=>w.setTimeout(resolve,80))
    return probe
  })
  const playback=()=>probe.evaluate(p=>[p.frames,p.cancelled,p.node.ownerDocument.defaultView.getComputedStyle(p.node).animationPlayState])
  assert.deepEqual(await playback(),[0,0,'paused'])
  await menu.click()
  await page.locator('[data-recent=Notes]').press('Enter')
  await page.waitForFunction(p=>p.frames>0,probe)
  assert.deepEqual(await playback(),[1,0,'running'])
  await probe.evaluate(p=>{p.node.remove();p.style.remove()})
  console.log('✓ minimized CSS and frame callbacks pause, timer runs, resume once')
  assert.equal(await pinned.getAttribute('data-page'),'Notes')
  assert.deepEqual(await front.boundingBox(),initial)
  assert.equal(await page.locator('.wos-free.hid').count(),0)
  console.log('✓ maximize, minimize, restore geometry and pin')
  const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.os.geometry.v1')))
  assert.equal(await stored(),null)
  await menu.click()
  await page.locator('[data-remember-boxes]').click()
  const workspace=page.locator('.wos-tile-dialog summary')
  const notesDoc=await front.locator('iframe').evaluateHandle(el=>el.contentDocument)
  await menu.click()
  await workspace.click()
  await page.getByLabel('工作區名稱').fill('寫作')
  await page.getByLabel('工作區名稱').press('Enter')
  await drag.press('ArrowUp')
  await layout('cols')
  await menu.click()
  await workspace.click()
  await page.locator('[data-desktop="寫作"]').click()
  assert.equal(await pinned.getAttribute('data-page'),'Notes')
  assert.deepEqual(await front.boundingBox(),initial)
  assert.ok(await front.locator('iframe').evaluate((el,doc)=>el.contentDocument===doc,notesDoc))
  await menu.click()
  await workspace.click()
  page.once('dialog',d=>d.dismiss())
  await page.getByLabel('移除工作區 寫作').click()
  assert.equal(await page.locator('[data-desktop]').count(),1)
  page.once('dialog',d=>d.accept())
  await page.getByLabel('移除工作區 寫作').click()
  assert.equal(await page.locator('[data-desktop]').count(),0)
  await page.keyboard.press('Escape')
  console.log('✓ named workspace, geometry, document identity, delete')
  async function desktop(n){
    await menu.click()
    await workspace.click()
    await page.getByRole('button',{name:'桌面 '+n,exact:true}).click()
  }
  await desktop(2)
  assert.equal(await page.locator('.wos-tiled').count(),0)
  await layout('rows')
  await desktop(1)
  assert.equal(await page.locator('.wos-free').count(),4)
  assert.deepEqual(await front.boundingBox(),initial)
  assert.equal(await pinned.getAttribute('data-page'),'Notes')
  await drag.press('ArrowRight')
  await desktop(2)
  assert.equal(await page.locator('.wos-tiled').count(),2)
  await desktop(1)
  assert.equal((await front.boundingBox()).x,initial.x+12)
  await drag.press('ArrowLeft')
  assert.ok(await front.locator('iframe').evaluate((el,doc)=>el.contentDocument===doc,notesDoc))
  console.log('✓ live desktops retain distinct layouts, latest movement and document')
  async function renameDesk(v){
    await menu.click()
    await workspace.click()
    await page.locator('[data-rename-desktop]').click()
    await page.getByLabel('桌面名稱').fill(v)
    await page.getByLabel('桌面名稱').press('Enter')
  }
  await renameDesk('寫作桌')
  assert.equal(await page.getByRole('button',{name:'寫作桌',exact:true}).count(),1)
  assert.deepEqual(await page.evaluate(()=>YWPreferences.desktopNames('u_test')),['寫作桌','桌面 2'])
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.desktops.names.v1')),null)
  await page.keyboard.press('Escape')
  await renameDesk('')
  assert.equal(await page.getByRole('button',{name:'桌面 1',exact:true}).count(),1)
  await page.keyboard.press('Escape')
  const title=await front.locator('iframe').getAttribute('title')
  await page.evaluate(()=>WarmthOS.setAppNames({[document.querySelector('.wos-free.top').dataset.page]:'我的工作'}))
  assert.equal(await front.locator('iframe').getAttribute('title'),'我的工作')
  assert.match(await drag.textContent(),/我的工作/)
  assert.match(await front.getAttribute('aria-label'),/^我的工作/)
  await page.evaluate(()=>WarmthOS.setAppNames({}))
  assert.equal(await front.locator('iframe').getAttribute('title'),title)
  console.log('✓ rename virtual desktop and app names reach window titles')
  await drag.hover()
  await page.mouse.down()
  await page.mouse.move(initial.x+initial.width/2+40,initial.y+52,{steps:5})
  await page.mouse.up()
  const moved=await front.boundingBox()
  assert.ok(Math.abs(moved.x-initial.x-40)<1 && Math.abs(moved.y-initial.y-30)<1)
  await drag.press('ArrowLeft')
  assert.equal((await front.boundingBox()).x,moved.x-12)
  await grip.press('ArrowRight')
  assert.equal((await front.boundingBox()).width,moved.width+12)
  await grip.hover()
  await page.mouse.down()
  await page.mouse.move(1,1,{steps:4})
  await page.mouse.up()
  const small=await front.boundingBox()
  assert.equal(small.width,320)
  assert.equal(small.height,340)
  const [x,y,w,h]=(await stored()).Notes
  assert.ok(Math.abs(x-small.x)<0.02 && Math.abs(y-small.y)<0.02)
  assert.deepEqual([w,h],[320,340])
  await page.setViewportSize({width:680,height:480})
  await page.waitForFunction(()=>[...document.querySelectorAll('.wos-free')].every(el=>{
    const r=el.getBoundingClientRect()
    return r.right<=680 && r.bottom<=480
  }))
  assert.equal(await page.locator('.wos-free').count(),4)
  console.log('✓ free move, resize, bounds')
  await layout('cols')
  await menu.click()
  await page.locator('[data-close-window]').click()
  await page.locator('.top[data-page=Main]').waitFor()
  await menu.click()
  assert.equal(await page.locator('[data-recent=Notes]').count(),0)
  await page.keyboard.press('Escape')
  await layout('cols')
  console.log('✓ close active window')
  assert.equal(await pinned.count(),0)
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(()=>!document.querySelector('.wos-tiled'))
  await page.setViewportSize({width:1440,height:960})
  await page.goto(base+'/index.html?from=intro')
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'))
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'))
  await page.locator('.wos-win.top.ready[data-page=Notes]').waitFor()
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  await layout('free')
  assert.deepEqual(await front.boundingBox(),small)
  await menu.click()
  await page.locator('[data-remember-boxes]').click()
  await drag.press('ArrowRight')
  assert.equal(await stored(),null)
  console.log('✓ opt-in geometry, reload and clear')
  const saved=await front.boundingBox()
  await menu.click()
  await workspace.click()
  await page.getByLabel('工作區名稱').fill('私人筆記布局')
  await page.getByLabel('在此瀏覽器保留範本與位置').check()
  await page.getByText('儲存目前布局').click()
  // 本機離線測試只模擬入口使用的登入狀態，不連線到認證服務。
  await page.evaluate(()=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({refresh_token:'offline-test-only'})))
  await page.reload()
  assert.equal(new URL(page.url()).pathname,'/index.html')
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'))
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'))
  await page.locator('.wos-win.top.ready[data-page=Main]').waitFor()
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  await menu.click()
  await workspace.click()
  const template=page.locator('[data-desktop="私人筆記布局"]')
  assert.ok(await template.isEnabled())
  assert.match(await template.textContent(),/同時開啟/)
  const chat=page.locator('.wos-win[data-page=Main] iframe')
  const chatDoc=await chat.evaluateHandle(el=>el.contentDocument)
  await template.press('Enter')
  await page.locator('.wos-free.top.ready[data-page=Notes]').waitFor()
  assert.ok(await chat.evaluate((el,doc)=>el.contentDocument===doc,chatDoc))
  assert.equal(await page.locator('.wos-win[data-page=Notes]').count(),1)
  console.log('✓ direct reload, open missing app, preserve chat document')
  assert.deepEqual(await front.boundingBox(),saved)
  await menu.click()
  await workspace.click()
  await page.locator('[data-rename-desktop]').click()
  await page.getByLabel('桌面名稱').fill('編輯室')
  await page.getByLabel('桌面名稱').press('Enter')
  await page.getByRole('button',{name:'編輯室',exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>YWPreferences.desktopNames('u_test')[0]),'編輯室')
  assert.equal(await page.evaluate(()=>YWPreferences.desktopNames('other')[0]),'桌面 1')
  page.once('dialog',d=>d.accept())
  await page.getByLabel('移除工作區 私人筆記布局').click()
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.local.workspace.u_test.私人筆記布局')),null)
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.os.desktop.v1.私人筆記布局')),null)
  console.log('✓ persistent template, reload, restore, remove')
  const resume=page.locator('[data-resume-desktop]')
  await resume.click()
  await drag.press('ArrowLeft')
  const last=await front.boundingBox()
  await page.reload()
  await page.locator('.wos-free.top.ready[data-page=Notes]').waitFor({timeout:15000})
  assert.deepEqual(await front.boundingBox(),last)
  const resumeData=id=>page.evaluate(id=>localStorage.getItem('warmth.os.resume.v1.'+id),id)
  const first=await resumeData('u_test')
  assert.ok(first)
  await menu.click()
  await workspace.click()
  await resume.waitFor()
  await page.evaluate(()=>{
    // 本機登入依賴 id 和 login，切換當下與重新載入必須使用同一個有效帳號。
    const account=JSON.stringify({id:'u_second',login:'second',nick:'測試二'})
    localStorage.setItem('yowen_session',account)
  })
  assert.equal(await page.evaluate(()=>YWIdn.isCurrent()),false,'舊頁面應拒絕新帳號工作區')
  await resume.click()
  assert.equal(await resumeData('u_second'),null)
  await page.reload()
  await page.locator('.wos-win.top.ready[data-page=Home]').waitFor()
  assert.equal(await page.evaluate(()=>YowenID.session().id),'u_second')
  assert.equal(await resumeData('u_test'),null,'第二個帳號不可讀取原帳號的布局')
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'))
  await page.locator('.wos-win.top.ready[data-page=Main]').waitFor()
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  await menu.click()
  await workspace.click()
  await resume.click()
  assert.equal(JSON.parse(await resumeData('u_second')).active,'Main')
  await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'})))
  await page.reload()
  await page.locator('.wos-free.top.ready[data-page=Notes]').waitFor({timeout:15000})
  assert.equal(await page.evaluate(()=>YowenID.session().id),'u_test')
  assert.deepEqual(await front.boundingBox(),last)
  assert.equal(await resumeData('u_test'),first)
  assert.equal(await resumeData('u_second'),null)
  console.log('✓ account change, stale desktop rejected, independent resume')
  await menu.click()
  await workspace.click()
  await resume.click()
  await page.reload()
  await page.locator('.wos-win.top.ready[data-page=Home]').waitFor()
  assert.equal(await page.locator('.wos-free').count(),0)
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.os.resume.v1.u_test')),null)
  assert.equal(await resumeData('u_second'),null)
  // Check persistence from inside its owner's session, never by reading
  // another account's data in the current user's page.
  await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_second',login:'second',nick:'測試二'})))
  await page.reload()
  await page.locator('.wos-win.top.ready[data-page=Main]').waitFor({timeout:15000})
  assert.equal(JSON.parse(await resumeData('u_second')).active,'Main')
  await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'})))
  await page.reload()
  await page.locator('.wos-win.top.ready[data-page=Home]').waitFor()
  console.log('✓ last desktop on startup and opt out')
  await page.evaluate(()=>localStorage.removeItem('yowen_supabase_auth_v1'))
  await page.route(base+'/intro/**',route=>route.fulfill({contentType:'text/html',body:'offline gate'}))
  await page.reload({waitUntil:'commit'})
  await page.waitForURL(url=>url.pathname==='/intro/')
  console.log('✓ unsigned reload redirects to intro')
  assert.deepEqual(errors,[])
  console.log('✓ focus, single, mobile')
}finally{await browser.close();srv.close()}
