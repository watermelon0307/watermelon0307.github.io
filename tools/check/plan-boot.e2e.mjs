// Opening a profile with many plans should inspect the pending queue once.
// Run against actual SQLite, Web Locks and IndexedDB on a disposable origin.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

const count=Number(process.env.PLAN_BOOT_COUNT || 750)
assert.ok(Number.isInteger(count) && count>=100 && count<=4000)
const damaged=process.env.PLAN_BOOT_CLEAN!=='1'
await withAngel(async(page,base)=>{
  const saved=await page.evaluate(async({count,damaged})=>{
    const {db}=YWVecMemApp, actor='reader'
    angelAdd(actor,{likes:['閱讀']},'閱讀')
    const now=sim.now, date='2024-02-28', future=now+7*86400000
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'")
    const p=(id,time,active=1,repeat='daily')=>db.run(
      `INSERT INTO plans(id,character_id,title,repeat,time,date,active,created_at,streak,done_dates)
        VALUES(?,?,?,?,?,?,?,?,?,?)`,id,actor,'閱讀 '+id,repeat,time,date,active,now-1000,8,'["2024-01-02"]')
    const j=(key,id,status='pending',type='plan',payload=JSON.stringify({planId:id}))=>db.run(
      'INSERT INTO jobs(id,type,character_id,run_at,payload,status,attempts,created_at) VALUES(?,?,?,?,?,?,?,?)',
      'old_'+key,type,actor,future,payload,status,1,now)
    db.tx(()=>{
      for(let i=0;i<count;i++){
        const id='p_'+i
        p(id,'16:10')
        j(id,id,i===0?'running':'pending')
        p('blank_'+i,'')
        p('off_'+i,'18:00',0)
      }
      p('broken_clock','no time')
      p('expired','11:15',1,'once')
      p('old_task','10:30')
      p('other_type','17:20')
      p('new_task','9:05')
      p('twice','19:45')
      j('a','twice')
      j('b','twice')
      j('cancelled','old_task','cancelled')
      j('other','other_type','pending','memo')
      j('empty',null)
      j('nested',{})
      j('absent',undefined)
      if(damaged)j('damaged',null,'pending','plan','{')
    })
    await __yuwenLocal.flush()
    return {now,future,rows:db.all('SELECT * FROM plans ORDER BY id'),
      original:db.all("SELECT * FROM jobs WHERE id GLOB 'old_*' ORDER BY id")}
  },{count,damaged})
  // Fix the clock for weekday and next-day checks without firing reminders.
  await page.clock.setFixedTime(new Date(saved.now))
  await page.addInitScript(()=>{
    if(window!==top)return
    const calls={get:0,run:0,all:0}
    window.ywMeasureSQL=kind=>{calls[kind]++}
    addEventListener('warmth:startup-ready',()=>{
      delete window.ywMeasureSQL
      window.planBoot=calls
    },{once:true})
  })
  let stable
  for(let load=1;load<=2;load++){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady ||
      document.querySelector('#boot[data-startup-failed]'),null,{timeout:45000})
    assert.equal(await page.locator('#boot[data-startup-failed]').count(),0,'a single damaged job must not block startup')
    const r=await page.evaluate(async()=>{
      const {db}=YWVecMemApp
      await __yuwenLocal.flush()
      return {calls:window.planBoot,rows:db.all('SELECT * FROM plans ORDER BY id'),
        original:db.all("SELECT * FROM jobs WHERE id GLOB 'old_*' ORDER BY id"),
        queued:db.all("SELECT * FROM jobs WHERE type='plan' AND id NOT GLOB 'old_*' AND status='pending' ORDER BY payload")}
    })
    console.log('Plan startup',JSON.stringify({count,load,damaged,...r.calls}))
    assert.deepEqual(r.rows,saved.rows,'all original fields including check-in history')
    assert.deepEqual(r.original,saved.original.map(j=>j.status==='running'?{...j,status:'pending'}:j))
    assert.deepEqual(r.queued.map(j=>JSON.parse(j.payload).planId),['new_task','old_task','other_type'])
    assert.deepEqual(r.queued.map(j=>[j.character_id,j.attempts,j.run_at>saved.now,
      new Date(j.run_at).getHours(),new Date(j.run_at).getMinutes()]),
      [['reader',0,true,9,5],['reader',0,true,10,30],['reader',0,true,17,20]])
    if(stable)assert.deepEqual(r.queued,stable,'no replacement or duplicate jobs on reopen')
    stable=r.queued
    assert.ok(r.calls.get>0 && r.calls.run>=0 && r.calls.all>0)
    assert.ok(r.calls.get+r.calls.run+r.calls.all<200,'repeated lookups or writes for existing and all-day plans')
  }
  const edited=await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    const res=await fetch('/api/life/plans',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id:'new_task',characterId:'reader',title:'閱讀',time:'19:00',repeat:'daily'})})
    const rows=db.all("SELECT status,payload FROM jobs WHERE type='plan' AND id NOT GLOB 'old_*' ORDER BY status")
    const dropped=await fetch('/api/life/plans/old_task',{method:'DELETE'})
    return [res.status,dropped.status,rows.filter(j=>JSON.parse(j.payload).planId==='new_task').map(j=>j.status),
      db.all("SELECT payload FROM jobs WHERE type='plan' AND id NOT GLOB 'old_*' AND status='pending' ORDER BY payload").map(j=>JSON.parse(j.payload).planId),
      db.get("SELECT payload FROM jobs WHERE id='old_damaged'")?.payload || null]
  })
  assert.deepEqual(edited,[200,200,['cancelled','pending'],['new_task','other_type'],damaged?'{':null])
  console.log('PASS two opens, interrupted reminders, unchanged plans and one active job per new reminder')
},{width:390,height:844},undefined,{mobileTouch:true})
