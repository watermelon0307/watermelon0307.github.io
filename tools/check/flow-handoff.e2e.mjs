// Disposable browser profiles, GoTrue, PostgREST, PG and the Deno Edge
// handler on loopback. Intercept the pinned host, never contact it.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const front = process.env.LOCAL_WEB_URL, api = process.env.LOCAL_SUPABASE_URL
for (const base of [front, api]) assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
const endpoint='/functions/v1/flow'
const workers=[], errors=[]
const shots=process.env.HANDOFF_SHOTS
// Handoff needs actual Auth sessions but no social profile or Link RPC.
async function account(nick) {
  const response=await fetch(api+'/auth/v1/signup',{
    method:'POST',redirect:'error',
    headers:{'content-type':'application/json',apikey:process.env.LOCAL_ANON_KEY},
    body:JSON.stringify({email:randomUUID()+'@example.invalid',password:randomUUID(),data:{nick}})
  })
  assert(response.ok,'Local account could not sign up')
  const session=await response.json()
  assert(session.access_token && session.user?.id,'Test Auth requires local email auto-confirm')
  return {session}
}
const first=await account('小滿')
const second=await account('小春')
const text='市場調查 12 筆 <img src=x onerror=alert(1)>'
const latch=()=>{
  let resolve
  const promise=new Promise(yes=>{resolve=yes})
  return {promise,resolve}
}
async function open(width, safari=false, user=first) {
  const browser = safari ? await webkit.launch() : await chromium.launch({executablePath:process.env.CHROMIUM_PATH || process.env.CHROME_PATH})
  workers.push(browser)
  const ctx = await browser.newContext({viewport:{width,height:844},isMobile:width<700,hasTouch:true,
    serviceWorkers:'block',locale:'zh-TW',reducedMotion:'reduce'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(14000)
  p.on('pageerror',e=>errors.push(e.name))
  p.on('dialog', d=>d.accept())
  const tag=(safari?'webkit':'chrome')+width
  const e=sel=>p.locator(sel)
  const btn=key=>e('[data-action="'+key+'"]:visible').first()
  const tap=key=>btn(key).tap()
  const wait=words=>e('#dialogbody').getByText(words,{exact:false}).filter({visible:true}).first().waitFor()
  const data={p,e,btn,tap,wait,log:[],lost:0,tag}
  data.size=async label=>{
    assert.ok(await p.evaluate(()=>{
      const dialog=document.querySelector('#modal')
      return document.documentElement.scrollWidth<=innerWidth && dialog.scrollWidth<=dialog.clientWidth+1
    }),tag+' overflow '+label)
    if(shots)await p.screenshot({path:join(shots,tag+'-'+label+'.png')})
  }
  await p.addInitScript(s=>{
    if(!localStorage.getItem('yowen_supabase_auth_v1'))
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(s))
  },user.session)
  await ctx.route('**/*',async route=>{
    const req=route.request(),path=new URL(req.url())
    if(path.origin===front)return route.continue()
    if(path.hostname!=='lsgxrixqabdtlabjqyuz.supabase.co'||path.pathname!==endpoint)return route.abort()
    if(req.method()!=='POST')return route.abort()
    const body=req.postDataJSON()
    const action=body.action
    const r=await fetch(api+endpoint,{method:'POST',redirect:'error',headers:{
      authorization:req.headers().authorization,origin:front,'content-type':'application/json',
      apikey:process.env.LOCAL_ANON_KEY
    },body:JSON.stringify(body)})
    const answer=await r.text()
    data.log.push({action,status:r.status})
    if(data.pause?.action===action){
      const pending=data.pause
      data.pause=null
      pending.seen.resolve()
      await pending.release.promise
    }
    if(action===data.lose && r.ok){
      data.lose=''
      data.lost++
      return route.abort('failed')
    }
    await route.fulfill({status:r.status,headers:{'Access-Control-Allow-Origin':front,'Cache-Control':'no-store',
      'content-type':'application/json'},body:answer})
  })
  await p.goto(front+'/os/Flow.html')
  await e('.node').first().waitFor()
  console.log('Flow client',tag,browser.version())
  return data
}
const enter=async u=>{await u.tap('more');await u.tap('cloud')}
const review=async u=>{await u.tap('cloudReview');await u.btn('cloudTake').waitFor()}
async function check(u){
  assert.equal(await u.e('#dialogbody img').count(),0)
  assert.ok(!await u.p.evaluate(()=>Object.entries(localStorage).some(([,v])=>v.includes('"lease"'))))
}
try {
  const a=await open(1024)
  await a.tap('publish')
  await a.p.waitForFunction(()=>document.querySelector('#saved').textContent.includes('v1'))
  await enter(a)
  await a.tap('cloudNew')
  await a.e('#cloudInput').fill(text)
  await a.e('#cloudPeriod').selectOption('1')
  await a.e('#cloudTimes').fill('3')
  await a.tap('cloudPreview')
  await a.tap('cloudSubmit')
  await a.tap('cloudPause')
  await a.btn('cloudReview').waitFor()
  await a.size('paused')
  const b=await open(390,!!(process.env.TABLE_WEBKIT || process.env.CHECK_WEBKIT==='1'))
  await b.p.evaluate(()=>{location.hash='tasks'})
  await b.e('#taskFind').waitFor()
  await b.tap('cloud')
  for(const user of [a,b])await review(user)
  await b.wait(text)
  await check(b)
  await b.wait('提前執行')
  await b.size('review')
  // Let the real server grant B a lease. Before delivering it, try A's
  // now-stale review, then recall the lease on the first device.
  const gate=b.pause={action:'take',seen:latch(),release:latch()}
  await b.tap('cloudTake')
  await gate.seen.promise
  await a.tap('cloudTake')
  await a.wait('無法確認接手狀態')
  assert.ok(a.log.some(r=>r.action==='take'&&r.status===409))
  await a.tap('cloud')
  await a.wait('收回接手')
  await a.tap('cloudPause')
  await a.btn('cloudReview').waitFor()
  gate.release.resolve()
  await b.wait('這次接手未交回結果')
  assert.ok(b.log.some(r=>r.action==='deviceFinish'&&r.status===409))
  console.log('Concurrent review rejected, recalled lease could not save')
  await b.tap('cloud')
  await review(b)
  b.lose='deviceFinish'
  await b.tap('cloudTake')
  await b.wait('雲端已確認一次結果')
  assert.equal(b.lost,1)
  assert.equal(b.log.filter(r=>r.action==='deviceFinish'&&r.status===200).length,1)
  await b.tap('cloudJournal')
  await b.wait('已交回結果')
  await b.wait('已完成 1 次 · 剩餘 2 次')
  await b.wait('裝置接手 2 次 · 完成 1 次')
  await b.size('trace')
  await b.e('[data-timing] summary').click()
  assert.match(await b.e('[data-timing]').textContent(),/裝置接手至完成/)
  assert.doesNotMatch(await b.e('[data-timing]').textContent(),/派送至雲端接收|到期至結果寫回|首次派送至重試成功|成功派送到接收/)
  await b.size('timing')
  if(!process.env.TABLE_WEBKIT && process.env.CHECK_WEBKIT!=='1'){
    const delivery=b.p.waitForEvent('download')
    await b.tap('cloudExport')
    const file=await delivery
    const raw=await readFile(await file.path(),'utf8')
    const receipt=JSON.parse(raw)
    assert.equal(receipt.format,'warmth.flow.receipt.v1')
    assert.equal(receipt.events.at(-1).event,'completed')
    const stats=b.p.waitForEvent('download')
    await b.tap('cloudTiming')
    const data=await readFile(await (await stats).path(),'utf8')
    const report=JSON.parse(data)
    assert.equal(report.format,'warmth.flow.timing.v1')
    assert.equal(report.counts.taken,2)
    assert.equal(report.counts.recalled,1)
    assert.equal(report.counts.deviceDone,1)
    assert.equal(report.counts.cloudDone,0)
    assert.equal(report.coverage,'complete')
    assert.equal(report.intervals.handoff.count,1)
    assert.equal(report.intervals.dueToResult.count,0)
    assert.equal(report.intervals.recovery.count,0)
    assert.doesNotMatch(data,/ticket|lease|receipt|payload|outputs|access_token|[0-9a-f]{8}-|T\d{2}:\d{2}:/)
    for(const key of [text,first.session.user.id,receipt.events.at(-1).receipt])assert.ok(!data.includes(key))
    for(const key of [text,first.session.user.id,'lease','ticket','payload','outputs','access_token'])assert.ok(!raw.includes(key))
  }
  assert.equal(await b.e('.cloudTrace li').count(),6)
  assert.ok(!(await b.e('.cloudTrace').textContent()).includes(text))
  await b.tap('cloud')
  await b.tap('cloudResult')
  await b.wait('由登入裝置回傳')
  await b.wait(text)
  await check(b)
  await b.size('result')
  await b.p.setViewportSize({width:320,height:710})
  await b.tap('cloud')
  await b.btn('cloudReview').waitFor()
  await b.size('narrow')
  console.log('One result despite lost delivery, private journal and actual locally computed outputs')
  await review(b)
  b.lose='take'
  await b.tap('cloudTake')
  await b.wait('仍在等待結果')
  assert.equal(b.lost,2)
  await a.tap('cloud')
  await a.wait('收回接手')
  await a.tap('cloudPause')
  await a.btn('cloudResume').waitFor()
  await a.tap('cloudResume')
  await a.btn('cloudPause').waitFor()
  await a.tap('cloudCancel')
  await a.btn('cloudErase').waitFor()
  await a.p.reload()
  await a.e('.node').first().waitFor()
  await enter(a)
  await a.wait('已取消')
  await a.tap('cloudJournal')
  await a.wait('已完成 1 次 · 剩餘 2 次')
  await a.tap('cloud')
  await a.tap('cloudErase')
  await a.wait('目前沒有雲端任務')
  await b.tap('cloud')
  await b.wait('目前沒有雲端任務')
  // Delayed private response after switching accounts must not reopen
  // a modal or leave the previous input visible to another identity.
  await a.tap('cloudProbe')
  await a.tap('cloudSubmit')
  await a.tap('cloudPause')
  await b.tap('cloud')
  await b.btn('cloudReview').waitFor()
  const late=b.pause={action:'review',seen:latch(),release:latch()}
  await b.tap('cloudReview')
  await late.seen.promise
  await b.p.evaluate(s=>{
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(s))
    window.dispatchEvent(new StorageEvent('storage',{key:'yowen_supabase_auth_v1'}))
  },second.session)
  late.release.resolve()
  await b.e('#modal[open]').waitFor({state:'detached'})
  assert.equal((await b.e('#dialogbody').textContent()).trim(),'')
  await b.p.reload()
  await b.e('.node').first().waitFor()
  assert.ok(await b.p.evaluate(id=>window.WMCP.owner()===id,second.session.user.id))
  // The stand-alone #tasks route intentionally survives reload.
  await b.e('#taskFind').waitFor()
  await b.tap('cloud')
  await b.wait('目前沒有雲端任務')
  assert.equal(await b.btn('cloudTake').count(),0)
  assert.deepEqual(errors,[])
  console.log('Lost claim, recall, cloud resume, cancellation, reload, clearance and account retirement passed')
} finally {await Promise.allSettled(workers.map(w=>w.close()))}
