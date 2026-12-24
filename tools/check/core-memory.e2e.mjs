import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
import {verifyCorrection,seed,frameFor,cmd,card,layout} from './core-memory.mjs'

const width=Number(process.env.REVIEW_WIDTH)||390
const height=Number(process.env.REVIEW_HEIGHT)||844
const touch=width<=430, mode=process.env.REVIEW_CASE||'normal'
const click=el=>touch?el.tap():el.click()

await withAngel(async page=>{
  page.setDefaultTimeout(14500)
  if(mode==='normal')await verifyCorrection(page,{touch,dir:process.env.REVIEW_SHOTS})
  else if(mode==='rights')await rights(page)
  else if(mode==='draft')await draft(page)
  else if(mode==='landing')await landing(page)
  else if(mode==='race')await race(page)
  else if(mode==='locale')await locale(page)
  else if(mode==='access')await access(page)
  else assert.fail('unknown REVIEW_CASE')
},{width,height},undefined,{mobileTouch:touch})

async function rights(page){
  const [row]=await seed(page,true)
  const result=await page.evaluate(async ({id,ref,event,content})=>{
    const route='/api/core/events/'+event.id+'/memory', cmd='/api/core/sources/memory',db=YWVecMemApp.db
    const tests=[]
    const get=async (status,url,body,label)=>{
      const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      const data=await r.json()
      if(r.status!==status)throw Error(label+' '+r.status+' expected '+status+' '+Object.keys(data))
      if(status===200 && !/no-store/.test(r.headers.get('cache-control')))throw Error('not marked private')
      if(status!==200 && Object.keys(data).join(',')!=='error')throw Error('unexpected error response')
      tests.push(label)
      return data
    }
    const open=(status=200,l='read')=>get(status,route,{revision:event.revision},l)
    const act=(op,{token},status=200,label=op)=>get(status,cmd,{op,token},label)
    await get(400,route,{revision:event.revision,actor:id},'reject supplied actor')
    await get(400,cmd,{op:'take',token:32},'invalid key')
    await get(409,route,{revision:event.revision+1},'wrong revision')
    await get(404,route.replace('/'+event.id+'/','/777777/'),{revision:1},'absent')
    // Advancing the simulated clock by 31 s below also crosses the
    // default 30 s delivery. Exercise staleness explicitly, then defer the
    // actual event so the background worker cannot race the expiry tests.
    const preliminary=await open()
    const next=await api('core/events/'+event.id,{command:'defer',revision:event.revision})
    if(next.id!==event.id||next.revision!==event.revision+1)throw Error('defer did not advance revision')
    await act('edit',preliminary,409,'revision changed between read and edit')
    await open(409,'original revision')
    event.revision=next.revision
    const current=(await api('core/events?source=memory')).items.find(item=>item.id===event.id)
    if(!current||current.status!=='pending'||current.dueAt<=sim.now+31000)throw Error('unexpected delivery window')
    const first=await open()
    if(first.content!==content || !/^[a-f0-9]{40}$/.test(first.token) ||
       Object.keys(first).sort().join(',')!=='at,content,expiry,label,token,until')throw Error('preview bounds')
    const valid=await act('check',first)
    if(JSON.stringify(valid)!=='{"current":true}')throw Error('unexpected projection')
    const hand=await act('edit',first)
    await act('edit',first,409,'reuse preview')
    await act('check',hand,409,'bad stage')
    if(Object.keys(hand).sort().join(',')!=='token,until'||hand.until-Date.now()>30000)throw Error('bad handoff')
    const target=await act('take',hand)
    await act('take',hand,409,'reuse handoff')
    const m=await act('resolve',target)
    if(m.id!==ref||m.actor!==id||m.content!==content||m.kind!=='fact')throw Error('wrong target')
    await act('resolve',target,409,'reuse destination')
    const exp=await act('edit',await open())
    sim.now+=31000
    await act('take',exp,409,'expired')
    const backwards=await open()
    sim.now-=100
    await act('edit',backwards,409,'backwards clock')
    sim.now+=100
    const ignored=await open()
    await act('discard',ignored)
    await act('edit',ignored,409,'discarded')
    const crowded=await open()
    for(let i=0;i<16;i++)await open()
    await act('check',crowded,409,'device cap')
    const changed=await open()
    db.run('UPDATE memories SET content=? WHERE id=?','newer',ref)
    await act('edit',changed,409,'content changed')
    db.run('UPDATE memories SET content=? WHERE id=?',content,ref)
    const sameName=await act('edit',await open())
    db.run('UPDATE characters SET name=? WHERE id=?','新名字',id)
    await act('take',sameName,409,'retitled')
    const key='warmth.mem.meta.'+id
    const lock=await act('take',await act('edit',await open()))
    localStorage.setItem(key,JSON.stringify({locks:{[ref]:true}}))
    await act('resolve',lock,404,'lock at destination')
    await open(404,'private')
    for(const age of [Date.now()-1,-1,'invalid']){
      localStorage.setItem(key,JSON.stringify({exp:{[ref]:age}}))
      await open(404,'elapsed')
    }
    const end=Date.now()+35000
    localStorage.setItem(key,JSON.stringify({exp:{[ref]:end}}))
    if((await open()).until!==end)throw Error('validity exceeds expiry')
    localStorage.removeItem(key)
    for(const [field,value] of [['state','待你同意'],['kind','dream'],['source','model'],['retracted_at',sim.now],['superseded_by','other']]){
      const old=db.get('SELECT '+field+' v FROM memories WHERE id=?',ref).v
      db.run('UPDATE memories SET '+field+'=? WHERE id=?',value,ref)
      await open(404,field)
      db.run('UPDATE memories SET '+field+'=? WHERE id=?',old,ref)
    }
    const old=db.get('SELECT data,created_at FROM characters WHERE id=?',id)
    db.run('UPDATE characters SET created_at=? WHERE id=?',sim.now,id)
    await open(404,'role incarnation')
    db.run('UPDATE characters SET created_at=? WHERE id=?',old.created_at,id)
    db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({memoryPrefs:{longTerm:false}}),id)
    await open(404,'disabled')
    db.run('UPDATE characters SET data=? WHERE id=?',old.data,id)
    const revoked=await act('edit',await open())
    await api('core/permissions',{source:'memory',on:false,revision:(await api('core/events')).policy.revision},'PUT')
    await act('take',revoked,409,'revoked')
    await open(404,'history purged')
    return {count:tests.length,calls:sim.calls}
  },row)
  assert.equal(result.calls,0)
  assert(result.count>=57)
  console.log('✓ Memory ticket scope, consent, lock, revision, clock, bounded use and destination',result.count)
}

