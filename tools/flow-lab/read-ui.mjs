// Read the journal through the existing Flow UI. Route only the two
// regular read operations to this process's disposable loopback server.
import { readFileSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { localBrowser } from '../check/browser-fixture.mjs'

const { api, anon, identity, job, expected, mine, observed } = JSON.parse(readFileSync(0,'utf8'))
assert.match(api,/^http:\/\/127\.0\.0\.1:\d+$/)
assert.match(job,/^[a-f0-9-]{36}$/)
const wk=process.env.CHECK_WEBKIT==='1'
const width=Number(process.env.FLOW_LAB_WIDTH || 390)
assert([320,390,768,1280].includes(width))
const { page,context,browser,base,srv }=await localBrowser({width,height:844},[],{mobileTouch:width<700})
const errors=[],actions=[],batch={ enabled:false, read:[] }
page.on('pageerror',e=>errors.push(e.name))
page.setDefaultTimeout(20000)
const snapshots=process.env.FLOW_LAB_SHOTS
const press=control=>width<700 ? control.tap() : control.click()
const button=key=>page.locator('[data-action="'+key+'"]:visible').first()
async function inspect(label){
  const fits=await page.evaluate(()=>{
    const dialog=document.querySelector('#modal')
    return document.documentElement.scrollWidth<=innerWidth && dialog.scrollWidth<=dialog.clientWidth+1
  })
  assert(fits,'Horizontal overflow in '+label)
  if(snapshots){
    await mkdir(snapshots,{recursive:true})
    await page.screenshot({path:join(snapshots,label+'.png'),animations:'disabled',scale:'css'})
  }
}
try{
  await context.unrouteAll({behavior:'wait'})
  await context.route('**/*',async route=>{
    const request=route.request()
    const path=new URL(request.url())
    if(path.origin===base)return route.continue()
    if(request.method()!=='POST'||path.href!=='https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/flow')
      return route.abort()
    const body=request.postDataJSON()
    if(!['list','journal'].includes(body.action)||body.action==='journal'&&!(batch.enabled?mine.includes(body.id):body.id===job)){
      errors.push('Unexpected action')
      return route.abort()
    }
    const gate = batch.mode
    if(body.action==='journal' && batch.enabled) batch.read.push(body.id)
    const response=await fetch(api+path.pathname,{
      method:'POST',redirect:'error',headers:{'content-type':'application/json',
        authorization:request.headers().authorization,apikey:anon},body:JSON.stringify(body)
    })
    actions.push(body.action)
    if(!response.ok)errors.push('Unexpected status '+response.status)
    if (gate && body.action==='journal') {
      if(gate.fail) return route.abort().catch(()=>{})
      await gate.pause
    }
    return route.fulfill({status:response.status,body:await response.text(),headers:{
      'access-control-allow-origin':base,'cache-control':'no-store','content-type':'application/json'
    }}).catch(e=>{if(!gate)throw e})
  })
  await page.addInitScript(session=>{
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(session))
  },identity)
  await page.goto(base+'/os/Flow.html#tasks')
  await page.locator('#taskFind').waitFor()
  await button('cloud').scrollIntoViewIfNeeded()
  await inspect('tasks')
  await press(button('cloud'))
  const selected=page.locator('[data-action="cloudJournal"][data-id="'+job+'"]')
  await selected.waitFor()
  const displayed=await page.locator('[data-action="cloudJournal"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id))
  assert(displayed.length===mine.length&&displayed.every(id=>mine.includes(id)),'Incorrect account scope')
  await selected.evaluate(node=>node.closest('.cloudTask').scrollIntoView({block:'center',behavior:'instant'}))
  await inspect('cloud')
  await press(selected)
  const section=page.locator('#dialogbody [data-timing]')
  await section.waitFor()
  await inspect('trace')
  await press(section.locator('summary'))
  const trace=page.locator('.cloudTrace li')
  assert.equal(await trace.count(),expected.actions)
  const stats=await section.innerText()
  const phases=section.locator('[data-breakdown]')
  const detail=await phases.innerText()
  assert.match(detail,/這次排程 · 共/)
  assert.match(detail,/等待首次派送.*成功派送到接收.*接收到寫回結果/s)
  if(expected.retried)assert.match(detail,/先前嘗試與等待重試（1 次）/)
  else assert.doesNotMatch(detail,/先前嘗試/)
  await phases.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}))
  assert.match(stats,/到期至結果寫回/)
  assert.doesNotMatch(stats,/裝置接手至完成/)
  assert.match(await trace.first().innerText(),/到期至結果寫回/)
  if(expected.retried){
    assert.match(stats,/首次派送至重試成功/)
    assert.match(await trace.first().innerText(),/首次派送至重試成功/)
  }else assert.doesNotMatch(stats,/首次派送至重試成功/)
  await inspect('summary')
  const download=button('cloudTiming')
  await download.scrollIntoViewIfNeeded()
  await inspect('timing')
  if(!wk){
    const saving=page.waitForEvent('download')
    await press(download)
    const file=await saving
    const text=await readFile(await file.path(),'utf8')
    const report=JSON.parse(text)
    assert.equal(report.format,'warmth.flow.timing.v1')
    assert.equal(report.coverage,'complete')
    assert.equal(report.counts.cloudDone,1)
    assert.equal(report.counts.retry,+expected.retried)
    assert.equal(report.intervals.dueToResult.count,1)
    assert.equal(report.intervals.dueToResult.maxMs,expected.ms)
    assert.equal(report.intervals.recovery.count,+expected.retried)
    assert.equal(report.intervals.recovery.maxMs,expected.recovery)
    assert.doesNotMatch(text,/ticket|lease|receipt|payload|outputs|access_token|[0-9a-f]{8}-|T\d{2}:\d{2}:/)
    for(const privateValue of [identity.user.id,identity.access_token,job,'Clock check','校時練習'])
      assert(!text.includes(privateValue),'Private value in download')
    await file.delete()
  }
  await trace.nth(Math.min(1,expected.actions-1)).evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}))
  await inspect('steps')
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
  await section.waitFor({state:'detached'})
  assert.deepEqual(actions,['list','journal'])
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chromium',width,'account scope, summary, event labels, account exit',
    wk?'':'and downloaded timings')
  if(process.env.FLOW_LAB_COMPARE==='1'){
    batch.enabled=true
    const { checkComparison }=await import('./compare-ui.mjs')
    await checkComparison({page,inspect,press,button,mine,observed,batch,actions,errors,wk,job})
  }
  if(process.env.FLOW_LAB_HANDOFF==='1'){
    await context.close()
    Object.assign(process.env,{LOCAL_WEB_URL:base,LOCAL_SUPABASE_URL:api,LOCAL_ANON_KEY:anon})
    await import('../check/flow-handoff.e2e.mjs')
  }
}finally{
  await browser.close()
  srv.close()
}
