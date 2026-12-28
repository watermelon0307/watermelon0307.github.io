// Production finder + sql.js. Exercise invalid data without writing invalid
// records into the Home profile. No account, network or model is needed.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

await withAngel(async page=>{
  const report=await page.evaluate(async()=>{
    const {openFinder,primaryChannels}=await import('/os/finder/catalog.mjs')
    const raw=new YWVecMemApp.db.raw.constructor(':memory:')
    const run=(sql,...args)=>raw.prepare(sql).run(...args)
    const db={raw,all:(sql,...args)=>raw.prepare(sql).all(...args)}
    const check=(ok,why)=>{if(!ok)throw Error(why)}
    try{
      raw.exec("CREATE TABLE characters(id TEXT PRIMARY KEY,kind TEXT DEFAULT 'custom',name TEXT,data TEXT,created_at INTEGER DEFAULT 1,pinned INTEGER DEFAULT 0);"+
        "CREATE TABLE conversations(id TEXT PRIMARY KEY,type TEXT DEFAULT 'direct',members TEXT,settings TEXT,created_at INTEGER DEFAULT 1,pinned INTEGER DEFAULT 0,last_message_at INTEGER DEFAULT 0);"+
        "WITH RECURSIVE nums(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM nums WHERE n<1050) "+
        "INSERT INTO characters(id,name,data) SELECT 'a'||n,'字'||n,'{}' FROM nums;"+
        "INSERT INTO conversations(id,members,settings) SELECT 'r'||id,json_array(id),'{}' FROM characters;"+
        "UPDATE characters SET rowid=-200 WHERE id='a0';"+
        "UPDATE characters SET rowid=9007199254740993 WHERE id='a1023';"+
        "UPDATE characters SET rowid=9007199254740994 WHERE id='a1024';")
      const conditions=['{','[]','false','"string"','null',null,'{"blocked":true}','{"blocked":0}',
        '{"blocked":""}','{"blockedMe":true}','{"rel":{"pause":{"until":9999}}}','{"rel":{"hidden":true}}',
        '{"rel":{"restrict":{"dm":false}}}','{"sandbox":true}']
      for(const [i,flags] of conditions.entries())run('UPDATE characters SET data=? WHERE id=?',flags,'a'+i)
      const restrictions=['','{','[]','"string"','null',null,'{"locked":true}','{"quiet":true}',
        '{"archived":true}','{"hidden":true}','{"deleted":true}','{"mode":"novel"}','{"branchOf":"base"}']
      for(const [i,settings] of restrictions.entries())run('UPDATE conversations SET settings=? WHERE id=?',settings,'ra'+(100+i))
      run('UPDATE characters SET data=? WHERE id=?','{"blocked":false,"blockedMe":{"until":1}}','a310')
      run('UPDATE conversations SET members=? WHERE id=?',' [ "a310" ] ','ra310')
      run('UPDATE conversations SET members=? WHERE id=?','[bad','ra311')
      run('INSERT INTO conversations(id,members,settings,pinned) VALUES(?,?,?,1)','higher','["a312"]','{"locked":true}')
      const allowed=primaryChannels(db,10)
      check(allowed.size===1051-conditions.length-restrictions.length-2,'size')
      check(allowed.has('ra310')&&!allowed.has('ra312'),'expiry or lock')
      let current=true,onYield,time=0
      const portions=[]
      const find=openFinder({db,current:()=>current,now:()=>10,clock:()=>time+=20,
        yield:async()=>{portions.push(time);onYield?.();await Promise.resolve()}})
      const choices=(signal,id)=>find(id?{op:'shortcuts',id}:{op:'shortcuts'},signal)
      const read=await choices()
      const compare=[...allowed].map(([room,{actor}])=>({room,id:actor.id,name:actor.name}))
      check(JSON.stringify(read.items)===JSON.stringify(compare),'mismatched pages')
      const batches=portions.length
      check(batches>=3,'not sliced')
      for(const item of ['a0','a310','a311','a312','a1023','a1024']){
        const got=(await choices(null,item)).items
        check(JSON.stringify(got)===JSON.stringify(compare.filter(row=>row.id===item)),'only '+item)
      }
      const controller=new AbortController()
      async function interrupted(fn){
        onYield=fn
        let rejected=false
        try{await choices(controller.signal)}catch(err){rejected=err.status===409}
        finally{onYield=null}
        check(rejected,'stale directory returned')
        check(raw.directoryListeners?.size===0,'retained listener')
      }
      await interrupted(()=>run('UPDATE conversations SET settings=? WHERE id=?','{"locked":true}','ra310'))
      check(!(await choices()).items.some(x=>x.id==='a310'),'live lock')
      await interrupted(()=>{current=false})
      current=true
      await interrupted(()=>controller.abort())
      return {batches,total:read.items.length,active:raw.directoryListeners?.size}
    }finally{raw.close()}
  })
  assert.equal(report.active,0)
  console.log('PASS directory paging, malformed flags, lock, switch, abort, precise rowid',JSON.stringify(report))
})
