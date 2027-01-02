// Load only an isolated local database. Delay an actual response, never a
// generated reply or a request to an external service.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const {page,browser,base,srv}=await localBrowser()
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try {
  await page.addInitScript(()=>{
    if(top!==window)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    const prefs={'warmth.beta.welcome.v1':1,'warmth.intro.v2':1,'warmth.intro.seen':1,
      'warmth.guide.offer.v1':1,'warmth.create.auto':'off',
      yowen_supabase_auth_v1:JSON.stringify({refresh_token:'fixture',user:{id:'role-test'}}),
      yowen_session:JSON.stringify({id:'role-test',login:'tester',nick:'測試'})}
    for(const [k,v] of Object.entries(prefs))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:35000})
  await page.evaluate(()=>{
    const db=YWVecMemApp.db, stamp=Date.now()
    for(const id of ['local-name','local-remove']){
      db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'custom',?,?,?,?)",
        id,'原角色'+id,JSON.stringify({proactiveOff:true}),stamp,stamp)
    }
    WarmthOS.nav('Library.html#my')
  })
  await page.locator('iframe[src*="Library.html"]').last().contentFrame().locator('[data-avatar-menu=ready]').waitFor({state:'attached',timeout:30000})
  const panel=page.frames().find(f=>f.url().includes('/Library.html'))
  await panel.waitForFunction(()=>window.YWHub?.S.byId['me:local-name']&&YWHub.S._off?.length>50,null,{timeout:30000})
  const ordered=await panel.evaluate(async()=>{
    const H=YWHub, S=H.S, db=top.YWVecMemApp.db
    const read=top.fetch
    let release,held
    const started=new Promise(r=>{held=r})
    top.fetch=async function(path,init){
      if(String(path)!=='/api/characters')return read.apply(this,arguments)
      top.fetch=read
      const res=await read.call(this,path,init)
      await new Promise(r=>{release=r;held()})
      return res
    }
    const old=H.loadMine()
    await started
    db.run("UPDATE characters SET name='新名字' WHERE id='local-name'")
    db.run("DELETE FROM characters WHERE id='local-remove'")
    await H.loadMine()
    H.rebuild()
    const name=()=>S.byId['me:local-name']?.name
    const current=name()
    release()
    await old
    H.rebuild()
    return {current,after:name(),removed:!S.byId['me:local-remove'],forgotten:!S.raw['me:local-remove']}
  })
  console.log('Latest catalog',ordered)
  assert.deepEqual(ordered,{current:'新名字',after:'新名字',removed:true,forgotten:true})
  const failure=await panel.evaluate(async()=>{
    const H=YWHub,S=H.S,read=top.fetch
    const calls=window.mineCalls=[]
    top.fetch=async function(path){
      if(String(path)==='/api/characters'){
        calls.push('personal')
        if(calls.length===1) return new Response('{}',{status:503})
      }
      if(String(path).startsWith('/api/officials')) calls.push('official')
      return read.apply(this,arguments)
    }
    window.restoreMine=()=>{top.fetch=read}
    await H.loadMine()
    H.rebuild(); H.render()
    return {status:S.st.mine,name:S.byId['me:local-name']?.name,
      alert:!!document.querySelector('[role=alert] [data-a="retry-mine"]')}
  })
  console.log('Personal source outage',failure)
  assert.deepEqual(failure,{status:'error',name:'新名字',alert:true})
  await panel.locator('[data-a="retry-mine"]').click()
  await panel.waitForFunction(()=>YWHub.S.st.mine==='ready'&&!document.querySelector('[data-a="retry-mine"]'))
  assert.deepEqual(await panel.evaluate(()=>{ restoreMine(); return mineCalls }),['personal','personal'])
  const slices=await panel.evaluate(async()=>{
    const H=YWHub, S=H.S, D=YWHubData
    const build=D.fromOfficial, ids=S._off.map(x=>x.id)
    const pending=S._off
    S._off=[]
    let built=0, halfway=false, complete=false, started
    const ready=new Promise(r=>{started=r})
    D.fromOfficial=function(item) {
      if(!built++) setTimeout(()=>{
        halfway=built>0&&built<ids.length
        complete=S._off.length===0&&S.st.off==='loading'&&S.byId[ids[0]]===pending[0]
        started()
      },0)
      return build(item)
    }
    await Promise.all([H.loadOfficial(),H.loadOfficial(),ready])
    D.fromOfficial=build
    H.rebuild()
    return {built,total:ids.length,halfway,complete,same:ids.every((id,i)=>S._off[i]?.id===id&&S.raw[id])}
  })
  console.log('Indexing',slices)
  assert.equal(slices.built,slices.total)
  assert.ok(slices.halfway&&slices.complete&&slices.same)
  const hidden=await panel.evaluate(async()=>{
    const H=YWHub,S=H.S,D=YWHubData,build=D.fromOfficial
    const total=S._off.length
    S._off=[]
    let built=0, before=-1, during=-1, resumed
    const raised=new Promise(r=>{resumed=r})
    D.fromOfficial=function(item){
      if(!built++) setTimeout(()=>{
        window.dispatchEvent(new CustomEvent('wos:cover'))
        before=built
        setTimeout(()=>{
          during=built
          window.dispatchEvent(new CustomEvent('wos:uncover'))
          resumed()
        },150)
      },0)
      return build(item)
    }
    try {
      await Promise.all([H.loadOfficial(),raised])
      H.rebuild()
      return {before,during,total,built,committed:S._off.length,status:S.st.off}
    } finally { D.fromOfficial=build }
  })
  console.log('Covered library',hidden)
  assert.ok(hidden.before>0&&hidden.before<hidden.total)
  assert.equal(hidden.during,hidden.before)
  assert.equal(hidden.built,hidden.total)
  assert.equal(hidden.committed,hidden.total)
  assert.equal(hidden.status,'ready')
  const detail=await panel.evaluate(async()=>{
    const H=YWHub, S=H.S, C=WarmthCharLib
    const original={list:C.list,get:C.get}
    let name='社群摘要', calls=0, pending=[]
    const delay=()=>new Promise(r=>setTimeout(r,0))
    try {
      C.list=async()=>({code:'ready',items:[{id:'one',name}]})
      C.get=()=>{ calls++; return new Promise(resolve=>pending.push(resolve)) }
      const refresh=async()=>{await H.loadCommunity();H.rebuild()}
      const id='cm:one'
      await refresh()
      H.openDetail(id)
      H.openDetail(id)
      await delay()
      const duplicate=calls
      name='新版摘要'
      await refresh()
      pending.splice(0).forEach(resolve=>resolve({id:'one',name:'舊版內容',card:{data:{}}}))
      await delay()
      const latest=S.byId[id]?.name, raw=S.raw[id]?.name
      H.pageClose(true)
      H.openDetail(id)
      await delay()
      const first=pending.splice(0)
      first.forEach(resolve=>resolve({id:'one',name:'新版內容',card:{data:{}}}))
      await delay()
      const final=S.byId[id]?.name
      H.pageClose(true)
      return {duplicate,latest,raw,calls,final}
    }finally{Object.assign(C,original)}
  })
  console.log('Community revisions',detail)
  assert.deepEqual(detail,{duplicate:1,latest:'新版摘要',raw:'新版摘要',calls:2,final:'新版內容'})
  const after=await panel.evaluate(async()=>{
    const H=YWHub,S=H.S,D=YWHubData,build=D.fromOfficial
    const total=S._off.length
    S._off=[]
    let made=0
    D.fromOfficial=function(item){
      if(!made++) setTimeout(()=>{
        top.localStorage.setItem('yowen_session',JSON.stringify({id:'role-other'}))
        top.dispatchEvent(new StorageEvent('storage',{key:'yowen_session'}))
      },0)
      return build(item)
    }
    await H.loadOfficial()
    await new Promise(r=>setTimeout(r,50))
    H.rebuild()
    return {partial:made>0&&made<total,raw:Object.keys(S.raw).length,count:S.list.length,
      covers:document.querySelectorAll('.hb-cover[data-id]').length,live:S.live}
  })
  console.log('Owner handoff',after)
  assert.deepEqual(after,{partial:true,raw:0,count:0,covers:0,live:false})
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}
