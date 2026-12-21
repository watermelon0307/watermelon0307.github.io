// Same-name characters, a parallel branch, two independent unsent drafts,
// a quote editor and a mid-flight switch in the actual OS and chat shell.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
await withAngel(async page=>{
  page.setDefaultTimeout(16000)
  await page.evaluate(()=>{
    const db=YWVecMemApp.db,at=sim.now
    for(const id of ['one','two']){
      angelAdd(id,{proactiveOff:true})
      db.run("UPDATE characters SET name='沈硯' WHERE id=?",id)
    }
    const room=(id,who,text,branch=false)=>{
      const settings=branch?{branchOf:'original'}:{}
      db.run(`INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at)
        VALUES(?,'direct',?,?,?,?,?)`,id,branch?'舊城支線':'沈硯',JSON.stringify([who]),JSON.stringify(settings),at,at)
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
        'm_'+id,id,who,text,at)
    }
    room('original','one','南向月台')
    room('branch','one','小城書店',true)
    room('separate','two','春日特快車')
    for(const [id,name] of [['x123456789012','初音'],['y123456789012','千夏'],['map-keys','constructor']]){
      angelAdd(id,{proactiveOff:true})
      db.run("UPDATE characters SET name=? WHERE id=?",name,id)
      room('extra_'+id,id,'在山上的'+name)
    }
    window.findHits=0
    const old=fetch
    window.fetch=function(url,opts){
      if(url==='/api/core/find'&&JSON.parse(opts.body).op==='take')findHits++
      return old.call(this,url,opts)
    }
  })
  const frame=name=>page.frameLocator('.wos-win.top[data-page='+name+'] iframe').first()
  const home=frame('Home'),chat=frame('Main')
  const input=home.locator('.hl-pane.on input'),button=home.locator('.hl-btn[aria-label*="App"]')
  const choose=async text=>{
    await page.evaluate(()=>WarmthOS.home())
    await button.click()
    await home.locator('[data-find=messages]').click()
    await input.fill(text)
    const hit=home.locator('.hl-hit').filter({hasText:text})
    await hit.waitFor()
    assert.equal(await hit.locator('.hl-ordinal').count(),1)
    if(text==='小城書店')assert.equal(await hit.locator('.hl-path').innerText(),'舊城支線')
    await hit.click()
  }
  const inspect=()=>chat.locator('body').evaluate(()=> {
    const inst=WOS.instance()
    return [inst.__viewingConv(),inst.state.draft,inst.state.replyTo?.sid||'']
  })
  const see=async(text,id,draft='')=>{
    await choose(text)
    await chat.locator('.xo-flash').filter({hasText:text}).first().waitFor()
    assert.deepEqual(await inspect(),[id,draft,''])
    assert.equal(await chat.locator('#draft').inputValue(),draft)
  }
  await see('南向月台','original')
  await chat.locator('#draft').fill('我還沒寫完')
  await see('小城書店','branch')
  await chat.locator('#draft').fill('支線裡的約定')
  await see('春日特快車','separate')
  const keys=async()=>chat.locator('body').evaluate(()=>{
    const inst=WOS.instance(), live=inst.__live
    const seen=Object.entries(live.keyOfConv).map(([id,k])=>[id,k,live.charOf[k].name])
    return seen.sort(([a],[b])=>a.localeCompare(b))
  })
  const before=await keys()
  assert.equal(before.length,6)
  assert.equal(new Set(before.map(r=>r[1])).size,6)
  assert.deepEqual(before.filter(([id])=>id.startsWith('extra_')).map(r=>r[2]),['constructor','初音','千夏'])
  await page.evaluate(()=>{
    const db=YWVecMemApp.db
    db.run("UPDATE conversations SET pinned=1 WHERE id='separate'")
    db.run("UPDATE characters SET name='沈硯' WHERE id='y123456789012'")
  })
  await chat.locator('body').evaluate(()=>WOS.instance().__live.reload())
  assert.deepEqual((await keys()).map(r=>r.slice(0,2)),before.map(r=>r.slice(0,2)))
  assert.deepEqual(await inspect(),['separate','',''])
  await see('南向月台','original','我還沒寫完')
  await see('小城書店','branch','支線裡的約定')
  await chat.locator('body').evaluate(()=>{
    const inst=WOS.instance()
    inst.setState({replyTo:{text:'小城書店',who:'沈硯',sid:'m_branch',sender:'npc',full:'小城書店'}})
  })
  await choose('春日特快車')
  await chat.locator('#draft').waitFor()
  await page.waitForTimeout(525)
  assert.deepEqual(await inspect(),['branch','支線裡的約定','m_branch'])
  assert.equal(await page.evaluate(()=>findHits),5)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('home → same-name DMs, branch, both drafts and active quote preserved')
})
