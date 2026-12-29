// The real local API still executes. Delay a response across edits and
// sheet dismissal, simulate one timeout, then revoke room access and log out.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
await withAngel(async page=>{
  page.setDefaultTimeout(14500)
  const URLs=[]
  page.on('request',r=>{if(/HARBOR-939|ROOM-310|\/search\?q=/.test(r.url()))URLs.push(r.url().slice(-48))})
  await page.evaluate(()=>{
    const db=YWVecMemApp.db,at=sim.now
    angelAdd('aspen',{proactiveOff:true})
    angelAdd('dove',{proactiveOff:true})
    for(const [id,title] of [['shore','松林入口'],['town','漁村電車']]){
      const settings={activity:{enabled:true,time:'00:00'},nicknames:{aspen:'松松'}}
      db.run(`INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at)
        VALUES(?,'group',?,'["aspen","dove"]',?,?,?)`,id,title,JSON.stringify(settings),at,at)
      for(const [n,text] of ['HARBOR-939 <img src=x> 帆船','ROOM-310 航線'].entries()){
        db.run(`INSERT INTO messages(id,conversation_id,sender,kind,content,created_at)
          VALUES(?,?,?,'text',?,?)`,'m_'+id+n,id,n?'user':'aspen',text,at+n)
      }
    }
    const real=fetch
    window.probe={fail:false,hold:null,release:null,ops:[],sent:[]}
    window.fetch=async(path,opts)=>{
      if(path!=='/api/core/find'){
        if(typeof path==='string'&&(/\/(?:event|generate|send)(?:$|\?)/.test(path)||/\/search\?q=/.test(path)))probe.sent.push(path)
        return real(path,opts)
      }
      const {op}=JSON.parse(opts.body)
      probe.ops.push(op)
      if(probe.fail&&op==='search'){
        probe.fail=false
        return new Response('unavailable',{status:503})
      }
      const response=await real(path,opts)
      if(probe.hold!==op)return response
      probe.hold=null
      return new Promise(resolve=>{probe.release=()=>{probe.release=null;resolve(response)}})
    }
  })
  const home=page.frameLocator('.wos-win.top[data-page=Home] iframe').first()
  const group=page.frameLocator('.wos-win[data-page=Group] iframe').first()
  const g=s=>group.locator(s)
  const room=async word=>{
    await page.evaluate(()=>WarmthOS.home())
    await home.locator('.hl-btn[aria-label*="App"]').click()
    await home.locator('[data-find=groups]').click()
    await home.locator('.hl-pane.on input').fill(word)
    await home.locator('.hl-hit').filter({hasText:word}).click()
    await g('#gdraft').waitFor()
  }
  const query=g('.g-history input[type=search]'),hits=g('.g-history .g-hit')
  const close=g('.g-shead .g-x'),send=g('.g-history [data-sx=go]')
  const show=async()=>{
    await g('.g-roombar [data-g=search]').click()
    await g('.g-history [data-sx=go]:enabled').waitFor()
  }
  const hold=op=>page.evaluate(op=>{probe.hold=op},op)
  const held=()=>page.waitForFunction(()=>probe.release!=null)
  const release=()=>page.evaluate(()=>probe.release())
  const submit=async word=>{await query.fill(word);await send.click()}
  const stale=async()=>{await g('.g-results .g-hint').filter({hasText:'重新搜尋'}).waitFor({timeout:5500});assert.equal(await hits.count(),0)}
  try{
    await room('松林入口')
    await g('#gdraft').fill('尚未發出的留言')
    await show()
    await hold('search')
    await submit('帆船')
    await held()
    const requests=()=>page.evaluate(()=>probe.ops.filter(op=>op==='search').length)
    const before=await requests()
    await query.press('Enter')
    await query.press('Enter')
    console.log('Repeated Enter while pending',await requests()-before)
    assert.equal(await requests(),before)
    await submit('航線')
    await hits.filter({hasText:'ROOM-310'}).waitFor()
    await release()
    await page.waitForTimeout(220)
    assert.equal(await hits.count(),1)
    assert.match(await hits.innerText(),/航線/)
    await page.evaluate(()=>{probe.fail=true})
    await submit('帆船')
    await send.filter({hasText:'重新搜尋'}).click()
    await hits.waitFor()
    assert.match(await hits.innerText(),/松松/)
    assert.equal(await hits.locator('img').count(),0)
    await hold('open')
    await hits.click()
    await held()
    await close.click()
    await release()
    await page.waitForTimeout(235)
    assert.equal(await g('.g-msg.flash').count(),0)
    await show()
    await submit('帆船')
    await hits.waitFor()
    await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET data=json_set(data,'$.rel.hidden',1) WHERE id='dove'"))
    await stale()
    await send.click()
    await stale()
    await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET data=json_remove(data,'$.rel.hidden') WHERE id='dove'"))
    await send.click()
    await hits.waitFor()
    await hold('take')
    await hits.click()
    await held()
    await page.evaluate(()=>YWVecMemApp.db.run("UPDATE messages SET meta=? WHERE id='m_shore0'",JSON.stringify({private:true})))
    await release()
    await g('.g-history').waitFor({state:'detached'})
    await g('#gtoast.on').filter({hasText:'重新搜尋'}).waitFor()
    assert.equal(await g('.g-msg.flash').count(),0)
    assert.equal(await g('#gdraft').inputValue(),'尚未發出的留言')
    await g('body').evaluate(()=>{GR.S.reply={id:'m_shore1',text:'ROOM-310',who:'我'}})
    await room('漁村電車')
    await g('#gtoast.on').filter({hasText:'編輯'}).waitFor()
    assert.deepEqual(await g('body').evaluate(()=>[GR.S.conv.id,GR.S.reply.id]),['shore','m_shore1'])
    assert.equal(await g('#gdraft').inputValue(),'尚未發出的留言')
    await g('body').evaluate(()=>{GR.S.reply=null})
    // A title visit may also be delayed after the local service resolves it.
    // Do not switch rooms if permission is taken away in that interval.
    await hold('take')
    await room('漁村電車')
    await held()
    await page.evaluate(()=>YWVecMemApp.db.run("UPDATE conversations SET settings=json_set(settings,'$.hidden',1) WHERE id='town'"))
    await release()
    await g('#gtoast.on').filter({hasText:'重新搜尋'}).waitFor({timeout:4350})
    assert.equal(await g('body').evaluate(()=>GR.S.conv.id),'shore')
    assert.equal(await g('#gdraft').inputValue(),'尚未發出的留言')
    await show()
    await submit('航線')
    await hits.waitFor()
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
    await g('.g-history').waitFor({state:'detached'})
    assert.equal(await g('.g-msg').count(),0)
    assert.deepEqual(await page.evaluate(()=>[probe.sent,sim.calls]),[[],0])
    assert.deepEqual(URLs,[])
    console.log('Late group search, retry, escaped text, stale results, quote, read-only visit, role permissions and logout OK')
  }catch(error){
    console.log(await page.evaluate(()=>probe.ops.slice(-18)))
    console.log(await g('body').innerText({timeout:1500}).catch(()=>'closed'))
    throw error
  }
},{width:353,height:787})
