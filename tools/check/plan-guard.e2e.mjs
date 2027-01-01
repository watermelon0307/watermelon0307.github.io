// Real job dispatch, strictly local. A restored permission or an identical
// replacement must not authorize a stream from an earlier request.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
await withAngel(async page=>{
  await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app
    angelAdd('reader')
    angelAdd('other')
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'")
    const save=id=>api('life/plans',{id,title:'閱讀',characterId:'reader',time:'15:00',repeat:'daily',kind:'message'})
    const remove=id=>api('life/plans/'+id,{},'DELETE')
    window.trace={keys:[],started:[],aborted:[],errors:[]}
    for(const id of ['aa','bb','9','wrong','sent']){
      await save(id)
      trace.keys.push(db.get("SELECT id FROM jobs WHERE status='pending' AND type='plan' AND json_extract(payload,'$.planId')=?",id).id)
    }
    db.run("UPDATE jobs SET payload=? WHERE id=?",JSON.stringify({planId:9}),trace.keys[2])
    db.run("UPDATE jobs SET character_id='other' WHERE id=?",trace.keys[3])
    app.push=undefined
    sim.model={name:'fixture',model:'local',async stream(req,write){
      const job=db.get("SELECT id FROM jobs WHERE status='running' AND type='plan'")
      const pos=trace.keys.indexOf(job?.id)
      trace.started.push(pos)
      try{
        if(pos===0) {
          await api('characters/reader/rel',{restrict:{proactive:false}})
          await api('characters/reader/rel',{restrict:{proactive:true}})
        }
        if(pos===1) {await remove('bb');await save('bb')}
      }catch(e){trace.errors.push(e.message)}
      trace.aborted.push(!!req.signal?.aborted)
      const msg='讀一本書 '+pos+'。'
      write?.(msg+'\n')
      return msg
    }}
    sim.now+=3600000
  })
  await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT status FROM jobs WHERE id=?",trace.keys.at(-1))?.status==='done',
    null,{timeout:50000,polling:150})
  const result=await page.evaluate(()=>{
    const {db}=YWVecMemApp
    return {...trace,status:trace.keys.map(id=>db.get('SELECT status FROM jobs WHERE id=?',id).status),
      messages:db.all("SELECT content FROM messages WHERE sender IN ('reader','other')").map(row=>row.content.trim()),
      plans:db.all("SELECT json_extract(payload,'$.planId') id FROM jobs WHERE type='plan' AND status='pending' ORDER BY 1").map(x=>x.id),
      notes:db.get("SELECT COUNT(*) n FROM footprints WHERE kind='plan'").n}
  })
  assert.deepEqual(result.errors,[])
  assert.deepEqual(result.started,[0,1,4])
  assert.deepEqual(result.aborted,[true,true,false])
  assert.deepEqual(result.status.slice(0,2),['cancelled','cancelled'])
  assert.deepEqual(result.messages,['讀一本書 4。'])
  assert.deepEqual(result.plans,['bb','sent'])
  assert.equal(result.notes,1)
  console.log('✓ Permission revoked and re-enabled, identical recreated plan, non-string key and wrong recipient isolated')
})
