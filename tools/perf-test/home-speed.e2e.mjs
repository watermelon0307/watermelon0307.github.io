// Optional local stress check. Two deliberate pauses in a disposable
// browser make the first screen slower than the normal eight-frame probe.
// No production timer, model, real account, request or device is modified.
import assert from 'node:assert/strict'
import { withAngel } from '../check/angel-fixture.mjs'

const width=Number(process.env.FIND_WIDTH||820)
await withAngel(async page=>{
  await page.waitForFunction(()=>window.homeSample?.frames===2,null,{timeout:30000})
  const alreadyLight=await page.evaluate(()=>window.homeSample.alreadyLight)
  if (!alreadyLight) {
    try {
      await page.waitForFunction(()=>WarmthFluid.snapshot().frame?.n>=1 &&
        WarmthFluid.policy.adaptive && !WarmthFluid.policy.preload,null,{timeout:12000})
    } catch (error) {
      console.log('Home observation',await page.evaluate(()=>({
        frame:WarmthFluid.snapshot().frame, policy:WarmthFluid.policy,
        first:window.homeSample, hidden:document.hidden
      })))
      throw error
    }
  }
  const proof=await page.evaluate(()=>{
    const {frame,over50}=WarmthFluid.snapshot(), {config,policy}=WarmthFluid
    return { ...window.homeSample, frame, over50, mode:config.mode, glass:config.glass, light:policy.light,
      setting:localStorage.getItem('warmth.fluid.v1'),
      frameDocument:document.querySelector('.wos-win.top[data-page="Home"] iframe')
        .contentDocument.documentElement.hasAttribute('data-fluid-lite') }
  })
  assert.equal(proof.setting,null)
  assert.equal(proof.mode,'balanced')
  assert.equal(proof.glass,true)
  assert.equal(proof.light,true)
  if (process.env.HOME_STILL==='1') assert.equal(proof.alreadyLight,false,'start with regular compositing')
  if (alreadyLight) {
    assert.ok(proof.software || proof.limitedDevice, JSON.stringify(proof))
    assert.ok(await page.evaluate(()=>WarmthFluid.policy.adaptive && !WarmthFluid.policy.preload))
  }
  assert.equal(proof.frameDocument,true)
  // The interval from requesting the first frame to painting it is
  // excluded from frame.n. It can still be one of the two long waits.
  assert.ok(proof.blocked>=1900, JSON.stringify(proof))
  if (!alreadyLight) assert.ok(proof.frame.n<8 && proof.over50>=Math.min(2,proof.frame.n),JSON.stringify(proof))
  const home=page.frameLocator('.wos-win.top[data-page="Home"] iframe').first()
  const started=Date.now()
  await home.locator('.hl-btn[aria-label*="App"]').click()
  await home.locator('.hl-choice[data-find=tasks]').waitFor()
  const shown=Date.now()-started
  assert.equal(await page.evaluate(()=>sim.calls),0)
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.fluid.v1')),null)
  console.log('✓ Session light policy, search opened, no performance preference write',
    JSON.stringify({width,shown,alreadyLight,frame:proof.frame}))
},{width,height:844},async page=>{
  await page.addInitScript(still=>{
    if(window!==top)return
    if(still)localStorage.setItem('warmth.livewall','off')
    document.addEventListener('wos:home-ready',()=>{
      window.homeSample={frames:0,blocked:0,alreadyLight:WarmthFluid.policy.adaptive,
        software:WarmthFluid.policy.software,
        limitedDevice:navigator.hardwareConcurrency<=2||navigator.deviceMemory<=2}
      // Use the browser's real frame clock. Keep the pauses in this test.
      const pause=()=>{
        const start=performance.now()
        while(performance.now()-start<950) {}
        window.homeSample.blocked+=performance.now()-start
        if(++window.homeSample.frames<2)requestAnimationFrame(pause)
      }
      requestAnimationFrame(pause)
    },{once:true})
  },process.env.HOME_STILL==='1')
})
