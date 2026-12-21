// Exercise the real OS, locally stored AI rooms and the production finder.
// A past-due role activity must remain inactive throughout a search visit.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
const width=Number(process.env.FIND_WIDTH||390),shots=process.env.FIND_SHOTS
await withAngel(async page=>{
  page.setDefaultTimeout(13900)
  const shot=async key=>{
    if(!shots)return
    await page.waitForTimeout(390)
    await page.screenshot({path:shots+'/'+key+'.png',scale:'css'})
  }
  const sent=[]
  page.on('request',r=>{
    if(/海岸來信|北風|走過|風箏|\/search\?q=/.test(decodeURI(r.url())))sent.push(r.method())
  })
  await page.evaluate(()=>{
    const db=YWVecMemApp.db
    sim.now=Date.now()-864e5
    const at=+new Date('2026-11-18T10:10:00')
    for(const [id,name] of [['blue','青禾'],['sky','青禾'],['sea','潮生']]){
      angelAdd(id,{proactiveOff:true})
      db.run("UPDATE characters SET name=? WHERE id=?",name,id)
    }
    const room=(id,name,ids)=>db.run(`INSERT INTO conversations
      (id,type,title,members,settings,created_at,last_message_at) VALUES(?,'group',?,?,?,?,?)`,
      id,name,JSON.stringify(ids),JSON.stringify({activity:{enabled:true,time:'00:00'}}),at-5000,at+5000)
    room('bay','海岸來信',['blue','sky'])
    room('walk','傍晚散步隊',['sea','blue'])
    const line=(rid,n,author,text)=>db.run(`INSERT INTO messages
      (id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)`,
      'm_'+rid+n,rid,author,text,at+n*12000)
    line('walk',0,'sea','從舊車站走過去，大概十幾分鐘。')
    line('bay',0,'blue','有一次，我們在沙灘上放了一整個下午的風箏。')
    const notes=['從車站步行到沙灘要多久？','不趕時間的話，大概半小時。','要不走有樹蔭的那條路？',
      '好，路口有家麵包店。','我想帶一份鹽可頌。','我會多帶一瓶水。','相機充好電了嗎？','剛充好，明天來拍海鳥。']
    for(let i=1;i<=374;i++)line('bay',i,i%3?'sky':'blue',
      i>=367?notes[i-367]:i===225?'星期三去潮間帶，慢慢走就好。':'出發前的準備清單 '+i)
    line('bay',375,'sky','記得上次北風把帽子吹進海裡嗎？')
    line('bay',376,'user','這次我會記得帶有綁帶的。')
    line('bay',377,'blue','好，明天一起去看海。')
    window.calls=[]
    const real=fetch
    window.fetch=function(url,opts){
      if(typeof url==='string'&&url.startsWith('/api/')){
        if(url==='/api/core/find')calls.push(JSON.parse(opts.body).op)
        else if(/\/(event|generate|send)(?:\?|$)|\/search\?/.test(url))calls.push('UNWANTED')
      }
      return real.call(this,url,opts)
    }
  })
  const frame=name=>page.frameLocator('.wos-win.top[data-page="'+name+'"] iframe').first()
  const home=frame('Home'),group=frame('Group')
  const g=s=>group.locator(s)
  const lens=home.locator('.hl-btn[aria-label*="App"]'),input=home.locator('.hl-pane.on input')
  const choose=async(keyword,by,shotKey)=>{
    await page.evaluate(()=>WarmthOS.home())
    await page.waitForFunction(()=>WarmthOS.depth===0)
    await lens.click()
    await home.locator('[data-find=groups]').click()
    await input.fill(keyword)
    const hit=home.locator('.hl-hit').filter({hasText:by})
    await hit.waitFor()
    if(shotKey)await shot(shotKey)
    await hit.click()
  }
  const flash=text=>g('.g-msg.flash').filter({hasText:text}).first().waitFor()
  const who=()=>g('body').evaluate(()=>GR.S.conv?.id)
  const rows=g('.g-history .g-hit'),box=g('.g-history [data-in=sq]')
  const search=async()=>{
    await g('.g-title').click()
    await g('.g-iquick [data-g=search]').click()
    await box.waitFor()
    await g('.g-history [data-sx=go]:enabled').waitFor()
  }
  try{
    await choose('北風','青禾·2','group-find')
    await flash('北風')
    assert.equal(await who(),'bay')
    await g('.g-name').filter({hasText:'青禾·2'}).first().waitFor()
    await shot('group-jump')
    await g('#gdraft').fill('海邊的午餐還沒決定')
    await choose('走過','潮生')
    await flash('走過')
    assert.equal(await who(),'walk')
    assert.equal(await g('#gdraft').inputValue(),'')
    await g('#gdraft').fill('記得帶手電筒')
    await choose('海岸來信','2 位角色','group-name')
    await g('.g-title').filter({hasText:'海岸來信'}).waitFor()
    assert.equal(await g('#gdraft').inputValue(),'海邊的午餐還沒決定')
    await search()
    await g('.g-history input[type=date]').fill('2026-11-18')
    await g('.g-history [data-sx=go]').click()
    await rows.nth(11).waitFor()
    await shot('group-day')
    await g('.g-history .g-next-page').click()
    await rows.first().filter({hasText:'365'}).waitFor()
    await g('.g-history .g-back').click()
    await rows.first().filter({hasText:'看海'}).waitFor()
    await box.fill('潮間帶')
    assert.equal(await rows.count(),0)
    await box.press('Enter')
    await rows.first().filter({hasText:'潮間帶'}).waitFor()
    await shot('group-keyword')
    await rows.first().click()
    await flash('潮間帶')
    assert.equal(await g('#gdraft').inputValue(),'海邊的午餐還沒決定')
    await choose('風箏','沙灘')
    await g('.g-original p').filter({hasText:'風箏'}).waitFor()
    await shot('group-old')
    // Even when the older-message scroller has a floating jump button,
    // the sheet's close control must receive taps.
    await g('.g-shead .g-x').click({trial:true,timeout:3800})
    await page.evaluate(()=>YWVecMemApp.db.run("UPDATE messages SET meta=? WHERE id='m_bay0'",JSON.stringify({recalled:true})))
    await g('.g-original').waitFor({state:'detached',timeout:5100})
    await choose('走過','潮生')
    await flash('走過')
    assert.equal(await g('#gdraft').inputValue(),'記得帶手電筒')
    await g('.g-bar [data-g=search]').first().click()
    await box.fill('走過')
    await box.press('Enter')
    await rows.first().waitFor()
    await page.evaluate(()=>WarmthOS.home())
    await page.frameLocator('.wos-win[data-page=Group] iframe').first().locator('.g-history').waitFor({state:'detached'})
    assert.equal(await page.evaluate(()=>calls.filter(c=>c==='UNWANTED').length),0)
    assert.equal(await page.evaluate(()=>sim.calls),0)
    assert.deepEqual(sent,[])
    console.log('Group search, room opening, date paging, older pages, independent drafts, recall and no scheduled activity OK',width)
  }catch(err){
    console.log(await page.evaluate(()=>[calls.slice(-14),...Array.from(document.querySelectorAll('.wos-win.top iframe'),f=>[f.src.split('/').at(-1),f.contentWindow?.GR?.S?.view,f.contentDocument?.body?.innerText.slice(-345)])]))
    await shot('group-error')
    throw err
  }
},{width,height:width>950?856:844})
