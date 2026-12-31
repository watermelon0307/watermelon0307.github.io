// 桌面分割視窗實際外殼測試
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
// 本檔比對繁中視窗名稱與提示。各語言的標題和自訂名稱另見 desktop-language.e2e.mjs。
const locale = 'zh-TW';
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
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
  const page = await browser.newPage({locale,viewport:{width:1440,height:960},serviceWorkers:'block'});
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
    // 舊工作區仍能還原獨立備忘錄，新桌面從芝芝進入（見下方觸控測試）。
    if(name==='Main.dc.html'||name==='Notes.dc.html') await page.evaluate(name=>WarmthOS.nav(name),name)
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
  // 站內確認：「取消」留著，「移除」才刪；不跳瀏覽器的 confirm
  let nativeDialog=0
  page.on('dialog',d=>{nativeDialog++;d.dismiss()})
  await page.getByLabel('移除工作區 寫作').click()
  await page.getByRole('group',{name:'確認移除工作區 寫作'}).getByRole('button',{name:'取消'}).click()
  assert.equal(await page.locator('[data-desktop]').count(),1)
  await page.getByLabel('移除工作區 寫作').click()
  await page.getByLabel('確定移除工作區 寫作').click()
  assert.equal(await page.locator('[data-desktop]').count(),0)
  assert.equal(nativeDialog,0,'不用瀏覽器原生的確認框')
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
  await page.getByLabel('移除工作區 私人筆記布局').click()
  await page.getByLabel('確定移除工作區 私人筆記布局').click()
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
  // 寬螢幕不變：沒有「最近」小鍵，長按 Home 條不會打開手機的多工切換器
  await page.setViewportSize({width:1440,height:960})
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'))
  await page.locator('.wos-win.top.ready[data-page=Notes]').waitFor()
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  assert.equal(await page.locator('.wos-recents:visible').count(),0)
  const deskBar=await page.locator('.wos-win.top .wos-homebar').boundingBox()
  await page.mouse.move(deskBar.x+deskBar.width/2,deskBar.y+deskBar.height/2)
  await page.mouse.down()
  await page.waitForTimeout(700)
  await page.mouse.up()
  assert.equal(await page.locator('dialog.wos-sw').count(),0)
  assert.equal(await page.evaluate(()=>WarmthOS.switcher()),false)
  assert.equal(await page.evaluate(()=>!!window.WarmthSwitcher),false,'寬螢幕不載入手機切換器')
  console.log('✓ wide screens: no recents button, homebar long-press unchanged')
  await page.evaluate(()=>localStorage.removeItem('yowen_supabase_auth_v1'))
  await page.route(base+'/intro/**',route=>route.fulfill({contentType:'text/html',body:'offline gate'}))
  // The inline gate immediately replaces the old navigation. Chromium may
  // abort that navigation before Playwright observes its first commit.
  // waitForURL can reject on the first abort. Observe the committed main
  // frame instead, still requiring the actual target and its loaded body.
  await Promise.all([
    page.waitForEvent('framenavigated',{predicate:frame=>{
      if(frame!==page.mainFrame())return false
      const url=new URL(frame.url())
      return url.origin===base&&url.pathname==='/intro/'&&url.searchParams.get('next')==='/'
    }}),
    page.evaluate(()=>{ setTimeout(()=>location.reload(),0) })
  ])
  await page.waitForLoadState('load')
  assert.equal(await page.locator('body').innerText(),'offline gate')
  console.log('✓ unsigned reload redirects to intro')
  assert.deepEqual(errors,[])
  console.log('✓ focus, single, mobile')
  await phoneSwitcher(base)
  await savedDesktops(base)
  for(const size of [[1024,1366,true],[820,1180,true],[1440,900,false]])await layoutButtonClear(base,...size)
}finally{await browser.close();srv.close()}

