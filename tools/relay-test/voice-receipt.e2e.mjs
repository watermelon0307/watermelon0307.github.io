// Browser app -> official voice relay -> disposable SQL ledger. Everything,
// including the provider boundary, stays inside the loopback fixture.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
import {voiceFixture,speechPath} from './voice-fixture.mjs'

const {db,handler,uid,state,receipt,balance,expire,send}=await voiceFixture()
const requests=[],errors=[],gateway='/functions/v1/llm'
async function serve(req,res){
  const url=new URL(req.url,'http://localhost')
  if(!url.pathname.startsWith(gateway))return false
  const path=url.pathname.slice(gateway.length)
  if(!['','/',speechPath,speechPath+'/with-timestamps'].includes(path)){
    res.writeHead(404,{'content-type':'application/json'}).end('{}')
    return true
  }
  const body=[]
  for await(const chunk of req)body.push(chunk)
  const controller=new AbortController()
  res.on('close',()=>{if(!res.writableEnded)controller.abort()})
  const response=await handler(new Request('https://warmth.test'+req.url,{
    method:req.method,headers:req.headers,body:body.length?Buffer.concat(body):undefined,signal:controller.signal
  }))
  if(path.startsWith(speechPath))requests.push({
    path,id:req.headers['x-warmth-voice-id'],status:response.status,
    reason:response.headers.get('x-warmth-voice-error'),key:req.headers['xi-api-key']
  })
  if(res.destroyed){await response.body?.cancel();return true}
  res.writeHead(response.status,Object.fromEntries(response.headers))
  if(response.body)for await(const chunk of response.body)res.write(chunk)
  res.end()
  return true
}
const {srv,browser,page,base}=await localBrowser(undefined,[],{serve})
try{
  page.on('pageerror',error=>errors.push(error.name))
  await page.addInitScript(id=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({supabaseUrl:location.origin}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_supabase_auth_v1:JSON.stringify({access_token:'user-test',user:{id}}),
      yowen_session:JSON.stringify({id,login:'test',nick:'字幕'})}))localStorage.setItem(k,v)
  },uid)
  await page.goto(base+'/index.html?from=intro')
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady)
  await page.evaluate(async()=>{
    if(!(await YWOfficial.status(true))?.voiceReceipts)throw Error('missing receipt support')
    const put=await fetch('/api/settings/voice',{method:'PUT',headers:{'content-type':'application/json'},
      body:JSON.stringify({elevenlabsKey:'warmth-official'})})
    if(!put.ok)throw Error('missing voice setup')
    window.say=async(text,signal)=>{
      const r=await fetch('/api/tts',{method:'POST',signal,headers:{'content-type':'application/json'},
        body:JSON.stringify({text,voice:{provider:'elevenlabs',voiceId:'Voicetest0123'},align:true})})
      if(r.status===200&&/json/.test(r.headers.get('content-type')))return (await r.json()).audio
      await r.arrayBuffer()
      return r.status
    }
  })
  state.lostBegin=true
  const pending=await page.evaluate(()=>say('預留後失去連線'))
  console.log('lost begin',pending,requests.map(r=>r.reason),state.begin,state.speech,await balance())
  assert.equal(requests.length,1)
  assert.equal(requests[0].reason,'voice_pending')
  assert.equal(pending,502)
  assert.equal(state.speech,0)
  assert.equal(await receipt(requests[0].id),'reserved')
  assert.equal(await balance(),4750)
  await expire(requests[0].id)
  await (await send('/wallet')).json()
  assert.equal(await receipt(requests[0].id),'returned')
  assert.equal(await balance(),5000)
  state.mode='bad'
  assert.equal(await page.evaluate(()=>say('不完整的音訊')),502)
  assert.equal(requests.length,2)
  assert.equal(requests[1].reason,'voice_returned')
  assert.equal(await receipt(requests[1].id),'returned')
  assert.equal(await balance(),5000)
  state.mode='timestamps'
  const replies=await page.evaluate(()=>Promise.all(Array.from({length:8},()=>say('共同的字幕'))))
  assert.deepEqual(replies,Array(8).fill('AQIDBA=='))
  assert.equal(await page.evaluate(()=>say('共同的字幕')),'AQIDBA==')
  assert.equal(requests.length,3)
  assert.equal(state.speech,2)
  assert.equal(await receipt(requests[2].id),'complete')
  assert.equal(await balance(),4750)
  assert.equal(new Set(requests.map(r=>r.id)).size,3)
  assert.ok(requests.every(r=>r.path===speechPath+'/with-timestamps'&&!r.key))
  state.mode='timed'
  const until=async read=>{
    const stop=Date.now()+9000
    while(!await read()){
      if(Date.now()>=stop)throw Error('Voice job did not settle')
      await new Promise(resolve=>setTimeout(resolve,25))
    }
  }
  await page.evaluate(()=>{
    window.abortVoice=new AbortController()
    window.stopping=say('停止這一句',abortVoice.signal).catch(e=>e.name)
  })
  await until(()=>state.speech===3)
  assert.equal(await balance(),4500)
  const stopped=await page.evaluate(()=>{abortVoice.abort();return stopping})
  assert.ok(['AbortError',499].includes(stopped))
  await until(()=>requests.length===4)
  assert.equal(requests[3].reason,'cancelled')
  assert.equal(await receipt(requests[3].id),'returned')
  assert.equal(await balance(),4750)
  assert.equal(state.speech,3)
  assert.deepEqual(errors,[])
  console.log('PASS one reservation per job, expired and failed receipts returned, eight subscribers and replay settled once')
}finally{
  await browser.close()
  srv.close()
  await db.close()
}
