// Read the real Memory window against its local SQLite app. The only
// instrumentation measures responses delivered across its WOS bridge.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const width=Number(process.env.HALL_WIDTH||390)
const {browser,page,base,srv}=await localBrowser({width,height:844})
const errors=[]
try {
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(origin=>{
    if(location.origin!==origin)return
    if(top!==window)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1')
    localStorage.setItem('warmth.create.auto','off')
    localStorage.setItem('yowen_session',JSON.stringify({id:'qa-hall',login:'tester',nick:'測試'}))
  },new URL(base).origin)
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.WarmthOS?.homeReady,null,{timeout:60000})
  const rows=Number(process.env.HALL_ROWS||120)
  const portraits=process.env.HALL_PORTRAITS==='1'
  await page.evaluate(({n,portraits})=>{
    const db=YWVecMemApp.db, now=Date.now()
    db.setSetting('angel:sim',false)
    db.setSetting('yw:initMode','none')
    YWVecMem.setCfg({mode:'local'})
    const actor=(id,name,data,t,kind='custom')=>db.run(
      'INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,?,?,?,?,?)',
      id,kind,name,JSON.stringify({...data,proactiveOff:true}),now+t,now+t)
    const room=(id,owner,title,settings,t=0)=>db.run(
      "INSERT INTO conversations(id,type,members,title,settings,created_at,last_message_at) VALUES(?,'direct',?,?,?,?,?)",
      id,JSON.stringify([owner]),title,JSON.stringify(settings),now+t,t)
    const mem=(id,who,line,card)=>db.run(
      "INSERT INTO memories(id,character_id,kind,content,state,importance,source,created_at,card) VALUES(?,?,?,?, '',4,'user',?,?)",
      id,who,card?'milestone':'event',line,now-60000,card?JSON.stringify(card):null)
    actor('hall_a','夏樹',{memoryPrefs:{share:true,recallMax:2},occupation:'圖書館員',
      speech:{callUser:'小樹',length:'short',notes:'短句'},persona:'愛惜書本',backstage:'unneeded-private'},0)
    actor('hall_b','夏樹',{memoryPrefs:{share:false},persona:'手作社社員'},1)
    actor('hall_c','舞台配角',{},2,'npc')
    // A quiet branch is not the main conversation.
    room('hall_branch','hall_b','支線',{branchOf:'hall_main',quiet:true},16)
    room('hall_main','hall_b','本線',{},1)
    mem('ha','hall_a','書架旁的木窗',{title:'第一次整理書櫃',date:'2025-12-08'})
    mem('hb','hall_b','摺藍色紙船')
    for(let i=0;i<n;i++){
      const id='hall_other_'+i
      actor(id,'測試角色'+i,{...(i===1?{memoryPrefs:null}:{}),background:'other-actor-private'+'散步'.repeat(900)},3+i)
      room('hall_inbox_'+i,id,'other-inbox-private',{note:'senior club'.repeat(20)})
    }
    if(portraits){
      const image=(key,pad=0)=>'data:image/svg+xml,'+encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><desc>'+key+'x'.repeat(pad)+'</desc><rect width="8" height="8" fill="#525cab"/></svg>')
      db.run("UPDATE characters SET avatar=? WHERE id LIKE 'hall_other_%'",image('unrelated-portrait',8900))
      db.run("UPDATE characters SET avatar=? WHERE id='hall_a'",image('first-selected'))
      db.run("UPDATE characters SET avatar=? WHERE id='hall_b'",image('second-selected',8800))
    }
    sessionStorage.setItem('warmth.memory.char','hall_a')
    const read=window.fetch, stats=window.hallReads=[]
    window.fetch=async function(url,opts){
      const stack=String(new Error().stack)
      const fromHall=stack.includes('/os/memory.js'),state=stack.includes('/os/state-engine.js')
      const response=await read.call(this,url,opts)
      if(typeof url==='string'&&(url==='/api/characters'||url.startsWith('/api/characters?')||
          /\/memories\?all=1|^\/api\/(conversations|facts\?|providers)|\/(relationship|album)$/.test(url))){
        const text=response.text.bind(response)
        response.text=async()=>{
          const raw=await text()
          stats.push({url,fromHall,state,bytes:new TextEncoder().encode(raw).length,
            unrelated:raw.includes('other-actor-private')||raw.includes('other-inbox-private')||raw.includes('unrelated-portrait')})
          return raw
        }
      }
      return response
    }
  },{n:rows,portraits})
  const count=()=>page.evaluate(()=>YWVecMemApp.db.get(
    "SELECT count(*) AS n FROM conversations WHERE type='direct' AND members=?",JSON.stringify(['hall_a'])).n)
  assert.equal(await count(),0)
  const t=Date.now()
  await page.evaluate(()=>WarmthOS.nav('Memory.html',{}))
  const win=page.frameLocator('.wos-win.top.ready[data-page="Memory"] iframe')
  const notes=win.locator('[data-m="go"][data-v="notes"]').first()
  await notes.waitFor({timeout:30000})
  const elapsed=Date.now()-t
  const f=page.frames().find(frame=>frame.url().includes('/os/Memory.html'))
  const read=()=>f.evaluate(()=>{
    const {S}=MM
    return {cid:S.cid,ids:S.active.map(m=>m.id),chars:S.chars.length,conv:S.conv?.id||null,
      settings:S.ch.data?.memoryPrefs,voice:S.ch.data?.speech?.callUser,persona:S.ch.data?.persona,
      hasExtras:S.ch.data?.backstage!==undefined,hasNpc:S.chars.some(c=>c.id==='hall_c'),
      leaked:S.chars.some(c=>!!c.data),hasDetail:!!S.ch.data,reads:top.hallReads.filter(r=>r.fromHall)}
  })
  const a=await read()
  const opened=await count()
  if(!a.reads.length)console.log(await page.evaluate(()=>window.hallReads.map(r=>[r.url,r.fromHall])))
  console.log('Memory opening',JSON.stringify({rows,elapsed,opened,requests:a.reads?.length,
    bytes:a.reads.reduce((n,r)=>n+r.bytes,0),unrelated:a.reads.filter(r=>r.unrelated).map(r=>r.url)}))
  assert.equal(a.cid,'hall_a')
  assert.deepEqual(a.ids,['ha'])
  assert.equal(opened,0,'reading one actor must not create a blank chat')
  assert.equal(a.conv,null)
  assert(!a.leaked&&!a.hasExtras&&!a.hasNpc&&a.hasDetail)
  assert.equal(a.voice,'小樹')
  assert.equal(a.persona,'愛惜書本')
  assert.equal(a.settings.share,true)
  assert.equal(a.settings.recallMax,2)
  const url=id=>'/api/characters/'+id+'/memories?all=1&view=hall'
  assert.deepEqual(a.reads.filter(r=>!r.state).map(r=>r.url),['/api/characters?view=hall',url('hall_a')])
  // The separate character-state snapshot after render may read this
  // actor's relationship. Do count those bytes in the reported sample.
  assert(a.reads.filter(r=>r.state).every(r=>r.url==='/api/characters/hall_a/relationship'))
  assert(a.reads.reduce((sum,r)=>sum+r.bytes,0)<45000)
  assert(!a.reads.some(r=>r.unrelated))
  await notes.click({timeout:10000})
  await f.waitForFunction(()=>MM.S.view==='notes')
  await win.locator('[data-m=go][data-v=time]').first().click()
  const item=win.locator('.mm-tli').filter({hasText:'書架旁的木窗'})
  await item.first().waitFor()
  assert.equal(await item.count(),1)
  assert.match(await item.textContent(),/第一次整理書櫃/)
  const pick=async id=>{
    await win.locator('[data-m=who]').click()
    const choice=win.locator('[data-m=pick-char][data-id="'+id+'"]')
    if(portraits&&id==='hall_b'){
      await choice.scrollIntoViewIfNeeded()
      await f.waitForFunction(()=>{
        const img=document.querySelector('[data-m=pick-char][data-id="hall_b"] img')
        return img?.naturalWidth===8 && img.src.includes('second-selected')
      })
      const batches=await page.evaluate(()=>hallReads.filter(r=>r.url.includes('view=hall&avatar=')).map(r=>r.url))
      assert(batches.length>0&&batches.every(url=>(url.match(/&avatar=/g)||[]).length<=8))
      if(rows>=120)assert(batches.length<12,'did not eagerly read every portrait')
    }
    await choice.click()
    await f.waitForFunction(key=>MM.S.cid===key&&!MM.S.loading,id)
  }
  await pick('hall_b')
  const b=await read()
  if(portraits){
    await f.waitForFunction(()=>document.querySelector('#mav')?.naturalWidth===8 &&
       document.querySelector('#mav').src.includes('second-selected'))
    assert.equal(await f.evaluate(()=>MM.S.chars.some(c=>c?.avatar?.length>4096)),false)
  }
  assert.deepEqual(b.ids,['hb'])
  assert.equal(b.conv,'hall_main')
  assert.equal(b.settings.share,false)
  assert.equal(b.persona,'手作社社員')
  assert(!b.leaked)
  assert.equal(b.reads.filter(r=>r.url===url('hall_b')).length,1)
  // Interrupt an actual local read before it can save an impression.
  // The next render may use the refreshed list, never the stale result.
  await f.waitForFunction(()=>!!MM.VIEWS.eyes)
  await f.evaluate(()=>{
    const native=WOS.api
    const probe=window.observationProbe={held:[],reads:0,model:0}
    probe.restore=()=>WOS.api=native
    WOS.api=async(path,opt)=>{
      if(path==='/api/ai/design'){
        probe.model++
        throw Error('an automatic refresh must be local')
      }
      const result=await native(path,opt)
      if(path==='/api/conversations/hall_main/messages?limit=100'){
        probe.reads++
        if(probe.reads<=2)await new Promise(resolve=>probe.held.push(resolve))
      }
      return result
    }
    MM.go('eyes')
  })
  await f.waitForFunction(()=>observationProbe.held.length===1)
  if(process.env.HALL_STOP==='1'){
    await f.locator('[data-m=eyes-stop]').click()
    const stopped=await f.evaluate(async()=>{
      observationProbe.held.shift()()
      await MM.reload()
      await new Promise(resolve=>setTimeout(resolve,150))
      const {reads,model,restore}=observationProbe
      restore()
      return {reads,model,versions:MM.exportObservations()?.versions.length||0,busy:!!document.querySelector('[data-m=eyes-stop]')}
    })
    assert.deepEqual(stopped,{reads:1,model:0,versions:0,busy:false})
    console.log('✓ Explicit stop across refresh kept the local impression empty and made no model request')
  }else{
    await f.evaluate(()=>{
      MM.go('gallery')
      observationProbe.held.shift()()
      MM.go('eyes')
    })
    await f.waitForFunction(()=>observationProbe.held.length===1)
    await f.evaluate(async()=>{
      await MM.reload()
      observationProbe.held.shift()()
    })
    await f.waitForFunction(()=>document.querySelector('.mm-obs'))
    assert.deepEqual(await f.evaluate(()=>{
      const {reads,model,restore}=observationProbe
      restore()
      return {reads,model,versions:MM.exportObservations().versions.map(v=>v.by)}
    }),{reads:3,model:0,versions:['local']})
    console.log('✓ Interrupted local observation reopened after navigation and one data refresh, without a model request')
  }
  await pick('hall_a')
  if(portraits){
    await f.waitForFunction(()=>document.querySelector('#mav')?.src.includes('first-selected'))
    console.log('✓ Large portraits read only on demand, in batches of at most eight')
  }
  assert.deepEqual((await read()).ids,['ha'])
  assert.equal(await count(),0)
  assert.equal(await f.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
  assert.deepEqual(errors,[])
  // Old chats may have arrived from a backup without an initial card.
  // Only an existing, eligible main conversation may supply it.
  const original=await page.evaluate(async()=>{
    const db=YWVecMemApp.db, now=Date.now(), results={}
    const loadCards=async actor=>{
      const response=await fetch('/api/characters/'+actor+'/memories?all=1&view=hall')
      if(!response.ok)throw Error('memory view '+response.status)
      const payload=await response.json()
      return payload.memories.filter(m=>m.card?.title==='初遇')
        .map(m=>[m.id,m.sourceMessageId,m.card.conversationId,m.card.line])
    }
    for(const [key,prefs,settings,meta,text] of [
      ['valid',{},{},{},'今天想學摺紙船'],
      ['private',{longTerm:false},{},{},'不記錄'],
      ['hidden',{},{noRecall:true},{},'隔離對話'],
      ['quiet',{},{branchOf:'other',quiet:true},{},'安靜支線'],
      ['excluded',{},{},{noMem:true},'那天的私事'],
      ['withdrawn',{},{},{recalled:true},'收回的話'],
      ['sensitive',{sensitive:true},{},{},'今天看醫生，正在吃藥'],
      ['secret',{},{},{},'我的密碼是 hunter2abc 不要跟別人說']
    ]){
      const actor='first_'+key,room='room_'+key,mid='message_'+key
      db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'custom',?,?,?,?)",
        actor,'舊對話',JSON.stringify({memoryPrefs:prefs,proactiveOff:true}),now,now)
      db.run("INSERT INTO conversations(id,type,members,title,settings,created_at,last_message_at) VALUES(?,'direct',?,'',?,?,?)",
        room,JSON.stringify([actor]),JSON.stringify(settings),now-5000,now)
      const put=(id,body,flags,offset)=>db.run(
        "INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,null,0,'user','text',?,?,?)",
        id,room,body,JSON.stringify(flags),now+offset)
      put(mid,text,meta,-3000)
      put(mid+'_2','第二句',{},-2000)
      const first=await loadCards(actor),again=await loadCards(actor)
      results[key]={first,again,count:db.get('SELECT COUNT(*) n FROM conversations WHERE members=?',JSON.stringify([actor])).n}
    }
    return results
  })
  for(const [key,{first,again,count}] of Object.entries(original)){
    assert.equal(count,1,key+' should not create a chat')
    assert.deepEqual(again,first,key+' must be idempotent')
    if(key==='valid')assert.deepEqual(first.map(x=>x.slice(1)),[['message_valid','room_valid','今天想學摺紙船']])
    else assert.deepEqual(first,[],key+' is not eligible for a first-meeting card')
  }
  console.log('✓ One original milestone, no cards from quiet, withdrawn, private or sensitive messages')
  console.log('✓ Two namesakes, no blank conversations, private settings and OOC fields only for the selected actor',width)
  await win.locator('[data-m=go][data-v=control]').first().click()
  await f.waitForFunction(()=>MM.S.view==='control')
  const control=key=>win.locator('[data-m=perm][data-v="'+key+'"]')
  const recall=n=>win.locator('[data-m=recall-max][data-v="'+n+'"]')
  const record=id=>page.evaluate(key=>{
    const row=YWVecMemApp.db.get('SELECT data,updated_at FROM characters WHERE id=?',key)
    return {data:JSON.parse(row.data),updated:row.updated_at}
  },id)
  // An edit made in another client may not have repainted this screen yet.
  const outside=values=>page.evaluate(p=>{
    const db=YWVecMemApp.db
    const data=JSON.parse(db.get("SELECT data FROM characters WHERE id='hall_a'").data)
    Object.assign(data.memoryPrefs,p)
    db.run("UPDATE characters SET data=? WHERE id='hall_a'",JSON.stringify(data))
  },values)
  await outside({share:false,trace:false,futureField:'kept'})
  const before=await record('hall_a'), other=await record('hall_b')
  assert.equal(await control('share').getAttribute('aria-checked'),'true')
  await recall(3).click()
  await f.waitForFunction(()=>MM.prefs().recallMax===3&&!MM.S.loading)
  const first=await record('hall_a')
  assert.deepEqual(first.data,{...before.data,memoryPrefs:{...before.data.memoryPrefs,recallMax:3}})
  assert.equal(await control('share').getAttribute('aria-checked'),'false')
  assert.equal(await control('trace').getAttribute('aria-checked'),'false')
  await control('longTerm').click()
  await f.waitForFunction(()=>MM.prefs().longTerm===false&&!MM.S.loading)
  const second=await record('hall_a')
  assert.deepEqual(second.data,{...first.data,memoryPrefs:{...first.data.memoryPrefs,longTerm:false}})
  assert.deepEqual(await record('hall_b'),other)
  assert.equal(await count(),0)
  console.log('✓ One preference per write. Changes elsewhere, original character extensions and the namesake are intact')
  // Wait for the memory_change event from the preceding click to finish.
  await f.waitForFunction(()=>!MM.S.loading&&!document.querySelector('[aria-busy=true][data-m=perm]'))
  const edit=(body,id='hall_a')=>page.evaluate(async ({body,id})=>{
    const response=await fetch('/api/characters/'+id+'/memory-preferences',{
      method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({owner:'qa-hall',roleStamp:YWRoleIdentity.get(id),...body})
    })
    return {status:response.status,value:await response.json(),cache:response.headers.get('cache-control')}
  },{body,id})
  const shot={key:'recallMax',previous:2,value:3}
  const retry=await edit(shot)
  assert.equal(retry.status,200)
  assert.equal(retry.cache,'no-store')
  assert.deepEqual(retry.value,{characterId:'hall_a',memoryPrefs:{
    longTerm:false,prefs:true,share:false,sensitive:true,trace:false,recallMax:3}})
  assert.equal((await edit({...shot,value:1})).status,409)
  assert.equal((await edit({...shot,owner:'another'})).status,409)
  for(const invalid of [{...shot,value:4},{...shot,value:'2'},{...shot,previous:null},
      {...shot,data:{}},{key:'trace',previous:false,value:1},{key:'__proto__',previous:true,value:false}]){
    assert.equal((await edit(invalid)).status,400)
  }
  for(const key of ['hall_c','hall_gone'])assert.equal((await edit(shot,key)).status,404)
  assert.deepEqual(await record('hall_a'),second,'refused or duplicate updates did not rewrite the row')
  const privacy={key:'share',value:true,previous:false}
  for(const id of ['hall_other_0','hall_other_1']){
    if(rows<2) break
    const full=await record(id)
    assert.equal((await edit(privacy,id)).status,200)
    assert.deepEqual((await record(id)).data,{...full.data,memoryPrefs:{share:true}})
  }
  console.log('✓ Duplicates, conflicting values, unsupported fields, actor kind and account checked')
  // Same id, name and creation time. The deletion generation still changes.
  await page.evaluate(()=>{
    const db=YWVecMemApp.db
    db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES('reuse','custom','夏樹','{}',42,42)")
  })
  const old=await page.evaluate(async path=>(await (await fetch(path)).json()).hall.roleStamp,url('reuse'))
  assert.equal(old.born,42)
  await page.evaluate(async ()=>{
    const r=await fetch('/api/characters/reuse',{method:'DELETE'})
    if(!r.ok)throw new Error('could not retire test actor')
    YWVecMemApp.db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES('reuse','custom','夏樹','{}',42,42)")
  })
  const replaced=await edit({...privacy,roleStamp:old},'reuse')
  assert.equal(replaced.status,409)
  assert.equal(replaced.value.code,'role_changed')
  assert.deepEqual((await record('reuse')).data,{})
  const now=await page.evaluate(async path=>(await (await fetch(path)).json()).hall.roleStamp,url('reuse'))
  assert.notEqual(now.revision,old.revision)
  assert.equal((await edit({...privacy,roleStamp:now},'reuse')).status,200)
  console.log('✓ Recreating the same actor id, name and creation time does not transfer consent')
  // Keep just the transport open after a real write. A second change is
  // queued before the first acknowledgement, then the profile is revoked.
  await page.evaluate(()=>{
    const send=window.fetch
    window.writes=[]
    window.fetch=async function(path,opts){
      if(typeof path!=='string'||!path.endsWith('/memory-preferences'))return send.call(this,path,opts)
      writes.push(JSON.parse(opts.body).key)
      const result=await send.call(this,path,opts)
      if(writes.length===1)await new Promise(resolve=>window.releasePref=resolve)
      return result
    }
  })
  await control('prefs').click()
  await page.waitForFunction(()=>typeof window.releasePref==='function')
  await f.evaluate(()=>{
    const toggle=document.querySelector('[data-m=perm][data-v=share]')
    if(!toggle||toggle.disabled)throw new Error('sharing control unavailable')
    toggle.click()
    if(!toggle.disabled)throw new Error('pending permission is not marked')
    top.document.dispatchEvent(new CustomEvent('yowen:logout'))
    if(!MM.S.revoked)throw new Error('account still open')
    top.releasePref()
  })
  await f.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)))
  assert.deepEqual(await page.evaluate(()=>window.writes),['prefs'])
  const end=await record('hall_a')
  assert.equal(end.data.memoryPrefs.prefs,false)
  assert.equal(end.data.memoryPrefs.share,false)
  assert.deepEqual(await record('hall_b'),other)
  assert.equal(await f.evaluate(()=>!MM.S.ch&&!MM.S.chars.length&&!MM.S.list.length),true)
  assert.deepEqual(errors,[])
  console.log('✓ Logout discarded the queued change and ignored the late response')
}finally{
  await browser.close()
  srv.close()
}