// iPad 直式（820×1180，觸控）：虛擬桌面 2–4 個、存起來（依帳號、照常雲端同步的鍵），重新整理後還在；第 5 個照實拒絕；可以放主畫面 A 表裡的 App
async function savedDesktops(base){
  const shots=process.env.W4_SHOTS||''
  const context=await browser.newContext({locale,viewport:{width:820,height:1180},hasTouch:true,serviceWorkers:'block'})
  const page=await context.newPage()
  const errors=[]
  let nativeDialog=0
  page.on('dialog',d=>{nativeDialog++;d.dismiss()})
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  await page.addInitScript(()=>{
    if(window!==top||!location.protocol.startsWith('http'))return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    localStorage.setItem('warmth.intro.v3','1')
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}))
    localStorage.setItem('warmth.intro.seen','1')
    localStorage.setItem('warmth.create.auto','off')
    localStorage.setItem('yowen_session',localStorage.getItem('yowen_session')||JSON.stringify({id:'u_test',login:'tester',nick:'測試'}))
    if(localStorage.getItem('warmth.local.workspace.u_test.舊範本')===null)
      localStorage.setItem('warmth.local.workspace.u_test.舊範本',JSON.stringify({items:[{page:'Notes'}],mode:'',active:'Notes'}))
    sessionStorage.setItem('warmth.intro.session','1')
  })
  page.setDefaultTimeout(20000)
  const KEY='warmth.vdesk.v1.u_test'
  const record=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),KEY)
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  const boot=async()=>{
    await page.waitForFunction(()=>window.WarmthOS&&document.querySelector('.wos-win.ready'))
    // 主畫面交出 A 表之後，心情日曆才算可以放進桌面
    await page.waitForFunction(()=>WarmthOS.canPlaceOnDesktop('Mood'))
  }
  await page.goto(base+'/index.html?from=intro')
  await boot()
  assert.equal(await page.evaluate(()=>WarmthOS.canPlaceOnDesktop('NeonCity')),false,'遊戲、3D 頁不能放進桌面')
  assert.equal(await page.evaluate(()=>WarmthOS.canPlaceOnDesktop('Home')),false)
  const oldTemplate=await page.evaluate(()=>localStorage.getItem('warmth.local.workspace.u_test.舊範本'))
  async function open(name){
    await page.evaluate(n=>WarmthOS.nav(n),name)
    await page.locator('.wos-win.top.ready iframe[src*="'+name+'"]').waitFor()
    await settle()
  }
  const menu=page.locator('.wos-win.top .wos-tile-button')
  const dialog=page.locator('dialog.wos-tile-dialog')
  async function panel(){
    await menu.tap()
    await dialog.waitFor()
    await dialog.locator('summary').tap()
  }
  const desk=name=>dialog.getByRole('button',{name,exact:true})
  const note=dialog.locator('.wos-desks .wos-desk-note')
  async function layout(mode){
    await menu.tap()
    await page.locator('[data-layout="'+mode+'"]').tap()
  }
  const tiledPages=()=>page.locator('.wos-tiled').evaluateAll(els=>els.map(el=>el.dataset.page).sort())
  await open('Main.dc.html')
  // 新增第 3 個桌面：在對話框裡照實說，存檔多一個
  await panel()
  assert.equal(await dialog.locator('[data-desk]').count(),2)
  await dialog.locator('[data-add-desktop]').tap()
  assert.match(await note.innerText(),/已新增「桌面 3」（3 \/ 4）/)
  assert.equal((await record()).desks.length,3)
  // 切到桌面 3，從「加入應用」搜尋主畫面上的心情日曆（不在常用五個裡）
  await desk('桌面 3').tap()
  await dialog.waitFor({state:'detached'})
  await menu.tap()
  await dialog.waitFor()
  await dialog.getByLabel('搜尋其他 App').fill('心情日曆')
  const mood=dialog.locator('.wos-app-results [data-open=Mood]')
  assert.equal(await mood.innerText(),'心情日曆')
  await dialog.getByLabel('搜尋其他 App').fill('新霓')
  assert.match(await dialog.locator('.wos-app-results').innerText(),/不能放進桌面/)
  await dialog.getByLabel('搜尋其他 App').fill('心情日曆')
  await mood.tap()
  await page.locator('.wos-win.top.ready[data-page=Mood]').waitFor()
  await settle()
  await layout('cols')
  assert.deepEqual(await tiledPages(),['Main','Mood'])
  await page.waitForFunction(k=>{const r=JSON.parse(localStorage.getItem(k)||'null');const d=r&&r.desks.find(x=>x.id===r.active);return d&&d.layout&&d.layout.mode==='cols'},KEY)
  // 桌面 2：從芝芝開啟備忘錄
  await panel()
  await desk('桌面 2').tap()
  await dialog.waitFor({state:'detached'})
  assert.equal(await page.locator('.wos-tiled').count(),0)
  await menu.tap()
  assert.equal(await dialog.locator('[data-open=Notes]').count(),0);
  await dialog.locator('[data-open=Chizu]').tap()
  await page.locator('.wos-win.top.ready[data-page=Chizu]').waitFor()
  const assistant=page.frameLocator('.wos-win.top.ready[data-page=Chizu] iframe');
  assert.equal(await assistant.locator('[data-cz="#/notes?view=memo"] b').innerText(),'備忘錄');
  assert.equal(await assistant.locator('[data-go*="#kitchen"],[data-cz="#/kitchen"]').count(),0);
  await settle()
  await page.waitForFunction(k=>{const r=JSON.parse(localStorage.getItem(k)||'null');return r&&r.desks[1].layout&&r.desks[1].layout.active==='Chizu'},KEY)
  // 改名、第 4 個、第 5 個被拒絕（寫出原因，不跳瀏覽器的框）
  await panel()
  await desk('桌面 3').waitFor()
  assert.match(await dialog.locator('[data-desk]').nth(2).locator('small').innerText(),/聊天、心情日曆|心情日曆、聊天/)
  await dialog.locator('[data-add-desktop]').tap()
  assert.equal((await record()).desks.length,4)
  const add=dialog.locator('[data-add-desktop]')
  assert.match(await add.innerText(),/已滿 4 個/)
  await add.tap()
  assert.match(await note.innerText(),/最多 4 個桌面，已經有 4 個了。要再加，請先移除一個不用的桌面/)
  assert.ok(await note.evaluate(el=>el.classList.contains('bad')))
  assert.equal((await record()).desks.length,4,'第 5 個沒有存進去')
  assert.equal(await dialog.locator('[data-desk]').count(),4)
  for(const b of await dialog.locator('button:visible').all()){
    const r=await b.boundingBox()
    assert.ok(r.height>=44&&r.width>=44,'按鈕至少 44px：'+(await b.innerText()))
  }
  assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'對話框沒有左右捲動')
  assert.doesNotMatch(await dialog.innerText(),/(?<!其)他|她/,'不用「他／她」稱呼角色（「其他」不算）')
  if(shots)await page.screenshot({path:shots+'/ipad-desks-full.png'})
  console.log('✓ iPad: add 3rd and 4th desktop, 5th refused with the reason in the dialog')
  await page.keyboard.press('Escape')
  await panel()
  await desk('桌面 3').tap()
  await dialog.waitFor({state:'detached'})
  await page.waitForFunction(()=>document.querySelectorAll('.wos-tiled').length===2)
  assert.deepEqual(await tiledPages(),['Main','Mood'])
  await panel()
  await dialog.locator('[data-rename-desktop]').tap()
  await dialog.getByLabel('桌面名稱').fill('帳本桌')
  await dialog.getByLabel('桌面名稱').press('Enter')
  await desk('帳本桌').waitFor()
  assert.equal(await note.innerText(),'已改名為「帳本桌」')
  // 移除桌面 4（站內確認）：先切過去，移除後回到旁邊的「帳本桌」
  await desk('桌面 4').tap()
  await dialog.waitFor({state:'detached'})
  await panel()
  await dialog.locator('[data-remove-desktop]').tap()
  const ask=dialog.getByRole('group',{name:'確認移除桌面'})
  assert.match(await ask.innerText(),/移除「桌面 4」？只刪這個桌面的布局；開著的 App 不會關，畫面會切到「帳本桌」/)
  await ask.locator('[data-confirm-remove]').tap()
  await dialog.waitFor({state:'detached'})
  await page.waitForFunction(()=>document.querySelectorAll('.wos-tiled').length===2)
  let rec=await record()
  assert.deepEqual(rec.desks.map(d=>d.name),['桌面 1','桌面 2','帳本桌'])
  assert.equal(rec.active,rec.desks[2].id)
  assert.equal(nativeDialog,0,'不用瀏覽器原生的確認框')
  console.log('✓ rename, remove the current desktop with an in-app confirm, neighbour restored')
  // 重新整理：3 個桌面、名稱、各自的布局都還在；目前的桌面要按了才打開，順手開的 App 不會蓋掉它
  const before=JSON.stringify(rec.desks.map(d=>[d.id,d.name,d.layout]))
  // 本機離線測試只模擬入口使用的登入狀態（同上面的測試），直接重新整理才不會被帶回開場
  await page.evaluate(()=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({refresh_token:'offline-test-only'})))
  await page.reload()
  await boot()
  assert.equal(await page.locator('.wos-win.top[data-page=Home]').count(),1)
  await open('Clock.dc.html')
  await page.waitForTimeout(700)
  rec=await record()
  assert.equal(JSON.stringify(rec.desks.map(d=>[d.id,d.name,d.layout])),before,'重新整理後順手開的 App 不會蓋掉存的布局')
  assert.equal(rec.desks[2].layout.mode,'cols')
  assert.deepEqual(rec.desks[2].layout.items.map(i=>i.page).sort(),['Main','Mood'])
  assert.equal(rec.desks[1].layout.active,'Chizu')
  await panel()
  assert.deepEqual(await dialog.locator('[data-desk] span').allInnerTexts(),['桌面 1','桌面 2','帳本桌'])
  assert.equal(await desk('帳本桌').getAttribute('aria-pressed'),'true')
  assert.match(await desk('帳本桌').locator('small').innerText(),/存的布局還沒打開/)
  if(shots)await page.screenshot({path:shots+'/ipad-desks-reload.png'})
  await dialog.locator('[data-open-desk]').tap()
  await dialog.waitFor({state:'detached'})
  await page.waitForFunction(()=>document.querySelectorAll('.wos-tiled.ready').length===2)
  assert.deepEqual(await tiledPages(),['Main','Mood'])
  await panel()
  await desk('桌面 2').tap()
  await dialog.waitFor({state:'detached'})
  await page.locator('.wos-win.top.ready[data-page=Chizu]').waitFor()
  assert.equal(await page.locator('.wos-tiled').count(),0)
  console.log('✓ reload keeps 3 desktops, names and layouts; current desktop opens on request; others reopen their apps')
  // 舊的資料都沒動：工作區範本原樣、舊的兩個桌面名稱（只在這台）跟著前兩個名字
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.local.workspace.u_test.舊範本')),oldTemplate)
  assert.deepEqual(await page.evaluate(()=>YWPreferences.desktopNames('u_test')),['桌面 1','桌面 2'])
  // 照常雲端同步：鍵不是 warmth.local.*；換帳號看不到這一份
  assert.ok(!KEY.startsWith('warmth.local.'))
  await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_other',login:'other',nick:'別人'})))
  await page.reload()
  await page.waitForFunction(()=>window.WarmthOS&&document.querySelector('.wos-win.ready'))
  await open('Main.dc.html')
  await panel()
  assert.deepEqual(await dialog.locator('[data-desk] span').allInnerTexts(),['桌面 1','桌面 2'],'另一個帳號從兩個空的桌面開始')
  await page.keyboard.press('Escape')
  console.log('✓ old workspace templates untouched, synced key, another account starts fresh')
  assert.deepEqual(errors,[])
  await context.close()
}

