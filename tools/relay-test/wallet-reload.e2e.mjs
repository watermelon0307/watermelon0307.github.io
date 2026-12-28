// Exercise tab recovery using the actual wallet client and an isolated,
// loopback-only server. Account labels and receipts exist only in this test.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const requests=[]
let mode='unknown'
async function serve(req,res,file){
  if(file==='wallet-test.html'){
    res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end(
      '<!doctype html><meta charset="utf-8"><script>window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin}</script><script src="/yw-official.js"></script>')
    return true
  }
  if(!file.startsWith('functions/'))return false
  const pack=req.url.endsWith('/qpack/buy')
  if(!pack&&!req.url.endsWith('/spend')){
    res.writeHead(200,{'Content-Type':'application/json'}).end('{"ready":false}')
    return true
  }
  assert.equal(req.method,'POST')
  let text=''
  for await(const chunk of req)text+=chunk
  const data=JSON.parse(text)
  requests.push({owner:req.headers.authorization,...data})
  const [status,body]=mode==='unknown'?[503,{code:'receipt_pending'}]:
    mode==='refuse'?[402,{error:'declined'}]:
    pack?[200,{ok:true,dup:mode==='repeat',sku:mode==='malformed'?'other':data.sku,n:10,pack:22,coins:99}]:
    [200,{ok:true,dup:mode==='repeat',code:'WTESTABC',title:'local',coins:99}]
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(body))
  return true
}
const {browser,context,page,srv,base}=await localBrowser(undefined,[],{serve})
const account=name=>page.evaluate(name=>localStorage.setItem('yowen_supabase_auth_v1',
  JSON.stringify({user:{id:name},access_token:'test-'+name})),name)
const attempt=()=>page.evaluate(()=>YWOfficial.spend('member','lite:month',1234).then(x=>x.dup,e=>e.message))
const slots=()=>page.evaluate(()=>Object.entries(sessionStorage).filter(([key])=>key.startsWith('yw.wallet.pending.')))
const reload=async()=>{
  const count=requests.length
  await page.reload()
  await page.evaluate(()=>{dispatchEvent(new Event('online'));dispatchEvent(new Event('pageshow'))})
  await page.waitForTimeout(200)
  assert.equal(requests.length,count,'restoring the tab cannot authorize a new write')
}
const shape=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
try {
  await page.goto(base+'/wallet-test.html')
  await account('alpha')
  const burst=await page.evaluate(async()=>{
    const list=Array.from({length:12},()=>YWOfficial.spend('member','lite:month',1234))
    const refusal=await YWOfficial.spend('member','lite:month',5678).catch(e=>e.message)
    const errors=await Promise.all(list.map(p=>p.catch(e=>e.message)))
    return [new Set(list).size,new Set(errors).size,errors[0],refusal]
  })
  assert.deepEqual(burst.slice(0,2),[1,1])
  assert.match(burst[2],/核對明細/)
  assert.match(burst[3],/尚在確認/)
  assert.equal(requests.length,1)
  const ref=requests[0].ref
  assert.match(ref,shape)
  const saved=await slots()
  assert.equal(saved.length,1)
  assert.match(saved[0][0],/^yw\.wallet\.pending\.v1\.[a-f0-9]{64}$/)
  assert.equal(saved[0][1],ref)
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('yw.wallet.pending.'))),false)

  // Another account cannot reuse or remove the first account's pending ID.
  await account('beta')
  await reload()
  mode='success'
  assert.equal(await attempt(),false)
  assert.notEqual(requests[1].ref,ref)
  assert.equal(requests[1].owner,'Bearer test-beta')
  assert.deepEqual(await slots(),saved)
  await account('alpha')
  await reload()
  mode='refuse'
  assert.equal(await attempt(),'declined')
  assert.deepEqual(requests[2],requests[0])
  assert.deepEqual(await slots(),saved)
  await reload()
  mode='repeat'
  assert.equal(await attempt(),true)
  assert.deepEqual(requests[3],requests[0])
  assert.deepEqual(await slots(),[])
  mode='refuse'
  assert.equal(await attempt(),'declined')
  assert.notEqual(requests[4].ref,ref)
  assert.deepEqual(await slots(),[])

  // Switching profiles while the slot is being identified must not post
  // the old profile's confirmation using the fresh profile's credential.
  const changed=await page.evaluate(async()=>{
    const result=YWOfficial.spend('member','lite:month',1234).catch(e=>e.message)
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'gamma'},access_token:'other'}))
    return result
  })
  assert.match(changed,/帳號已變更/)
  assert.equal(requests.length,5)
  assert.deepEqual(await slots(),[])

  // Losing storage does not disable in-memory deduplication.
  await page.evaluate(()=>{
    Object.defineProperty(window,'sessionStorage',{get(){throw new Error('unavailable')}})
    Object.defineProperty(window.crypto,'randomUUID',{value:undefined})
  })
  mode='unknown'
  assert.match(await attempt(),/核對明細/)
  assert.match(requests[5].ref,shape)
  mode='repeat'
  assert.equal(await attempt(),true)
  assert.deepEqual(requests[6],requests[5])
  await reload()
  requests.length=0
  mode='malformed'
  const pack=ref=>page.evaluate(ref=>YWOfficial.buyQpack('quota-test',ref).then(r=>r.dup,e=>e.message),ref)
  assert.match(await pack('bad ref?!'),/確認編號/)
  assert.equal(requests.length,0)
  assert.match(await pack(),/核對明細/)
  assert.equal((await slots()).length,1)
  assert.match(requests[0].ref,shape)
  // Different purposes and products cannot retrieve each other's IDs.
  mode='unknown'
  assert.match(await attempt(),/核對明細/)
  assert.notEqual(requests[1].ref,requests[0].ref)
  assert.equal((await slots()).length,2)
  await reload()
  mode='repeat'
  assert.equal(await pack('new-dialog'),true)
  assert.deepEqual(requests[2],requests[0])
  assert.equal((await slots()).length,1)
  assert.equal(await attempt(),true)
  assert.deepEqual(requests[3],requests[1])
  assert.deepEqual(await slots(),[])
  mode='success'
  assert.equal(await pack('legacy-ref-123'),false)
  assert.equal(requests[4].ref,'legacy-ref-123')
  assert.deepEqual(await slots(),[])
  console.log('PASS spend and pack confirmation, invalid receipt, reload, no automatic retry, profile isolation, private mode')
} finally {
  await context.close()
  await browser.close()
  srv.close()
}
