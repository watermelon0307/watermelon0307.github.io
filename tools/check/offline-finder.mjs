// A search is still usable with the network disconnected immediately after
// the upgrade. Private rows must originate in the profile, not CacheStorage.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

const frame=(page,name)=>page.frameLocator('.wos-win.top.ready[data-page="'+name+'"] iframe').first()
async function home(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'))
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home()})
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'))
  return frame(page,'Home')
}
export async function prepare(page){
  // These destinations are optional apps. Use each on the old build.
  await home(page)
  await page.evaluate(()=>WarmthOS.nav('LifeFile.html'))
  await frame(page,'LifeFile').locator('body').waitFor()
  await home(page)
  await page.evaluate(()=>WarmthOS.nav('Workspace.html'))
  await frame(page,'Workspace').locator('#ws-grid').waitFor()
  await home(page)
  await page.evaluate(()=>WarmthOS.nav('Files.html'))
  await frame(page,'Files').locator('body').waitFor()
  await page.waitForFunction(async()=>!!await caches.match('/os/files.mjs')&&
      !!await caches.match('/os/workspace.js')&&!!await caches.match('/os/lifefile.js',{ignoreSearch:true}))
  await page.evaluate(async()=>{
    const r=await fetch('/api/core/files',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({op:'create',kind:'text',id:crypto.randomUUID(),title:'借閱卡片',text:'新書到館。'})})
    if(!r.ok)throw Error('document '+r.status)
    const task=await fetch('/api/todos',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({title:'圖書館預訂雜誌',note:'取第一期'})})
    if(!task.ok)throw Error('task '+task.status)
    await __yuwenLocal.flush()
  })
  await home(page)
}
export async function verify(page,build,restart){
  const files=['os/home-library.js','os/finder/panel.mjs','os/finder/catalog.mjs','os/finder/shortcuts.mjs',
    'os/finder/pinyin.mjs','os/finder/readings.json','os/i18n.js',
    'os/files.mjs','os/work-files.js','os/work-editor.mjs','os/lifefile.js?v=20261221find','os/chat-scroll.js',
    'os/chat-ops.js','os/bridge.js','yw-files.js','os/Workspace.html','os/workspace.js','os/todo-core.js','os/todo-editor.css']
  const hashes=await page.evaluate(async({build,files})=>{
    const store=await caches.open('yw-shell-'+build),report=[]
    for(const path of files){
      const data=await store.match('/'+path)
      if(!data?.ok)throw Error('missing '+path)
      const hash=await crypto.subtle.digest('SHA-256',await data.arrayBuffer())
      report.push([...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join(''))
    }
    for(const entry of await store.keys())if(entry.url.includes('/api/core/find'))throw Error('cached result')
    return report
  },{build,files})
  for(const [i,file] of files.entries()){
    const actual=createHash('sha256').update(await readFile(new URL('../../'+file,import.meta.url))).digest('hex')
    assert.equal(hashes[i],actual,file)
  }
  assert.equal(await page.evaluate(async()=>typeof (await import('/os/work-editor.mjs')).createEditor),'function')
  assert.equal(await page.locator('#ywk-root,#ywk-css').count(),0,'Loading static code never opens a file')
  async function visit(group,q,title=q){
    const panel=await home(page)
    await panel.locator('.hl-btn[aria-label*="App"]').click()
    await panel.locator('.hl-choice[data-find='+group+']').click()
    await panel.locator('.hl-pane input').fill(q)
    await panel.locator('.hl-hit').filter({hasText:title}).first().click()
  }
  // Try a phonetic hit before any online dictionary read.
  await visit('roles','xiǎo hé','小禾')
  await frame(page,'LifeFile').locator('.lf-cv-n h2').filter({hasText:'小禾'}).waitFor()
  await visit('files','借閱')
  assert.equal(await frame(page,'Files').locator('#action textarea').inputValue(),'新書到館。')
  await restart()
  const task=frame(page,'Workspace').locator('.yw-td-editor[open]')
  await visit('tasks','預訂雜誌')
  assert.equal(await task.locator('textarea').inputValue(),'取第一期')
  await task.locator('textarea').fill('等第二期入館')
  await task.locator('.td-primary').click()
  await task.waitFor({state:'detached'})
  await page.evaluate(()=>__yuwenLocal.flush())
  await restart()
  await visit('tasks','預訂雜誌')
  assert.equal(await task.locator('textarea').inputValue(),'等第二期入館')
  await task.getByRole('button',{name:'取消',exact:true}).click()
  await task.waitFor({state:'detached'})
  await visit('messages','圖書館')
  await frame(page,'Main').locator('.xo-flash').filter({hasText:'圖書館'}).first().waitFor()
  await restart()
  const picker=await home(page)
  await picker.locator('.hl-btn[aria-label*="App"]').click()
  await picker.locator('.hl-choice[aria-pressed=true][data-find=apps]').waitFor()
  assert.equal(await picker.locator('.hl-pane input').inputValue(),'')
  assert.equal(await picker.locator('.hl-hit').count(),0)
  await picker.locator('.hl-close').click()
  // WebKit's socket-drop fixture shuts down the entire loopback server
  // while the system network indicator stays on. A browser-offline run
  // must still report false. The driver separately checks the listener.
  assert.equal(await page.evaluate(()=>navigator.onLine),process.env.OFFLINE_DROP_TEST==='1')
  return {verified:files.length}
}
