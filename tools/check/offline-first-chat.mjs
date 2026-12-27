// Visit the actual entry before updating. Cold users should not have to
// download the entire room during installation.
import assert from 'node:assert/strict'
export async function prepare(page) {
  assert.ok(await page.evaluate(()=>YWTutorial.startChat({restart:true})))
  const frame=page.frameLocator('.wos-win.top.ready iframe[src*="FirstChat.dc.html"]')
  await frame.locator('.cr-send').click()
  await frame.locator('.fc-reveal').click()
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.local.first-chat')).done===1)
  await frame.locator('.fc-skip').click()
  await page.waitForFunction(()=>WarmthOS.current==='Home' && !document.querySelector('iframe[src*="FirstChat"]'))
}
export async function verify(page) {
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
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
  assert.ok(await page.evaluate(()=>YWTutorial.startChat()))
  const frame=page.frameLocator('.wos-win.top.ready iframe[src*="FirstChat.dc.html"]')
  await frame.locator('.cr-send').waitFor()
  assert.equal(await frame.locator('.cr-mine').count(),1)
  assert.ok((await frame.locator('.cr-who-s').textContent()).includes('2/9'))
  await frame.locator('.cr-send').click()
  await frame.locator('.fc-reveal').click()
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.local.first-chat')).done===2)
  await frame.locator('.fc-skip').click()
  await page.waitForFunction(()=>WarmthOS.current==='Home' && !document.querySelector('iframe[src*="FirstChat"]'))
  assert.deepEqual(await state(),before)
}
