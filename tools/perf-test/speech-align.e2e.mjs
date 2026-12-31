// Exercise /api/tts and persistent files on loopback. Only the remote
// provider is replaced. No account, relay or real audio is used.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {page,base,browser,srv}=await localBrowser()
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try{
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_aligned',login:'test',nick:'字幕'})}))localStorage.setItem(k,v)
    const test=window.fixture={calls:[],reads:0,held:0,pattern:/^\/data\/tts\/[a-f0-9]{40}\.al\.json$/}
    const store=IDBObjectStore.prototype
    for(const name of ['get','getAllRecords','getAll']){
      const send=store[name]
      if(!send)continue
      store[name]=function(...args){
        const req=send.apply(this,args)
        if(this.name==='files'&&this.transaction.mode==='readonly'){
          if(name==='get'&&test.pattern.test(args[0]))test.reads++
          if(name!=='get'&&!window.__yuwenLocal)req.addEventListener('success',()=>{
            for(const row of req.result){
              const n=(name==='getAll'?row:row.value)?.byteLength
              if(n===131072)test.held+=n
            }
          })
        }
        return req
      }
    }
    const send=window.fetch
    window.fetch=async(url,opts)=>{
      if(!String(url).startsWith('https://api.elevenlabs.io/'))return send(url,opts)
      const call={aligned:String(url).includes('/with-timestamps'),signal:opts.signal}
      test.calls.push(call)
      if(test.fail)return Response.json({message:'交易待核對'},{
        status:test.fail,headers:{'x-warmth-voice-error':test.reason}
      })
      if(test.unsupported&&call.aligned)return new Response(null,{status:test.unsupported})
      if(test.hold)await new Promise(resolve=>{call.release=resolve})
      if(!call.aligned)return new Response(Uint8Array.of(1,2,3),{headers:{'content-type':'audio/mpeg'}})
      return Response.json({audio_base64:test.empty?'':'AQID',
        alignment:{characters:['好'],character_start_times_seconds:[0],character_end_times_seconds:[0.5]}})
    }
    test.waitCall=async()=>{
      const stop=performance.now()+9000
      while(!test.calls.length){
        if(performance.now()>=stop)throw Error('Voice provider never started')
        await new Promise(ok=>setTimeout(ok,5))
      }
    }
    test.settings=async key=>{
      const r=await fetch('/api/settings/voice',{method:'PUT',headers:{'content-type':'application/json'},
        body:JSON.stringify({elevenlabsKey:key})})
      if(!r.ok)throw Error('Voice fixture not configured')
    }
    test.say=async(text,controller)=>{
      try{
        const r=await fetch('/api/tts',{method:'POST',signal:controller?.signal,headers:{'content-type':'application/json'},
          body:JSON.stringify({text,voice:{provider:'elevenlabs',voiceId:'testVoiceId'},align:true})})
        if(!r.ok || r.status!==200)return r.status
        return /json/.test(r.headers.get('content-type'))?await r.json():'plain'
      }catch(e){return e.name}
    }
    test.db=()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('yuwen-html',1)
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
  })
  const open=async()=>{
    await page.goto(base+'/index.html?from=intro')
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady)
  }
  await open()
  const model={audio:'AQID',mime:'audio/mpeg',align:{chars:['好'],starts:[0],ends:[0.5]}}
  const resume=await page.evaluate(async()=>{
    const s=fixture
    await s.settings('warmth-official')
    const cases=[]
    for(const [fail,reason] of [[503,'voice_pending'],[409,'voice_duplicate'],[429,'cap'],[502,'voice_returned']]){
      s.fail=fail;s.reason=reason
      const before=s.calls.length
      const answer=await s.say('測試確認'+fail)
      cases.push([answer,s.calls.slice(before).map(r=>r.aligned)])
    }
    return cases
  })
  console.log('pending, duplicate, quota and returned',JSON.stringify(resume))
  assert.deepEqual(resume.map(r=>r[1]),[[true],[true],[true],[true]])
  assert.ok(resume.every(([status])=>typeof status==='number'&&status>=400))
  const stage=await page.evaluate(async()=>{
    const s=fixture
    await s.settings('test-only')
    s.fail=0;s.calls.length=0
    s.empty=true
    const invalid=await s.say('空白回應')
    const first=s.calls.length
    s.empty=false
    s.unsupported=422
    const rejected=await s.say('輸入不完整')
    const rejectedCalls=s.calls.slice(first).length
    s.unsupported=405
    const plain=await s.say('明確拒絕時間軸')
    const fallback=s.calls.slice(first+rejectedCalls).map(c=>c.aligned)
    s.unsupported=false
    return {invalid,first,rejected,rejectedCalls,plain,fallback}
  })
  assert.deepEqual(stage,{invalid:502,first:1,rejected:502,rejectedCalls:1,plain:'plain',fallback:[true,false]})
  const pair=await page.evaluate(async()=>{
    const s=fixture
    s.calls.length=0;s.hold=true
    const one=new AbortController(),two=new AbortController()
    const a=s.say('字幕測試',one),b=s.say('字幕測試',two)
    await s.waitCall()
    await new Promise(ok=>setTimeout(ok,70))
    one.abort()
    await new Promise(ok=>setTimeout(ok,10))
    s.hold=false
    for(const c of s.calls)c.release()
    return [await a,await b,s.calls.length,s.calls[0].signal?.aborted,await s.say('字幕測試'),s.calls.length]
  })
  assert.ok(['AbortError',499].includes(pair.shift()))
  assert.deepEqual(pair,[model,1,false,model,1])
  const cancel=await page.evaluate(async()=>{
    const s=fixture,c=new AbortController()
    s.hold=true;s.calls.length=0
    const p=s.say('已停止的聲音',c)
    await s.waitCall()
    c.abort()
    await new Promise(ok=>setTimeout(ok,10))
    s.hold=false
    const aborted=s.calls[0].signal?.aborted
    s.calls[0].release()
    const r=await p
    await __yuwenLocal.flush()
    const db=await s.db()
    s.real=await new Promise((resolve,reject)=>{
      const tx=db.transaction('files','readwrite'),store=tx.objectStore('files')
      const keys=store.getAllKeys()
      for(let i=0;i<96;i++)store.add(new Uint8Array(131072),'/data/tts/'+i.toString(16).padStart(40,'0')+'.al.json')
      store.add(new Uint8Array([4,5]),'/data/tts/subtitles.al.json')
      tx.oncomplete=()=>resolve(keys.result.filter(k=>s.pattern.test(k)))
      tx.onabort=()=>reject(tx.error)
    })
    db.close()
    return [r,aborted,s.real]
  })
  assert.ok(['AbortError',499].includes(cancel[0]))
  assert.equal(cancel[1],true)
  assert.equal(cancel[2].length,1)
  await open()
  const loaded=await page.evaluate(async()=>{
    const s=fixture
    const bytes=s.held,reads=s.reads
    const a=await s.say('字幕測試'),b=await s.say('字幕測試')
    return [bytes,reads,s.reads,s.calls.length,a,b,String(__yuwenLocal.files.get('/data/tts/subtitles.al.json'))]
  })
  assert.deepEqual(loaded,[0,0,1,0,model,model,'4,5'])
  await page.evaluate(async path=>{
    const db=await fixture.db()
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('files','readwrite')
      tx.objectStore('files').put(new Uint8Array([123]),path)
      tx.oncomplete=resolve
      tx.onabort=()=>reject(tx.error)
    })
    db.close()
  },cancel[2][0])
  await open()
  assert.deepEqual(await page.evaluate(async()=>[await fixture.say('字幕測試'),fixture.calls.length]),[502,0])
  assert.deepEqual(errors,[])
  console.log('PASS one shared job, independent stop, last listener abort, no duplicate synthesis, lazy aligned cache')
}finally{
  await browser.close()
  srv.close()
}
