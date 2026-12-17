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
  await page.reload({waitUntil:'commit'})
  await page.waitForURL(url=>url.pathname==='/intro/')
  console.log('✓ unsigned reload redirects to intro')
  assert.deepEqual(errors,[])
  console.log('✓ focus, single, mobile')
  await phoneSwitcher(base)
}finally{await browser.close();srv.close()}

// 手機寬度（390×844，觸控）：多工切換器、工作區，原本的 Home 條與左緣手勢照舊
async function phoneSwitcher(base){
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'})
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
