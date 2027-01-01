import assert from 'node:assert/strict'

export async function verifyAccess(page,chat,select) {
  await chat.waitForFunction(()=>typeof WOS.instance()?.__blkRecheck==='function')
  const counts=await page.evaluate(async()=>{
    const db=YWVecMemApp.db, now=Date.now()
    const url='/api/characters/reader_1'
    const set=val=>db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify(val),'reader_1')
    db.run('UPDATE characters SET avatar=? WHERE id=?','data:image/png;base64,'+'A'.repeat(600000),'reader_1')
    set({background:'PRIVATE_BACKGROUND',blocked:{at:11,reason:'PRIVATE_REASON',extra:[{t:10,text:'PRIVATE_DRAFT'}]},
      blockedMe:{at:12,until:now+100000,reason:'PRIVATE'},rel:{mute:true,pause:{at:23},restrict:{dm:false}},proactiveOff:true})
    const full=await (await fetch(url)).text()
    const original=db.get
    let queries=0
    db.get=function(sql,...args){
      if(/AS access FROM characters WHERE id/i.test(sql))queries++
      return original.apply(this,[sql,...args])
    }
    try {
      const list=[]
      for(let i=0;i<8;i++){
        const r=await fetch(url+'?view=chat-access')
        list.push([r.status,r.headers.get('cache-control'),await r.text()])
      }
      const warmQueries=queries
      set({proactiveOff:true})
      const after=await (await fetch(url+'?view=chat-access')).json()
      const missing=(await fetch('/api/characters/missing?view=chat-access')).status
      const previous=window.YWIdn
      let denied
      try {
        window.YWIdn={isCurrent:()=>false}
        const locked=await fetch(url+'?view=chat-access')
        denied=[locked.status,Object.hasOwn(await locked.json(),'data')]
      } finally {window.YWIdn=previous}
      // Invalid JSON cannot be mistaken for an unblock. Restore the
      // disposable role before going back to the actual chat window.
      db.run("UPDATE characters SET data='{' WHERE id='reader_1'")
      const malformed=(await fetch(url+'?view=chat-access')).status
      set({proactiveOff:true})
      return {denied,malformed,now,full:full.length,small:list[0][2].length,queries:warmQueries,first:list[0][2].length<500?list[0]:null,
        same:list.every(x=>x[2]===list[0][2]),cleared:after?.id==='reader_1'&&Object.keys(after.data).length===0,missing}
    } finally {
      db.get=original
      db.run("UPDATE characters SET avatar=NULL WHERE id='reader_1'")
    }
  })
  console.log('chat-access',counts.full,counts.small,counts.queries)
  assert.ok(counts.full>=600000)
  assert.ok(counts.small<260)
  assert.deepEqual(counts.first.slice(0,2),[200,'private, no-store'])
  assert.deepEqual(JSON.parse(counts.first[2]),{id:'reader_1',data:{
    blocked:{at:11},blockedMe:{at:12,until:counts.now+100000},
    rel:{mute:true,pause:{at:23,autoResume:true},restrict:{dm:false}}
  }})
  assert.equal(counts.queries,1)
  assert.equal(counts.same,true)
  assert.equal(counts.cleared,true)
  assert.equal(counts.missing,404)
  assert.deepEqual(counts.denied,[409,false])
  assert.equal(counts.malformed,422)
  // Hold the real SQLite response. Even a transport that ignores abort must
  // not overwrite a newer edit, a resumed view or a second visit to room 1.
  const set=data=>page.evaluate(data=>YWVecMemApp.db.run(
    "UPDATE characters SET data=? WHERE id='reader_1'",JSON.stringify({proactiveOff:true,...data})),data)
  await chat.evaluate(()=>{
    const api=WOS.api
    window.roomProbe={count:0,hold:false}
    WOS.api=async function(url,opt){
      if(url!=='/api/characters/reader_1?view=chat-access')return api.apply(this,arguments)
      const p=roomProbe,hold=p.hold
      p.hold=false
      ++p.count
      const result=await api.apply(this,arguments)
      if(hold)await new Promise(accept=>{p.release=accept;p.signal=opt.signal})
      return result
    }
    window.recheck=()=>{
      const i=WOS.instance()
      i.__blkRecheck(i.state.who)
    }
    window.role=()=>{const i=WOS.instance();return i.__live.charOf[i.state.who]}
  })
  const hold=async()=>{
    await chat.evaluate(()=>{roomProbe.hold=true;recheck()})
    await chat.waitForFunction(()=>!!roomProbe.release)
  }
  const release=()=>chat.evaluate(async()=>{
    const aborted=roomProbe.signal.aborted
    roomProbe.release()
    delete roomProbe.release
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    return aborted
  })
  const bar=chat.locator('.xm-blkbar')
  await set({blockedMe:{at:70},rel:{pause:{at:88}}})
  await hold()
  await chat.evaluate(()=>{
    role().name='在這裡修改的名字'
    role().data={...role().data,background:'剛修改的設定'}
  })
  assert.equal(await release(),false)
  await bar.waitFor()
  assert.deepEqual(await chat.evaluate(()=>[role().name,role().data.background,role().data.rel?.pause?.at,role().data.blockedMe?.at]),
    ['在這裡修改的名字','剛修改的設定',88,70])

  await set({})
  await hold()
  await chat.evaluate(()=>{role().data.rel={unfriend:true}})
  assert.equal(await release(),false)
  assert.equal(await chat.evaluate(()=>role().data.rel?.unfriend),true)
  await chat.evaluate(()=>recheck())
  await bar.waitFor({state:'hidden'})
  assert.equal(await chat.evaluate(()=>!!role().data.blockedMe),false)

  await set({blocked:{at:91}})
  await hold()
  await chat.evaluate(()=>{roomProbe.owner=WOS.draftOwner;WOS.draftOwner=()=>'other'})
  await release()
  assert.equal(await chat.evaluate(()=>{WOS.draftOwner=roomProbe.owner;return !!role().data.blocked}),false)

  await set({blocked:{at:109}})
  await hold()
  await set({})
  const quiet=await chat.evaluate(()=>{
    window.dispatchEvent(new Event('wos:cover'))
    const before=roomProbe.count
    recheck()
    return roomProbe.count===before && roomProbe.signal.aborted
  })
  assert.equal(quiet,true)
  const old=await chat.evaluate(()=>{
    const n=roomProbe.count
    window.dispatchEvent(new Event('wos:uncover'))
    return n
  })
  await chat.waitForFunction(n=>roomProbe.count>n,old)
  assert.equal(await release(),true)
  assert.equal(await chat.evaluate(()=>!!role().data.blocked),false)
  await set({blockedMe:{at:123},rel:{unfriend:true}})
  await hold()
  await set({})
  await select(chat,2)
  await select(chat,1)
  assert.equal(await release(),true)
  assert.equal(await chat.evaluate(()=>!!(role().data.blockedMe || role().data.rel?.unfriend)),false)
  await bar.waitFor({state:'hidden'})
  // Check that an idle chat no longer wakes ten times per poll, and the
  // automatic end of a pause does not wait for the next 15-second poll.
  await chat.evaluate(()=>{
    const after=window.setTimeout
    roomProbe.after=after
    roomProbe.delays=[]
    window.setTimeout=function(fn,ms,...args){
      if(fn?.name==='syncBars')roomProbe.delays.push(ms)
      return after.call(window,fn,ms,...args)
    }
    recheck()
  })
  assert.ok(await chat.evaluate(()=>roomProbe.delays.at(-1)>=14000))
  await set({rel:{pause:{at:55,until:Date.now()+2500}}})
  await chat.evaluate(()=>recheck())
  await bar.waitFor()
  assert.ok(await chat.evaluate(()=>roomProbe.delays.at(-1)<=2700))
  await bar.waitFor({state:'hidden',timeout:6000})
  assert.ok(await chat.evaluate(()=>{
    window.setTimeout=roomProbe.after
    return roomProbe.delays.at(-1)>8000
  }))
  console.log('PASS active role, newer edits, pause, unblock, cover and revisit')
}
