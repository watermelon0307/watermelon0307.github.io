// Exercise the browser's own connectivity events and fetch implementation.
// Two loopback origins, no credentials and no inference or account requests.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'

const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
const wk=process.env.HEALTH_ENGINE==='webkit'
const code=await readFile(new URL('../../yw-official.js',import.meta.url))
const servers=[],seen=[],blocked=[],errors=[]
async function listen(handler){
  const server=createServer(handler)
  servers.push(server)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return 'http://127.0.0.1:'+server.address().port
}
let hold=false,version=1
const base=await listen((req,res)=>{
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey',
    'content-type':'application/json','cache-control':'no-store'}
  if(req.method==='OPTIONS')return res.writeHead(204,headers).end()
  if(req.method!=='GET'||req.url!=='/functions/v1/llm'||req.headers.authorization||req.headers.cookie){
    errors.push('unexpected service request')
    return res.writeHead(403,headers).end('{}')
  }
  seen.push(version)
  const body=JSON.stringify({ready:true,ok:true,v:version})
  const result=()=>res.writeHead(200,headers).end(body)
  if(hold)blocked.push(result)
  else result()
})
const pageHost=await listen((req,res)=>{
  if(req.url==='/yw-official.js')return res.writeHead(200,{'content-type':'text/javascript'}).end(code)
  if(req.url!=='/')return res.writeHead(204).end()
  res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'})
  res.end('<!doctype html><meta charset="utf-8"><script>window.YOWEN_AUTH_CONFIG='+JSON.stringify({
    supabaseUrl:base,supabasePublishableKey:'health-only'
  })+'</script><script src="/yw-official.js"></script><body>health</body>')
})
let browser
try{
  browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.CHROMIUM_PATH})
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true})
  const p=await ctx.newPage()
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>errors.push(e.name))
  await p.goto(pageHost)
  const health=()=>p.evaluate(()=>YWOfficial.health)
  const read=()=>p.evaluate(()=>YWOfficial.status())
  const change=async online=>{
    await ctx.setOffline(!online)
    await p.waitForFunction(on=>navigator.onLine===on,online)
  }
  const waitRead=async()=>{
    for(let i=0;i<200&&!blocked.length;i++)await wait(25)
    assert.equal(blocked.length,1)
  }
  const burst=()=>p.evaluate(()=>Promise.all(Array.from({length:6},()=>YWOfficial.status(true))).then(rs=>rs.map(r=>r.v)))
  assert.deepEqual(await burst(),Array(6).fill(1))
  assert.equal(seen.length,1)
  assert.equal((await read()).v,1)
  await change(false)
  assert.equal((await read()).ready,false,'offline must invalidate a fresh cached success')
  assert.equal((await health()).problem,'network')
  assert.equal(seen.length,1)
  version=2
  await change(true)
  assert.equal((await read()).v,2)
  assert.deepEqual(seen,[1,2])
  // Start a real second HTTP request and take the device offline before
  // completing its response. Neither the timer nor old bytes may win.
  hold=true
  const started=await p.evaluate(()=>{
    window.beforeLoss=Promise.all([YWOfficial.status(true),YWOfficial.status()]).then(rs=>rs.map(r=>r.ready))
    return true
  })
  assert(started)
  await waitRead()
  await change(false)
  const ended=await p.evaluate(()=>Promise.race([window.beforeLoss,new Promise(r=>setTimeout(()=>r('late'),950))]))
  assert.deepEqual(ended,[false,false])
  hold=false
  version=3
  await change(true)
  assert.equal((await read()).v,3)
  blocked.shift()()
  await wait(50)
  assert.equal((await read()).v,3)
  assert.deepEqual(seen,[1,2,2,3])
  // Navigate during a held read. A teardown must not trigger a second
  // read from the leaving page or affect the next document.
  hold=true
  await p.evaluate(()=>{
    void YWOfficial.status(true)
    addEventListener('pagehide',()=>{void YWOfficial.status(true)},{once:true})
  })
  await waitRead()
  await p.reload({waitUntil:'domcontentloaded'})
  hold=false
  version=4
  blocked.shift()()
  assert.equal((await read()).v,4)
  assert.deepEqual(seen,[1,2,2,3,3,4])
  await wait(120)
  assert.deepEqual(errors,[])
  assert.equal(await p.evaluate(()=>localStorage.length),0)
  console.log('✓',wk?'WebKit':'Chromium',browser.version(),'390 離線即時失效、重連各一次、舊查詢和重新載入不覆蓋，未傳送任何登入或聊天資料')
}finally{
  await browser?.close()
  for(const release of blocked)release()
  for(const server of servers){server.close();server.closeAllConnections()}
}
