import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'

export async function seed(page, single=false){
  return page.evaluate(async single=>{
    const db=YWVecMemApp.db
    const before=await api('core/events')
    if(!before.policy.allowed.memory)await api('core/permissions',{source:'memory',on:true,revision:before.policy.revision},'PUT')
    const result=[]
    for(const [i,id] of (single?['author_tree']:['author_lake','author_tree']).entries()){
      angelAdd(id,{memoryPrefs:{longTerm:true,prefs:true}})
      db.run('UPDATE characters SET name=? WHERE id=?','青木',id)
      const old=await api('characters/'+id+'/memories',{kind:'fact',content:'原始筆記 '+id+' PRIVATE-PAST'})
      const content=id==='author_tree'?'讀書會改到週日下午三點，在圖書館二樓。':'星期五要帶著色鉛筆去畫室。'
      const now=await api('memories/'+old.id,{characterId:id,content},'PUT')
      const event=(await api('core/events?source=memory')).items.find(r=>r.actor===id)
      if(!event)throw Error('missing event '+i)
      result.push({id,old:old.id,ref:now.id,event,content})
      sim.now+=1000
    }
    sessionStorage.setItem('warmth.memory.char','author_lake')
    return result
  },single)
}
export async function frameFor(page, name, navigate=false){
  if(navigate)await page.evaluate(name=>WarmthOS.nav(name+'.html'),name)
  const target='.wos-win.top.ready iframe[src*="'+name+'.html"]'
  await page.waitForFunction(target=>document.querySelector(target)&&!document.querySelector('.wos-moving,.wos-slash'),target)
  return (await page.locator(target).last().elementHandle()).contentFrame()
}
export const card=(f,event)=>f.locator('article[data-id="'+event.id+'"]')
export const cmd=(node,op)=>node.locator('[data-cmd="'+op+'"]')
export async function layout(dlg) {
  const boxes=await dlg.evaluate(el=>{
    const bad=[]
    for(const item of [el,...el.querySelectorAll('blockquote,button')]){
      if(!item.clientWidth)continue
      const r=item.getBoundingClientRect()
      if(item.scrollWidth>item.clientWidth+1||r.left<-1||r.right>innerWidth+1||
         item.tagName==='BUTTON'&&(r.height<43.9||r.width<43.9)||
         item===el&&(r.top<-1||r.bottom>innerHeight+1))bad.push([item.tagName,r.left,r.right,r.height,item.scrollWidth,item.clientWidth])
    }
    return bad
  })
  assert.deepEqual(boxes,[])
}
export async function verifyCorrection(page,{dir,touch=false,offline=false,disconnect=false}={}){
  if(dir)await mkdir(dir,{recursive:true})
  if(offline)assert.equal(await page.evaluate(()=>navigator.onLine),disconnect)
  const shot=async name=>{if(dir)await page.screenshot({path:join(dir,name+'.png'),scale:'css',animations:'disabled'})}
  const click=button=>touch?button.tap():button.click()
  const network=[]
  page.on('request',r=>{
    if(/core\/sources\/memory|core\/events\/\d+\/memory|PRIVATE-PAST|圖書館二樓/.test(r.url()+' '+(r.postData()||'')))network.push(r.method())
  })
  const result=await seed(page)
  const [other,item]=result
  const log=await frameFor(page,'Universe',true)
  const panel=log.locator('dialog.core-memory')
  const original=card(log,item.event)
  const oldRaw=await log.evaluate(()=>sessionStorage.getItem('warmth.memory.char'))
  const title=item.content
  try {
    await original.waitFor()
    await log.locator('#sources').selectOption('memory')
    await original.waitFor()
    await cmd(original,'open').scrollIntoViewIfNeeded()
    await shot('events')
    assert.doesNotMatch(await log.locator('#events').innerText(),/圖書館二樓|PRIVATE-|色鉛筆/)
    await click(cmd(original,'open'))
    await panel.locator('blockquote').waitFor()
    assert.equal(await panel.locator('blockquote').innerText(),title)
    assert.doesNotMatch(await panel.innerText(),/PRIVATE-|色鉛筆/)
    await layout(panel)
    await shot('review')
    await click(cmd(panel,'memoryClose'))
    await panel.waitFor({state:'detached'})
    await click(cmd(card(log,other.event),'open'))
    await panel.locator('blockquote').waitFor()
    assert.equal(await panel.locator('blockquote').innerText(),other.content)
    await click(cmd(panel,'memoryClose'))
    await click(cmd(original,'open'))
    await cmd(panel,'memoryEdit').waitFor()
    await click(cmd(panel,'memoryEdit'))
    const memory=await frameFor(page,'Memory')
    const input=memory.locator('#me-ct')
    await input.waitFor()
    assert.equal(await input.inputValue(),title)
    assert.equal(await memory.evaluate(()=>MM.S.cid),item.id)
    assert.equal(await memory.evaluate(()=>sessionStorage.getItem('warmth.memory.char')),oldRaw)
    assert.doesNotMatch(memory.url(),/author_|mem_|token|receipt/)
    await input.blur()
    if(dir){
      await page.waitForFunction(()=>YWTutorial.state().seen.Memory!==undefined)
      // The scheduled first-run tip has now had a chance to fire.
      await page.waitForTimeout(1050)
      assert.equal(await page.locator('.ywt-hint.on').count(),0)
    }
    await shot('edit')
    const revised='讀書會改到週日下午四點，在圖書館二樓。'
    await input.fill(revised)
    await input.blur()
    await shot('change')
    await click(memory.locator('[data-m="save-mem"]'))
    await input.waitFor({state:'hidden'})
    const records=await page.evaluate(async x=>{
      const source=await api('core/events?source=memory')
      const data=YWVecMemApp.db.all('SELECT character_id,content,superseded_by FROM memories WHERE id IN (?,?)',x[0].ref,x[1].ref)
      const entry=data.find(r=>r.character_id===x[1].id)
      const next=YWVecMemApp.db.get('SELECT content,character_id FROM memories WHERE id=?',entry.superseded_by)
      return {source,data,next,calls:sim.calls}
    },result)
    assert.equal(records.next.content,revised)
    assert.equal(records.next.character_id,item.id)
    assert.equal(records.data.find(v=>v.character_id===other.id).superseded_by,null)
    assert.equal(records.calls,0)
    assert(!records.source.items.some(v=>v.id===item.event.id))
    const updated=records.source.items.find(v=>v.actor===item.id)
    assert(updated)
    assert.doesNotMatch(JSON.stringify(records.source),/PRIVATE-|圖書館二樓|mem_/)
    const later=await frameFor(page,'Universe',true)
    const revisedCard=card(later,updated)
    await revisedCard.waitFor()
    await click(cmd(revisedCard,'history'))
    await revisedCard.locator('ol:not([hidden]) li').first().waitFor()
    await shot('record')
    await click(cmd(revisedCard,'open'))
    const last=later.locator('dialog.core-memory')
    await last.locator('blockquote').waitFor()
    assert.equal(await last.locator('blockquote').innerText(),revised)
    await shot('result')
    await click(cmd(last,'memoryClose'))
    await last.waitFor({state:'detached'})
    assert.deepEqual(network,[])
    if(offline)assert.equal(await page.evaluate(()=>navigator.onLine),disconnect)
    console.log('✓ Two same-name roles, exact current memory, separate editor, version replacement and audit',page.viewportSize().width)
    return {previous:item.event.id,id:updated.id,revised,other,now:await page.evaluate(()=>sim.now)}
  }catch(e){
    console.log('Review failed',await page.evaluate(()=>[...document.querySelectorAll('.wos-win.top iframe')].map(x=>[
      x.getAttribute('src'),x.contentDocument?.body?.innerText?.slice(-245)])))
    await shot('error')
    throw e
  }
}

