// Loopback-only. Real account namespaces, prompt, abort and official fetch
// handling. No upstream identity, model, wallet or paid request.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {browser,srv,base,page}=await localBrowser({width:320,height:620})
const errors=[],calls=[]
page.on('pageerror',e=>errors.push(e.message))
try {
  await page.route('**/rc-confirmation', route=>route.fulfill({contentType:'text/html',body:`
    <!doctype html><meta charset="UTF-8"><meta name="viewport" content="width=device-width">
    <script>
      window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin,supabasePublishableKey:'test'}
      window.sign=id=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token:'test-'+id,user:{id}}))
      if(!localStorage.getItem('yowen_supabase_auth_v1')) sign('demoA')
    </script>
    <script src="/yw-idn.js"></script>
    <script src="/yw-len.js"></script>
    <script src="/yw-official.js"></script><body><button id="field">回到聊天</button>
    <script>
      window.jobs={}
      window.run=id=>{
        const controller=new AbortController()
        const job=jobs[id]={controller,phase:'waiting'}
        const body=JSON.stringify({warmth:{id,k:id==='other-task'?'angel':'chat',len:id==='unknown-length'?'missing':'daily'},messages:[{role:'user',content:'synthetic'}]})
        fetch(location.origin+'/functions/v1/llm/v1/chat/completions',{method:'POST',signal:controller.signal,
          headers:{'content-type':'application/json'},body}).then(r=>job.phase=r.status,e=>job.phase=e.name)
      }
    </script>
  `}))
  await page.route('**/functions/v1/llm/**',async route=>{
    const request=route.request()
    if(!request.url().endsWith('/chat/completions'))return route.fulfill({json:{}})
    const {id,len,pay}=request.postDataJSON().warmth
    calls.push([id,pay||'ask'])
    if(pay)return route.fulfill({json:{choices:[]}})
    const offer={rc:id==='wrong-price'?99:100,len:id==='wrong-mode'?'story':id==='unknown-length'?'daily':len,coins:id==='wrong-balance'?true:500}
    return route.fulfill({status:402,json:{error:{code:'quota'},warmth:{pay:offer}}})
  })
  await page.goto(base+'/rc-confirmation')
  const open=async id=>{
    await page.evaluate(k=>run(k),id)
    await page.locator('#ywl [data-l=once]').waitFor()
  }
  const result=async(id,value)=>{
    await page.waitForFunction(k=>jobs[k].phase!=='waiting',id,{timeout:4200})
    assert.equal(await page.evaluate(k=>jobs[k].phase,id),value,id)
  }
  const click=action=>page.locator('#ywl button[data-l='+action+']').click()
  const mode=()=>page.evaluate(()=>YWLen.modeFor())
  const closed=async()=>assert.equal(await page.locator('#ywl').count(),0)
  const fits=async()=>assert.equal(await page.locator('#ywl .sh').evaluate(el=>{
    const box=el.getBoundingClientRect()
    return box.left>=-1&&box.right<=innerWidth+1&&box.height<=innerHeight&&el.scrollWidth<=el.clientWidth+1
  }),true,'dialog fits phone width')
  await open('first')
  await page.locator('#ywl button[data-l=no]').waitFor()
  await fits()
  await page.evaluate(()=>{
    window.firstDialog=document.querySelector('#ywl')
    run('second')
  })
  await page.waitForFunction(()=>jobs.second.phase!=='waiting'||document.querySelector('#ywl')!==firstDialog)
  assert.equal(await page.evaluate(()=>document.querySelector('#ywl')===firstDialog),true,'The active approval stays with its request')
  await result('second',402)
  await page.locator('#ywl [data-l=once]').evaluate(b=>{b.click();b.click()})
  await result('first',200)
  await closed()
  assert.deepEqual(calls,[['first','ask'],['second','ask'],['first','once']])

  await open('aborted')
  await page.evaluate(()=>{
    const old=document.querySelector('#ywl [data-l="auto"]')
    jobs.aborted.controller.abort()
    old.click()
  })
  await result('aborted','AbortError')
  await closed()
  assert.equal(await mode(),'')
  await open('escape')
  await page.keyboard.press('Escape')
  await result('escape',402)
  await closed()

  await open('detached')
  await page.evaluate(()=>document.querySelector('#ywl').remove())
  await result('detached',402)
  await closed()
  assert.equal(await mode(),'')
  await open('replaced')
  await page.evaluate(()=>YWLen.sheet()&&null)
  await result('replaced',402)
  await fits()
  await click('x')
  for (const id of ['wrong-price','wrong-mode','wrong-balance','unknown-length','other-task']) {
    await page.evaluate(k=>run(k),id)
    await result(id,402)
    await closed()
  }
  await open('session')
  await click('auto')
  await result('session',200)
  assert.equal(await mode(),'auto')
  await page.evaluate(()=>YWLen.sheet()&&null)
  const confirm=page.locator('#ywl [data-k="warmth.len.confirm"]')
  assert.equal(await confirm.getAttribute('aria-checked'),'false')
  await confirm.click()
  assert.equal(await mode(),'')
  assert.match(await page.locator('#ywl [data-charge-mode]').textContent(),/先問/)
  await confirm.click()
  assert.equal(await mode(),'auto')
  assert.match(await page.locator('#ywl [data-charge-mode]').textContent(),/直接/)
  await click('x')
  await page.reload()
  assert.equal(await mode(),'auto')
  await page.evaluate(()=>sign('demoB'))
  assert.equal(await mode(),'','stale auth cannot grant a new account automatic charging')
  await page.reload()
  assert.equal(await mode(),'','account B has separate preferences')

  await open('change-owner')
  await page.evaluate(()=>{
    const old=document.querySelector('#ywl [data-l="auto"]')
    sign('demoA')
    old.click()
  })
  await result('change-owner',409)
  await closed()
  await page.reload()
  assert.equal(await mode(),'auto')
  await page.evaluate(()=>YWLen.sheet()&&null)
  await confirm.click()
  await click('x')
  assert.equal(await mode(),'')
  await page.evaluate(()=>sign('demoB'))
  await page.reload()
  assert.equal(await mode(),'','late click was never saved in B')
  await open('interrupted')
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
  await result('interrupted',402)
  await closed()
  assert.deepEqual(calls.filter(([,pay])=>pay!=='ask'),[['first','once'],['session','once']])
  assert.deepEqual(errors,[])
  console.log('✓ Account-scoped confirmation, competing offers, abort, stale clicks, price, settings, logout and no duplicate retries')
} finally {
  await browser.close()
  srv.close()
}
