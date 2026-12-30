// Two real, independent in-memory SQLite stores on loopback.
import {readFile} from 'node:fs/promises'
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
      yowen_session:JSON.stringify({id:'u_role_batch',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVoiceAPI&&window.WarmthOS?.homeReady,null,{timeout:45000})
}
try {
  const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8')
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:src+'\nwindow.roleTest={En,zA,dCA};'}))
  await boot()
  const report=await page.evaluate(async()=>{
    const {En,zA,dCA}=window.roleTest
    const db=new dCA(':memory:'),other=new dCA(':memory:')
    const check=(ok,msg)=>{if(!ok)throw Error(msg)}
    const add=(d,i,name,size=768)=>d.run(
      'INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,?,?,?,?,?)',
      'batch'+i,i<261?'custom':'npc',name,
      JSON.stringify({tags:{core:['幽默']},background:'資料'.repeat(size),voice:{provider:'browser',rate:1.05}}),i,i)
    db.tx(()=>{for(let i=0;i<541;i++)add(db,i,'角色'+i)})
    add(other,0,'另一份存檔')
    let reads=0
    for(const key of ['get','all']){
      const original=db[key]
      db[key]=function(sql,...args){
        if(/\bFROM\s+characters\b/i.test(sql))reads++
        return original.call(this,sql,...args)
      }
    }
    const take=use=>{
      db.raw.forgetCharacters()
      reads=0
      const start=performance.now()
      const list=En(db)
      if(!use)db.raw.forgetCharacters()
      const results=list.map(row=>zA(db,row.id))
      const ms=Math.round(10*(performance.now()-start))/10,sql=reads
      check(list.length===261&&JSON.stringify(list)===JSON.stringify(results),'different settings')
      check(results.every((row,i)=>row.data!==list[i].data),'shared settings')
      return {ms,sql}
    }
    // A profile projection may be reused for permissions. It must never
    // shadow the full portrait or another database's copy of the role.
    const profileId='batch7';
    const portrait='local-preview-'+ 'e'.repeat(70*1024);
    db.run('UPDATE characters SET avatar=? WHERE id=?',portrait,profileId)
    const compact=()=>zA(db,profileId,"data"), full=()=>zA(db,profileId)
    const lite=compact()
    check(lite.avatar===null && lite.name==='角色7','data projection')
    const startReads=reads
    lite.data.tags.core.length=0
    check(compact().data.tags.core[0]==='幽默' && reads===startReads,'data projection cache')
    check(full().avatar===portrait && reads===startReads+1,'missing large portrait after background read')
    check(full().avatar===portrait && reads===startReads+1,'large portrait read twice')
    await Promise.resolve()
    check(full().avatar===portrait && reads===startReads+2,'full portrait grant after microtask')
    db.run('UPDATE characters SET avatar=? WHERE id=?','small',profileId)
    check(En(db,{fields:'data'}).every(ch=>ch.avatar===null),'roster projection')
    check(full().avatar==='small','missing portrait after borrowed batch')
    const beforeCompact=reads
    compact()
    check(full().avatar==='small' && reads===beforeCompact,'projection replaced full cache')
    try {
      db.tx(()=>{
        db.run('UPDATE characters SET avatar=?,name=? WHERE id=?','temporary','暫存',profileId)
        check(compact().name==='暫存' && full().avatar==='temporary','projection in transaction')
        throw Error('undo')
      })
    } catch(e) { if (e.message!=='undo') throw e }
    check(compact().name==='角色7' && full().avatar==='small','projection rollback')
    db.run('UPDATE characters SET avatar=NULL WHERE id=?',profileId)
    check(full().avatar===null,'explicit null portrait')
    const nullReads=reads
    check(full().avatar===null && reads===nullReads,'null portrait cache')
    const trials=[]
    for(let i=0;i<3;i++){
      const a=take(i%2===0),b=take(i%2!==0)
      trials.push(i%2===0?{control:b,batch:a}:{control:a,batch:b})
    }
    const id='batch0'
    const current=()=>zA(db,id)
    const all=En(db,{includeNpc:true})
    check(all.length===541&&db.raw.roleBatch.size===541,'include NPC')
    check(zA(other,id).name==='另一份存檔','cross store')
    const first=current()
    first.data.tags.core[0]='改過'
    check(current().data.tags.core[0]==='幽默','mutated')
    En(db)
    check(db.raw.roleBatch.size===261&&!db.raw.roleBatch.has('batch300'),'narrower query')
    await Promise.resolve()
    check(!db.raw.roleBatch,'batch retained')
    En(db)
    db.tx(()=>{
      db.run('UPDATE characters SET name=? WHERE id=?','更新',id)
      check(!db.raw.roleBatch&&current().name==='更新','stale write')
      try{
        db.tx(()=>{
          db.run('UPDATE characters SET name=? WHERE id=?','還原前',id)
          En(db)
          check(current().name==='還原前','stale inside transaction')
          throw Error('undo')
        })
      }catch(e){if(e.message!=='undo')throw e}
      check(!db.raw.roleBatch&&current().name==='更新','stale rollback')
    })
    add(db,550,'含大檔案',40000)
    En(db,{includeNpc:true})
    check(!db.raw.roleBatch.has('batch550')&&zA(db,'batch550').name==='含大檔案','large row')
    check(!db.raw.characterRows.has('batch550'),'large persistent')
    const large=()=>zA(db,'batch550')
    const mark=reads
    large().data.tags.core[0]='改動'
    check(large().data.tags.core[0]==='幽默'&&reads===mark,'one turn, independent values')
    await Promise.resolve()
    check(!db.raw.turnCharacter&&!db.raw.characterRows.has('batch550'),'retained across await')
    db.run("UPDATE characters SET avatar=? WHERE id='batch550'",'x'.repeat(1536*1024))
    const original=large()
    check(large().avatar===original.avatar&&reads===mark+1,'portrait read twice')
    add(other,550,'其他存檔',40000)
    check(zA(other,'batch550').name==='其他存檔' && large().name==='含大檔案','large row in two stores')
    try {
      db.tx(()=>{
        db.run("UPDATE characters SET name='暫時修改' WHERE id='batch550'")
        check(!db.raw.turnCharacter&&large().name==='暫時修改','large row stale after write')
        throw Error('rollback')
      })
    }catch(e){if(e.message!=='rollback')throw e}
    check(!db.raw.turnCharacter&&large().name==='含大檔案','large row stale after rollback')
    db.run("UPDATE characters SET avatar=? WHERE id='batch550'",'x'.repeat(2*1024*1024))
    check(large().avatar.length===2*1024*1024&&!db.raw.turnCharacter,'turn limit')
    db.run("UPDATE characters SET avatar=NULL WHERE id='batch550'")
    db.tx(()=>{for(let i=551;i<1200;i++)add(db,i,'一般角色',0)})
    En(db,{includeNpc:true})
    check(db.raw.roleBatch.size===1024&&zA(db,'batch1199').name==='一般角色','batch cap')
    db.raw.forgetCharacters()
    for(let i=0;i<60;i++)zA(db,'batch'+i)
    check(db.raw.characterRows.size===32,'LRU grew')
    db.tx(()=>{for(let i=0;i<50;i++)db.run('UPDATE characters SET avatar=? WHERE id=?','資'.repeat(46000),'batch'+i)})
    En(db)
    check(db.raw.roleBatch.size<261&&db.raw.roleBatch.size>0,'byte cap')
    db.run('DELETE FROM characters WHERE id=?',id)
    check(!current()&&zA(other,id).name==='另一份存檔','stale delete')
    En(db)
    large()
    check(!!db.raw.turnCharacter,'no large row before close')
    db.raw.close()
    other.raw.close()
    check(!db.raw.roleBatch&&!db.raw.characterRows.size&&!db.raw.turnCharacter,'stale close')
    return trials
  })
  assert.deepEqual(errors,[])
  console.log(JSON.stringify(report))
  for(const {control,batch} of report){
    assert.equal(control.sql,262)
    assert.equal(batch.sql,1)
  }
}finally{await browser.close();srv.close()}
