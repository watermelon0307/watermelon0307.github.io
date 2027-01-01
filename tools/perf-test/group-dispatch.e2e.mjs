// One real, first group visit in a local profile. Count module reads
// separately from the user-visible room and turn times. No real inference.
import assert from 'node:assert/strict'
import {withAngel} from '../check/angel-fixture.mjs'

await withAngel(async page=>{
  page.setDefaultTimeout(30000)
  const origins=[]
  page.on('request',req=>{
    if(new URL(req.url()).pathname.endsWith('/os/group-turns.mjs'))
      origins.push(req.frame()===page.mainFrame()?'desktop':'app')
  })
  await page.evaluate(()=>{
    const {db}=YWVecMemApp
    for(const id of ['曉嵐','木禾','夕禾','晨晴','如月','山川'])angelAdd(id,{proactiveOff:true})
    db.setSetting('user',{...db.getSetting('user',{}),avatar:'data:image/png;base64,'+'A'.repeat(900000),
      homeBackground:'data:image/jpeg;base64,'+'B'.repeat(250000)})
    db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES('books','group','讀書會',?,?,?,?,?)",
      JSON.stringify(['曉嵐','木禾','夕禾','晨晴','如月','山川']),JSON.stringify({speakMode:'mention'}),sim.now,sim.now,sim.now)
    sim.model={name:'offline',model:'loopback',stream:async (body,push)=>{
      if(body.purpose!=='chat')return ''
      sim.requests.push(performance.now()-sim.sent)
      const answer=sim.requests.length===1?'【曉嵐】我帶了短篇集。':'【曉嵐】我喜歡第二篇。'
      push?.(answer+'\n')
      return answer
    }}
    const bus=YWVecMemApp.bus, publish=bus.publish
    sim.requests=[];sim.done=0
    bus.publish=function(ev){
      if(ev.type==='group_generation'&&!ev.on&&ev.conversationId==='books')sim.done++
      return publish.call(this,ev)
    }
    sessionStorage.setItem('warmth.group.open','books')
    // Observe the app's own ready state in the page. Locator retry
    // intervals depend on browser and machine load, and are not UI work.
    sim.events={}
    sim.open=performance.now()
    const elapsed=()=>Math.round((performance.now()-sim.open)*10)/10
    function check(){
      const frame=document.querySelector('.wos-win[data-page="Group"] iframe')
      if(frame){
        sim.events.created??=elapsed()
        let doc
        try {doc=frame.contentDocument}catch{}
        if(doc?.querySelector('#gview'))sim.events.dom??=elapsed()
        if(frame.closest('.ready.top'))sim.events.shown??=elapsed()
        const view=frame.contentWindow?.GR?.S
        if(view?.view==='room'&&view.conv?.id==='books'&&!view.loading)sim.events.room??=elapsed()
        if(sim.events.shown!=null&&sim.events.room!=null){
          sim.interactive=elapsed()
          return
        }
      }
      if(elapsed()<30000)requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
    WarmthOS.nav('Group.html',{})
  })
  const parent=await page.locator('.wos-win.top.ready[data-page="Group"] iframe').elementHandle()
  const frame=await parent.contentFrame()
  await frame.waitForFunction(()=>window.GR?.S?.view==='room'&&GR.S.conv?.id==='books'&&!GR.S.loading)
  await page.waitForFunction(()=>sim.interactive!=null)
  const {interactive:room,events}=await page.evaluate(async()=>{
    sim.sent=performance.now()
    await api('conversations/books/messages',{text:'@曉嵐 今天帶了什麼？'})
    return {interactive:sim.interactive,events:sim.events}
  })
  await page.waitForFunction(()=>sim.done===1)
  await page.evaluate(async()=>{
    sim.now+=2000;sim.sent=performance.now()
    await api('conversations/books/messages',{text:'@曉嵐 你喜歡哪一篇？'})
  })
  await page.waitForFunction(()=>sim.done===2)
  const [report,requests]=await page.evaluate(()=>[
    YWVecMemApp.db.all("SELECT sender FROM messages WHERE conversation_id='books' AND deleted_at IS NULL ORDER BY rowid").map(m=>m.sender),
    sim.requests])
  assert.deepEqual(report,['user','曉嵐','user','曉嵐'])
  assert.equal(requests.length,2)
  const round=t=>Math.round(t*10)/10
  console.log('group time',JSON.stringify({origins,events,room:round(room),first:round(requests[0]),next:round(requests[1])}))
  if(!process.env.GROUP_START_BASELINE)assert.deepEqual(origins,['desktop'])
})
