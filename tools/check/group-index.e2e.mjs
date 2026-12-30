// Disposable SQLite data and the real local event stream. No external
// account, inference or messages to another user are needed.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

const cards='/api/conversations?view=group-cards'
const groups='/api/conversations?view=groups'
const targets='/api/core/direct-rooms?view=forward'
await withAngel(async page=>{
  page.setDefaultTimeout(25000)
  const proof=await page.evaluate(async()=>{
    const {db}=YWVecMemApp
    const at=sim.now-86400000
    const role=(id,rel={})=>angelAdd(id,{persona:'PRIVATE_GEARS',rel,proactiveOff:true})
    const chat=(id,type,title,members,settings={},pin=false)=>db.run(
      'INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,pinned,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      id,type,title,JSON.stringify(members),JSON.stringify(settings),at+1500,at,Number(pin),at)
    function line(id,room,sender,kind,content,meta={},time=800){
      db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)',
        id,room,sender,kind,content,JSON.stringify(meta),at+time)
    }
    db.tx(()=>{
      role('sprout');role('fern')
      role('lost',{hidden:true});role('frozen',{restrict:{dm:false}})
      const custom={
        mist:{blocked:{at}},pine:{blockedMe:{at,until:sim.now+900000}},
        ocean:{blockedMe:{at,until:sim.now-1},occupation:'編輯',nativeLang:{code:'ja'}},
        snow:{rel:{pause:{at}}},ash:{rel:{pause:{at,until:sim.now-1,autoResume:false}}},
        moss:{rel:{unfriend:true}},storm:{sandbox:true},cypress:{rel:{restrict:{group:false}}},
        maple:{familyLock:true,relation:'普通同事',nativeLang:'en'},cedar:{nativeLang:'ja',occupation:'畫家'},
        note:{rel:{mute:true,pause:{at,until:sim.now-1}}},visitor:{}
      }
      for (const [id,data] of Object.entries(custom)) angelAdd(id,{persona:'PRIVATE_GEARS',proactiveOff:true,...data})
      db.run("UPDATE characters SET kind='npc' WHERE id='visitor'")
      for(const id of ['sprout','fern','lost','frozen',...Object.keys(custom)]){
        chat('mail_'+id,'direct','',[''+id],{notes:'PRIVATE_NOTES'})
        line('note_'+id,'mail_'+id,id,'text','PRIVATE_TEXT')
      }
      chat('other','direct','下雨天',['sprout'],{branchOf:'mail_sprout'})
      for(let i=0;i<5;i++){
        chat('book_'+i,'group','書友 '+i,['sprout','fern'],{notice:'PRIVATE_RULE',dnd:i===1,intro:'簡介',avatar:'🌿'},i===0)
        if(i!==4)line('m_book_'+i,'book_'+i,'sprout','text','閱讀計畫 '+i)
      }
      line('m_tool','book_0','sprout','tool','PRIVATE_TOOL',{},900)
      line('m_old','book_2','sprout','text','PRIVATE_OLD',{recalled:true},950)
    })
    const read=async path=>{
      const r=await fetch('/api/'+path)
      if(!r.ok)throw Error('local read '+r.status)
      if(!r.headers.get('Cache-Control')?.includes('no-store'))throw Error('private index not protected')
      return r.json()
    }
    const full=await api('conversations')
    const rooms=await read('conversations?view=groups')
    const cards=await read('conversations?view=group-cards')
    const to=await read('core/direct-rooms?view=forward')
    const all=await api('characters'), eligible=await read('characters?view=group')
    const reference=all.map(({id,name,avatar,createdAt,data})=>{
      const available=['sprout','fern','frozen','ocean','maple','cedar','note'].includes(id)
      const {occupation,relation,nativeLang}=data
      const code=typeof nativeLang==='string'?nativeLang:nativeLang?.code
      return {id,name,avatar,createdAt,available,data:available?{occupation,relation,nativeLang:code}:{}}
    })
    // Expired contacts intentionally exercise lazy relationship checks above.
    // Retire these fixture timers before measuring unrelated message traffic.
    db.run("UPDATE characters SET data=json_remove(data,'$.blockedMe','$.rel.pause') WHERE id IN ('ocean','note')")
    db.run("UPDATE characters SET data=json_set(data,'$.rel.pause.until',?) WHERE id='ash'",sim.now+3600000)
    return {
      equivalent:JSON.stringify(eligible)===JSON.stringify(reference),available:eligible.filter(p=>p.available).map(p=>p.id).sort(),
      safe:!JSON.stringify(eligible).includes('PRIVATE_'),
      same:JSON.stringify(rooms)===JSON.stringify(full.filter(c=>c.type==='group')),
      cards,to:to.rooms,roomIds:rooms.map(c=>c.id),calls:sim.calls
    }
  })
  assert.ok(proof.same)
  assert.deepEqual(proof.available,['cedar','fern','frozen','maple','note','ocean','sprout'])
  assert.ok(proof.equivalent,'picker rows must match the eligible fields of fully decoded profiles')
  assert.ok(proof.safe)
  assert.equal(proof.calls,0)
  assert.equal(proof.cards.length,5)
  assert.deepEqual(proof.cards.map(c=>c.id),proof.roomIds)
  assert.equal(proof.cards[0].id,'book_0')
  assert.equal(proof.cards[0].preview,'閱讀計畫 0')
  assert.equal(proof.cards.find(r=>r.id==='book_1').settings.mute,true)
  assert.equal(proof.cards.find(r=>r.id==='book_4').preview,'簡介')
  assert.deepEqual(proof.to.map(r=>r.id).sort(),['mail_cedar','mail_cypress','mail_fern','mail_maple','mail_note','mail_ocean','mail_sprout','other'])
  assert.match(proof.to.find(r=>r.id==='other').title,/下雨天/)
  assert.doesNotMatch(JSON.stringify(proof),/PRIVATE_|"members"|"latest"|"persona"/)
  console.log('✓ Same order and previews, no private messages, blocked recipients, histories or character settings in cards')

  async function open(name,file){
    await page.evaluate(route=>WarmthOS.nav(route,{}),file)
    const tag=page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe')
    const frame=await (await tag.elementHandle()).contentFrame()
    await frame.waitForFunction(()=>window.WOS?.api && (window.GR?.S?.loading===false || window.WOS.instance()?.__inboxGroups?.length===5))
    return frame
  }
  async function trace(frame){
    await frame.evaluate(()=>{
      const real=WOS.api, log=window.callsQA=[]
      WOS.api=async function(path,options){
        const target=path.split('?')[0]
        if (['/api/conversations','/api/characters','/api/providers','/api/core/direct-rooms'].includes(target)) log.push(path)
        if(window.failQA===path){window.failQA=null;throw Error('lost local read')}
        const response=await real.call(this,path,options)
        if (window.holdQA===path) {
          window.holdQA=null
          window.signalQA=options?.signal
          await new Promise(done=>window.releaseQA=done)
        }
        return response
      }
    })
  }
  const calls=frame=>frame.evaluate(()=>callsQA.splice(0))
  // Wait in the document after the real burst reached the live subscribers.
  async function change(room,content,n=1){
    await page.evaluate(async({room,content,n})=>{
      const {db,bus}=YWVecMemApp
      const id='update_'+String(sim.now++)
      const message={id,conversationId:room,sender:'fern',kind:'text',content,createdAt:sim.now}
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
        id,room,message.sender,content,sim.now)
      db.run('UPDATE conversations SET last_message_at=? WHERE id=?',sim.now,room)
      await new Promise((ok,no)=>{
        const timer=setTimeout(()=>{stop();no(Error('event not delivered'))},6000)
        const stop=__yuwenLocal.events(event=>{
          if(JSON.parse(event.data).last===id){
            clearTimeout(timer);stop();ok()
          }
        })
        for(let i=0;i<n;i++)bus.publish({type:'message',message,last:i===n-1?id:undefined})
      })
    },{room,content,n})
  }
  const settle=frame=>frame.evaluate(()=>new Promise(done=>setTimeout(done,425)))
  const inbox=await open('Main','Main.dc.html')
  await trace(inbox)
  const row=()=>inbox.evaluate(()=>WOS.instance().__inboxGroups.find(g=>g.id==='book_1'))
  assert.equal((await row()).unread,0)
  await change('book_1','一起看書',20)
  await inbox.waitForFunction(()=>WOS.instance().__inboxGroups.some(r=>r.sig==='一起看書'))
  await settle(inbox)
  assert.equal((await row()).unread,0)
  assert.deepEqual(await calls(inbox),[cards])
  await inbox.evaluate(path=>window.holdQA=path,cards)
  await change('book_1','舊回覆')
  await inbox.waitForFunction(()=>!!window.releaseQA)
  await change('book_1','新的摘要')
  await inbox.waitForFunction(()=>WOS.instance().__inboxGroups.some(r=>r.sig==='新的摘要'))
  assert.equal(await inbox.evaluate(()=>{releaseQA();return signalQA.aborted}),true)
  await settle(inbox)
  assert.equal((await row()).sig,'新的摘要')
  assert.deepEqual(await calls(inbox),[cards,cards])
  console.log('✓ Twenty notifications share one lookup. A late card cannot replace the current summary')

  const create=()=>page.evaluate(()=>api('conversations',{members:['sprout','fern'],title:'午後閱覽室'}))
  const rename=id=>page.evaluate(id=>api('conversations/'+id,{title:'午後書會',settings:{dnd:true}},'PUT'),id)
  const remove=id=>page.evaluate(id=>api('conversations/'+id,{},'DELETE'),id)
  const room=await create()
  assert.equal(room.type,'group')
  await inbox.waitForFunction(id=>WOS.instance().__inboxGroups.some(r=>r.id===id),room.id)
  await rename(room.id)
  await inbox.waitForFunction(id=>WOS.instance().__inboxGroups.some(r=>r.id===id && r.name==='午後書會'),room.id)
  await remove(room.id)
  await inbox.waitForFunction(id=>!WOS.instance().__inboxGroups.some(r=>r.id===id),room.id)
  assert.deepEqual(await calls(inbox),[cards,cards,cards])
  console.log('✓ The main inbox receives creation, title changes and removal without reopening the page')

  const list=await open('Group','Group.html')
  await trace(list)
  await settle(list)
  const input=list.locator('[data-in="lq"]')
  await input.fill('書友')
  await input.evaluate(el=>{
    el.focus()
    el.setSelectionRange(1,1)
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
    window.inputQA=el
  })
  await change('mail_sprout','PRIVATE_FRESH',8)
  await settle(list)
  assert.deepEqual(await calls(list),[],'private traffic should not refresh a group-only list')
  await change('book_3','閱讀進度',24)
  await list.waitForFunction(()=>GR.S.groups.some(g=>g.preview==='閱讀進度'))
  await settle(list)
  assert.deepEqual(await calls(list),[groups])
  assert.equal(await list.evaluate(()=>inputQA.isConnected && document.activeElement===inputQA),true,'IME kept')
  await input.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})))
  await list.getByText('閱讀進度',{exact:false}).first().waitFor()
  assert.deepEqual(await input.evaluate(el=>[el.value,el.selectionStart,el===document.activeElement]),['書友',1,true])
  assert.equal(await list.evaluate(()=>Object.hasOwn(GR.S,'directs')),false)
  if (!inbox.isDetached()) assert.deepEqual(await calls(inbox),[],'the parked main inbox must stay idle')
  console.log('✓ Private events skip groups. A group burst updates once without replacing the IME or losing the caret')

  const incoming=await create()
  await list.waitForFunction(id=>GR.S.groups.some(g=>g.id===id),incoming.id)
  await rename(incoming.id)
  await list.waitForFunction(id=>GR.S.groups.some(g=>g.id===id && g.title==='午後書會' && g.settings.dnd),incoming.id)
  await remove(incoming.id)
  await list.waitForFunction(id=>!GR.S.groups.some(g=>g.id===id),incoming.id)
  assert.deepEqual(await calls(list),[groups,groups,groups])
  assert.equal(await list.evaluate(()=>inputQA===document.activeElement && inputQA.isConnected),true)
  await list.evaluate(path=>window.holdQA=path,groups)
  await change('book_1','第一批')
  await list.waitForFunction(()=>!!window.releaseQA)
  await change('book_1','第二批')
  await list.evaluate(()=>releaseQA())
  await list.waitForFunction(()=>GR.S.groups.some(g=>g.preview==='第二批'))
  assert.deepEqual(await calls(list),[groups,groups])
  assert.equal(await list.evaluate(()=>inputQA===document.activeElement && inputQA.isConnected),true)
  console.log('✓ New, renamed and deleted groups and an update during a slow read preserve the live search input')

  await list.evaluate(path=>window.failQA=path,groups)
  await change('book_2','未讀摘記')
  await list.waitForFunction(()=>window.failQA===null)
  await settle(list)
  assert.deepEqual(await calls(list),[groups])
  assert.equal(await list.evaluate(()=>GR.S.groups.some(g=>g.preview==='未讀摘記')),false)
  assert.equal(await list.evaluate(()=>GR.S.groups.length),5)
  await change('book_1','繼續讀書')
  await list.waitForFunction(()=>GR.S.groups.some(g=>g.preview==='未讀摘記'))
  assert.deepEqual(await calls(list),[groups,'/api/characters?view=group','/api/providers'])
  assert.equal(await list.evaluate(()=>inputQA===document.activeElement && inputQA.isConnected),true)
  console.log('✓ A failed refresh preserves prior groups and a later event recovers both summaries')

  await list.evaluate(()=>GR.openGroup('book_0'))
  const message=list.locator('.g-bub[data-mid="m_book_0"]')
  await message.waitFor()
  const pick=async()=>{
    await message.click({button:'right'})
    await list.getByRole('menuitem').filter({hasText:'轉發'}).first().click()
  }
  await list.evaluate(path=>window.holdQA=path,targets)
  await pick()
  await list.waitForFunction(()=>!!window.releaseQA)
  await list.locator('#gsheet [data-sx="close"].g-x').click()
  assert.equal(await list.evaluate(()=>{releaseQA();return signalQA.aborted}),true)
  await settle(list)
  assert.equal(await list.locator('#gsheet').isVisible(),false)
  await pick()
  await list.locator('.g-fwi[data-id="other"]').waitFor()
  const options=await list.locator('.g-fwi').evaluateAll(all=>all.map(b=>b.dataset.id).sort())
  assert.deepEqual(options,['book_1','book_2','book_3','book_4','mail_cedar','mail_cypress','mail_fern','mail_maple','mail_note','mail_ocean','mail_sprout','other'])
  assert.deepEqual((await calls(list)).filter(path=>path.startsWith('/api/core/direct-rooms')),[targets,targets])
  await list.evaluate(()=>GR.closeSheet(true))
  await list.evaluate(path=>{window.holdQA=path;window.releaseQA=undefined},targets)
  await pick()
  await list.waitForFunction(()=>!!window.releaseQA)
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp
    const meta={recalled:true}
    db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify(meta),'m_book_0')
    bus.publish({type:'message_update',message:{id:'m_book_0',conversationId:'book_0',sender:'sprout',
      kind:'text',content:'',meta,createdAt:sim.now}})
  })
  await list.waitForFunction(()=>GR.S.msgs.find(m=>m.id==='m_book_0')?.meta?.recalled)
  await list.evaluate(()=>releaseQA())
  await list.locator('#gsheet').waitFor({state:'hidden'})
  assert.deepEqual(await calls(list),[targets])
  assert.equal(await list.locator('.g-fwi').count(),0)
  console.log('✓ A recalled source closes the in-flight picker instead of leaving a stale copy for sharing')
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Forwarding looks up authorized recipients on demand. Closing discards the late response, nothing is sent')

  await list.evaluate(()=>document.querySelector('[data-g="list"]').click())
  await list.waitForFunction(()=>GR.S.view==='list' && !GR.S.loading)
  await settle(list)
  await list.evaluate(path=>{window.holdQA=path;window.releaseQA=undefined},groups)
  await change('book_2','測試帳號切換')
  await list.waitForFunction(()=>!!window.releaseQA)
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'other-profile'}})))
  if (!list.isDetached()) {
    await list.waitForFunction(()=>GR.S.view==='retired')
    assert.equal(await list.evaluate(()=>{releaseQA();return signalQA.aborted}),true)
    await settle(list)
    assert.deepEqual(await list.evaluate(()=>[GR.S.groups.length,GR.S.chars.length,GR.S.msgs.length]),[0,0,0])
    assert.equal(await list.getByText('測試帳號切換').count(),0)
  }
  console.log('✓ Leaving the active profile discards an in-flight group refresh')
})
