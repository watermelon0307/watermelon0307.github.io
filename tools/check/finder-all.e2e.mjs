// Measure real Home search from input to results, including debounce and
// local SQLite in a disposable profile. Do not set a machine-specific limit.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
const width=Number(process.env.FIND_WIDTH||390)
const chars=Number(process.env.ALL_ROLES||5000)
await withAngel(async page=>{
  page.setDefaultTimeout(10500)
  await page.evaluate(async chars=>{
    const db=YWVecMemApp.db
    sim.now=Date.now()-86400000
    const at=sim.now
    for(const [id,name] of [['f_1','澄海'],['f_2','海音'],['f_3','海音'],['f_4','灣岸']]){
      angelAdd(id,{proactiveOff:true})
      db.run("UPDATE characters SET name=? WHERE id=?",name,id)
    }
    db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at) VALUES('f_chat','direct','澄海',?,?,?)",JSON.stringify(['f_1']),at,at+10000)
    const send=(id,text,n,from='f_1')=>db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,'f_chat',?,'text',?,?)",id,from,text,at+n)
    send('old_1','以前拍的遠洋輪船，在最早的那一卷底片裡。',100)
    db.run(`WITH RECURSIVE sequence(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM sequence WHERE n<820)
      INSERT INTO messages(id,conversation_id,sender,kind,content,created_at)
      SELECT 'more_'||n,'f_chat','user','text','遠行的第'||n||'天，繼續記錄。',?+n FROM sequence`,at+300)
    send('mid_1','沿著海岸線一直走，就能看到燈塔。',1200)
    send('mid_2','明天一起去海邊看日出吧。',1220,'user')
    send('mid_3','我帶相機，去拍清晨的海浪！',1300)
    send('safe','<img src=x onerror=alert(0)> 原樣顯示',1400)
    const add=(kind,title,text='',parent='')=>api('core/files',{op:'create',id:crypto.randomUUID(),kind,title,text,parent})
    const folder=await add('folder','旅行手帳')
    await add('text','海邊的速寫','底片與速寫本。',folder.id)
    await add('text','海岸散步路線','十六號車站集合。')
    window.findOps=[]
    const oldFetch=fetch
    window.fetch=function(path,init){
      if(String(path)==='/api/core/find')findOps.push(JSON.parse(init.body).op)
      return oldFetch.call(window,path,init)
    }
    if(chars>0)db.run(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<?)
      INSERT INTO characters(id,name,data,kind,created_at,updated_at)
      SELECT 'sort_'||n,'好友'||n,'{"proactiveOff":true}','custom',?,? FROM seq`,chars,at,at)
    await __yuwenLocal.flush()
    const all=db.all
    window.reads=[]
    db.all=function(sql,...args){
      const start=performance.now(),rows=all.call(this,sql,...args)
      if(sql.includes('FROM characters WHERE kind')&&sql.includes("'$.blockedMe.until'"))reads.push([rows.length,+(performance.now()-start).toFixed(1)])
      return rows
    }
  },chars)
  const frame=name=>page.frameLocator('.wos-win.top[data-page="'+name+'"] iframe').first()
  const home=frame('Home')
  const lens=home.locator('.hl-btn[aria-label*="App"]'),input=home.locator('.hl-pane.on input')
  const filter=group=>home.locator('.hl-choice[data-find='+group+']')
  const choose=async(group,q)=>{
    await lens.click()
    await input.waitFor()
    assert.equal(await input.inputValue(),'')
    await filter(group).click()
    if(q!=null)await input.fill(q)
  }
  await choose('all')
  await home.locator('.hl-filters').waitFor()
  const steps=await input.evaluate(async el=>{
    const results=el.closest('.hl-pane').querySelector('.hl-results')
    const go=(q)=>{
      const start=performance.now()
      parent.reads.length=parent.findOps.length=0
      const done=new Promise((resolve,reject)=>{
        let first
        const test=new MutationObserver(()=>{
          if(results.querySelector('.hl-hit'))first??=performance.now()-start
          if(!first||results.querySelector('.hl-notice'))return
          clearTimeout(deadline)
          test.disconnect()
          resolve({first:Math.round(first),all:Math.round(performance.now()-start),reads:parent.reads.slice(),
            searches:parent.findOps.filter(x=>x==='search').length})
        })
        const deadline=setTimeout(()=>{test.disconnect(); reject(Error('search timeout'))},9000)
        test.observe(results,{childList:true,subtree:true})
      })
      el.value=q
      el.dispatchEvent(new InputEvent('input',{inputType:'insertText',data:q,bubbles:true}))
      return done
    }
    const out=[]
    for(const q of ['海','遠行','海','遠行','海'])out.push(await go(q))
    return out
  })
  console.log('Home all',JSON.stringify(steps))
  assert.equal(steps.every(item=>item.searches===5),true)
  assert.ok(steps.every(item=>item.reads.length===1&&item.reads[0][0]===chars+4))
  // Re-use an explicit burst id. A clock boundary without any write, or
  // an in-burst lock, must never reuse the other scope's permission.
  const visibility=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,at=sim.now
    window.checkingExpiry=true
    const query=(bundle,group)=>api('core/find',{op:'search',group,bundle,q:group==='roles'?'澄海':'遠行'})
    const batch=crypto.randomUUID()
    db.run("UPDATE characters SET data=json_set(data,'$.rel.pause',json(?)) WHERE id='f_1'",
      JSON.stringify({autoResume:true,until:at+500}))
    const paused=await query(batch,'roles')
    sim.now+=501
    const active=await query(batch,'messages')
    const second=crypto.randomUUID()
    const before=await query(second,'messages')
    sim.now=at
    const again=await query(second,'roles')
    sim.now+=501
    const last=crypto.randomUUID()
    const allowed=await query(last,'roles')
    db.run("UPDATE characters SET data=json_set(data,'$.rel.hidden',1) WHERE id='f_1'")
    const locked=await query(last,'messages')
    if (!db.get("SELECT json_extract(data,'$.rel.pause.until') AS expires FROM characters WHERE id='f_1'")?.expires)
      throw Error('a scheduler tick changed the scope before the clock reversal')
    window.checkingExpiry=false
    return [paused,active,before,again,allowed,locked].map(page=>page.items.length)
  })
  assert.deepEqual(visibility,[0,12,12,0,1,0])
  // A real tick at the advanced time should now persist the automatic resumption.
  await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT json_extract(data,'$.rel.pause.until') AS expires FROM characters WHERE id='f_1'")?.expires===null,null,{timeout:20000})
  assert.equal(await page.evaluate(()=>sim.calls),0)
},{width,height:width>950?856:844},async page=>{
  await page.addInitScript(()=>{
    // The app's 5-second scheduler removes expired pauses. Let it run normally
    // except inside the no-write clock reversal above, even on slow test hosts.
    if (window!==top) return
    const periodic=window.setInterval
    window.setInterval=function(fn,period,...args){
      if (period!==5000 || typeof fn!=='function') return periodic.call(window,fn,period,...args)
      return periodic.call(window,function(...params){
        if (!window.checkingExpiry) return fn.apply(this,params)
      },period,...args)
    }
  })
})
