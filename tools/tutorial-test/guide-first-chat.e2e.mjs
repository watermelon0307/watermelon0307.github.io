import assert from 'node:assert/strict'
import { localBrowser } from '../check/browser-fixture.mjs'
import { historyKey, version } from '../../os/onboarding/engine.mjs'
const { page, browser, base, srv } = await localBrowser({ width:320, height:680 }, [], { mobileTouch:true })
const errors = []
page.on('pageerror', (e) => errors.push([e.message, e.stack]))
await page.addInitScript((currentVersion) => {
  // The public settings script preserves an existing config. WebKit may
  // reuse the empty frame's global, so avoid a non-configurable accessor.
  window.YOWEN_AUTH_CONFIG = {}
  if (window !== top) return
  for (const key of ['warmth.intro.v2', 'warmth.intro.seen', 'warmth.beta.welcome.v1'])
    localStorage.setItem(key, '1')
  localStorage.setItem('warmth.intro.guide.v1', 'COMPLETED')
  localStorage.setItem('warmth.create.auto', 'off')
  localStorage.setItem('warmth.local.guide.progress', JSON.stringify({ seenVersion: currentVersion }))
  localStorage.setItem('warmth.lang', 'zh-Hant')
  localStorage.setItem('yowen_session', JSON.stringify({ id: 'local_guide', login: 'tester', nick: '測試' }))
  sessionStorage.setItem('warmth.intro.session', '1')
  sessionStorage.setItem(
    'warmth.intro.guide.transfer',
    JSON.stringify({ ids: ['quick.home'], hints: true, at: Date.now() }),
  )
}, version)
const frame = () => page.frameLocator('.wos-win.top.ready iframe')
const waitForApp = (name) =>
  page.waitForFunction(
    (app) =>
      window.WarmthOS?.current === app && document.querySelector('.wos-win.top.ready')?.dataset.page === app,
    name,
    { timeout: 30000 },
  )
const guide = () => page.evaluate((key)=>localStorage.getItem(key),historyKey)
const cursor = () => page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.local.first-chat') || 'null'))
const guideRow = () => frame().locator('[data-do="firstChat"]:visible')
const turn = async (i) => {
  await waitForApp('FirstChat')
  await frame().locator('#draft').waitFor()
  const state=await frame().locator('#draft').evaluate((el,i)=>({
    text:el.value,expected:JSON.parse(el.ownerDocument.getElementById('lesson-script').textContent).locales['zh-Hant'].lines[i][0],
    readOnly:el.readOnly
  }),i)
  assert.equal(state.text,state.expected)
  assert.equal(state.readOnly,true)
}
try{
  await page.goto(base+'/index.html?from=intro')
  await waitForApp('Home')
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#help'))
  await waitForApp('Settings')
  await frame().locator('[data-wos=onboarding]').click()
  await waitForApp('Onboarding')
  await frame().locator('#search').waitFor()
  assert.equal(await guideRow().count(),1,'signed-in guide has a fixed-chat shortcut')
  assert.match(await guideRow().innerText(),/新手聊天教學/)
  for(const [lang,title] of [['en','Chat tutorial'],['ja','チャット入門'],['ko','채팅 튜토리얼'],
    ['zh-Hans','新手聊天教学'],['zh-Hant','新手聊天教學']]) {
    await frame().locator('[data-do=lang]').click()
    await frame().locator('[data-do="language:'+lang+'"]').click()
    await guideRow().getByText(title,{exact:true}).waitFor()
    assert.equal(await guideRow().evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,lang)
  }
  await frame().locator('#search').fill('新手聊天')
  assert.equal(await guideRow().count(),1)
  const before=await guide()
  assert.equal(await cursor(),null)
  await guideRow().click()
  await turn(0)
  await frame().locator('.cr-send').click()
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.local.first-chat')||'{}').done===1)
  await frame().locator('.cr-back').click()
  await waitForApp('Onboarding')
  assert.equal(await guide(),before,'the chat lesson never counts as a guide task')
  await frame().locator('#search').fill('')
  await guideRow().click()
  await turn(1)
  assert.equal((await cursor()).done,1)
  await frame().locator('.fc-skip').click()
  await waitForApp('Home')
  assert.deepEqual(errors,[])
  console.log('PASS guide shortcut, search, read-only script, back, resume and skip to Home')
}finally{
  await browser.close()
  srv.close()
}
