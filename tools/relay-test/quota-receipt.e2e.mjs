// Two real fetch streams and a partially parsed GET at a loopback origin.
// No gateway, provider, external account or payment service is contacted.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const reads=[],chats=[],bad=[],errors=[]
const quota=(tier,chat)=>JSON.stringify({tier,used:{chat},limits:{chat:100,ownApi:true}})
const json={'content-type':'application/json','cache-control':'no-store'}
async function serve(req,res,file) {
  if(file==='receipt.html') {
    res.writeHead(200,{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}).end(
      '<!doctype html><meta charset="utf-8"><script>window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin}</script><script src="/yw-official.js"></script>')
    return true
  }
  if(!file.startsWith('functions/'))return false
  if(req.method==='GET' && file.endsWith('/quota')) {
    reads.push(res)
    res.writeHead(200,json)
    if(reads.length===1)res.write(quota('outdated',3).slice(0,-1))
    else res.end(quota('current',7))
    return true
  }
  if(req.method==='POST' && file.endsWith('/v1/chat/completions')) {
    for await (const _ of req) { /* consume only the fixture request */ }
    chats.push(res)
    const coin=chats.length>1
    res.writeHead(200,{
      'cache-control':'no-store','content-type':'text/event-stream; charset=utf-8',
      'x-warmth-cat':'chat','x-warmth-used':'10','x-warmth-limit':'100','x-warmth-cost':'5',
      ...(coin?{'x-warmth-rc':'100'}:{'x-warmth-settle':'1'})
    })
    // Enough legal SSE padding to avoid coalescing the first packet.
    res.write('data: hello\n\n: '+' '.repeat(8192)+'\n\n')
    return true
  }
  if(req.method!=='GET')bad.push([req.method,file])
  res.writeHead(200,json).end('{"ready":false}')
  return true
}
const {browser,context,page,srv,base}=await localBrowser(undefined,[],{serve})
page.on('pageerror',e=>errors.push(e.message))
try {
  await page.goto(base+'/receipt.html')
  const headers=page.waitForResponse(r=>r.url().endsWith('/quota'))
  assert.equal(await page.evaluate(()=>{
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'one'},access_token:'fixture-token'}))
    window.events={paid:[],reread:0,pending:0,quota:[]}
    window.YWLen={paid(rc,coins){
      events.paid.push([rc,coins])
      dispatchEvent(new CustomEvent('yw-len-paid',{detail:{rc,coins}}))
    }}
    addEventListener('yw-official-wallet-updated',e=>{if(e.detail===null)events.reread++})
    addEventListener('yw-official-settlement-pending',()=>events.pending++)
    const before=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k==='warmth.membership.v1')events.quota.push(JSON.parse(v).tier)
      return before.call(this,k,v)
    }
    window.output=[]
    window.readers=[]
    window.start=async()=>{
      const r=await fetch(YWOfficial.base+'/v1/chat/completions',{method:'POST',body:'{}'})
      const reader=r.body.getReader()
      readers.push(reader)
      const b=await reader.read()
      output.push(new TextDecoder().decode(b.value))
      return r.ok && !b.done && output.at(-1).startsWith('data: hello')
    }
    window.finish=async n=>{
      for(;;){
        const b=await readers[n].read()
        if(b.done)break
        output[n]+=new TextDecoder().decode(b.value)
      }
      return output[n].trimEnd().split('\n').pop()
    }
    const promises=Array.from({length:32},()=>YWOfficial.quota(true))
    window.group=Promise.all(promises).then(rows=>rows.map(r=>r.used.chat),e=>e.message)
    return new Set(promises).size
  }),1)
  await headers
  assert.equal(reads.length,1)
  assert.equal(await page.evaluate(()=>start()),true)
  chats[0].write(': warmth-pt')
  chats[0].end('s 2 3 day\n\n')
  assert.equal(await page.evaluate(()=>finish(0)),': warmth-pts 2 3 day')
  assert.equal(await page.evaluate(()=>YWOfficial.usage.used),7)
  reads[0].end('}')
  assert.deepEqual(await page.evaluate(()=>group),Array(32).fill(7))
  assert.equal(reads.length,2)
  assert.deepEqual(await page.evaluate(()=>events.quota),['current'])
  assert.equal(await page.evaluate(()=>start()),true)
  assert.equal(await page.evaluate(()=>start()),true)
  chats[2].end(': warmth-rc 40 920\n\n')
  assert.equal(await page.evaluate(()=>finish(2)),': warmth-rc 40 920')
  chats[1].end(': warmth-rc 35 955\n\n')
  assert.equal(await page.evaluate(()=>finish(1)),': warmth-rc 35 955')
  assert.deepEqual(await page.evaluate(()=>events),{paid:[[40,920]],reread:1,pending:0,quota:['current']})
  assert.equal(await page.evaluate(()=>start()),true)
  await page.evaluate(()=>readers[3].cancel('stop'))
  await page.waitForFunction(()=>events.pending===1)
  assert.equal(await page.evaluate(()=>start()),true)
  chats[4].destroy()
  assert.equal(await page.evaluate(()=>finish(4).then(()=>false,()=>true)),true)
  await page.waitForFunction(()=>events.pending===2)
  assert.equal(await page.evaluate(()=>start()),true)
  await page.evaluate(()=>{
    localStorage.removeItem('yowen_supabase_auth_v1')
    document.dispatchEvent(new Event('yowen:logout'))
  })
  chats[5].end(': warmth-rc 34 886\n\n')
  await page.evaluate(()=>finish(5))
  assert.deepEqual(await page.evaluate(()=>events),{paid:[[40,920]],reread:1,pending:2,quota:['current']})
  assert.deepEqual([chats.length,reads.length,bad,errors],[6,2,[],[]])
  console.log('PASS quota readers 32, GETs 2, first chunk, reverse receipts, stop, network failure and logout, 6 explicit POSTs only')
} finally {
  for(const r of [...reads,...chats])if(!r.writableEnded)r.destroy()
  await context.close()
  await browser.close()
  srv.close()
}
