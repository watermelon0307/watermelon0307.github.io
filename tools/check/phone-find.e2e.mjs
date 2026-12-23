// Local SQLite, phone lock, visible label projection and real grant writes.
// Neither filtering nor changing a grant may post a message or call a model.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { withAngel } from './angel-fixture.mjs'

const width = Number(process.env.PHONE_WIDTH || 390)
const height = width >= 800 ? 960 : 844
const mode = process.env.CONTACT_CASE || 'find'
const dir = process.env.PHONE_SHOTS
if (dir) await mkdir(dir, { recursive: true })
await withAngel(async page => {
  page.setDefaultTimeout(14000)
  const initial = await page.evaluate(async mode => {
    const { db } = YWVecMemApp, now = sim.now
    db.setSetting('social:roster', {off: [], npc: []})
    const members = [
      ['home', '晴'], ['blue', '小文'], ['green', '小文'], ['violet', 'Ｌｅｏ'],
      ['yellow', '青禾'], ['tan', '笙 <楓>'], ['past', '青禾'], ['jade', '小林'],
    ]
    if (mode === 'limit') {
      for (let n=0; n<68; n++) members.push(['zseat'+String(n).padStart(2,'0'), n===64?'青禾':'風鈴'])
    }
    db.tx(() => {
      for (const [id,name] of members) {
        angelAdd(id,{privacyLock:{phone:id==='jade'},track:'bond',...(id==='tan'?{proactiveOff:true}:{})})
        db.run('UPDATE characters SET name=? WHERE id=?', name,id)
      }
    })
    await api('an/tick',{syncOnly:true,sync:true})
    db.tx(() => {
      db.run("INSERT INTO social_friends(a,b,status,from_id,note,created_at,updated_at) VALUES('home','blue','friends','home','PRIVATE_FRIEND',?,?)",now,now)
      for (const [id] of members.slice(2))
        db.run("INSERT INTO relations(a,b,description) VALUES('home',?,'PRIVATE_RELATION')",id)
    })
    await api('an/block',{target:'past',kind:'mute'})
    await api('proactive',{aiChats:true},'PUT')
    window.roster = (tab,who='home')=>api('characters/'+who+'/phone/'+tab)
    const {contacts} = await roster('contacts'), {links} = await roster('links')
    return {contacts,links,calls:sim.calls}
  },mode)
  const {contacts,links} = initial
  assert.deepEqual(contacts.map(x=>Object.keys(x).sort()), contacts.map(()=>['name','source']))
  assert.doesNotMatch(JSON.stringify({contacts,links}),/PRIVATE_|blue|green|past|jade|seat\d/)
  assert.equal(initial.calls,0)
  if (mode==='limit') {
    assert.equal(contacts.length,32)
    assert.equal(links.length,64)
    assert.equal(new Set(links.map(x=>x.name)).size,64)
    assert.equal(new Set(contacts.map(x=>x.name)).size,32)
    assert(contacts.some(x=>x.name==='青禾'))
    // 同一人出現在兩頁，可見的同名對象只在較長的名單內。
    assert.equal(links.filter(x=>x.name.startsWith('青禾 · ')).length,2)
    assert.equal(links.some(x=>x.name==='青禾'),false)
  } else {
    assert.equal(contacts.length,6)
    assert.equal(links.length,5)
    assert(contacts.some(x=>x.name==='小林'))
    assert(!links.some(x=>x.name==='小林'))
  }
  assert.equal(contacts.filter(x=>x.name==='青禾').length,1)
  const find = source=>contacts.find(x=>x.source===source && x.name.startsWith('小文'))
  const blue = find('friend').name, green = find('relation').name
  assert.notEqual(blue,green)
  assert.match(green,/^小文 · [0-9A-Z]{1,4}$/)
  for (const who of [blue,green]) assert(links.some(x=>x.name===who && x.enabled))
  const originalIndex = links.findIndex(x=>x.name===green)
  assert(originalIndex>0)
  const code = green.split(' · ')[1]
  console.log('✓ Distinct short labels within each independently permitted and bounded list')
  await page.evaluate(()=>{
    sessionStorage.setItem('warmth.taphone.char','home')
    WarmthOS.nav('TaPhone.html?c=home',{})
  })
  const phone = page.frameLocator('iframe[src*="TaPhone.html"]').last()
  const q = selector => phone.locator(selector)
  const tap = selector => q(selector).first().click()
  const search = q('[data-dir-find]')
  const names = () => q('[data-dir-rows] article > b,[data-dir-rows] article > div:first-child b').allTextContents()
  const choose = async (key, value) => q('[data-dir-select="'+key+'"]').selectOption(value)
  const screenshot = async tag => {
    await q('#tpview').evaluate(async el => {
      await document.fonts.ready
      await Promise.allSettled(el.ownerDocument.getAnimations().filter(a=>a.effect?.getComputedTiming().endTime<1400).map(a=>a.finished))
    })
    const bad = await q('#tpbody').evaluate(root => [root,...root.querySelectorAll('.tp-find,select,article,button,article b')]
      .filter(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+2)
      .map(e=>[e.tagName,e.className,e.clientWidth,e.scrollWidth]))
    assert.deepEqual(bad,[])
    assert.doesNotMatch(await q('#tpview').textContent(),/PRIVATE_|undefined/)
    if (dir) await page.screenshot({path:join(dir,tag+'.png'),scale:'css',animations:'disabled'})
  }
  await tap('.tp-row[data-a=directory]')
  await search.waitFor()
  const log = () => q('#tpbody').evaluate(()=>window.searchCalls)
  await q('#tpbody').evaluate(()=>{
    const api=WOS.api
    window.searchCalls=[]
    WOS.api=(path,opts)=>{
      if (/\/phone\/(contacts|links|activity)$/.test(path))
        window.searchCalls.push({path,method:opts?.method||'GET',body:opts?.body})
      return api(path,opts)
    }
  })
  assert.deepEqual(await names(),contacts.map(x=>x.name))
  await screenshot('entry')
  await search.evaluate(el=>{
    el.focus()
    el.value='Ｌ'
    el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}))
  })
  assert.equal((await names()).length,contacts.length)
  await search.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})))
  assert.deepEqual(await names(),['Ｌｅｏ'])
  assert(await search.evaluate(el=>el===document.activeElement))
  await search.fill('小 文')
  assert.deepEqual(await names(),[blue,green])
  await screenshot('twins')
  await choose('source','relation')
  assert.deepEqual(await names(),[green])
  await screenshot('source')
  await choose('source','')
  await search.fill(code.toLowerCase())
  assert.deepEqual(await names(),[green])
  await search.fill('lEO')
  assert.deepEqual(await names(),['Ｌｅｏ'])
  await search.fill('<楓>')
  assert.deepEqual(await names(),['笙 <楓>'])
  await search.fill('__PRIVATE_QUERY__')
  assert.deepEqual(await names(),[])
  assert.match(await q('[data-dir-count]').innerText(),/找不到/)
  assert.deepEqual(await log(),[])
  await tap('[data-a=dir-clear]')
  assert.equal(await search.inputValue(),'')
  assert.equal((await names()).length,contacts.length)
  console.log('✓ Local source and label filters, whitespace, full width, punctuation and clear. No new request.')
  await tap('[data-t=links]')
  await search.waitFor()
  assert.equal(await search.inputValue(),'')
  assert.equal((await names()).length,links.length)
  await choose('status','暫停中')
  assert.deepEqual(await names(),['笙 <楓>'])
  await tap('[data-a=dir-clear]')
  await search.fill(code.toLowerCase())
  await choose('source','relation')
  await choose('status','已允許')
  assert.deepEqual(await names(),[green])
  const action = q('[data-a=link-confirm]')
  assert.equal(await action.getAttribute('data-i'),String(originalIndex))
  await action.scrollIntoViewIfNeeded()
  await screenshot('links')
  await action.click()
  await q('.tp-confirm').waitFor()
  assert((await q('.tp-confirm b').textContent()).includes(green))
  await screenshot('confirm')
  await search.fill('小')
  assert.equal(await q('.tp-confirm').count(),0)
  assert.equal((await log()).filter(x=>x.method==='PUT').length,0)
  if (mode==='guard') {
    await search.fill(code)
    await action.click()
    await page.evaluate(()=>api('an/block',{target:'green',kind:'block'}))
    await q('.tp-confirm').waitFor({state:'detached'})
    await search.waitFor()
    assert.equal(await search.inputValue(),'')
    assert(!(await names()).includes(green))
    assert((await names()).includes('小文'))
    assert.equal((await log()).filter(x=>x.method==='PUT').length,0)
    await search.fill('__PRIVATE_QUERY__')
    await page.evaluate(()=>api('characters/home/privacy/revoke',{target:'phone'}))
    await q('.tp-lock').waitFor()
    assert.equal(await search.count(),0)
    assert.doesNotMatch(await q('#tpview').innerHTML(),/小文|PRIVATE_|data-dir-find/)
    assert.equal(await page.evaluate(()=>sim.calls),0)
    console.log('✓ A block while confirming retires the action. A lock clears labels and input.')
    return
  }
  await search.fill(code)
  await action.click()
  await tap('[data-a=link-save]')
  await q('.tp-link span').filter({hasText:'未允許'}).first().waitFor()
  await choose('status','未允許')
  assert.deepEqual(await names(),[green])
  await q('[data-dir-rows] article').evaluate(el=>el.scrollIntoView({block:'center'}))
  await screenshot('stopped')
  const writes = (await log()).filter(x=>x.method==='PUT')
  assert.equal(writes.length,1)
  assert.equal(writes[0].body.on,false)
  assert.deepEqual(Object.keys(writes[0].body).sort(),['on','token'])
  const verify = await page.evaluate(async () => {
    const [blue,green] = await Promise.all(['blue','green'].map(async id => {
      const {links} = await roster('links',id)
      return links.find(x=>x.name==='晴')?.enabled
    }))
    return {blue,green,calls:sim.calls,stored:JSON.stringify([localStorage,sessionStorage]).includes('__PRIVATE_QUERY__')}
  })
  assert.deepEqual(verify,{blue:true,green:false,calls:0,stored:false})
  await tap('[data-t=activity]')
  assert.equal(await search.count(),0)
  await tap('[data-t=links]')
  await search.waitFor()
  assert.equal(await search.inputValue(),'')
  assert.equal(await q('[data-dir-select=status]').inputValue(),'')
  assert.equal((await names()).length,links.length)
  console.log('✓',mode,width,'Confirmed only the original target, persisted on both phones. No model, one grant write.')
},{width,height})
