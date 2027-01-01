// Visit the actual entry before updating. Cold users should not have to
// download the entire room during installation.
import assert from 'node:assert/strict'
export async function prepare(page) {
  assert.ok(await page.evaluate(()=>YWTutorial.startChat({restart:true})))
  const frame=page.frameLocator('.wos-win.top.ready iframe[src*="FirstChat.dc.html"]')
  if (process.env.OFFLINE_LESSON_PENDING==='1') {
    // Leave in the same task, before the 300 ms typing indicator finishes.
    const prior=await frame.locator('.cr-send').evaluate(el=>{
      el.click()
      document.querySelector('.fc-skip').click()
      const {done,pending,skipped}=JSON.parse(localStorage.getItem('warmth.local.first-chat'))
      return {done,pending,skipped}
    })
    assert.deepEqual(prior,{done:0,pending:true,skipped:true})
  } else {
    await frame.locator('.cr-send').click()
    // The dedicated first-chat test exercises tap-to-reveal. Let the
    // stream finish here, since an automatic reply can finish between
    // WebKit's visibility check and the synthetic tap on a busy device.
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.local.first-chat')).done===1)
    assert.equal(await frame.locator('.cr-mine').count(),1)
    assert.ok((await frame.locator('.cr-who-s').textContent()).includes('2/9'))
    await frame.locator('.fc-skip').click()
  }
  await page.waitForFunction(()=>WarmthOS.current==='Home' && !document.querySelector('iframe[src*="FirstChat"]'))
}
export async function verify(page,online=false) {
  const state=()=>page.evaluate(()=>{
    const db=YWVecMemApp.db
    return {
      rooms:db.get('SELECT count(*) AS n FROM conversations').n,
      roles:db.get('SELECT count(*) AS n FROM characters').n,
      messages:db.get('SELECT count(*) AS n FROM messages').n,
      last:db.get("SELECT content FROM messages WHERE id='offline_msg'").content,
      wallet:[localStorage.getItem('warmth.coins'),localStorage.getItem('warmth.coinlog')]
    }
  })
  const before=await state()
  assert.equal(await page.evaluate(()=>navigator.onLine),online)
  assert.ok(await page.evaluate(()=>YWTutorial.startChat()))
  const frame=page.frameLocator('.wos-win.top.ready iframe[src*="FirstChat.dc.html"]')
  await frame.locator('.cr-send').waitFor()
  assert.equal(await frame.locator('.cr-mine').count(),1)
  const version=await frame.locator('#lesson-script').evaluate(el=>JSON.parse(el.textContent).version)
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.local.first-chat')))
  assert.deepEqual([saved.version,saved.done,saved.pending],[version,1,false])
  assert.ok((await frame.locator('.cr-who-s').textContent()).includes('2/9'))
  await frame.locator('.cr-send').click()
  // Exercise a complete offline reply, including the final autosave.
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.local.first-chat')).done===2)
  assert.equal(await frame.locator('.cr-mine').count(),2)
  assert.ok((await frame.locator('.cr-who-s').textContent()).includes('3/9'))
  await frame.locator('.fc-skip').click()
  await page.waitForFunction(()=>WarmthOS.current==='Home' && !document.querySelector('iframe[src*="FirstChat"]'))
  await page.evaluate(()=>WarmthOS.installGuide())
  const popup=page.locator('.wos-install:not(.off)')
  await popup.locator('[data-app-mark]').waitFor()
  await page.waitForFunction(()=>document.querySelector('.wos-install:not(.off) img')?.naturalWidth>0)
  if(!online){
    const icon=await popup.locator('img').evaluate(img=>[new URL(img.src).pathname,img.naturalWidth])
    assert.deepEqual(icon,['/icons/icon-96.png',96])
  }
  await popup.locator('.wos-inst-done').click()
  await popup.waitFor({state:'detached'})
  assert.deepEqual(await state(),before)
}
