// Loopback-only official fetch, real SSE parser, replay and device-local receipts.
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
    <script src="/yw-official.js"></script><body></body>
  `}))
  await page.route('**/functions/v1/llm/**',async route=>{
    const req=route.request()
    if (!req.url().endsWith('/chat/completions'))return route.fulfill({json:{}})
    calls.push([req.headers(),req.postData()])
    const {id}=req.postDataJSON().warmth
    const tail=id==='t_alpha~0'?'27 973':id==='t_beta~0'?'43 930':
      id==='t_alpha~1'?'37 893':id==='t_bad~0'?'9999 0':'29 864'
    const stream=id!=='t_gamma~0'
    return route.fulfill({headers:{
      'cache-control':'no-store','x-warmth-cat':'chat','x-warmth-used':'2','x-warmth-limit':'5',
      'x-warmth-cost':'1','x-warmth-rc':stream?'100':'29',
      'content-type':stream?'text/event-stream; charset=utf-8':'application/json'
    },body:stream?'data: [DONE]\n\n: warmth-rc '+tail+'\n\n':'{"choices":[]}'})
  })
  await page.goto(base+'/rc-confirmation')
  const outcome=await page.evaluate(async()=>{
    const events=[],receipts=[]
    addEventListener('yw-len-receipt',e=>receipts.push([e.detail.conversation,e.detail.rc]))
    addEventListener('yw-len-paid',e=>events.push([e.detail.conversation||'',e.detail.rc]))
    const start=(id,room)=>fetch(location.origin+'/functions/v1/llm/v1/chat/completions',{
      method:'POST',ywLocalRoom:room,headers:{'content-type':'application/json'},
      body:JSON.stringify({warmth:{id,k:'chat',len:'daily'},messages:[{role:'user',content:'test'}]})
    })
    localStorage.setItem('warmth.rc.log','[[123,77]]')
    const a=await start('t_alpha~0','room-private-alpha')
    await (await start('t_beta~0','room-private-beta')).text()
    await a.text()
    for (const [id,conv] of [['t_beta~0','beta'],['t_alpha~1','alpha'],['t_gamma~0','gamma'],
                             ['t_bad~0','bad'],['t_other~0','']])
      await (await start(id,conv?'room-private-'+conv:'')).text()
    if(!YWLen.chargeFor) return {events}
    const amounts=['alpha','beta','gamma','bad','other'].map(x=>YWLen.chargeFor('room-private-'+x,'t_'+x,0))
    return {events,receipts,amounts,version:YWLen.chargeFor('room-private-alpha','t_alpha',1),
      wrong:YWLen.chargeFor('room-private-beta','t_alpha',0),log:JSON.parse(localStorage.getItem('warmth.rc.log'))}
  })
  assert.equal(calls.length,7)
  assert.equal(JSON.stringify(calls).includes('room-private'),false,'local room leaked into a model request')
  assert.deepEqual(outcome.amounts,[27,43,29,null,null])
  assert.deepEqual(outcome.receipts,[['room-private-beta',43],['room-private-alpha',27],['room-private-alpha',37],['room-private-gamma',29]])
  assert.equal(outcome.version,37)
  assert.equal(outcome.wrong,null)
  assert.deepEqual(outcome.events,[['room-private-beta',43],['room-private-alpha',37],['room-private-gamma',29],['',29]])
  assert.deepEqual(outcome.log[0],[123,77])
  assert.equal(outcome.log.length,5)
  assert.deepEqual(errors,[])
  console.log('PASS scoped local receipts, SSE reordering, replay, non-stream, variant, no room metadata on wire')
} finally {
  await browser.close()
  srv.close()
}
