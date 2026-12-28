// Real local SQLite profile. The only new network resource is a public
// character table. No role ids, labels or search terms in the URL.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

const assets=[]
const failCode=process.env.FIND_SPELL_FAILURE==='module'
const fault=failCode||process.env.FIND_SPELL_FAILURE==='1'
await withAngel(async page=>{
  page.setDefaultTimeout(14000)
  await page.evaluate(()=>{
    const {db}=YWVecMemApp,now=Date.now()
    db.setSetting('yw:initMode','none')
    for(const [key,name,data] of [
      ['a','雨宮 澈',{}],['b','花音',{}],['c','雨宮 密',{rel:{hidden:true}}],
      ['d','雨宮 霞',{blocked:true}],['e','YGC',{}],['f','長樂',{}],
      ...Array.from({length:14},(_,n)=>['item'+n,'清晨茶室 '+n,{}])
    ]){
      const id='py_'+key
      angelAdd(id,{...data,proactiveOff:true})
      db.run('UPDATE characters SET name=? WHERE id=?',name,id)
      db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at) VALUES(?,'direct','',?,?,?)",
        id+'_main',JSON.stringify([id]),now,now)
    }
    for(const [id,title,settings] of [['py_book','青山書房',{}],['py_block','青山書房 隱藏',{locked:true}]])
      db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at,settings) VALUES(?,'group',?,?,?,?,?)",
        id,title,'["py_a","py_b"]',now,now,JSON.stringify(settings))
  })
  const home=page.frameLocator('.wos-win.top[data-page="Home"] iframe').first()
  const lens=home.locator('.hl-btn[aria-label*="App"]')
  const input=home.locator('.hl-pane.on input')
  const tile=home.locator('.hl-app[data-id="sc_look"]')
  await lens.click()
  await home.locator('[data-find="apps"]').waitFor()
  await input.fill('外觀')
  await tile.waitFor()
  await input.fill('w')
  await tile.waitFor({state:'hidden'})
  assert.deepEqual(assets,[])
  await input.evaluate(el=>{
    el.dispatchEvent(new Event('compositionstart',{bubbles:true}))
    el.value='waiguanyuzhuti'
    el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}))
  })
  assert.deepEqual(assets,[])
  await input.evaluate(el=>el.dispatchEvent(new Event('compositionend',{bubbles:true})))
  if(fault){
    await page.waitForFunction(path=>performance.getEntriesByType('resource').some(e=>e.name.endsWith(path)),failCode?'/pinyin.mjs':'/readings.json')
    await input.fill('外觀')
    await tile.waitFor()
    const literal=await page.evaluate(()=>api('core/find',{op:'search',group:'roles',q:'YGC'}))
    assert.deepEqual(literal.items.map(it=>it.title),['YGC'])
    // Wait out a bounded retry backoff. Continued typing must not cause a
    // new request on each keystroke.
    assert.equal(assets.filter(p=>p.endsWith('json')).length,failCode?0:1)
    const until=Date.now()+9500
    for(let i=0;Date.now()<until;i++){
      await input.fill(i%2===0?'wgyzt':'waiguanyuzhuti')
      if(assets.length>2)break
      await page.waitForTimeout(240)
    }
    assert.equal(assets.length,3)
  }
  await tile.waitFor()
  await input.fill('ＷＧＹＺＴ')
  await tile.waitFor()
  await input.fill('zzzzzzzz')
  await tile.waitFor({state:'hidden'})
  await home.locator('[data-find="roles"]').click()
  await input.fill('yu gong')
  const result=home.locator('.hl-hit')
  await result.filter({hasText:'雨宮 澈'}).waitFor()
  assert.equal(await result.filter({hasText:/雨宮 (密|霞)/}).count(),0)
  await home.locator('.hl-close').click()

  const report=await page.evaluate(async()=>{
    const seek=(group,q,after)=>api('core/find',{op:'search',group,q,after})
    const roles=await seek('roles','qccs'),tail=await seek('roles','qccs',roles.more)
    const back=await seek('roles','qccs',tail.back)
    const groups=await seek('groups','qingshanshufang')
    const task=await seek('messages','qccs')
    return {pages:[roles.items.length,tail.items.length],unique:new Set([...roles.items,...tail.items].map(x=>x.title)).size,
      back:roles.items.map(x=>x.title).join()===back.items.map(x=>x.title).join(),
      rooms:groups.items.map(x=>x.title),messages:task.items.length}
  })
  assert.deepEqual(report,{pages:[12,2],unique:14,back:true,rooms:['青山書房'],messages:0})

  await page.evaluate(()=>YWQuickHub.spot())
  const box=page.locator('.yq-spot.in')
  const query=box.locator('input[role=combobox]')
  const roles=box.locator('[role=option]:has(.yq-av)')
  async function choose(term,name){
    await query.fill(term)
    await box.locator('.yq-sl').filter({hasText:'「'+term+'」'}).waitFor()
    await roles.filter({hasText:name}).first().waitFor()
  }
  await choose('ygc','雨宮 澈')
  assert.match(await roles.first().innerText(),/YGC/)
  await choose('Yǔ Gōng Chè','雨宮 澈')
  await choose('ZhangYue','長樂')
  await choose('yugong','雨宮 澈')
  assert.equal(await roles.filter({hasText:/雨宮 (密|霞)/}).count(),0)
  await page.evaluate(()=>{
    YWVecMemApp.db.run('UPDATE conversations SET settings=? WHERE id=?','{"locked":true}','py_a_main')
  })
  await roles.filter({hasText:'雨宮 澈'}).waitFor({state:'detached'})
  await choose('hy','花音')
  assert.deepEqual(assets,['/os/finder/pinyin.mjs',
    ...(failCode?['/os/finder/pinyin.mjs?retry=1']:[]),'/os/finder/readings.json',
    ...(fault&&!failCode?['/os/finder/readings.json']:[])])
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('PASS pinyin, composition, paging, privacy, direct priority, live lock, dictionary requests',assets.length)
},{width:390,height:844},async page=>{
  page.on('request',req=>{
    const url=new URL(req.url())
    if(/\/finder\/(pinyin\.mjs|readings\.json)$/.test(url.pathname))assets.push(url.pathname+url.search)
  })
  if(fault)await page.route(failCode?'**/os/finder/pinyin.mjs':'**/os/finder/readings.json',route=>route.fulfill({status:503,body:'offline'}),{times:1})
})