async function draft(page){
  const [first,second]=await seed(page)
  const memory=await frameFor(page,'Memory',true)
  await memory.waitForFunction(id=>MM.S.cid===id&&!MM.S.loading,first.id)
  await memory.evaluate(ref=>MM.openMem(ref),first.ref)
  await click(memory.locator('#msheet [data-m=edit]'))
  const edit=memory.locator('#me-ct')
  const mine='還在編輯，保留這一段字'
  await edit.fill(mine)
  await edit.blur()
  async function visit(){
    const hub=await frameFor(page,'Universe',true)
    await click(cmd(card(hub,second.event),'open'))
    await click(cmd(hub.locator('.core-memory'),'memoryEdit'))
    return frameFor(page,'Memory')
  }
  const back=await visit()
  assert.equal(memory,back)
  assert.equal(await edit.inputValue(),mine)
  assert.equal(await back.evaluate(()=>MM.S.cid),first.id)
  assert.equal(await back.evaluate(()=>top[Symbol.for('warmth.core.memory.v1')]),undefined)
  await memory.evaluate(()=>MM.closeSheet(true))
  await memory.waitForFunction(()=>document.getElementById('msheet').hidden)
  await visit()
  await edit.waitFor()
  assert.equal(await edit.inputValue(),second.content)
  assert.equal(await memory.evaluate(()=>MM.S.cid),second.id)
  assert.equal(await memory.evaluate(()=>sessionStorage.getItem('warmth.memory.char')),first.id)
  const body=await page.evaluate(id=>YWVecMemApp.db.get('SELECT content FROM memories WHERE id=?',id).content,first.ref)
  assert.equal(body,first.content)
  console.log('✓ Cached hall preserves unsaved edits and allows explicit retry after closing the form')
}