export async function reopened(page,{previous,id,revised,other,now},disconnect=false){
  // A fresh fixture starts at 14:00. Preserve elapsed simulated time on reboot.
  await page.evaluate(now=>{sim.now=now+1000},now)
  const source=await page.evaluate(()=>api('core/events?source=memory'))
  assert(!source.items.some(e=>e.id===previous))
  const event=source.items.find(e=>e.id===id)
  assert(event)
  const hub=await frameFor(page,'Universe',true)
  const panel=hub.locator('.core-memory')
  for(const [r,expected] of [[event,revised],[other.event,other.content]]){
    await cmd(card(hub,r),'open').click()
    await panel.locator('blockquote').waitFor()
    assert.equal(await panel.locator('blockquote').innerText(),expected)
    await cmd(panel,'memoryClose').click()
    await panel.waitFor({state:'detached'})
  }
  assert.deepEqual(await page.evaluate(()=>[sim.calls,navigator.onLine]),[0,disconnect])
}

export async function cold(page,disconnect=false){
  assert.equal(await page.evaluate(()=>navigator.onLine),disconnect)
  const [current]=await seed(page,true)
  const log=await frameFor(page,'Universe',true),panel=log.locator('.core-memory')
  await cmd(card(log,current.event),'open').click()
  await panel.locator('blockquote').waitFor()
  assert.equal(await panel.locator('blockquote').innerText(),current.content)
  const offline=await log.evaluate(()=>WarmthI18n.t('core.memoryOffline'))
  await panel.getByText(offline,{exact:true}).waitFor()
  assert(!await cmd(panel,'memoryEdit').isVisible())
  await cmd(panel,'memoryClose').click()
  assert.equal(await page.locator('iframe[src*="Memory.html"]').count(),0)
}
