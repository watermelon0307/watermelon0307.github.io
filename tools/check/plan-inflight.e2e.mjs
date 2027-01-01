// Let the actual scheduler run a whole due batch. A local provider edits
// the plan while the request is in flight and deliberately ignores abort.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

await withAngel(async page=>{
  await page.evaluate(async()=>{
    const app=YWVecMemApp, {db}=app
    for(const id of ['reader','guest']) angelAdd(id)
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'")
    const date=new Date(sim.now)
    const day=[date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
    const input=(id,changes={})=>({id,title:'讀書 '+id,characterId:'reader',time:'15:00',
      repeat:id==='daily'?'daily':'once',date:day,kind:id==='ring'?'call':'message',...changes})
    const post=(id,changes)=>api('life/plans',input(id,changes))
    const running=()=>db.get("SELECT json_extract(payload,'$.planId') id FROM jobs WHERE type='plan' AND status='running'")
    const results=window.planTest={models:[],signals:{},errors:[],keys:{},rings:0}
    const later={title:'改到傍晚',characterId:'guest',time:'18:00'}
    const cases=['move','remove','recreate','pause','ring','rollback','daily','once']
    for(const id of cases) {
      await post(id)
      results.keys[id]=db.get("SELECT id FROM jobs WHERE type='plan' AND status='pending' AND json_extract(payload,'$.planId')=?",id).id
    }
    const change=async id=>{
      if(id==='remove'||id==='recreate') await api('life/plans/'+id,{},'DELETE')
      if(id==='move'||id==='ring'||id==='recreate') await post(id,later)
      if(id==='pause') await post(id,{active:false})
      if(id==='rollback'){
        const run=db.run
        db.run=function(sql,...args){
          if(sql.startsWith('INSERT INTO jobs')&&args[1]==='plan')throw Error('fixture full')
          return run.call(this,sql,...args)
        }
        try {await post(id,later);results.errors.push('accepted failed edit')}
        catch {results.rollback=true}
        finally {db.run=run}
      }
    }
    app.push={async send(){
      if(running()?.id==='ring'){
        results.rings++
        try{await change('ring')}catch(err){results.errors.push(err.message)}
      }
    }}
    sim.model={name:'fixture',model:'local',async stream(q,write){
      const id=running()?.id
      if(q.purpose!=='chat'||!id){results.errors.push('unexpected purpose '+q.purpose);throw Error('unexpected request')}
      results.models.push(id)
      try{await change(id)}catch(err){results.errors.push(err.message)}
      results.signals[id]=!!q.signal?.aborted
      const txt='一起讀書 '+id+'。'
      write?.(txt+'\n')
      return txt
    }}
    sim.now+=3600000
    results.due=sim.now
  })
  try{
    await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT status FROM jobs WHERE id=?",planTest.keys.once)?.status==='done',
      null,{timeout:50000,polling:150})
  }catch(err){
    console.error(await page.evaluate(()=>[planTest,YWVecMemApp.db.all("SELECT status,last_error FROM jobs WHERE type='plan'")]))
    throw err
  }
  const state=await page.evaluate(()=>{
    const {db}=YWVecMemApp
    return {...planTest,original:Object.values(planTest.keys).map(id=>db.get('SELECT status FROM jobs WHERE id=?',id).status),
      plans:db.all('SELECT id,character_id,active FROM plans ORDER BY id').map(Object.values),
      pending:db.all("SELECT json_extract(payload,'$.planId') id,character_id,run_at FROM jobs WHERE type='plan' AND status='pending' ORDER BY 1").map(Object.values),
      notes:db.all("SELECT title FROM footprints WHERE kind='plan' ORDER BY rowid").map(x=>x.title),
      texts:db.all("SELECT content FROM messages WHERE sender IN ('reader','guest') ORDER BY rowid").map(x=>x.content.trim()),
      empty:db.get("SELECT COUNT(*) n FROM turns WHERE NOT EXISTS (SELECT 1 FROM messages WHERE turn_id=turns.id)").n}
  })
  assert.deepEqual(state.errors,[])
  assert.deepEqual(state.models,['move','remove','recreate','pause','rollback','daily','once'])
  assert.equal(state.rings,1)
  assert.equal(state.rollback,true)
  assert.deepEqual(state.plans,[['daily','reader',1],['move','guest',1],['once','reader',0],['pause','reader',0],
    ['recreate','guest',1],['ring','guest',1],['rollback','reader',0]])
  const nextDay=new Date(state.due)
  nextDay.setDate(nextDay.getDate()+1)
  assert.deepEqual(state.pending,[['daily','reader',nextDay.getTime()],...['move','recreate','ring'].map(id=>[id,'guest',state.due+10800000])])
  assert.deepEqual(state.original,[...Array(5).fill('cancelled'),'done','done','done'])
  assert.deepEqual(state.signals,{move:true,remove:true,recreate:true,pause:true,rollback:false,daily:false,once:false})
  assert.deepEqual(state.notes,['rollback','daily','once'].map(id=>'監督你：讀書 '+id))
  assert.deepEqual(state.texts,['rollback','daily','once'].map(id=>'一起讀書 '+id+'。'))
  assert.equal(state.empty,0)
  console.log('✓ 8 reminders, concurrent edits, ignored abort, rollback, call and normal recurring/once delivery')
})