async function landing(page){
  const [first,second]=await seed(page)
  const memory=await frameFor(page,'Memory',true)
  await memory.waitForFunction(id=>MM.S.cid===id&&!MM.S.loading,first.id)
  await memory.evaluate(id=>{
    const call=WOS.api
    const viewed=top.viewed=[]
    const watch=new MutationObserver(()=>{
      if(MM.S.cid===id||document.querySelector('#me-ct'))viewed.push('switched')
    })
    watch.observe(document.body,{childList:true,subtree:true})
    WOS.api=async function(path,opts){
      const result=await call.call(this,path,opts)
      if(path==='/api/characters/'+id+'/memories?all=1&view=hall')await new Promise(resolve=>{top.release=resolve})
      return result
    }
  },second.id)
  const hub=await frameFor(page,'Universe',true)
  await click(cmd(card(hub,second.event),'open'))
  await click(cmd(hub.locator('.core-memory'),'memoryEdit'))
  await frameFor(page,'Memory')
  await page.waitForFunction(()=>!!window.release)
  await page.evaluate(id=>{
    YWVecMemApp.db.run('UPDATE memories SET retracted_at=? WHERE id=?',sim.now,id)
    window.release()
  },second.ref)
  await memory.waitForFunction(()=>document.querySelector('#mview').getAttribute('aria-busy')!=='true')
  assert.equal(await memory.evaluate(()=>MM.S.cid),first.id)
  assert.deepEqual(await page.evaluate(()=>window.viewed),[])
  assert.equal(await memory.locator('#me-ct').count(),0)
  assert.doesNotMatch(await memory.locator('body').innerText(),/圖書館二樓/)
  console.log('✓ Revocation while the destination loads does not switch characters or paint a private body')
}

async function race(page){
  const [item]=await seed(page,true)
  const log=await frameFor(page,'Universe',true), entry=cmd(card(log,item.event),'open')
  const panel=log.locator('dialog.core-memory')
  const detail=panel.locator('blockquote')
  const close=cmd(panel,'memoryClose')
  await entry.waitFor()
  const hold=async op=>{
    await log.evaluate(op=>{
      const call=WOS.api
      WOS.api=async function(path,opts){
        const data=await call.call(this,path,opts)
        if(op==='read'?/\/events\/\d+\/memory$/.test(path):opts?.body?.op===op){
          WOS.api=call
          await new Promise(r=>{top.release=r})
        }
        return data
      }
    },op)
  }
  const held=()=>page.waitForFunction(()=>!!window.release)
  const release=()=>page.evaluate(()=>{window.release();window.release=null})
  await hold('read')
  await click(entry)
  await held()
  await click(close)
  await panel.waitFor({state:'detached'})
  await release()
  await entry.waitFor()
  assert.equal(await detail.count(),0)
  await hold('read')
  await click(entry)
  await held()
  await page.evaluate(id=>YWVecMemApp.db.run('UPDATE memories SET content=? WHERE id=?','stale',id),item.ref)
  await release()
  await panel.locator('[role=alert]').waitFor()
  assert.equal(await detail.count(),0)
  await click(close)
  await page.evaluate(({ref,content})=>YWVecMemApp.db.run('UPDATE memories SET content=? WHERE id=?',content,ref),item)
  await click(entry)
  await detail.waitFor()
  await page.evaluate(ref=>YWVecMemApp.db.run('UPDATE memories SET retracted_at=? WHERE id=?',sim.now,ref),item.ref)
  await detail.waitFor({state:'detached',timeout:13200})
  await click(close)
  await page.evaluate(ref=>YWVecMemApp.db.run('UPDATE memories SET retracted_at=NULL WHERE id=?',ref),item.ref)
  await click(log.locator('#refresh'))
  await click(entry)
  await detail.waitFor()
  await hold('edit')
  await click(cmd(panel,'memoryEdit'))
  await held()
  await page.evaluate(async()=>api('core/permissions',{source:'memory',on:false,revision:(await api('core/events')).policy.revision},'PUT'))
  await panel.waitFor({state:'detached'})
  await release()
  await entry.waitFor({state:'detached'})
  assert.equal(await page.locator('iframe[src*="Memory.html"]').count(),0)
  assert.equal(await page.evaluate(()=>window[Symbol.for('warmth.core.memory.v1')]),undefined)
  assert.doesNotMatch(await log.locator('body').innerText(),/PRIVATE-|圖書館二樓|stale/)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Late preview, cancellation, changed contents, silent retraction and consent loss during navigation')
}

