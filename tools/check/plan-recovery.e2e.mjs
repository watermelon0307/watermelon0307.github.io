// Persist plans through the real browser API. No notifications or model calls.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
const mode=process.env.PLAN_CASE||'edit',width=Number(process.env.PLAN_WIDTH||390)
await withAngel(async(page,base)=>{
  const status=await page.evaluate(async mode=>{
    const app=YWVecMemApp,{db}=app
    const role='小禾',today=new Date(sim.now)
    angelAdd(role,{likes:['閱讀']},'閱讀')
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'")
    const date=[today.getFullYear(),today.getMonth()+1,today.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
    const old=(id,time,repeat='daily')=>db.run(
      "INSERT INTO plans(id,character_id,title,repeat,time,date,weekday,active,created_at,streak,done_dates) VALUES(?,?,?,?,?,?,1,1,?,4,?)",
      id,role,'閱讀 '+id,repeat,time,date,sim.now-86400000,'["2025-01-01"]')
    const post=async patch=>{
      const res=await fetch('/api/life/plans',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({characterId:role,title:'閱讀',repeat:'daily',time:'',kind:'message',...patch})})
      return [res.status,await res.json().catch(()=>null)]
    }
    const jobs=()=>db.all("SELECT json_extract(payload,'$.planId') id,run_at FROM jobs WHERE type='plan' AND status='pending' ORDER BY id")
    const rows=()=>db.all("SELECT * FROM plans ORDER BY id")
    const take=()=>JSON.stringify([rows(),jobs()])
    const checks=[]
    if(mode==='existing'){
      old('old_blank','')
      old('old_broken','x:9','weekdays')
      old('old_outside','24:10')
      old('old_unknown','13:00','unsupported')
      old('old_week','', 'weekly')
      old('old_clock','09:00')
      old('old_short','9:15')
      old('old_weekly','08:30','weekly')
    }else if(mode==='edit'){
      for(const repeat of ['daily','weekdays','weekly','once']){
        checks.push((await post({id:'blank_'+repeat,repeat,date,weekday:1}))[0])
      }
      const a=await post({id:'changed',time:'18:30'})
      checks.push(a[0])
      if(jobs().length!==1||new Date(jobs()[0].run_at).getHours()!==18)throw Error('missing valid job')
      checks.push((await post({id:'changed',time:'',kind:'call'}))[0])
      if(jobs().length)throw Error('stale job after clearing the time')
      checks.push((await post({id:'changed',time:'19:15'}))[0])
      checks.push((await post({id:'off',time:'15:00',active:false}))[0])
      if(jobs().length!==1||new Date(jobs()[0].run_at).getHours()!==19)throw Error('duplicate reminder')
      checks.push((await post({id:'cancel',time:'21:00'}))[0])
      if(jobs().length!==2)throw Error('missing second plan')
      checks.push((await fetch('/api/life/plans/cancel',{method:'DELETE'})).status)
      if(jobs().length!==1||jobs()[0].id!=='changed'||rows().some(r=>r.id==='cancel'))throw Error('cancel')
      const previous=take()
      for(const patch of [{time:'abc'},{time:'24:00'},{time:'11:60'},{time:1},{time:null},
        {active:'false'},{repeat:'once',date:[date]},{time:'13:'},{time:'04:30:11'},{repeat:'once',date:'2027-02-29'},
        {repeat:'weekly',weekday:7},{repeat:'other'},{kind:'email'},{title:' '}]){
        const [code]=await post({id:'changed',...patch})
        if(code!==400||previous!==take())throw Error('invalid update changed the original plan')
      }
      const [missing]=await post({id:'changed',characterId:'not-a-character',time:'16:00'})
      if(missing!==404||previous!==take())throw Error('bad owner')
      const calendar=await api('life/calendar?src=plan&from='+date+'&to='+date)
      if(!calendar.items.some(x=>x.ref?.plan==='blank_daily'&&x.allDay&&!x.time))throw Error('no all-day plan')
    }else if(mode==='rollback'){
      checks.push((await post({id:'existing',time:'22:15'}))[0])
      const before=take()
      // sql.js reopens the database on export. A TEMP trigger can disappear
      // between requests when an autosave runs on a slower device.
      db.run("CREATE TRIGGER reject_plan BEFORE INSERT ON jobs WHEN NEW.type='plan' BEGIN SELECT RAISE(ABORT,'fixture unavailable'); END")
      try{
        for(const id of ['new','existing']){
          await __yuwenLocal.flush()
          if(!db.get("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='reject_plan'"))throw Error('rollback fixture lost')
          const [status]=await post({id,time:'20:00',title:'changed'})
          if(status<400||take()!==before||jobs().length!==1)throw Error('partial write '+status)
        }
      }finally{db.run('DROP TRIGGER reject_plan')}
    }else throw Error('mode')
    const before=rows()
    await __yuwenLocal.flush()
    return {before,checks,calls:sim.calls}
  },mode)
  assert.equal(status.calls,0)
  for(const n of status.checks)assert.equal(n,200)
  // Keep both reloads at the same local time as the fixture, before the
  // next scheduled reminder, even when the test runs at midnight.
  await page.clock.setFixedTime(new Date(await page.evaluate(()=>sim.now)))
  for(let load=1;load<=2;load++){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady||
      document.querySelector('#boot[data-startup-failed]'),null,{timeout:45000})
    assert.equal(await page.locator('#boot[data-startup-failed]').count(),0,'boot failed')
    const data=await page.evaluate(async()=>{
      const {db}=YWVecMemApp
      await __yuwenLocal.flush()
      if(db.get("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='reject_plan'"))throw Error('test trigger survived reload')
      return {rows:db.all("SELECT * FROM plans ORDER BY id"),
        jobs:db.all("SELECT json_extract(payload,'$.planId') id,run_at FROM jobs WHERE type='plan' AND status='pending' ORDER BY id")}
    })
    assert.deepEqual(data.rows,status.before,'preserve every original field')
    const names=mode==='existing'?['old_clock','old_short','old_weekly']:mode==='rollback'?['existing']:['changed']
    assert.deepEqual(data.jobs.map(j=>j.id),names)
    assert.ok(data.jobs.every(j=>Number.isSafeInteger(j.run_at)&&j.run_at>0))
  }
  console.log('✓',mode,'two cold starts, all original fields, one job per scheduled plan, no generated reminders for untimed plans')
},{width,height:844},undefined,{mobileTouch:width<=440})