// 手機寬度（390×844，觸控）：多工切換器、工作區，原本的 Home 條與左緣手勢照舊
async function phoneSwitcher(base){
  const context=await browser.newContext({locale,viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'})
  const phone=await context.newPage()
  const errors=[]
  phone.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  await phone.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  await phone.addInitScript(()=>{
    if(window!==top||!location.protocol.startsWith('http'))return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    localStorage.setItem('warmth.intro.v3','1')
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}))
    localStorage.setItem('warmth.intro.seen','1')
    localStorage.setItem('warmth.create.auto','off')
    localStorage.setItem('yowen_session',localStorage.getItem('yowen_session')||JSON.stringify({id:'u_test',login:'tester',nick:'測試'}))
    sessionStorage.setItem('warmth.intro.session','1')
  })
  phone.setDefaultTimeout(20000)
  await phone.goto(base+'/index.html?from=intro')
  await phone.waitForFunction(()=>window.WarmthOS&&document.querySelector('.wos-win.ready'))
  const cdp=await context.newCDPSession(phone)
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]})
  async function hold(x,y,ms=650){await touch('touchStart',x,y);await phone.waitForTimeout(ms);await touch('touchEnd',x,y)}
  async function drag(x,y,dx,dy,steps=10){
    await touch('touchStart',x,y)
    for(let i=1;i<=steps;i++){await phone.waitForTimeout(16);await touch('touchMove',x+dx*i/steps,y+dy*i/steps)}
    await touch('touchEnd',x+dx,y+dy)
  }
  const settle=()=>phone.waitForFunction(()=>!document.querySelector('.wos-moving'))
  const center=async loc=>{const b=await loc.boundingBox();return [b.x+b.width/2,b.y+b.height/2]}
  const top=()=>phone.evaluate(()=>WarmthOS.current)
  async function open(name){
    await phone.evaluate(n=>WarmthOS.nav(n),name)
    await phone.locator('.wos-win.top.ready iframe[src*="'+name+'"]').waitFor()
    await settle()
  }
  const homebar=()=>phone.locator('.wos-win.top .wos-homebar')
  async function swipeHome(){
    const [x,y]=await center(homebar())
    await drag(x,y,0,-160)
    await phone.locator('.wos-win.top[data-page=Home]').waitFor()
    await settle()
  }
  const frameOf=page=>phone.locator('.wos-win[data-page='+page+'] iframe')
  for(const [name,page] of [['Main.dc.html','Main'],['Notes.dc.html','Notes'],['Album.html','Album']]){
    await open(name)
    await frameOf(page).evaluate((el,p)=>{el.contentWindow.__probe=p},page)
    if(page!=='Album')await swipeHome()
  }
  const notesDoc=await frameOf('Notes').evaluateHandle(el=>el.contentDocument)
  await phone.evaluate(()=>WarmthOS.setAppNames({Notes:'旅途筆記'}))
  assert.equal(await frameOf('Notes').getAttribute('title'),'旅途筆記')
  await phone.evaluate(()=>WarmthOS.setAppNames({}))
  assert.equal(await frameOf('Notes').getAttribute('title'),'備忘錄')
  const recents=phone.locator('.wos-win.top .wos-recents')
  await recents.waitFor()
  assert.equal(await recents.innerText(),'3')
  const chip=await recents.boundingBox()
  assert.ok(chip.width>=24&&chip.height>=24,'「最近」小鍵的觸控範圍至少 24px')
  // 小鍵絕不蓋住 App：它整個在 Home 條原本的範圍裡；畫面最下面 60px（Home 條以外）點下去都是 App 的 iframe
  const cover=await phone.evaluate(()=>{
    const w=document.querySelector('.wos-win.top'), bar=w.querySelector('.wos-homebar').getBoundingClientRect()
    const chip=w.querySelector('.wos-recents').getBoundingClientRect(), frame=w.querySelector('iframe').getBoundingClientRect()
    const inBar=(x,y)=>x>=bar.left&&x<=bar.right&&y>=bar.top&&y<=bar.bottom
    const bad=[]
    for(let y=frame.bottom-60;y<frame.bottom;y+=6)for(let x=frame.left+3;x<frame.right;x+=9){
      const el=document.elementFromPoint(x,y)
      if(inBar(x,y))continue   // Home 條本來就在那裡（觸控點一下會交給底下的 App）
      if(el&&el.closest('.wos-recents'))bad.push('chip@'+Math.round(x)+','+Math.round(y))
      else if(el!==w.querySelector('iframe'))bad.push((el?el.className||el.tagName:'none')+'@'+Math.round(x)+','+Math.round(y))
    }
    const inside=chip.left>=bar.left-.5&&chip.right<=bar.right+.5&&chip.top>=bar.top-.5&&chip.bottom<=bar.bottom+.5
    return {bad:bad.slice(0,8),inside}
  })
  assert.equal(cover.inside,true,'「最近」小鍵只在 Home 條原本的範圍裡')
  assert.deepEqual(cover.bad.filter(b=>b.startsWith('chip')),[],'小鍵不攔 App 的點擊')
  assert.deepEqual(cover.bad,[],'畫面最下面（Home 條以外）點到的是 App')
  console.log('✓ phone: recents button appears with 3 apps')
  // 長按 Home 條：打開切換器，不回主畫面
  const sw=phone.locator('dialog.wos-sw')
  const cards=sw.locator('.wos-sw-card')
  const [hx,hy]=await center(homebar())
  await hold(hx,hy)
  await sw.waitFor()
  await sw.evaluate(d=>Promise.all(d.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))))
  assert.equal(await top(),'Album')
  assert.deepEqual(await cards.evaluateAll(els=>els.map(c=>c.dataset.page+':'+c.dataset.state)),['Album:current','Notes:warm','Main:warm'])
  assert.deepEqual(await cards.locator('.wos-sw-cap b').allInnerTexts(),['相簿','備忘錄','聊天'])
  assert.ok(await phone.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth&&document.querySelector('dialog.wos-sw').scrollWidth<=innerWidth),'沒有橫向捲動')
  for(const b of await sw.locator('button:visible').all()){
    const r=await b.boundingBox()
    if(r.x>=0&&r.x+r.width<=390)assert.ok(r.width>=44&&r.height>=44,'按鈕至少 44px：'+await b.getAttribute('aria-label'))
  }
  console.log('✓ long-press homebar opens switcher with 3 cards, 44px targets, no horizontal scroll')
  // 點「備忘錄」：回到原本那一份（同一個文件、狀態還在）
  await sw.locator('[data-page=Notes] .wos-sw-open').tap()
  await sw.waitFor({state:'detached'})
  assert.equal(await top(),'Notes')
  assert.ok(await frameOf('Notes').evaluate((el,doc)=>el.contentDocument===doc&&el.contentWindow.__probe==='Notes',notesDoc))
  assert.equal(await phone.locator('.wos-win[data-page=Album].warm').count(),1,'換走的相簿留在背景')
  console.log('✓ tapping a card returns to that app with its state')
  // 用「最近」小鍵打開；把聊天往上滑掉
  await recents.tap()
  await sw.waitFor()
  assert.deepEqual(await cards.evaluateAll(els=>els.map(c=>c.dataset.page)),['Notes','Album','Main'])
  const mainCard=sw.locator('[data-page=Main]')
  await mainCard.evaluate(el=>el.scrollIntoView({inline:'center',block:'nearest'}))
  await phone.waitForTimeout(400)
  const [mx,my]=await center(mainCard)
  await drag(mx,my,0,-300,12)
  await phone.waitForFunction(()=>document.querySelectorAll('dialog.wos-sw .wos-sw-card').length===2)
  assert.equal(await phone.locator('.wos-win[data-page=Main]').count(),0,'往上滑關掉的聊天真的關了')
  assert.equal(await sw.locator('.wos-sw-sub').innerText(),'2 個 App')
  console.log('✓ swiping a card up closes that app (2 cards left)')
  // 左右滑動是捲動，不會關掉 App
  const albumCard=sw.locator('[data-page=Album]')
  const [ax,ay]=await center(albumCard)
  await drag(ax,ay,-140,-20,8)
  await phone.waitForTimeout(300)
  assert.equal(await cards.count(),2)
  // 還有沒存好的內容：先問，選「先不要」就留著
  await frameOf('Album').evaluate(el=>el.contentWindow.addEventListener('beforeunload',e=>{e.preventDefault();e.returnValue=''}))
  await albumCard.locator('.wos-sw-x').tap()
  const ask=albumCard.getByRole('alertdialog')
  await ask.waitFor()
  assert.match(await ask.innerText(),/「相簿」還有沒存好的內容/)
  await ask.getByRole('button',{name:'先不要，回去存好'}).tap()
  assert.equal(await cards.count(),2)
  assert.equal(await phone.locator('.wos-win[data-page=Album]').count(),1)
  await albumCard.locator('.wos-sw-x').tap()
  await ask.getByRole('button',{name:'仍要關閉'}).tap()
  await phone.waitForFunction(()=>document.querySelectorAll('dialog.wos-sw .wos-sw-card').length===1)
  assert.equal(await phone.locator('.wos-win[data-page=Album]').count(),0)
  console.log('✓ unsaved work asks before closing; keep or close')
  // Esc 收起，畫面不變
  await phone.keyboard.press('Escape')
  await sw.waitFor({state:'detached'})
  assert.equal(await top(),'Notes')
  assert.equal(await recents.isHidden(),true,'只剩一個 App 時不顯示小鍵')
  // 原本的手勢照舊：觸控點 Home 條不回主畫面；左緣往右拖回上一頁；往上推回主畫面
  await phone.touchscreen.tap(hx,hy)
  await phone.waitForTimeout(400)
  assert.equal(await top(),'Notes')
  await open('Main.dc.html')
  assert.deepEqual(await phone.evaluate(()=>[...document.querySelectorAll('.wos-win:not(.warm)')].map(w=>w.dataset.page)),['Home','Notes','Main'])
  // 返回鍵（iOS 左緣滑回、Android 返回）在切換器開著時只收起切換器
  await recents.tap()
  await sw.waitFor()
  await phone.goBack()
  await sw.waitFor({state:'detached'})
  await phone.waitForTimeout(300)
  assert.equal(await top(),'Main')
  const edge=await phone.locator('.wos-win.top .wos-edge').boundingBox()
  await drag(edge.x+4,edge.y+edge.height/2,260,0,10)
  await phone.locator('.wos-win.top[data-page=Notes]').waitFor()
  await settle()
  await swipeHome()
  console.log('✓ homebar tap passes through, back closes switcher only, edge back and swipe home still work')
  // 切換器裡全部關掉：顯示「沒有開著的 App」
  await open('Notes.dc.html')
  await recents.tap()
  await sw.waitFor()
  for(let n=await cards.count();n>0;n--){
    await cards.first().locator('.wos-sw-x').tap()
    await phone.waitForFunction(n=>document.querySelectorAll('dialog.wos-sw .wos-sw-card').length===n-1,n)
  }
  await sw.getByText('沒有開著的 App').waitFor()
  assert.equal(await top(),'Home')
  await sw.getByRole('button',{name:'回主畫面'}).tap()
  await sw.waitFor({state:'detached'})
  console.log('✓ empty state after closing every app')
  // 工作區：手機只打開主視窗，其他 App 放進背景，從切換器回去；名稱和寬螢幕的工作區清單同一份
  await phone.evaluate(()=>localStorage.setItem('warmth.local.workspace.u_test.寫作',JSON.stringify({items:[{page:'Notes'},{page:'Main'}],mode:'cols',active:'Notes'})))
  await open('Album.html')
  await phone.evaluate(()=>WarmthOS.switcher())
  await sw.waitFor()
  const chipWs=sw.locator('[data-workspace="寫作"]')
  assert.match(await chipWs.innerText(),/寫作[\s\S]*備忘錄、聊天/)
  await chipWs.tap()
  await sw.waitFor({state:'detached'})
  await phone.locator('.wos-win.top.ready[data-page=Notes]').waitFor()
  await phone.locator('.wos-win.warm[data-page=Main]').waitFor({state:'attached'})
  assert.equal(await phone.locator('.wos-tiled').count(),0)
  await phone.evaluate(()=>WarmthOS.switcher())
  await sw.waitFor()
  assert.deepEqual(await cards.evaluateAll(els=>els.map(c=>c.dataset.page+':'+c.dataset.state)).then(a=>a.sort()),['Album:open','Main:warm','Notes:current'])
  await phone.keyboard.press('Escape')
  await sw.waitFor({state:'detached'})
  assert.equal(await phone.evaluate(()=>localStorage.getItem('warmth.local.workspace.u_test.寫作')!==null),true,'打開工作區不改動範本')
  console.log('✓ workspace on phone: active app in front, others in the switcher')
  // 系統設定「減少動態」：切換器直接出現，沒有任何動畫
  await phone.emulateMedia({reducedMotion:'reduce'})
  await recents.tap()
  await sw.waitFor()
  assert.equal(await sw.evaluate(d=>d.getAnimations({subtree:true}).filter(a=>a.playState==='running').length),0,'減少動態時切換器不播動畫')
  await phone.keyboard.press('Escape')
  await sw.waitFor({state:'detached'})
  await phone.emulateMedia({reducedMotion:'no-preference'})
  // 手指從多工小鍵上往上推：一樣回主畫面，不會打開切換器
  const [rx,ry]=await center(recents)
  await drag(rx,ry,0,-160)
  await phone.locator('.wos-win.top[data-page=Home]').waitFor()
  await settle()
  await phone.waitForTimeout(300)
  assert.equal(await sw.count(),0)
  console.log('✓ reduced motion skips switcher animation; swipe up from the recents button goes home')
  assert.deepEqual(errors,[])
  await context.close()
}

