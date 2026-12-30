// Delay real local responses after SQLite has answered. A hidden pane,
// a more recent request and a new profile must never paint the old result.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

await withAngel(async page=>{
  page.setDefaultTimeout(13000)
  const sent=[]
  page.on('request',req=>{
    if(req.url().includes('/api/core/find')||/private-430/i.test(req.url()+' '+(req.postData()||'')))sent.push(req.method())
  })
  await page.evaluate(()=>{
    const db=YWVecMemApp.db,now=sim.now
    angelAdd('visible',{proactiveOff:true})
    db.run("UPDATE characters SET name=? WHERE id='visible'",'海鷗 <img src=x> ＰＲＩＶＡＴＥ-430')
    db.run("INSERT INTO conversations(id,type,members,created_at,last_message_at) VALUES('vis','direct','[\"visible\"]',?,?)",now,now)
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('mvis','vis','visible','text',?,?)",
      'ｶﾞ'.repeat(160)+'海鷗傳來的消息'+'🌅'.repeat(140),now)
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('mnext','vis','user','text',?,?)",
      '雨天用的地圖',now+1)
    const local=fetch
    window.probe={hold:false,fail:false,calls:[],release:null}
    window.fetch=async(path,opts)=>{
      if(path!=='/api/core/find')return local(path,opts)
      const {op,group}=JSON.parse(opts.body)
      probe.calls.push(op)
      if(op==='search'&&probe.fail){
        probe.fail=false
        return new Response('',{status:503})
      }
      if(probe.hold===op||probe.hold===op+'-'+group){
        probe.hold=false
        const response=await local(path,opts)
        return new Promise(resolve=>{probe.release=()=>{probe.release=null;resolve(response)}})
      }
      return local(path,opts)
    }
  })
  const home=await (await page.locator('.wos-win[data-page=Home] iframe').elementHandle()).contentFrame()
  const opener=home.locator('.hl-btn[aria-haspopup="dialog"]')
  const show=()=>opener.click()
  const choose=scope=>home.locator('.hl-choice[data-find='+scope+']').click()
  const input=home.locator('.hl-pane.on input')
  const close=()=>home.locator('.hl-close').click()
  const hold=op=>page.evaluate(op=>{probe.hold=op},op)
  const held=()=>page.waitForFunction(()=>!!probe.release)
  const release=()=>page.evaluate(()=>probe.release())
  const hit=home.locator('.hl-hit'),retry=home.locator('.hl-retry')
  const cover=async on=>home.evaluate(on=>dispatchEvent(new CustomEvent(on?'wos:cover':'wos:uncover')),on)
  const revision=await page.evaluate(()=>YWVecMemApp.db.raw.findRevision)
  await show()
  await choose('all')
  await hold('search-messages')
  await input.fill('海鷗')
  await held()
  await hit.filter({hasText:'ＰＲＩＶＡＴＥ-430'}).waitFor()
  assert.equal(await hit.count(),1)
  await release()
  await hit.nth(1).waitFor()
  await home.locator('.hl-text mark').filter({hasText:'海鷗'}).first().waitFor()
  assert.equal(await home.locator('.hl-hit img').count(),0)
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.raw.findRevision),revision)
  await choose('messages')
  await home.locator('.hl-text mark').waitFor()
  assert.equal(await page.evaluate(()=>probe.calls.filter(v=>v==='search').length),5)
  await hold('search')
  await input.fill('傳來')
  await held()
  const searches=()=>page.evaluate(()=>probe.calls.filter(v=>v==='search').length)
  const count=await searches()
  await input.press('Enter')
  await input.press('Enter')
  assert.equal(await searches(),count)
  await input.fill('雨天')
  await hit.filter({hasText:'雨天'}).waitFor()
  await release()
  await page.waitForTimeout(200)
  assert.equal(await hit.count(),1)
  assert.equal(await hit.locator('.hl-text').innerText(),'我 · 雨天用的地圖')
  await page.evaluate(()=>{probe.fail=true})
  await input.fill('海鷗')
  await retry.click()
  await hit.filter({hasText:'海鷗'}).waitFor()
  await hold('open')
  await hit.click()
  await held()
  await cover(true)
  await release()
  await page.waitForTimeout(180)
  assert.equal(await page.evaluate(()=>WarmthOS.depth),0)
  assert.equal(await hit.count(),0)
  assert.equal(await home.locator('.hl-pane input').inputValue(),'')
  await cover(false)
  // All five language packs use the same scope choices and the same SQLite rows.
  for(const lang of ['en','ja','ko','zh-Hans','zh-Hant']){
    await home.evaluate(lang=>WarmthI18n.setLang(lang),lang)
    const label=await opener.getAttribute('aria-label')
    assert.match(label||'',{en:/^Search apps/,ja:/アプリ.*検索/,ko:/앱.*검색/,'zh-Hans':/^搜索应用/,'zh-Hant':/^搜尋 App/}[lang])
    await show()
    await choose('roles')
    await input.fill('PRIVATE-430')
    await hit.waitFor()
    await hit.locator('mark').filter({hasText:'ＰＲＩＶＡＴＥ-430'}).waitFor()
    const sizes=await home.evaluate(()=>{
      const choices=[...document.querySelectorAll('.hl-choice')]
      const pane=document.querySelector('.hl-pane')
      return [choices.filter(b=>b.textContent===WarmthI18n.t('find.'+b.dataset.find)).length,
        pane.scrollWidth-pane.clientWidth,Math.min(...choices.map(b=>b.clientWidth)),
        Math.round(pane.getBoundingClientRect().right)-innerWidth]
    })
    assert.equal(sizes[0],7)
    assert.ok(sizes[1]<=1&&sizes[3]<=1,lang+' '+JSON.stringify(sizes))
    assert.ok(sizes[2]>=44)
    await close()
  }
  assert.deepEqual(sent,[])
  assert.equal(await page.evaluate(()=>[sessionStorage,localStorage].some(area=>
    Object.entries(area).some(([k,v])=>/PRIVATE-430/.test(k+v)))),false)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  await show()
  await choose('messages')
  await input.fill('傳來')
  await hit.waitFor()
  await page.evaluate(()=>{
    YWVecMemApp.db.run("UPDATE characters SET data=json_set(data,'$.rel.hidden',json('true')) WHERE id='visible'")
  })
  await retry.waitFor()
  assert.equal(await hit.count(),0)
  await retry.click()
  await home.locator('.hl-notice').filter({hasText:'沒有相符'}).waitFor()
  await close()
  console.log('Private finder: no network/storage, original scripts, five locales, late search, stale tap, retry and privacy revocation OK')
},{width:320,height:625})
