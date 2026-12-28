// Synthetic profiles on loopback. The ordinary API is the oracle for the
// installed roster, voice normalization and identity of every row.
import {localBrowser} from './browser-fixture.mjs'
import assert from 'node:assert/strict'
const {page,browser,srv,base}=await localBrowser({width:390,height:812},[],{mobileTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.name+':'+e.message.slice(0,120)))
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_voice_view',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVoiceAPI&&window.WarmthOS?.homeReady,null,{timeout:45000})
}
const address='/api/characters?view=voice'
const member='/api/characters/tone1?view=voice'
const send=(path,body)=>page.evaluate(async([path,body])=>{
  const res=await fetch(path,body?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  return {code:res.status,cache:res.headers.get('cache-control'),body:await res.json()}
},[path,body])
async function seed(){
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp
    // This counter spans the whole database. Keep unrelated scheduled
    // activity out of the measurements and the synthetic conversation.
    db.setSetting('yw:initMode','none')
    const reference={id:'tone0',data:{voice:{provider:'browser',rate:1,pitch:1}}}
    YWVecMemApp.data.officials=[...YWVecMemApp.data.officials,reference,
      ...Array.from({length:480},(_,i)=>({id:'not-installed-'+i,data:{}}))]
    db.tx(()=>{
      db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES('tone0','official','聲音範例',?,900,900)",
        JSON.stringify(reference.data))
      for(let i=1;i<=540;i++){
        const data={
          gender:'女',age:'27',occupation:'導覽員',tags:{core:['幽默']},
          speech:{notes:'說話有條理',callUser:'PRIVATE_ADDRESS'},persona:'PERSONA_FIELD',
          background:'PRIVATE_BACKGROUND'+'資料'.repeat(768),relation:'PRIVATE_RELATION',
          voice:i%5?{provider:'browser',voiceName:'聲音'+i,language:'zh-TW',rate:1.05,pitch:1,extra:'preserve'}:undefined,
          nativeLang:i===1?{code:'ja',subs:true}:i===2?'en':i===3?{code:'ko',subs:false}:undefined,
          voiceSamples:['第一句','第二句']
        }
        db.run("INSERT INTO characters(id,kind,name,data,pinned,created_at,updated_at) VALUES(?,?,?,?,1,?,?)",
          'tone'+i,i<=260?'custom':'npc','試音'+i,JSON.stringify(data),i,i)
      }
    })
    await __yuwenLocal.flush()
  })
}
async function compare(){
  const data=await page.evaluate(async address=>{
    const {db}=YWVecMemApp,all=db.all,get=db.get
    const measured=async path=>{
      let queries=0
      function count(fn){return function(sql,...args){
        if(/\bFROM\s+characters\b/i.test(sql))queries++
        return fn.call(this,sql,...args)
      }}
      db.all=count(all);db.get=count(get)
      try{
        const start=performance.now()
        const response=await fetch(path)
        const json=await response.text()
        return {time:Math.round(performance.now()-start),queries,bytes:new TextEncoder().encode(json).length,
          code:response.status,cache:response.headers.get('Cache-Control'),body:JSON.parse(json)}
      }finally{db.all=all;db.get=get}
    }
    const full=await measured('/api/characters')
    const list=await measured(address)
    if(!Array.isArray(list.body?.rows))return {error:[list.code,list.body?.error]}
    const compact=list.body.rows
    const expected=full.body.map(({id,name,kind,avatar,createdAt,data:{voice,voiceSamples,nativeLang}})=>
      ({id,name,kind,avatar,createdAt,data:{voice,voiceSamples,nativeLang}}))
    const same=compact.length===expected.length&&compact.every((c,i)=>JSON.stringify(c)===JSON.stringify(expected[i]))
    const cached=await measured(address+'&since='+encodeURIComponent(list.body.revision))
    const omit=({body,...info})=>info
    const flags=await measured('/api/voices/builtin')
    return {full:omit(full),list:omit(list),cached:omit(cached),flags:omit(flags),
      size:compact.length,same,revision:list.body.revision,exact:cached.body.unchanged===true&&!cached.body.rows,
      leak:/PRIVATE_|PERSONA_FIELD|wallet|background/.test(JSON.stringify(compact)),
      matching:JSON.stringify(flags.body.chars)===JSON.stringify(list.body.builtin)}
  },address)
  console.log(data)
  assert.ok(!data.error)
  assert.ok(data.size>=540&&data.same&&data.exact&&data.matching&&!data.leak)
  assert.ok(data.list.bytes<data.full.bytes/3)
  assert.match(data.list.cache,/no-store/)
  assert.equal(data.list.queries,1)
  assert.equal(data.flags.queries,1)
  assert.match(data.flags.cache,/no-store/)
  assert.equal(data.cached.queries,0)
  return data.revision
}
async function checks(revision){
  const detail=await send(member)
  assert.equal(detail.code,200)
  assert.match(detail.cache,/no-store/)
  assert.equal(detail.body.data.nativeLang.code,'ja')
  assert.equal(detail.body.data.persona,'PERSONA_FIELD')
  assert.equal(detail.body.data.speech.notes,'說話有條理')
  assert.doesNotMatch(JSON.stringify(detail.body),/PRIVATE_|wallet|background/)
  const {data:{voice},createdAt}=detail.body
  const body={createdAt,previousVoice:voice,name:'wrong',data:{voice:{...voice,rate:1.15},background:'wrong'}}
  assert.equal((await send(member,{...body,createdAt:createdAt+1})).code,409)
  assert.equal((await send(member,{...body,data:{voice:[]}})).code,400)
  assert.equal((await send(member,{...body,restoreVoice:true})).code,404)
  const first=await send(member,body)
  assert.equal(first.code,200)
  assert.equal(first.body.name,'試音1')
  assert.equal(first.body.data.voice.rate,1.15)
  assert.equal(first.body.data.voice.extra,'preserve')
  assert.doesNotMatch(JSON.stringify(first),/PRIVATE_|wallet|background/)
  assert.equal((await send(member,body)).code,409)
  const changed=await send(address+'&since='+encodeURIComponent(revision))
  assert.ok(changed.body.revision!==revision)
  assert.equal(changed.body.rows.find(c=>c.id==='tone1').data.voice.rate,1.15)
  const stored=await send('/api/characters/tone1')
  assert.match(stored.body.data.background,/^PRIVATE_BACKGROUND/)
  const builtin=changed.body.rows.find(c=>c.kind==='official'&&changed.body.builtin[c.id])
  assert.equal(builtin?.id,'tone0')
  {
    const path='/api/characters/'+encodeURIComponent(builtin.id)+'?view=voice'
    const reset={previousVoice:builtin.data.voice,createdAt:builtin.createdAt,restoreVoice:true}
    const change=await send(path,{...reset,restoreVoice:false,data:{voice:{...builtin.data.voice,browserVoice:'fixture-voice'}}})
    assert.equal(change.code,200)
    assert.equal(change.body.builtin.same,false)
    assert.equal((await send(path,reset)).code,409)
    const back=await send(path,{...reset,previousVoice:change.body.data.voice})
    assert.equal(back.code,200)
    assert.notEqual(back.body.data.voice.browserVoice,'fixture-voice')
  }
  console.log('✓ narrow list, full voice settings on demand, version checks, unchanged private fields')
}
async function interactions(){
  page.setDefaultTimeout(9000)
  const summary=await send(address)
  const ordered=summary.body.rows.filter(c=>c.kind!=='npc')
  const other=summary.body.rows.filter(c=>c.kind==='npc')
  const first=ordered.findIndex(c=>c.id==='tone1')
  assert.ok(first>=0&&first<7)
  await page.evaluate(()=>{
    // Hold the acknowledgement *after* the real local write (or read)
    // to exercise rapid taps, typing, navigation and owner changes.
    const original=window.fetch
    window.logVoice=[]
    window.fetch=async function(path,init){
      const url=new URL(path?.url||path,location.href)
      if(url.searchParams.get('view')!=='voice')return original.call(this,path,init)
      const method=init?.method||'GET'
      const name=method+' '+url.pathname
      logVoice.push([name,url.searchParams.has('since')])
      if(window.failVoice===name){
        window.failVoice=null
        return new Response(JSON.stringify({error:'暫時無法使用'}),{status:503})
      }
      const response=await original.call(this,path,init)
      if(window.delayVoice===name){
        window.delayVoice=null
        await new Promise(r=>window.unblockVoice=()=>{window.unblockVoice=null;r()})
      }
      return response
    }
    WarmthOS.nav('Voice.html')
  })
  await page.frameLocator('iframe[src*="Voice.html"]').last().locator('#main [data-act=all]').waitFor()
  const f=page.frames().find(x=>x.url().includes('/os/Voice.html'))
  const get=selector=>f.locator(selector)
  const visible=selector=>get(selector).waitFor({state:'visible'})
  const goto=id=>f.evaluate(id=>{location.hash=id?'#c='+encodeURIComponent(id):''},id)
  const waitHeld=()=>page.waitForFunction(()=>!!window.unblockVoice)
  const release=()=>page.evaluate(()=>window.unblockVoice())
  const count=async name=>page.evaluate(name=>logVoice.filter(([action])=>action===name).length,name)
  const row=i=>get('.vc-main[data-i="'+i+'"]')
  const jump=async (kind,last,index,name)=>{
    const blocks=get('.voice-window[data-list='+kind+']')
    await (last?blocks.last():blocks.first()).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await row(index).waitFor({state:'attached'})
    assert.equal(await row(index).locator('b').textContent(),name)
    assert.ok(await get('.vc').count()<=84)
  }
  assert.equal(await get('.vc').count(),7)
  await get('#main [data-act=all]').click()
  await get('.voice-window .vc').first().waitFor({state:'visible'})
  assert.equal(await get('[data-list=npcs]').count(),0)
  await jump('chars',true,ordered.length-1,ordered.at(-1).name)
  await get('#main [data-act=npc]').click()
  await visible('[data-act=npc][aria-expanded=true]')
  await jump('npcs',true,ordered.length+other.length-1,other.at(-1).name)
  const focus=await f.evaluate(()=>{
    const target=document.querySelector('.voice-window[tabindex="0"]')
    target.focus()
    return [target.contains(document.activeElement),document.activeElement.tagName]
  })
  assert.deepEqual(focus,[true,'BUTTON'])
  await jump('chars',false,first,ordered[first].name)
  console.log('✓ bounded controls at both ends of both lists, correct names and keyboard focus',await get('.vc').count())
  const atRest=await f.evaluate(()=>{
    const first=document.querySelector('.vc-main[data-i="0"]')
    first.focus()
    window.probeFirst=first
    window.dispatchEvent(new Event('wos:cover'))
    const blocks=document.querySelectorAll('[data-list=npcs]')
    blocks[blocks.length-1].scrollIntoView({behavior:'instant'})
    return document.querySelectorAll('.vc').length
  })
  await page.waitForTimeout(180)
  assert.equal(await get('.vc').count(),atRest)
  await f.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')))
  await page.waitForFunction(()=>logVoice.some(([name,since])=>name==='GET /api/characters'&&since))
  await row(ordered.length+other.length-1).waitFor({state:'attached'})
  assert.equal(await f.evaluate(()=>window.probeFirst===document.activeElement),true)
  await jump('chars',false,first,ordered[first].name)
  await f.evaluate(()=>{location.hash='#call'})
  await f.waitForFunction(()=>document.querySelector('#subMain')?.textContent.includes('外語角色的字幕'))
  const subtitles=await get('#subMain').textContent()
  assert.match(subtitles,/用在試音1/)
  assert.doesNotMatch(subtitles,/試音3/)
  await goto('')
  await get('#sub').waitFor({state:'hidden'})
  await jump('chars',false,first,ordered[first].name)
  console.log('✓ no offscreen mounting, focus and native language subtitle controls retained')
  const write='#subMain [data-act=write]'
  const save='#subFoot [data-act=save]'
  const update=async msg=>{
    await get(write).click()
    await get('#writeIn').fill(msg)
    await get('[data-act=write-ok]').click()
    await visible(save+':enabled')
  }
  await page.evaluate(()=>{window.failVoice='GET /api/characters/tone1'})
  await row(first).click()
  await get('[data-act=retry-role]').click()
  await visible(write)
  assert.equal(await get('#subTitle').textContent(),'試音1的聲音')
  await update('第一版試聽')
  const put='PUT /api/characters/tone1'
  await page.evaluate(put=>{window.delayVoice=put},put)
  await get(save).evaluate(b=>{b.click();b.click()})
  await waitHeld()
  assert.equal(await count(put),1)
  assert.equal((await send(member)).body.data.voice.previewText,'第一版試聽')
  await get(write).click()
  await get('#writeIn').fill('邊儲存邊修改')
  await get('[data-act=write-ok]').click()
  assert.equal(await get(save).isDisabled(),true)
  await release()
  await visible(save+':enabled')
  assert.match(await get('#subMain').textContent(),/邊儲存邊修改/)
  await get(save).click()
  await f.waitForFunction(()=>document.querySelector('#subFoot [data-act=save]')?.textContent==='儲存'&&document.querySelector('#subFoot [data-act=save]').disabled)
  assert.equal(await count(put),2)
  const after=(await send(member)).body
  assert.equal(after.data.voice.previewText,'邊儲存邊修改')
  assert.equal(after.data.voice.extra,'preserve')
  console.log('✓ retry, double tap suppressed, edit made during save retained')
  await page.evaluate(()=>{window.delayVoice='GET /api/characters/tone2'})
  await goto('tone2')
  await waitHeld()
  await goto('tone1')
  await visible(write)
  await release()
  await f.waitForFunction(()=>document.querySelector('#subTitle').textContent==='試音1的聲音')
  await update('衝突保留在編輯器')
  assert.equal((await send(member,{createdAt:after.createdAt,previousVoice:after.data.voice,
    data:{voice:{...after.data.voice,previewText:'外部變更'}}})).code,200)
  await get(save).click()
  await f.waitForFunction(()=>document.querySelector('#toast').textContent.includes('其他地方'))
  assert.match(await get('#subMain').textContent(),/衝突保留在編輯器/)
  assert.equal((await send(member)).body.data.voice.previewText,'外部變更')
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
  await f.waitForFunction(()=>document.body.textContent.includes('已切換帳號'))
  await page.waitForTimeout(680)
  assert.doesNotMatch(await get('body').textContent(),/試音1|PRIVATE_|衝突保留/)
  console.log('✓ no stale navigation, conflict never overwrites stored settings, owner exit clears editor')
}
try{
  await boot()
  await seed()
  const revision=await compare()
  await checks(revision)
  await interactions()
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}
