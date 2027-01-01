// Failure injection touches a disposable store only. Keep the real router,
// SQLite transaction, request signals and the module download.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

let requests=0,finish,seen
const hold=new Promise(r=>finish=r)
const began=new Promise(r=>seen=r)
try {
  await withAngel(async page=>{
    const lib=await page.evaluate(async()=>{
      const {db}=YWVecMemApp
      angelAdd('blue');angelAdd('gold')
      db.tx(()=>{
        db.run("INSERT INTO sticker_cats(id,name,created_at,cover) VALUES('pack','保留',22,'a')")
        db.run("INSERT INTO stickers_ai(id,name,character_id,url,created_at,cat_id) VALUES('a','風','blue','/uploads/a',22,'pack'),('b','雨','blue','/uploads/b',22,'pack')")
        db.setSetting('stickers_off',['b','other'])
      })
      window.snapshotPack=()=>[
        db.get("SELECT name,cover FROM sticker_cats WHERE id='pack'"),
        db.all("SELECT id,character_id FROM stickers_ai WHERE cat_id='pack' ORDER BY id"),
        db.getSetting('stickers_off',[])
      ]
      window.job={
        changes:{name:'一起',cover:'b',characterId:'gold',off:false},
        expected:{name:'保留',cover:'a',members:[{id:'a',characterId:'blue',off:false},{id:'b',characterId:'blue',off:true}]}
      }
      window.savePack=async(payload=job,signal)=>{
        const r=await fetch('/api/sticker-cats/pack/changes',{method:'PUT',signal,headers:{'content-type':'application/json'},
          body:typeof payload==='string'?payload:JSON.stringify(payload)})
        return [r.status,(await r.json()).changed]
      }
      return (await fetch('/api/sticker-lib?view=builtin')).json()
    })
    assert.deepEqual(lib,{view:'builtin',stickers:[]})
    assert.equal(requests,0,'the idle read must not load the editor')
    const before=await page.evaluate(()=>snapshotPack())
    assert.equal(await page.evaluate(async()=>(await savePack())[0]),503)
    assert.deepEqual(await page.evaluate(()=>snapshotPack()),before)
    await page.evaluate(()=>{
      window.ctrl=new AbortController()
      window.blocked=savePack(job,ctrl.signal).catch(e=>[e.name])
      window.other=fetch('/api/sticker-lib').then(r=>r.json()).then(j=>j.atomicCategory)
    })
    let timeout
    try {
      await Promise.race([began,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('no reload')),18000)})])
    } finally {clearTimeout(timeout)}
    await page.evaluate(()=>ctrl.abort())
    assert.ok([499,'AbortError'].includes(await page.evaluate(async()=>(await blocked)[0])))
    finish()
    assert.equal(await page.evaluate(()=>other),true)
    assert.equal(requests,2,'one failed import and one shared retry')
    const res=await page.evaluate(async()=>{
      const db=YWVecMemApp.db, interrupted=[]
      for(const kind of ['abort','switch','pause']) {
        const prior=localStorage.getItem('yowen_session')
        const ctrl=new AbortController(),read=Request.prototype.text
        let count=0
        Request.prototype.text=async function(){
          const body=await read.call(this)
          if(this.url.endsWith('/sticker-cats/pack/changes')){
            count++
            if(kind==='abort')ctrl.abort()
            if(kind==='switch')localStorage.setItem('yowen_session',JSON.stringify({id:'another'}))
            if(kind==='pause')document.dispatchEvent(new Event('yw:writer-paused'))
          }
          return body
        }
        try {interrupted.push([(await savePack(job,ctrl.signal))[0],count])}
        finally {Request.prototype.text=read;localStorage.setItem('yowen_session',prior)}
      }
      const invalid=[]
      for(const v of ['{','null',{},[],{changes:{off:false},expected:{}},{...job,changes:{name:'錯',cover:'missing'}}])
        invalid.push((await savePack(v))[0])
      const moved=structuredClone(job)
      moved.expected.members.pop()
      const conflict=(await savePack(moved))[0]
      const notFound=(await savePack({...job,changes:{...job.changes,characterId:'absent'}}))[0]
      const update=(await savePack({...job,expected:{...job.expected,name:'不同'}}))[0]
      const pre=snapshotPack()
      db.raw.exec("CREATE TRIGGER bad_cfg BEFORE INSERT ON settings WHEN NEW.key='stickers_off' BEGIN SELECT RAISE(ABORT,'fixture'); END")
      const abort=(await savePack())[0]
      db.raw.exec('DROP TRIGGER bad_cfg')
      const rolled=snapshotPack()
      const saved=await savePack(),next=snapshotPack(),repeat=await savePack()
      const renew=(await savePack({changes:{characterId:null},expected:job.expected}))[0]
      return {interrupted,invalid,conflict,notFound,update,pre,abort,rolled,saved,next,repeat,renew,last:snapshotPack(),models:sim.calls}
    })
    assert.deepEqual(res.interrupted,[[499,1],[409,1],[409,1]])
    assert.deepEqual(res.invalid,Array(6).fill(400))
    assert.deepEqual([res.conflict,res.notFound,res.update,res.renew],[409,404,409,409])
    assert.deepEqual(res.pre,before)
    assert.equal(res.abort,500)
    assert.deepEqual(res.rolled,before)
    assert.deepEqual(res.saved,[200,true])
    assert.deepEqual(res.next,[{name:'一起',cover:'b'},[{id:'a',character_id:'gold'},{id:'b',character_id:'gold'}],['other']])
    assert.deepEqual(res.repeat,[200,false])
    assert.deepEqual(res.last,res.next)
    assert.equal(res.models,0)
    console.log('PASS lazy sticker manager, 503, shared retry, cancel, profile switch, bad payload, rollback and idempotent category change')
  },undefined,async page=>{
    await page.route('**/yw-sticker-routes.mjs*',async route=>{
      if(++requests===1)return route.fulfill({status:503,body:'unavailable'})
      seen()
      await hold
      return route.continue()
    })
  })
}finally{finish()}
