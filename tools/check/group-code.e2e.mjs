// A cold import can fail after the user's text has been committed.
// Test the real local route and event stream, without a signed-in provider.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

await withAngel(async page=>{
  const loads=[]
  let release;const blocked=new Promise(r=>{release=r})
  let mode='unavailable',resolveRead,started
  const loading=new Promise(r=>{started=r})
  const pause=new Promise(r=>{resolveRead=r})
  await page.route(/\/os\/group-turns\.mjs(?:[?#].*)?$/,async route=>{
    loads.push(mode)
    if(mode==='unavailable')await blocked
    if(mode==='unavailable')return route.fulfill({status:503,contentType:'text/javascript',body:''})
    if(mode==='partial')return route.fulfill({contentType:'text/javascript',body:'export function roster(){}'})
    started()
    await pause
    await route.continue()
  })
  await page.evaluate(()=>{
    const e=YWVecMemApp,db=e.db
    for(const id of ['曉嵐','木禾'])angelAdd(id,{proactiveOff:true})
    for(const room of ['books','notes','same','withdrawn','changed','edited'])db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,'group','讀書會',?,?,?,?,?)",
      room,JSON.stringify(['曉嵐','木禾']),JSON.stringify({speakMode:'mention'}),sim.now,sim.now,sim.now)
    const publish=e.bus.publish
    window.activity=[]
    e.bus.publish=function(ev){
      if(ev.type==='group_generation')activity.push([ev.conversationId,ev.on])
      return publish.call(this,ev)
    }
    sim.model={name:'offline',model:'loopback',stream:async (body,push)=>{
      if(body.purpose!=='chat')return ''
      sim.calls++
      const answer='【曉嵐】我帶了短篇集。'
      push?.(answer+'\n')
      return answer
    }}
    window.state=room=>db.all('SELECT id,sender,turn_id,meta FROM messages WHERE conversation_id=? AND deleted_at IS NULL ORDER BY rowid',room)
      .map(r=>({...r,meta:JSON.parse(r.meta||'{}')}))
  })
  const settled=async count=>page.waitForFunction(n=>activity.filter(x=>!x[1]).length>=n,count,{timeout:30000})
  const state=room=>page.evaluate(room=>state(room),room)
  const retry=card=>page.evaluate(({id,turn_id})=>api('turns/'+turn_id+'/retry-group',{messageId:id}),card)
  await page.evaluate(()=>Promise.all(['books','notes','same','withdrawn','changed','edited'].map(k=>api('conversations/'+k+'/messages',{text:'@曉嵐 帶了什麼書？'}))))
  await page.waitForFunction(()=>activity.filter(x=>x[1]).length===6)
  release()
  await settled(6)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  const [one,two,same,withdrawn,changed,edited]=await Promise.all(['books','notes','same','withdrawn','changed','edited'].map(state))
  console.log('initial roles',one.map(x=>x.sender),two.map(x=>x.sender),'module reads',loads.length)
  for(const rows of [one,two,same,withdrawn,changed,edited]){
    assert.deepEqual(rows.map(x=>x.sender),['user','system'])
    assert.deepEqual(rows[1].meta.errActs,['retry'])
    assert.equal(rows[1].meta.groupRetry.sourceId,rows[0].id)
    assert.match(rows[1].meta.errTitle,/群組/)
  }
  assert.equal(loads.length,1,'concurrent requests must share the same code load')
  mode='partial'
  await assert.rejects(()=>retry(one[1]),/503/)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  assert.deepEqual((await state('books')).map(x=>x.id),one.map(x=>x.id),'keep one actionable card')
  mode='online'
  // A second click and a membership edit may both arrive while the
  // first retry is waiting for the shared import to finish.
  const replies=Promise.allSettled([retry(one[1]),retry(one[1]),retry(changed[1])])
  await loading
  await page.evaluate(({id,other,edit})=>{
    const db=YWVecMemApp.db
    db.run("UPDATE conversations SET members=? WHERE id='changed'",JSON.stringify(['木禾']))
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) SELECT 'later','same','user','text','換個話題','{}',created_at FROM messages WHERE id=?",id)
    db.run("UPDATE messages SET meta=json_set(meta,'$.recalled',1) WHERE id=?",other)
    db.run("UPDATE messages SET content='我剛改過',meta=json_set(meta,'$.edited',?) WHERE id=?",sim.now+1,edit)
  },{id:same[0].id,other:withdrawn[0].id,edit:edited[0].id})
  resolveRead()
  const [a,b,c]=await replies
  assert.equal([a,b].filter(x=>x.status==='fulfilled').length,1)
  assert.match(String((a.reason||b.reason)),/409|404/)
  assert.match(String(c.reason),/409/)
  await settled(7)
  await assert.rejects(()=>retry(same[1]),/409/)
  await assert.rejects(()=>retry(withdrawn[1]),/409/)
  await assert.rejects(()=>retry(edited[1]),/409/)
  const after=await state('books')
  assert.deepEqual(after.map(x=>x.sender),['user','曉嵐'])
  assert.equal(after[0].id,one[0].id)
  assert.equal(await page.evaluate(()=>sim.calls),1)
  assert.deepEqual(loads,['unavailable','partial','online'])
  await assert.rejects(()=>retry(one[1]),/404/)
  // Open an existing card in a new OS window after code recovery.
  // An ordinary click must retry the reply without sending a new question.
  await page.evaluate(()=>{
    sessionStorage.setItem('warmth.group.open','notes')
    WarmthOS.nav('Group.html',{})
  })
  const frame=page.frameLocator('.wos-win.top.ready[data-page="Group"] iframe')
  const card=frame.locator('.xe-card')
  await card.waitFor({state:'visible',timeout:25000})
  assert.match(await card.getAttribute('aria-label'),/角色未回覆.*已儲存/)
  assert.match(await card.innerText(),/不必重傳/)
  await card.locator('button[data-xe="retry"]').click()
  await settled(8)
  await card.waitFor({state:'detached',timeout:15000})
  const repaired=await state('notes')
  assert.deepEqual(repaired.map(m=>m.sender),['user','曉嵐'])
  assert.equal(repaired[0].id,two[0].id)
  assert.equal(await page.evaluate(()=>sim.calls),2)
  assert.deepEqual(loads,['unavailable','partial','online'])
  console.log('✓ Six rooms share only code. Delivery, retry, membership and duplicate protection stay local to one room')
})
