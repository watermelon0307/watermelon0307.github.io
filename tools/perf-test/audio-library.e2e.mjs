// Exercise real profile storage with synthetic metadata and empty media only.
// No audio provider, real account, model or third-party service is used.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {base,page,srv,browser}=await localBrowser({width:390,height:844},[],{
  persistentWebKit:true,
  serve(req,res,path){
    if(!['store','empty'].includes(path))return
    res.writeHead(200,{'content-type':'text/html;charset=utf-8','cache-control':'no-store'})
    res.end('<!doctype html><meta charset="utf-8"><body>'+(path==='empty'?'':[
      'yw-music-account','yw-audio','yw-music-core','yw-music-companion'
    ].map(f=>'<script src="/'+f+'.js"></script>').join('')))
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
const boot=async name=>{
  await page.goto(base+'/store?case='+name)
  await page.waitForFunction(()=>window.__ywMusicCompanion)
}
try{
  await page.addInitScript(()=>{
    const scenario=new URL(location.href).searchParams.get('case')
    const info=id=>({id,mode:'supabase',login:'test'})
    window.YowenID={session:()=>scenario==='signedout'?null:info('one')}
    window.login=id=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:info(id)}))
    const stats=window.stats={opens:0,queries:[],fail:scenario==='abort'}
    const open=IDBFactory.prototype.open
    IDBFactory.prototype.open=function(...args){
      if(args[0]==='yw_music_db')stats.opens++
      return open.apply(this,args)
    }
    for(const api of [IDBIndex,IDBObjectStore]){
      const all=api.prototype.getAll
      api.prototype.getAll=function(...args){
        stats.queries.push([this.name,args[0]??null])
        return all.apply(this,args)
      }
    }
    const add=IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add=function(row,...rest){
      if(stats.fail&&row.migratedFrom)throw new DOMException('test','QuotaExceededError')
      return add.call(this,row,...rest)
    }
  })
  await boot('signedout')
  await page.waitForTimeout(780)
  assert.equal(await page.evaluate(()=>stats.opens),0,'signed-out startup must not open the private library')
  await boot('fresh')
  await page.evaluate(()=>login('one'))
  await page.waitForTimeout(860)
  assert.deepEqual(await page.evaluate(()=>[stats.opens,stats.queries.length]),[1,1],'one read, including first-run migration')
  assert.deepEqual(await page.evaluate(async()=>{
    const {library:L}=YWMusicAccount
    await L.put({id:'a',createdAt:1,name:'draft'})
    const [ok]=await Promise.all(Array.from({length:12},()=>__ywAudio.refreshTracks()))
    return [ok,__ywAudio.tracks.map(t=>t.id),stats.queries.slice(1)]
  }),[true,['a'],[['byOwner','one']]])
  const isolated=await page.evaluate(async()=>{
    const A=YWMusicAccount, L=A.library
    A.write('yw_audio_v1',{currentId:'a'})
    A.write('yw_music_history_v1',[{id:'b',listenedMs:123}],'two')
    login('two')
    await L.put({id:'b',name:'other'})
    let denied=0
    for(const op of [()=>L.remove('a'),()=>L.put({id:'a',name:'changed'})]){
      try{await op()}catch{denied++}
    }
    login('one')
    await __ywAudio.refreshTracks()
    const media=__ywAudio.audioEl
    Object.defineProperties(media,{paused:{value:false,configurable:true},
      currentTime:{value:1,configurable:true},seeking:{value:false,configurable:true}})
    document.dispatchEvent(new CustomEvent('yw-music-play',{detail:{id:'a',name:'draft'}}))
    media.dispatchEvent(new Event('timeupdate'))
    const old=L.read().then(()=>false,e=>e.name==='AbortError')
    login('two')
    await __ywAudio.refreshTracks()
    const seen=__ywAudio.tracks.map(t=>t.id)
    const a=A.read('yw_music_history_v1',[],'one').at(-1), b=A.read('yw_music_history_v1',[],'two')
    login('one')
    await __ywAudio.refreshTracks()
    return [denied,await old,seen,a?.listenedMs,b,__ywAudio.tracks.map(t=>[t.id,t.name])]
  })
  assert.deepEqual(isolated,[2,true,['b'],1000,[{id:'b',listenedMs:123}],[['a','draft']]])
  assert.equal(await page.evaluate(async()=>{
    const delay=Promise.withResolvers()
    const pending=__ywAudio.importFiles([{name:'x.wav',type:'audio/wav'},{name:'x.lrc',type:'',text:()=>delay.promise}])
    login('two')
    delay.resolve('fixture')
    await pending
    return (await YWMusicAccount.library.read()).length
  }),1,'a delayed File read must not complete under a different account')
  console.log('✓ zero guest reads, one cold read, twelve refreshes share one indexed read, account switch and write isolation')

  // Recreate a v1 store without the optional index, with an unfinished
  // device migration, a cloud copy and a record owned by a third account.
  await page.goto(base+'/empty')
  await page.evaluate(async()=>{
    localStorage.clear()
    const request=req=>new Promise((resolve,reject)=>{
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
    await request(indexedDB.deleteDatabase('yw_music_db'))
    const req=indexedDB.open('yw_music_db',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('tracks',{keyPath:'id'})
    const db=await request(req)
    const tx=db.transaction('tracks','readwrite'),store=tx.objectStore('tracks')
    store.put({id:'legacy',blob:new Blob(['original'])})
    store.put({id:'second',ownerId:'third'})
    await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(new Error('seed failed '+tx.error?.name+' '+tx.error?.message))})
    db.close()
    localStorage.setItem('yw_music_legacy_owner_v1',JSON.stringify({ownerId:'demo'}))
    localStorage.setItem('yw_audio_v1:account:demo',JSON.stringify({currentId:'legacy'}))
    localStorage.setItem('yowen_demo_music_source_v1',JSON.stringify({id:'demo',target:'one'}))
  })
  await boot('abort')
  const legacy=await page.evaluate(async()=>{
    const A=YWMusicAccount
    async function rows(){
      const req=indexedDB.open('yw_music_db',1)
      const db=await new Promise(ok=>{req.onsuccess=()=>ok(req.result)})
      const list=db.transaction('tracks').objectStore('tracks').getAll()
      const entries=await new Promise(ok=>{list.onsuccess=()=>ok(list.result)})
      db.close()
      return Promise.all(entries.map(async x=>[x.id,x.ownerId||'',await x.blob?.text()||'']))
    }
    const failed=await __ywAudio.refreshTracks()
    const before=[failed,A.trackMigrationOwner(),A.cloudTrackMigration()?.ownerId,await rows()]
    stats.fail=false
    await __ywAudio.refreshTracks()
    await __ywAudio.refreshTracks()
    return [before,__ywAudio.current?.id,A.trackMigrationOwner(),A.cloudTrackMigration(),await rows()]
  })
  assert.deepEqual(legacy,[[false,'demo','one',[['legacy','','original'],['second','third','']]],
    'cloud:one:legacy','',null,[['cloud:one:legacy','one','original'],['legacy','demo','original'],['second','third','']]])
  await page.goto(base+'/empty')
  await page.evaluate(()=>{
    localStorage.clear()
    localStorage.setItem('yw_music_legacy_owner_v1',JSON.stringify({ownerId:'third',tracksMigratedAt:1}))
    localStorage.setItem('yowen_demo_music_source_v1',JSON.stringify({id:'third',target:'someone-else'}))
    localStorage.setItem('yw_music_history_v1:account:third',JSON.stringify([{id:'second'}]))
  })
  await boot('mismatch')
  assert.deepEqual(await page.evaluate(async()=>{
    await __ywAudio.refreshTracks()
    return [__ywAudio.tracks.map(t=>t.id),__ywMusicCompanion.history]
  }),[['cloud:one:legacy'],[]])
  // Duplicate a file over a chunk boundary, edit its metadata and open
  // both original and migrated bytes again without leaving the current page.
  const edited=await page.evaluate(async()=>{
    const media=__ywAudio, A=YWMusicAccount, L=A.library, boundary=1024*1024
    const data=new Uint8Array(boundary+9)
    data[0]=11; data[boundary-1]=21; data[boundary]=33; data[data.length-1]=99
    const payload=new File([data],'test.dat',{type:'application/octet-stream',lastModified:1736000000000})
    const id='cross'
    await L.put({id,blob:payload,source:'local',createdAt:50})
    await media.refreshTracks()
    const original=media.tracks.find(t=>t.id===id)
    const describe=async row=>{
      const buf=new Uint8Array(await row.blob.arrayBuffer())
      return [buf.length,buf[0],buf[boundary-1],buf[boundary],buf.at(-1),
        row.blob.type,row.blob.name,row.blob.lastModified,!!row.favorite]
    }
    const first=await describe(original)
    const sizes=[], read=Blob.prototype.arrayBuffer
    Blob.prototype.arrayBuffer=function(...args){sizes.push(this.size);return read.apply(this,args)}
    try { await media.toggleFavorite(id) }
    finally { Blob.prototype.arrayBuffer=read }
    const after=await describe(media.tracks.find(t=>t.id===id))
    await L.remove(id)
    const stale=await L.put(original).then(()=>false,e=>e.name==='AbortError')
    const lost=(await L.read()).some(t=>t.id===id)
    return [first,sizes,after,stale,lost]
  })
  const descriptor=[1048585,11,21,33,99,'application/octet-stream','test.dat',1736000000000]
  assert.deepEqual(edited,[[...descriptor,false],[1048576,9],[...descriptor,true],true,false])
  console.log('✓ metadata edit preserves File contents and stale edits cannot undo a removal')
  assert.deepEqual(errors,[])
  console.log('✓ v1 rollback, committed migration, source preserved, retries do not duplicate data, foreign handoff ignored')
}finally{await browser.close();srv.close()}
