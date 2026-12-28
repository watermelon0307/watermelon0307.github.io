// A cached album must never send an old confirmation with a new account.
// This is the actual UI on a loopback origin, with a deferred local wallet.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const {browser,context,page,srv,base}=await localBrowser(undefined,[],{mobileTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const open='[data-a="buySpace"][data-sku="space-20"]'
const dialog='.sheet.on[role="dialog"]'
const count=()=>page.evaluate(()=>window.writes.length)
const toast=()=>page.locator('#al-toast').textContent()
const show=async()=>{
  await page.locator(open).evaluate(el=>{el.click();el.click()})
  await page.waitForSelector(dialog)
  assert.equal(await page.locator(dialog).count(),1)
}
const decide=async yes=>{
  await page.locator(dialog+' [data-x="'+Number(yes)+'"]').evaluate(el=>{el.click();el.click()})
  await page.waitForSelector(dialog,{state:'detached'})
}
const account=owner=>page.evaluate(owner=>{YWOfficial.accountId=owner},owner)

try {
  await context.addInitScript(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'profile-1'})))
  await page.goto(base+'/os/Album.html')
  await page.waitForFunction(()=>window.AL?.S.ready)
  await page.evaluate(()=>{
    window.writes=[]
    window.YWOfficial={signedIn:true,accountId:'alpha',
      spend(...args){return new Promise((ok,fail)=>writes.push({args,ok,fail}))}}
  })
  await page.locator('[data-a="tab"][data-t="manage"]').click()
  await page.waitForSelector(open)
  await show()
  await decide(false)
  assert.equal(await count(),0)
  await show()
  await account('beta')
  await decide(true)
  assert.equal(await count(),0)
  assert.match(await toast(),/帳號已變更/)

  await account('alpha')
  await show()
  await decide(true)
  await page.locator(open).evaluate(el=>el.click())
  assert.equal(await page.locator(dialog).count(),0)
  assert.equal(await count(),1)
  assert.deepEqual(await page.evaluate(()=>writes[0].args),['space','space-20',3000])
  await account('beta')
  await page.evaluate(()=>writes[0].ok({coins:123456,dup:true}))
  assert.doesNotMatch(await toast(),/123456|重複|已更新/)
  await account('alpha')
  await show()
  await decide(true)
  await page.evaluate(()=>writes[1].ok({coins:56789,dup:true}))
  assert.match(await toast(),/沒有重複扣款/)
  assert.doesNotMatch(await toast(),/56789/)

  // A retired frame stays invalid even if the same account logs back in.
  await show()
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
  await page.waitForSelector(dialog,{state:'detached'})
  await page.locator(open).evaluate(el=>el.click())
  await page.waitForTimeout(200)
  assert.equal(await page.locator(dialog).count(),0)
  assert.equal(await count(),2)
  assert.deepEqual(errors,[])
  console.log('PASS stale album confirmations, double taps, retired frames, late receipts')
} finally {
  await context.close()
  await browser.close()
  srv.close()
}
