// 桌面圖示快捷選單
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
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
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  const errors = [];
  page.on('response', r => {
    if (/\/os\/(?:desk\/(?:picker|panel)\.mjs|(?:home-library|context-menu)\.js)/.test(r.url()) && !r.ok()) errors.push(r.url());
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
    // Exercise desktop menus as a returning member. First-launch sheets
    // are covered separately and otherwise appear during a long gesture.
    localStorage.setItem('warmth.guide.offer.v1','1');
    localStorage.setItem('warmth.beta.welcome.v1','1');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(8000);
  const home=page.frameLocator('iframe[src*="Home.dc"]')
  await home.locator('[data-icon-menus=ready]').waitFor({state:'attached'})
  const icon=home.locator('[data-app=chat] .app').first()
  const menu=home.getByRole('menu')
  const order=()=>icon.evaluate(el=>{
    const i=el.ownerDocument.defaultView.WOS.instance()
    const {L}=i.state
    return i.where(L,'chat')?.i
  })
  const initial=await order()
  assert.ok(Number.isInteger(initial))
  await icon.click({button:'right'})
  page.once('dialog',d=>d.accept('聊天測試'))
  await menu.getByText('重新命名').click()
  await home.locator('[data-app=chat] .app[aria-label^="聊天測試"]').first().waitFor()
  assert.equal(await page.evaluate(()=>WarmthOS.pageName('Main')),'聊天測試')
  await icon.press('Shift+F10')
  await menu.getByText('移動').click()
  await menu.getByText(initial?'往前一格':'往後一格').click()
  assert.equal(await order(),initial?initial-1:1)
  await page.goto(base+'/index.html?from=intro')
  await home.locator('[data-icon-menus=ready]').waitFor({state:'attached'})
  await home.locator('[data-app=chat] .app[aria-label^="聊天測試"]').first().waitFor()
  assert.equal(await order(),initial?initial-1:1)
  await icon.dispatchEvent('contextmenu')
  await menu.getByText('從桌面移除').click()
  await home.getByRole('alertdialog').locator('[data-confirm=no]').click()
  assert.ok(Number.isInteger(await order()))
  await page.keyboard.press('Escape')
  await icon.dispatchEvent('contextmenu')
  await menu.getByText('從桌面移除').click()
  await home.getByRole('alertdialog').locator('[data-confirm=ok]').click()
  assert.equal(await order(),undefined)
  assert.ok(await icon.evaluate(el=>el.ownerDocument.defaultView.WOS.instance().state.lib.includes('chat')))
  await home.locator('.dk-snack button').click()
  assert.equal(await order(),initial?initial-1:1)
  assert.ok(await icon.evaluate(el=>!el.ownerDocument.defaultView.WOS.instance().state.lib.includes('chat')))
  const widget=home.locator('[data-wg=w1]')
  const state=()=>widget.evaluate(el=>el.ownerDocument.defaultView.WOS.instance().state.wl.find(w=>w.id==='w1'))
  const original=await state()
  await widget.press('Shift+F10')
  await menu.getByText('調整尺寸').click()
  assert.equal(await menu.getByText(/大.*不支援/).getAttribute('aria-disabled'),'true')
  await menu.getByText('中',{exact:true}).click()
  assert.equal((await state()).sz,'m')
  await widget.dispatchEvent('contextmenu')
  await menu.getByText('更換樣式').click()
  await menu.locator('button:not([aria-disabled])').nth(1).click()
  assert.notEqual((await state()).st.sk,original.st.sk)
  await widget.dispatchEvent('contextmenu')
  await menu.getByText('移除小組件').click()
  await home.getByRole('alertdialog').locator('[data-confirm=no]').click()
  assert.ok(await state())
  await menu.getByText('移除小組件').click()
  await home.getByRole('alertdialog').locator('[data-confirm=ok]').click()
  await widget.waitFor({state:'detached'})
  console.log('✓ widget resize, unsupported size, style, cancel and remove')
  const touch={pointerType:'touch',pointerId:44,isPrimary:true,button:0,clientX:100,clientY:150}
  await icon.dispatchEvent('pointerdown',touch)
  await home.locator('#hmroot[data-edit] [data-hm-drag="app"]').waitFor()
  await page.waitForTimeout(180)
  assert.equal(await menu.count(),0,'an app hold enters drag directly')
  await home.locator('#hmroot').dispatchEvent('pointercancel',touch)
  await home.locator('#hmroot[data-edit]').waitFor({state:'detached'})
  await icon.press('Shift+F10')
  await menu.waitFor()
  assert.equal(await icon.evaluate(el=>!!el.ownerDocument.defaultView.WOS.instance().state.edit),false)
  await menu.getByText('開啟').click()
  await page.locator('.wos-win.top.ready[data-page=Main]').waitFor()
  const character=await page.evaluate(async()=>{
    const res=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'測試角色',data:{age:25,opening:'初次見面，今天好嗎？'}})})
    return (await res.json()).character
  })
  await page.evaluate(()=>WarmthOS.nav('Library.html#my'))
  const hub=page.frameLocator('iframe[src*="Library.html"]').last()
  await hub.locator('[data-avatar-menu=ready]').waitFor({state:'attached'})
  const cover=hub.locator('.hb-cover[data-id="me:'+character.id+'"]').first()
  await cover.waitFor()
  const avatarMenu=hub.locator('.warmth-context')
  await cover.click({button:'right'})
  await avatarMenu.getByText('加入珍藏').click()
  const archived=await cover.evaluate(el=>el.ownerDocument.defaultView.WarmthFavorites.list()[0])
  assert.equal(archived.resourceId,'me:'+character.id)
  assert.equal(archived.kind,'character')
  assert.equal(archived.text,'測試角色')
  await cover.click({button:'right'})
  await avatarMenu.getByText('已加入珍藏').waitFor()
  await avatarMenu.getByText('收藏角色').click()
  const fav=()=>page.evaluate(id=>JSON.parse(localStorage.getItem('warmth.hub.fav')).items['me:'+id]?.f,character.id)
  assert.deepEqual(await fav(),['fav'])
  await cover.press('Shift+F10')
  await avatarMenu.getByText('取消收藏').click()
  assert.equal(await fav(),undefined)
  await cover.dispatchEvent('contextmenu')
  await avatarMenu.getByText('查看資料').click()
  const profile=hub.locator('.hb-page[aria-label="測試角色 的資料"]')
  await profile.waitFor()
  await profile.locator('[data-a=page-x]').first().click()
  await profile.waitFor({state:'hidden'})
  await cover.dispatchEvent('contextmenu')
  await avatarMenu.getByText('開始聊天').click()
  const dm=page.frameLocator('.wos-win.top iframe[src*="Main.dc.html"]')
  const avatar=dm.locator('.cr-room .cr-who').filter({hasText:'測試角色'}).first()
  await avatar.waitFor({timeout:15000})
  const quick=dm.locator('.warmth-context')
  await page.evaluate(id=>{
    const data=JSON.parse(localStorage.getItem('warmth.hub.fav'))
    data.items['me:'+id]={f:['other'],note:'保留備註'}
    localStorage.setItem('warmth.hub.fav',JSON.stringify(data))
  },character.id)
  if(process.argv.includes('--vn')){
    await avatar.evaluate(async el=>{
      const w=el.ownerDocument.defaultView
      for(let i=0;i<60&&!w.WarmthVN?.active;i++){
        w.WarmthVN?.open()
        await new Promise(resolve=>setTimeout(resolve,100))
      }
    })
    await dm.locator('.vn-menu [data-a=load]').first().click()
    const save=dm.locator('[data-p=savenow]')
    await save.click()
    const cards=dm.locator('.vn-save')
    await cards.first().press('Shift+F10')
    const before=await cards.first().innerText()
    page.once('dialog',d=>d.dismiss())
    await quick.getByText('命名').click()
    assert.equal(await cards.first().innerText(),before)
    await cards.first().press('Shift+F10')
    page.once('dialog', d=>d.accept('第一幕'))
    await quick.getByText('命名').click()
    await cards.getByText('第一幕',{exact:true}).waitFor()
    const open=()=>cards.first().dispatchEvent('contextmenu')
    await open()
    await quick.getByText('複製').click()
    await cards.getByText('第一幕（副本）').waitFor()
    const copy=await cards.first().getAttribute('data-bookmark')
    await open()
    const download=page.waitForEvent('download')
    await quick.getByText('加入珍藏').click()
    const scene=await cards.first().evaluate(el=>el.ownerDocument.defaultView.WarmthFavorites.list()[0])
    assert.equal(scene.resourceId,copy)
    assert.equal(scene.fictional,true)
    await open()
    await quick.getByText('匯出書籤').click()
    const data=JSON.parse(await readFile(await (await download).path(),'utf8'))
    assert.deepEqual(Object.keys(data).sort(),['bookmark','conversationId','format'])
    assert.equal(data.format,'warmth-vn-bookmark-1')
    assert.ok(Object.keys(data.bookmark).every(k=>['id','title','sid','part','at','ts','who','sp','text','scene','emo'].includes(k)))
    assert.equal(scene.conversationId,data.conversationId)
    assert.equal(scene.messageId,data.bookmark.sid)
    assert.equal(data.bookmark.id,copy)
    assert.equal(data.bookmark.title,'第一幕（副本）')
    assert.ok(data.conversationId && data.bookmark.sid)
    await save.click()
    await cards.first().getByText('第一幕',{exact:true}).waitFor()
    assert.equal(await cards.count(),2)
    assert.equal(await cards.last().getAttribute('data-bookmark'),copy)
    // Keep the actual settings endpoint. Inject failures on either side of
    // the commit and simulate a conflicting writer using the same route.
    const recover = dm.locator('.vn-recover')
    const retry = recover.locator('[data-p=retry]')
    const journal = () => avatar.evaluate(el=>{
      const w=el.ownerDocument.defaultView
      return Object.keys(w.sessionStorage).filter(k=>k.startsWith('yw.tabDraft.') && k.includes('vn-bookmark'))
    })
    await avatar.evaluate(el=>{
      const w=el.ownerDocument.defaultView, api=w.WOS.api
      w.vnCheck={mode:'offline',calls:[],events:[],undo:()=>w.WOS.api=api}
      w.WOS.api=async(path,opts)=>{
        const run=w.vnCheck
        if (/rollback|\/send|\/event|\/api\/ai\//.test(path)) run.events.push(path)
        if (!opts?.body?.settings?.vnSaves) return api(path,opts)
        run.calls.push(path)
        if (run.mode==='offline') throw Error('offline')
        if (run.mode==='lost') {
          await api(path,opts)
          run.mode='normal'
          throw Error('lost')
        }
        if (run.mode==='race') {
          const prior=opts.body.ifVnSaves
          const updated=prior.map((b,i)=>i===0 ? {...b,title:'另一分頁'} : b)
          await api(path,{method:'PUT',body:{settings:{vnSaves:updated}}})
          run.mode='normal'
        }
        return api(path,opts)
      }
    })
    const mode=m=>avatar.evaluate((el,x)=>{el.ownerDocument.defaultView.vnCheck.mode=x},m)
    await save.click()
    await retry.waitFor()
    assert.equal((await journal()).length,1)
    assert.equal(await cards.count(),2)
    await dm.locator('.vn-panel [data-p=close]').click()
    await dm.locator('.vn-menu [data-a=load]').first().click()
    await retry.waitFor()
    await mode('normal')
    await retry.click()
    await recover.waitFor({state:'detached'})
    assert.equal((await journal()).length,0)
    assert.equal(await cards.count(),2)
    console.log('✓ interrupted save survives panel reopen, retry clears journal')
    await mode('lost')
    await open()
    await quick.getByText('複製').click()
    await retry.click()
    await recover.getByText('確認存檔').waitFor()
    assert.equal(await cards.count(),3)
    await retry.click()
    await recover.waitFor({state:'detached'})
    assert.equal(await cards.count(),3)
    console.log('✓ lost reply and stale list cannot duplicate a bookmark')
    await mode('race')
    await open()
    page.once('dialog', d=>d.accept('本頁改名'))
    await quick.getByText('命名').click()
    await recover.locator('[data-p=fork]').waitFor()
    assert.equal(await cards.getByText('另一分頁',{exact:true}).count(),1)
    await recover.locator('[data-p=fork]').click()
    await recover.waitFor({state:'detached'})
    assert.equal(await cards.count(),4)
    assert.equal(await cards.getByText('另一分頁',{exact:true}).count(),1)
    assert.equal(await cards.getByText('本頁改名',{exact:true}).count(),1)
    console.log('✓ competing rename preserved and pending edit saved separately')
    await mode('offline')
    await cards.first().locator('[data-p=del]').click()
    await cards.first().locator('[data-p=del]').click()
    await retry.waitFor()
    assert.equal(await cards.count(),4)
    await mode('normal')
    await retry.click()
    await recover.waitFor({state:'detached'})
    assert.equal(await cards.count(),3)
    await mode('offline')
    await save.click()
    await retry.waitFor()
    const [key] = await journal()
    await avatar.evaluate((el,k)=>{
      const w=el.ownerDocument.defaultView, record=JSON.parse(w.sessionStorage.getItem(k))
      record.job.row.title='changed'
      w.sessionStorage.setItem(k,JSON.stringify(record))
    },key)
    await dm.locator('.vn-panel [data-p=close]').click()
    await dm.locator('.vn-menu [data-a=load]').first().click()
    await recover.getByText('書籤校驗失敗').waitFor()
    assert.equal(await retry.count(),0)
    await recover.locator('[data-p=discard]').click()
    await recover.locator('[data-p=discard]').click()
    await recover.waitFor({state:'detached'})
    assert.equal((await journal()).length,0)
    const traces=await avatar.evaluate(el=>{
      const w=el.ownerDocument.defaultView, run=w.vnCheck
      run.undo()
      return {calls:run.calls,events:run.events}
    })
    assert.ok(traces.calls.every(path=>path==='/api/conversations/'+data.conversationId))
    assert.deepEqual(traces.events,[])
    console.log('✓ delete retry, damaged journal rejection, no AI, events, rollback or send')
    await open()
    await quick.getByText('讀取').click()
    assert.ok(await avatar.evaluate(el=>el.ownerDocument.defaultView.WarmthVN.state.review))
    await avatar.evaluate(el=>el.ownerDocument.defaultView.WarmthVN.close())
    console.log('✓ bookmark rename, copy, export, resave and non-destructive review')
  }
  await avatar.press('Shift+F10')
  await quick.getByText('收藏角色').click()
  assert.deepEqual(await fav(),['other','fav'])
  await avatar.dispatchEvent('contextmenu')
  await quick.getByText('從我的最愛移除').click()
  assert.deepEqual(await page.evaluate(id=>JSON.parse(localStorage.getItem('warmth.hub.fav')).items['me:'+id],character.id),{f:['other'],note:'保留備註'})
  await avatar.dispatchEvent('contextmenu')
  await quick.getByText('繼續聊天').click()
  await dm.locator('#draft:focus').waitFor()
  await avatar.dispatchEvent('contextmenu')
  await quick.getByText('管理角色').click()
  await page.locator('.wos-win.top iframe[src*="Create.html"]').waitFor()
  console.log('✓ character avatar favourite, unfavourite and settings')
  if (process.argv.includes('--vn')) {
    const groupId = await page.evaluate(async who=>{
      const post=async(path,body)=>(await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json()
      const other=await post('/api/characters',{name:'同學',data:{age:21}})
      const g=await post('/api/conversations',{title:'測試閱讀小組',members:[who,other.character.id]})
      sessionStorage.setItem('warmth.group.open',g.id)
      WarmthOS.nav('Group.html')
      return g.id
    },character.id)
    const group=page.frameLocator('.wos-win.top iframe[src*="Group.html"]')
    const bar=group.locator('.g-roombar')
    await bar.waitFor({timeout:15000})
    await bar.evaluate(async(el,id)=>{
      const w=el.ownerDocument.defaultView
      await w.GR.loadMsgs()
      w.GR.S.msgs.push({id:'test-group-line',kind:'text',sender:id,content:'這次讀到哪一頁？',createdAt:Date.now()})
      w.GR.repaintMsgs()
      w.WOS.localDrafts(true)
      const api=w.WOS.api
      w.WOS.api=(path,opts)=>{
        if (opts?.body?.settings?.vnSaves) {
          w.WOS.api=api
          throw Error('interrupted group bookmark')
        }
        return api(path,opts)
      }
      w.WarmthVN.open()
    },character.id)
    await group.locator('.vn-menu [data-a=load]').first().click()
    await group.locator('[data-p=savenow]').click()
    const retry=group.locator('.vn-recover [data-p=retry]')
    await retry.waitFor()
    const inspect=()=>bar.evaluate((el,id)=>{
      const w=el.ownerDocument.defaultView
      const journal=w.WOS.draftStore('vn-bookmark',16384)
      return ['group','main'].map(k=>!!journal.get(JSON.stringify([k,id])))
    },groupId)
    assert.deepEqual(await inspect(),[true,false])
    await retry.click()
    await group.locator('.vn-save').waitFor()
    assert.deepEqual(await inspect(),[false,false])
    const groupSaves=await page.evaluate(async id=>(await (await fetch('/api/conversations/'+id)).json()).settings.vnSaves,groupId)
    assert.equal(groupSaves.length,1)
    assert.ok(groupSaves[0].sid)
    await bar.evaluate(el=>el.ownerDocument.defaultView.WOS.localDrafts(false))
    console.log('✓ group retry, local draft opt-in and separate conversation scope')
  }
  assert.deepEqual(errors,[])
  console.log('✓ desktop icon rename, move, cancel and remove to library')
}finally{await browser.close();srv.close()}
