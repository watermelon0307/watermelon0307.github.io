// Exercise the same SQLite rows through a local prompt, the API and the
// classic plans view. No remote identity, model, wallet or stored user data.
import assert from 'node:assert/strict'
import {withPromptFixture} from '../perf-test/prompt-fixture.mjs'

await withPromptFixture(async page=>{
  const stats=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,{id,at,Et,Ul,Xn,zA}=promptTest
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'")
    const room='reader_daily'
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','閱讀',?,?,?,?)",
      room,JSON.stringify([id]),at,at,at)
    const day=app.now(),today=[day.getFullYear(),day.getMonth()+1,day.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
    const broken=['{','null','{}','"'+today+'"','[false]','["2026-02-30"]','[{"date":"'+today+'"}]']
    const add=(key,name,history)=>db.run("INSERT INTO plans(id,character_id,title,repeat,time,kind,active,done_dates,streak,created_at) VALUES(?,?,?,'daily','17:45','message',1,?,4,?)",key,id,name,history,at)
    broken.forEach((v,i)=>add('bad'+i,'舊日程'+i,v))
    add('ok','讀書',JSON.stringify([today]))
    add('open','整理書架','[]')
    add('stale','翻閱雜誌','[]')
    const raw=()=>db.all("SELECT id,streak,done_dates FROM plans WHERE id LIKE 'bad%' ORDER BY id")
    const start=JSON.stringify(raw())
    const prompts=[]
    app.llm.get=()=>({name:'offline',model:'local',stream:async(body,push)=>{
      if(body.purpose!=='chat')return ''
      prompts.push(String(body.context))
      const reply='可以先讀短篇。'
      push?.(reply+'\n')
      return reply
    }})
    const send=async n=>{
      Et(app,{conversationId:room,sender:'user',kind:'text',content:'今天讀什麼'+n})
      const result=await Ul(app,{conv:Xn(db,room,'route'),character:zA(db,id),live:true,allowActions:false})
      if(!result.length)throw Error('chat interrupted')
    }
    await send(1)
    const before=db.getSetting('user',{})
    db.setSetting('user',{...before,birthday:42})
    const saved=db.get('SELECT data FROM characters WHERE id=?',id).data
    const change=data=>db.run("UPDATE characters SET data=? WHERE id=?",data,id)
    change(JSON.stringify({...JSON.parse(saved),birthday:[],anniversaries:[null,{}, {date:42}, {date:today,label:'閱讀日'}]}))
    await send(2)
    change(saved)
    db.setSetting('user',before)
    const list=await (await fetch('/api/life/plans')).json()
    const statuses=[]
    for(let i=0;i<broken.length;i++){
      const res=await fetch('/api/life/plans/bad'+i+'/done',{method:'POST'})
      statuses.push(res.status)
    }
    return {statuses,turns:prompts.length,continueOk:prompts.every(text=>text.includes('讀書')&&text.includes('整理書架')&&!text.includes('舊日程')),
      others:prompts[1]?.includes('閱讀日'),preserved:start===JSON.stringify(raw()),
      invalid:list.filter(p=>p.historyUnavailable&&Array.isArray(p.doneDates)&&!p.doneDates.length).length,
      valid:list.some(p=>p.id==='ok'&&!p.historyUnavailable&&p.doneDates.includes(today))}
  })
  assert.deepEqual(stats,{statuses:Array(7).fill(409),turns:2,continueOk:true,others:true,preserved:true,invalid:7,valid:true})
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    db.setSetting('user',{...db.getSetting('user',{}),onboarded:true})
    await __yuwenLocal.flush()
    WarmthOS.nav('Workspace.html',{})
  })
  const work=page.frameLocator('.wos-win.top iframe[src*="Workspace.html"]').last()
  await work.getByText('打卡紀錄無法讀取').first().waitFor({timeout:20000})
  // Also exercise the standalone fallback in the absence of the OS shell.
  await page.route('**/warmth-os.js*',route=>route.fulfill({contentType:'text/javascript',
    body:'document.documentElement.classList.add("wos-legacy");document.documentElement.classList.remove("wos-boot")'}))
  await page.goto(new URL('/index.html?from=intro&skipOnboarding#/life/plans',page.url()).href,{waitUntil:'domcontentloaded'})
  const cards=page.locator('#root .card.row')
  const completed=cards.filter({hasText:'讀書'})
  await completed.getByText('今天完成').waitFor({state:'attached',timeout:20000})
  await page.evaluate(()=>{
    YWVecMemApp.llm.get=()=>({name:'offline',model:'local',stream:async()=>''})
  })
  const bad=cards.filter({hasText:'舊日程'})
  assert.equal(await bad.getByText(/原紀錄已保留/).count(),7)
  assert.equal(await bad.getByRole('button',{name:'打卡',includeHidden:true}).count(),0)
  const mark=title=>cards.filter({hasText:title}).locator('button.btn').evaluate(el=>el.click())
  await page.evaluate(()=>YWVecMemApp.db.run("UPDATE plans SET done_dates='null' WHERE id='stale'"))
  await mark('翻閱雜誌')
  await cards.filter({hasText:'翻閱雜誌'}).getByText(/原紀錄已保留/).waitFor({state:'attached',timeout:15000})
  await mark('整理書架')
  await cards.filter({hasText:'整理書架'}).getByText('今天完成').waitFor({state:'attached',timeout:15000})
  const end=await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    const res=await fetch('/api/life/plans/open/done',{method:'POST'})
    const result=await res.json()
    return {stale:db.get("SELECT streak,done_dates FROM plans WHERE id='stale'"),marked:result.doneDates.length,streak:result.streak}
  })
  assert.deepEqual(end,{stale:{streak:4,done_dates:'null'},marked:1,streak:1})
  console.log('Unreadable plans retained without blocking chat, birthdays, other check-ins or stale-page recovery')
})