// ◫ 視窗布局不蓋住 App：iPad 直式（1024×1366、820×1180，觸控）和電腦（1440×900）。
// 單一視窗、左右分割時，聊天的送出鍵上下左右四個角和正中間都點得到（elementFromPoint 落在聊天的 iframe 裡的送出鍵）；
// ◫ 只佔 Home 條那一條；觸控可以拖曳、縮放自由視窗（pointer 事件，不是只有滑鼠）。W5_SHOTS=資料夾 存截圖。
async function layoutButtonClear(base,W,H,touch){
  const shots=process.env.W5_SHOTS||''
  const tag=W+'x'+H
  const context=await browser.newContext({locale,viewport:{width:W,height:H},hasTouch:touch,serviceWorkers:'block'})
  const page=await context.newPage()
  const errors=[]
  let nativeDialog=0
  page.on('dialog',d=>{nativeDialog++;d.dismiss()})
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  await page.addInitScript(()=>{
    if(window!==top||!location.protocol.startsWith('http'))return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    localStorage.setItem('warmth.intro.v3','1')
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}))
    localStorage.setItem('warmth.intro.seen','1')
    localStorage.setItem('warmth.create.auto','off')
    localStorage.setItem('yowen_session',localStorage.getItem('yowen_session')||JSON.stringify({id:'u_w5',login:'tester_w5',nick:'測試'}))
    sessionStorage.setItem('warmth.intro.session','1')
  })
  page.setDefaultTimeout(20000)
  await page.goto(base+'/index.html?from=intro')
  await page.waitForFunction(()=>window.WarmthOS&&document.querySelector('.wos-win.ready')&&window.YWVecMemApp&&window.__yuwenLocal)
  // 一位角色、一段私聊（跟後端建立的一樣寫進資料庫）
  await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp,at=now().getTime()
    db.run("INSERT OR IGNORE INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",'w5_yan','沈硯',JSON.stringify({proactiveOff:true}),at,at)
    db.run("INSERT OR IGNORE INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,'direct','',?,'{}',?,?)",'w5_cv',JSON.stringify(['w5_yan']),at,at)
    await __yuwenLocal.flush()
  })
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  const tap=async loc=>{if(touch)await loc.tap();else await loc.click()}
  const menu=page.locator('.wos-win.top .wos-tile-button')
  const dialog=page.locator('dialog.wos-tile-dialog')
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'))
  await page.locator('.wos-win.top.ready[data-page=Main]').waitFor()
  await settle()
  const chat=page.frames().find(f=>f.url().includes('/Main.dc.html'))
  await chat.waitForFunction(()=>!!window.WOS?.instance()?.__live?.keyOfConv?.w5_cv)
  await chat.evaluate(()=>WOS.instance().__openConv('w5_cv'))
  await chat.locator('#draft').waitFor()
  if (!touch) await chat.evaluate(()=>{
    // Reproduce a delayed compositor frame using the room's own
    // transform transition. Keep its right edge outside the canvas
    // until focus interrupts the slide, regardless of processor speed.
    const room=document.querySelector('.cr-room[data-cr-visibility="visible"]')
    document.activeElement?.blur()
    const css=document.createElement('style')
    css.id='paused-arrival'
    css.textContent='.cr-room[data-cr-visibility="visible"]{--wm-page:8s!important;--wm-bound:linear!important}'+
      '.cr-room[data-hold]{transition:none!important;transform:translateX(22px)!important}'
    document.head.appendChild(css)
    room.setAttribute('data-hold','')
    room.getBoundingClientRect()
    room.removeAttribute('data-hold')
    const motion=room.getAnimations().find(a=>a.transitionProperty==='transform')
    if (!motion) throw Error('No room arrival')
    motion.pause()
    motion.currentTime=0
    if (new DOMMatrix(getComputedStyle(room).transform).m41<18) throw Error('Expected a moving room')
  })
  await chat.fill('#draft','你好')
  if (!touch) assert.equal(await chat.evaluate(()=>{
    const room=document.querySelector('.cr-room[data-cr-visibility="visible"]')
    const t=getComputedStyle(room).transform
    const ready=document.activeElement===room.querySelector('#draft') && (t==='none'||new DOMMatrix(t).isIdentity)
    document.getElementById('paused-arrival').remove()
    return ready
  }),true,'editing immediately settles the room without clipping the send button')
  await chat.locator('.cr-send').last().waitFor()
  await page.waitForTimeout(400)
  // 送出鍵的四個角、右緣、下緣和正中間：外殼這一層點到的是聊天的 iframe，iframe 裡點到的是送出鍵；◫ 的按得到範圍和送出鍵、輸入框都不重疊
  async function sendClear(label){
    const r=await page.evaluate(()=>{
      const f=document.querySelector('.wos-win[data-page=Main] iframe'), fr=f.getBoundingClientRect(), d=f.contentDocument
      const send=[...d.querySelectorAll('.cr-send')].filter(b=>b.offsetParent).at(-1)
      const s=send.getBoundingClientRect()
      // 送出鍵是圓的：四個角取圓裡面靠外的點（離邊框 22%）
      const i=s.width*.22, j=s.height*.22
      const pts=[[s.left+i,s.top+j],[s.right-i,s.top+j],[s.left+i,s.bottom-j],[s.right-i,s.bottom-j],[s.left+s.width/2,s.top+s.height/2],[s.right-2,s.top+s.height/2],[s.left+s.width/2,s.bottom-2]]
      const miss=pts.filter(([x,y])=>{
        const outer=document.elementFromPoint(fr.left+x,fr.top+y)
        const inner=d.elementFromPoint(x,y)
        return outer!==f||!inner||!inner.closest('.cr-send')
      })
      const win=f.closest('.wos-win'), b=win.querySelector(':scope>.wos-tile-button').getBoundingClientRect(), w=win.getBoundingClientRect()
      const ds=parseFloat(getComputedStyle(win).getPropertyValue('--ds'))||1
      // 和 ◫ 重疊、而且在那一塊真的看得到（App 自己那一層點得到）的按鈕、輸入框（被別的畫面蓋住的不算）
      const covered=[...d.querySelectorAll('button,input,textarea,[role=button],a[href]')].filter(e=>{
        const q=e.getBoundingClientRect(); if(!q.width||!q.height)return false
        const l=Math.max(fr.left+q.left,b.left), rr=Math.min(fr.left+q.right,b.right), t=Math.max(fr.top+q.top,b.top), bb=Math.min(fr.top+q.bottom,b.bottom)
        if(rr-l<=0.5||bb-t<=0.5)return false
        const under=d.elementFromPoint((l+rr)/2-fr.left,(t+bb)/2-fr.top)
        return !!under&&(under===e||e.contains(under))
      }).map(e=>(e.getAttribute('aria-label')||e.className||e.tagName)+'')
      const tiled=win.classList.contains('wos-tiled')
      return {miss,covered,btn:{w:b.width,h:b.height,top:b.top,bottom:b.bottom},win:{bottom:w.bottom},strip:tiled?28:24*ds,body:win.querySelector(':scope>.wos-body').getBoundingClientRect().bottom}
    })
    assert.deepEqual(r.miss,[],tag+' '+label+'：送出鍵每個角都點得到，沒有被 ◫ 蓋住')
    assert.deepEqual(r.covered,[],tag+' '+label+'：◫ 不和聊天的任何按鈕、輸入框重疊')
    assert.ok(r.btn.top>=r.win.bottom-r.strip-0.5&&r.btn.bottom<=r.win.bottom+0.5,tag+' '+label+'：◫ 只佔最底下那一條')
    if(label==='左右分割')assert.ok(r.btn.top>=r.body-0.5,tag+'：分割時 App 讓出底部那一條，◫ 在 App 的畫面外面')
    assert.ok(r.btn.w>=44,tag+' '+label+'：◫ 至少 44px 寬')
  }
  await sendClear('單一視窗')
  // 輕點 ◫ 的小膠囊打開布局；從「加入應用」打開芝芝，左右分割
  if(shots)await page.screenshot({path:shots+'/w5-'+tag+'-single.png'})
  await tap(menu)
  await dialog.waitFor()
  await tap(dialog.locator('[data-open=Chizu]'))
  await page.locator('.wos-win.top.ready[data-page=Chizu]').waitFor()
  await settle()
  await tap(menu)
  await tap(page.locator('[data-layout=cols]'))
  await page.waitForFunction(()=>document.querySelectorAll('.wos-tiled').length===2)
  await page.waitForTimeout(500)
  await sendClear('左右分割')
  // 分割時每一格都有自己的 ◫，在那一格底部正中間
  const tiles=await page.locator('.wos-tiled').evaluateAll(els=>els.map(el=>{
    const w=el.getBoundingClientRect(), b=el.querySelector(':scope>.wos-tile-button').getBoundingClientRect()
    return Math.abs((b.left+b.right)/2-(w.left+w.right)/2)
  }))
  assert.ok(tiles.length===2&&tiles.every(dx=>dx<1),tag+'：分割的每一格，◫ 在底部正中間')
  if(shots)await page.screenshot({path:shots+'/w5-'+tag+'-cols.png'})
  console.log('✓',tag,'◫ stays in the home-bar strip: chat send button fully reachable (single and split)')
  // 自由視窗：觸控拖曳標題列移動、拖右下角縮放（pointer 事件）
  await tap(menu)
  await tap(page.locator('[data-layout=free]'))
  const front=page.locator('.wos-free.top')
  await front.waitFor()
  const drag=front.locator('.wos-drag'), grip=front.locator('.wos-grip')
  const fb=await front.locator(':scope>.wos-tile-button').boundingBox()
  assert.ok(fb.width>=44&&fb.height>=44,tag+'：自由視窗的 ◫ 整格 44×44')
  assert.ok((await front.locator('.wos-body').boundingBox()).y>=fb.y+fb.height-0.5,tag+'：自由視窗的 ◫ 在標題列，不蓋 App')
  // 標題列跟著系統配色
  assert.equal(await drag.evaluate(el=>{const p=document.createElement('i');p.style.color='var(--wk-surface-solid-2)';document.body.append(p);const c=getComputedStyle(p).color;p.remove();return getComputedStyle(el).backgroundColor===c}),true,tag+'：自由視窗標題列用系統配色')
  if(touch){
    const g=await grip.boundingBox()
    assert.ok(g.width>=44&&g.height>=44,tag+'：觸控時縮放鈕 44×44')
    const kinds=[]
    await page.exposeFunction('__w5kind',k=>kinds.push(k))
    await page.evaluate(()=>{for(const el of document.querySelectorAll('.wos-free.top>.wos-drag,.wos-free.top>.wos-grip'))el.addEventListener('pointerdown',e=>window.__w5kind(e.pointerType))})
    const cdp=await context.newCDPSession(page)
    const finger=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]})
    async function swipe(x,y,dx,dy,steps=8){
      await finger('touchStart',x,y)
      for(let i=1;i<=steps;i++){await page.waitForTimeout(16);await finger('touchMove',x+dx*i/steps,y+dy*i/steps)}
      await finger('touchEnd',x+dx,y+dy)
      await page.waitForTimeout(120)
    }
    const before=await front.boundingBox()
    const d=await drag.boundingBox()
    await swipe(d.x+120,d.y+22,60,48)
    const moved=await front.boundingBox()
    assert.ok(Math.abs(moved.x-before.x-60)<1.5&&Math.abs(moved.y-before.y-48)<1.5,tag+'：手指拖標題列，視窗跟著移動 '+JSON.stringify([before,moved]))
    const g2=await grip.boundingBox()
    await swipe(g2.x+22,g2.y+22,-70,-90)
    const sized=await front.boundingBox()
    assert.ok(Math.abs(sized.width-(moved.width-70))<1.5&&Math.abs(sized.height-(moved.height-90))<1.5,tag+'：手指拖右下角，視窗跟著縮放 '+JSON.stringify([moved,sized]))
    assert.ok(kinds.length>=2&&kinds.every(k=>k==='touch'),tag+'：是觸控的 pointer 事件 '+kinds)
    // 縮放後 App 照樣點得到：送出鍵在自由視窗裡也沒有被蓋住
    await cdp.detach()
  }
  if(shots)await page.screenshot({path:shots+'/w5-'+tag+'-free.png'})
  // 沒有左右捲動、整段沒有瀏覽器原生的框
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tag+'：沒有左右捲動')
  assert.equal(nativeDialog,0,'不用瀏覽器原生的框')
  assert.deepEqual(errors,[])
  console.log('✓',tag,touch?'touch drags and resizes a free window; title bar follows the theme':'free window title bar follows the theme')
  await context.close()
}
