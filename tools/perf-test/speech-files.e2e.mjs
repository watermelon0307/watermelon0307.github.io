// Disposable, owner-scoped IndexedDB. Stub only the remote provider using
// inert marker bytes. Nothing is played, sent off device or billed.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const baseline=process.env.SPEECH_BASELINE==='1'
const clips=Number(process.env.SPEECH_CLIPS||384)
assert.ok(Number.isInteger(clips)&&clips>0&&clips<=2048)
const {browser,page,context,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
const open=async()=>{
  await page.goto(base+'/index.html?fixture=speech',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady,null,{timeout:50000})
}
try {
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test_speech',login:'tester',nick:'測試'})}))localStorage.setItem(k,v)
    const s=window.fixture={out:0,reads:0,bytes:0,starts:0,since:0}
    window.addEventListener('warmth:startup-ready',()=>{s.ready=performance.now()},{once:true})
    const original=window.fetch
    const pattern=/^\/data\/tts\/[a-f0-9]{40}\.mp3$/
    s.generated=key=>typeof key==='string'&&pattern.test(key)
    window.fetch=async(url,init)=>{
      if(!String(url).startsWith('https://api.elevenlabs.io/'))return original(url,init)
      s.out++
      if(s.productionBlocked)throw new Error('No second generation')
      return new Response(new Uint8Array([1,7,9,2,8,3]),{headers:{'content-type':'audio/mpeg'}})
    }
    const proto=IDBObjectStore.prototype
    for(const name of ['getAll','getAllRecords','get']){
      const send=proto[name]
      if(!send)continue
      proto[name]=function(...args){
        const req=send.apply(this,args)
        if(this.name!=='files'||this.transaction.mode!=='readonly')return req
        if(name==='get'&&s.generated(args[0])){
          s.reads++
          if(s.abortNext){s.abortNext=false;this.transaction.abort()}
        }
        if(!window.__yuwenLocal){
          s.since ||= performance.now()
          req.addEventListener('success',()=>{
            if(name==='get')return
            for(const row of req.result){
              const size=(name==='getAll'?row:row.value)?.byteLength||0
              if(size===98304)s.bytes+=size
            }
          })
        }
        return req
      }
    }
    s.speak=async(signal,text='測試一',stream=false)=>{
      const r=await fetch('/api/tts',{method:'POST',signal,headers:{'content-type':'application/json'},
        body:JSON.stringify({voice:{provider:'elevenlabs',voiceId:'testVoiceId'},text,stream})})
      return r.ok ? [...new Uint8Array(await r.arrayBuffer())] : 'error:'+r.status
    }
    s.db=()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('yuwen-html',1)
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
    // A serialized writer gives both players time to subscribe before a
    // readonly transaction can finish. Never inject a file result.
    s.block=async()=>{
      const db=await s.db()
      const tx=db.transaction('files','readwrite')
      const store=tx.objectStore('files')
      let waiting=true
      const pump=()=>{if(waiting)store.get('/fixture').onsuccess=pump}
      const timer=setTimeout(()=>{waiting=false},6000)
      tx.oncomplete=tx.onabort=()=>{clearTimeout(timer);db.close()}
      s.release=()=>{waiting=false}
      pump()
    }
  })
  await open()
  const expected=[1,7,9,2,8,3]
  const initial=await page.evaluate(async clips=>{
    const s=fixture
    const setup=await fetch('/api/settings/voice',{method:'PUT',headers:{'content-type':'application/json'},
      body:JSON.stringify({elevenlabsKey:'test-only'})})
    if(!setup.ok)throw Error('Fixture voice not configured')
    const results=[await s.speak(),await s.speak(undefined,'測試二',true)]
    await __yuwenLocal.flush()
    const db=await s.db()
    const persisted=await new Promise((resolve,reject)=>{
      const tx=db.transaction('files','readwrite'),store=tx.objectStore('files')
      const idx=store.getAllKeys()
      for(let i=0;i<clips;i++){
        const bytes=new Uint8Array(98304).fill(i%251)
        store.add(i%2?bytes:bytes.buffer,'/data/tts/'+i.toString(16).padStart(40,'0')+'.mp3')
      }
      for(const path of ['/data/uploads/va_original.mp3','/data/tts/other.mp3','/data/tts/11.bin','/data/tts0','/data/tts/'])
        store.add(Uint8Array.of(42,5),path)
      tx.oncomplete=()=>resolve(idx.result.filter(s.generated).length)
      tx.onabort=()=>reject(tx.error)
    })
    db.close()
    return {results,paid:s.out,persisted}
  },clips)
  assert.deepEqual(initial,{results:[expected,expected],paid:2,persisted:2})
  await open()
  const stats=await page.evaluate(()=>{
    const s=fixture
    s.productionBlocked=true
    const files=__yuwenLocal.files
    const ordinary=['/data/uploads/va_original.mp3','/data/tts/other.mp3','/data/tts/11.bin','/data/tts0','/data/tts/']
    const generated=[...files.keys()].filter(s.generated)
    return {bootMs:Math.round(s.ready-s.since),loaded:s.bytes,lookups:s.reads,held:generated.length,
      originals:ordinary.every(k=>String(files.get(k))==='42,5'),
      exports:[...__yuwenLocal.portableFiles().keys()].some(k=>k.includes('/tts/'))}
  })
  console.log('COLD',JSON.stringify(stats))
  assert.ok(stats.originals&&!stats.exports)
  assert.equal(stats.held,baseline?clips+2:0)
  assert.equal(stats.lookups,0)
  if(!baseline){
    assert.equal(stats.loaded,0)
    const pair=await page.evaluate(async()=>{
      const s=fixture,stop=new AbortController()
      await s.block()
      const one=s.speak(stop.signal).catch(e=>e.name),two=s.speak()
      const before=performance.now()
      while(!s.reads&&performance.now()-before<2000)await new Promise(ok=>setTimeout(ok,5))
      stop.abort()
      s.release()
      return {one:await one,two:await two,reads:s.reads}
    })
    assert.ok(['AbortError','error:499'].includes(pair.one),JSON.stringify(pair.one))
    assert.deepEqual(pair.two,expected)
    assert.equal(pair.reads,1)
    assert.deepEqual(await page.evaluate(()=>fixture.speak()),expected)
    assert.equal(await page.evaluate(()=>fixture.reads),1)
    console.log('PASS shared playback, one reader cancelled, immediate replay uses the recent clip')
    const failure=await page.evaluate(async()=>{
      fixture.abortNext=true
      return fixture.speak(undefined,'測試二')
    })
    assert.match(failure,/^error:/)
    assert.equal(await page.evaluate(()=>fixture.out),0)
    console.log('PASS failed local read never goes to a paid provider')
  }
  assert.deepEqual(await page.evaluate(()=>fixture.speak(undefined,'測試二')),expected)
  assert.equal(await page.evaluate(()=>fixture.out),0)
  if(!baseline){
    // A cached voice must never turn a writable chat into a partial,
    // read-only profile. Save through the local chat API and reopen it.
    const text='重開後保留這則訊息。'
    const id=await page.evaluate(async text=>{
      const {db}=YWVecMemApp, at=Date.now()-60000
      db.tx(()=>{
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          'voice_char','曙光',JSON.stringify({proactiveOff:true}),at,at)
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          'voice_room','["voice_char"]',at,at,at)
      })
      const response=await fetch('/api/conversations/voice_room/insert',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({as:'user',text})
      })
      if(!response.ok)throw Error('write after speech reload: '+response.status)
      const {message}=await response.json()
      await __yuwenLocal.flush()
      return message.id
    },text)
    await open()
    assert.deepEqual(await page.evaluate(id=>YWVecMemApp.db.all(
      "SELECT content FROM messages WHERE id=? AND conversation_id='voice_room'",id),id),[{content:text}])
    console.log('PASS writable conversation after loading a profile with cached speech')
    const leave=await page.evaluate(async()=>{
      const s=fixture
      s.productionBlocked=true
      await s.block()
      const pending=s.speak().catch(e=>e.name)
      const before=performance.now()
      while(!s.reads&&performance.now()-before<2000)await new Promise(ok=>setTimeout(ok,5))
      document.dispatchEvent(new CustomEvent('yw:owner-leaving'))
      s.release()
      return {value:await pending,out:s.out,reads:s.reads}
    })
    assert.ok(['AbortError','error:499'].includes(leave.value),JSON.stringify(leave.value))
    assert.deepEqual([leave.reads,leave.out],[1,0])
    console.log('PASS leaving the active owner drops an outstanding read')
  }
  await open()
  await context.setOffline(true)
  const count=await page.evaluate(async()=>{
    fixture.productionBlocked=true
    const db=await fixture.db()
    const keys=await new Promise((resolve,reject)=>{
      const q=db.transaction('files').objectStore('files').getAllKeys()
      q.onsuccess=()=>resolve(q.result)
      q.onerror=()=>reject(q.error)
    })
    db.close()
    return [keys.filter(fixture.generated).length,await fixture.speak(),fixture.out]
  })
  assert.deepEqual(count,[clips+2,expected,0])
  assert.deepEqual(errors,[])
  console.log('PASS interrupted reads and offline playback preserve every file and original recording')
}finally{await browser.close();srv.close()}
