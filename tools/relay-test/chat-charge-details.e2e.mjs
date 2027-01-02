// No real charges. Check message details against SQLite's stored turn and variant.
import assert from 'node:assert/strict'
import {withAngel} from '../check/angel-fixture.mjs'

await withAngel(async page=>{
  page.setDefaultTimeout(25000)
  await page.evaluate(()=>{
    const db=YWVecMemApp.db, at=Date.now()-2500
    angelAdd('coast',{proactiveOff:true})
    db.run('UPDATE characters SET name=? WHERE id=?','澄海','coast')
    db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at) VALUES('trip','direct','澄海',?,?,?)",
      JSON.stringify(['coast']),at,at+2000)
    db.run("INSERT INTO turns(id,conversation_id,created_at,active_variant,variant_count) VALUES('t_day','trip',?,1,2)",at)
    for(const [id,turn,version,text] of [
        ['a','t_day',0,'昨天的版本'],['b','t_day',1,'海浪的顏色。'],['c','t_day',1,'海浪和相機。'],
        ['d',null,0,'山巔的日出。']]){
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,turn_id,variant) VALUES(?,'trip','coast','text',?,?,?,?)",
        id,text,at+id.charCodeAt(0),turn,version)
    }
    localStorage.setItem('warmth.rc.log',JSON.stringify([[at+200,901]]))
    for (const [id,conv,cost] of [['t_day~0','trip',55],['t_other~0','album',19],['t_day~1','trip',37],['t_day~1','trip',37]])
      YWLen.paid(cost,null,{id,conv})
  })
  const frame = name => page.frameLocator('.wos-win.top[data-page="'+name+'"] iframe').first()
  const home = frame('Home'), chat = frame('Main')
  await home.locator('.hl-btn[aria-label*="App"]').click()
  await home.locator('.hl-choice[data-find=messages]').click()
  await home.locator('.hl-pane.on input').fill('海浪')
  await home.locator('.hl-hit').filter({hasText:'顏色'}).click()
  const marker=chat.locator('#msglist').getByText('海浪的顏色。',{exact:true}).first()
  await marker.waitFor()
  const room=await (await marker.elementHandle()).ownerFrame()
  const detail=async text=>{
    const item=chat.locator('#msglist .xp-bub').filter({hasText:text}).first()
    await item.click({button:'right'})
    await chat.locator('.xm-sheet .xm-act').filter({hasText:'訊息詳情'}).first().click()
    const row=chat.locator('.xo-kv div').filter({hasText:'虹幣'}).first()
    await row.waitFor()
    await room.waitForFunction(()=>document.querySelector('.xo-kv')&&!document.querySelector('.xo-kv').textContent.includes('正在核對'))
    const fee=await row.innerText()
    await chat.locator('.xm-sheet.in button[data-xm=close]').first().click()
    await chat.locator('.xo-kv').waitFor({state:'hidden'})
    return fee
  }
  for(const text of ['海浪的顏色','海浪和相機']){
    const cost=await detail(text)
    assert.match(cost,/37 虹幣/)
    assert.doesNotMatch(cost,/55|19|901|74/)
  }
  assert.match(await detail('山巔的日出'),/無法核對|沒有可核對/)
  await page.evaluate(()=>localStorage.setItem('warmth.rc.log','not-json'))
  assert.match(await detail('海浪的顏色'),/無法核對|沒有可核對/)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('PASS charge linked to exact conversation and version, shared bubbles, legacy and damaged logs')
},{width:390,height:844})