async function locale(page){
  const [row]=await seed(page,true)
  const literal='海風 <em>圖書館</em> '+('橙色のABC123'.repeat(50))
  await page.evaluate(({ref,literal})=>YWVecMemApp.db.run('UPDATE memories SET content=? WHERE id=?',literal,ref),{ref:row.ref,literal})
  const log=await frameFor(page,'Universe',true), entry=cmd(card(log,row.event),'open')
  const panel=log.locator('dialog.core-memory')
  await entry.waitFor()
  for(const lang of ['zh-Hans','en','ko','ja','zh-Hant']){
    await log.evaluate(lang=>WarmthI18n.setLang(lang),lang)
    const msg=await log.evaluate(()=>['reviewMemory','memoryNow','memoryClose','memoryEdit','memoryHint','memoryGone','memoryOffline','memoryInUse'].map(k=>WarmthI18n.t('core.'+k)))
    assert(msg.every(k=>k&&!k.startsWith('core.')))
    await log.waitForFunction(s=>[...document.querySelectorAll('article [data-cmd=open]')].some(el=>el.textContent===s),msg[0])
    await click(entry)
    await cmd(panel,'memoryEdit').waitFor()
    assert.equal(await panel.locator('h2').innerText(),msg[1])
    assert.equal(await cmd(panel,'memoryClose').innerText(),msg[2])
    assert.equal(await cmd(panel,'memoryEdit').innerText(),msg[3])
    await layout(panel)
    assert.equal(await panel.locator('blockquote em').count(),0)
    assert.equal(await panel.locator('blockquote').textContent(),literal)
    await click(cmd(panel,'memoryClose'))
    await panel.waitFor({state:'detached'})
  }
  console.log('✓ All five languages wrap long, untrusted plain text and leave the original unchanged',width)
}

async function access(page){
  const [row]=await seed(page,true)
  const log=await frameFor(page,'Universe',true), entry=cmd(card(log,row.event),'open')
  const panel=log.locator('dialog.core-memory'),body=panel.locator('blockquote')
  await click(entry)
  await body.waitFor()
  await page.evaluate(({id,ref})=>localStorage.setItem('warmth.mem.meta.'+id,JSON.stringify({locks:{[ref]:true}})),row)
  await panel.waitFor({state:'detached'})
  await entry.waitFor({state:'detached'})
  await page.evaluate(id=>localStorage.removeItem('warmth.mem.meta.'+id),row.id)
  await click(entry)
  await body.waitFor()
  await frameFor(page,'Memory',true)
  await panel.waitFor({state:'detached'})
  assert(!await log.locator('body').textContent().then(v=>v.includes(row.content)))
  const again=await frameFor(page,'Universe',true)
  const key='warmth.mem.meta.'+row.id
  await page.evaluate(({key,ref})=>localStorage.setItem(key,JSON.stringify({exp:{[ref]:Date.now()+3500}})),{key,ref:row.ref})
  await click(cmd(card(again,row.event),'open'))
  await again.locator('.core-memory blockquote').waitFor()
  await again.locator('.core-memory [role=alert]').waitFor()
  assert.equal(await again.locator('.core-memory blockquote').count(),0)
  await click(again.locator('[data-cmd=memoryClose]'))
  await page.evaluate(key=>localStorage.removeItem(key),key)
  await click(cmd(card(again,row.event),'open'))
  await again.locator('.core-memory blockquote').waitFor()
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
  await page.waitForFunction(()=>![...document.querySelectorAll('iframe')].some(w=>w.contentDocument?.querySelector('dialog.core-memory')))
  assert.equal(await page.evaluate(()=>window[Symbol.for('warmth.core.memory.v1')]),undefined)
  console.log('✓ Device lock, covered window, retention boundary and sign-out clear visible review')
}
