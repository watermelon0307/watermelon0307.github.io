// Isolate the shell from the database for deterministic notification
// interleavings. Uses the production identity adapter, localStorage and DOM.
// notify-center.e2e.mjs and notification-fetch.e2e.mjs cover the full app.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{
  serve(req,res,path) {
    if(!path.endsWith('notice-isolation.html'))return
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
    res.end('<!doctype html><div id="wos-layer"></div>')
    return true
  }
})
const errors=[]
async function shell(p,seed) {
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(base+'/notice-isolation.html')
  await p.evaluate(()=>{
    if(!localStorage.getItem('yowen_session'))localStorage.setItem('yowen_session',JSON.stringify({id:'u_notices',nick:'驗收'}))
    window.YOWEN_AUTH_CONFIG={}
    window.WarmthOS={visible:true,subscribe(fn){window.notify=fn}}
    window.WarmthFluid={policy:{motion:false}}
    window.__yuwenLocal={noticeRooms:1}
    window.full=true
    window.YWPreferences={notifications:()=>({notify:true,preview:full?'full':'name'})}
    window.say=(conversationId,id,createdAt=Date.now(),type='message')=>notify({type,message:{
      id,conversationId,createdAt,sender:'r',kind:'text',content:'文字 '+id
    }})
    window.ring=()=>notify({type:'call',callId:'test-call',characterId:'r'})
    window.pending={}
    window.fetch=async url=>{
      const deferred=pending[url]
      if(deferred)await new Promise(ok=>{pending[url]=ok})
      return Response.json(url.startsWith('/api/calls/')?{status:'declined'}:
        url.startsWith('/api/characters')?{id:'r',name:'小雨'}:window.recent||[])
    }
    window.key='warmth.local.notify.v1'
    window.read=()=>JSON.parse(localStorage.getItem(key)||'{}')
    window.names=()=>read().list?.map(x=>x.key)
  })
  await p.addScriptTag({url:base+'/yw-idn.js'})
  if(seed)await p.evaluate(seed)
  await p.addScriptTag({url:base+'/os/notify-center.js'})
  await p.waitForFunction(()=>!!window.notify)
}
try {
  // Recovery must finish before exposing the first snapshot, even if
  // ordinary debounced writes cannot run in this (background) document.
  const recovery=await browser.newPage()
  try {
    const stall=()=>{
      const schedule=window.setTimeout
      window.setTimeout=(fn,ms,...args)=>schedule(fn,ms===120?60000:ms,...args)
    }
    await recovery.addInitScript(stall)
    await shell(recovery,()=>{
      localStorage.setItem(key,'{broken')
      localStorage.setItem(key+'.bak','earlier')
    })
    assert.deepEqual(await recovery.evaluate(()=>[
      localStorage.getItem(key+'.bak'),localStorage.getItem(key+'.bak.1'),
      WarmthNotify.total(),localStorage.getItem(key)!=='{broken' && read().v===1 && read().list.length===0
    ]),['earlier','{broken',0,true])
    await shell(recovery,()=>localStorage.setItem(key,JSON.stringify({v:2,list:[]})))
    await recovery.evaluate(()=>{ WarmthNotify.timer(); dispatchEvent(new Event('pagehide')) })
    assert.deepEqual(await recovery.evaluate(()=>[read(),localStorage.getItem(key+'.bak.2')]),[{v:2,list:[]},null])
  } finally { await recovery.close() }
  console.log('✓ notifications repair damaged data before normal saves run and leave newer formats intact')

  await shell(page)
  await page.evaluate(()=>{
    say('older','a')
    say('rapid','b')
    say('rapid','c')
    say('rapid','c')
  })
  await page.waitForFunction(()=>read().list?.[0]?.mid==='c')
  assert.deepEqual(await page.evaluate(()=>read().list.map(e=>[e.key,e.mid,e.n])),[
    ['msg:rapid','c',2],['msg:older','a',1]
  ])
  console.log('✓ updates replace the matching card, retain the other conversation and ignore duplicates')

  await page.evaluate(()=>{
    pending['/api/conversations?view=notices']=pending['/api/calls/test-call']=true
    recent=[{id:'rapid',unread:0,lastMessageAt:Date.now()}]
    ring()
    WarmthNotify.open('n')
  })
  await page.waitForFunction(()=>typeof pending['/api/conversations?view=notices']==='function')
  await page.waitForFunction(()=>typeof pending['/api/calls/test-call']==='function')
  await page.evaluate(()=>{
    // Different messages can have identical timestamps.
    say('rapid','d',recent[0].lastMessageAt)
    pending['/api/conversations?view=notices']()
  })
  await page.evaluate(()=>{
    const card=[...document.querySelectorAll('.wos-nc-card')].find(el=>el.dataset.id.startsWith('call:'))
    card.querySelector('[data-a="del"]').click()
    WarmthNotify.timer()
    pending['/api/calls/test-call']()
  })
  await page.waitForFunction(()=>names()?.includes('timer'))
  assert.deepEqual(await page.evaluate(()=>names()),['timer','msg:rapid','msg:older'])
  assert.equal(await page.evaluate(()=>read().list[1].mid),'d')
  console.log('✓ late reads cannot remove newer messages or a different card after call dismissal')
  await page.evaluate(()=>{
    full=false
    say('private','suppressed')
    full=true
    say('private','suppressed',Date.now(),'message_update')
  })
  await page.waitForFunction(()=>read().list?.[0]?.mid==='suppressed')
  assert.equal(await page.evaluate(()=>read().list[0].text),'傳了一則訊息')
  console.log('✓ a delayed transcript cannot restore a previously protected preview')
  const second=await page.context().newPage()
  await shell(second)
  await second.evaluate(()=>WarmthNotify.open('n'))
  await second.waitForFunction(()=>read().list?.every(e=>e.seen))
  // Hold a burst on A long enough for B's ordinary storage event to arrive.
  // Only the timer is slowed down, never the underlying browser storage.
  await page.evaluate(()=>{
    const timer=window.setTimeout
    window.setTimeout=(fn,ms,...args)=>timer(fn,ms===120?15000:ms,...args)
    say('left','m1')
  })
  await second.evaluate(()=>say('right','m2'))
  await page.waitForFunction(()=>names()?.includes('msg:right'))
  const stored=await page.evaluate(()=>{
    dispatchEvent(new Event('pagehide'))
    return names()
  })
  assert.ok(stored.includes('msg:left') && stored.includes('msg:right'),'flush both tabs on pagehide')
  await second.waitForFunction(()=>WarmthNotify.total()===6)
  console.log('✓ both notification bursts survive pagehide, and the other tab receives the merged change')

  // A delayed change to an unrelated card must not resurrect a removal.
  await page.evaluate(()=>say('left','m3'))
  await second.evaluate(()=>{
    const id=read().list.find(e=>e.key==='msg:older').id
    const card=[...document.querySelectorAll('.wos-nc-card')].find(el=>el.dataset.id===id)
    card.querySelector('[data-a="del"]').click()
  })
  await page.waitForFunction(()=>!names().includes('msg:older'))
  const merged=()=>[names().includes('msg:older'),read().list.find(e=>e.key==='msg:left')?.mid]
  await page.evaluate(()=>dispatchEvent(new Event('pagehide')))
  assert.deepEqual(await page.evaluate(merged),[false,'m3'])
  // Another renderer's localStorage cache catches up on a storage task,
  // not necessarily before the first RPC after a synchronous pagehide.
  await second.waitForFunction(()=>read().list.some(e=>e.key==='msg:left'&&e.mid==='m3'))
  assert.deepEqual(await second.evaluate(merged),[false,'m3'])

  // Conversely, an old dismissal must not erase the replacement on B.
  await page.evaluate(()=>{
    const id=read().list.find(e=>e.key==='msg:left').id
    const card=[...document.querySelectorAll('.wos-nc-card')].find(el=>el.dataset.id===id)
    card.querySelector('[data-a="del"]').click()
  })
  await second.evaluate(()=>say('left','m4'))
  await page.waitForFunction(()=>read().list.some(e=>e.mid==='m4'))
  await page.evaluate(()=>dispatchEvent(new Event('pagehide')))
  assert.equal(await page.evaluate(()=>read().list.find(e=>e.key==='msg:left')?.mid),'m4')
  console.log('✓ removal and newer replacements survive a stale tab, in both directions')
  await second.close()

  const fault=await page.context().newPage()
  await page.close()
  await shell(fault,()=>{
    localStorage.setItem(key,'{broken')
    localStorage.setItem(key+'.bak','earlier')
    const set=Storage.prototype.setItem
    window.fail=true
    Storage.prototype.setItem=function(k,v){
      if(fail && k.startsWith(key+'.bak'))throw new DOMException('full','QuotaExceededError')
      return set.call(this,k,v)
    }
  })
  await fault.evaluate(()=>{
    WarmthNotify.timer()
    WarmthNotify.open('n')
    dispatchEvent(new Event('pagehide'))
  })
  await fault.waitForFunction(()=>document.querySelector('#wos-nc')?.textContent.includes('沒有存'))
  assert.deepEqual(await fault.evaluate(()=>[localStorage.getItem(key),localStorage.getItem(key+'.bak'),WarmthNotify.total()]),['{broken','earlier',1])
  await fault.evaluate(()=>{fail=false;dispatchEvent(new Event('pagehide'))})
  assert.deepEqual(await fault.evaluate(()=>[names(),localStorage.getItem(key+'.bak'),localStorage.getItem(key+'.bak.1')]),[['timer'],'earlier','{broken'])
  console.log('✓ a failed backup protects the original and earlier backup, then recovers without losing this session')
  // Two normal writer windows produce distinct messages for the same
  // conversation before either debounced write. Only the latest is shown.
  const peer=await page.context().newPage()
  await shell(peer)
  await Promise.all([
    fault.evaluate(()=>say('together','early',100)),
    peer.evaluate(()=>say('together','late',200))
  ])
  await fault.waitForFunction(()=>read().list?.some(e=>e.mid==='late'&&e.n===2))
  assert.equal(await peer.evaluate(()=>read().list.filter(e=>e.key==='msg:together').length),1)
  await peer.close()
  // Delivery order is not creation order. An older message may add to
  // the count once, but must never replace the newest sender or preview.
  await fault.evaluate(()=>{
    say('order','end',70)
    say('order','first',20)
    say('order','middle',60)
    say('order','first',20)
    say('order','middle',60,'message_update')
    dispatchEvent(new Event('pagehide'))
  })
  assert.deepEqual(await fault.evaluate(()=>{
    const e=read().list.find(e=>e.key==='msg:order')
    return [e.mid,e.n,e.at,e.text]
  }),['end',3,70,'文字 end'])

  // Two processes can acquire successive Web Locks before the first
  // storage mutation becomes visible in the second. Force exactly one
  // stale read at the save boundary. Both writes and the storage events
  // that reconcile them go through the real browser.
  const lag=await page.context().newPage()
  await shell(lag)
  try {
    await lag.evaluate(()=>{
      window.before=localStorage.getItem(key)
      const original=setTimeout
      window.setTimeout=(fn,ms,...args)=>original(fn,ms===120?15000:ms,...args)
      say('both','a1',10)
      say('both','a2',20)
      say('both','a4',40)
      say('solo','x',45)
    })
    await fault.evaluate(()=>{
      say('both','a2',20)
      say('both','a3',30)
      say('both','a4',40)
      say('peer','y',55)
      dispatchEvent(new Event('pagehide'))
    })
    await lag.waitForFunction(()=>names().includes('msg:peer'))
    const stale=await lag.evaluate(()=>{
      const get=Storage.prototype.getItem
      let one=true
      try {
        Storage.prototype.getItem=function(k){
          if(one && this===localStorage && k===key){one=false;return window.before}
          return get.call(this,k)
        }
        dispatchEvent(new Event('pagehide'))
      } finally {Storage.prototype.getItem=get}
      return !one
    })
    assert.equal(stale,true)
    await fault.waitForFunction(()=>{
      const e=read().list.find(e=>e.key==='msg:both')
      return e?.mid==='a4' && e.n===4 && names().includes('msg:peer') && names().includes('msg:solo')
    })
    await fault.evaluate(()=>{
      say('both','a1',10)
      say('both','a2',20)
      dispatchEvent(new Event('pagehide'))
    })
    assert.equal(await fault.evaluate(()=>read().list.find(e=>e.key==='msg:both').n),4)
    console.log('✓ out of order messages, overlapping batches and lagging storage notifications')
  } finally {await lag.close()}
  // Multiple renderers can each have committed an overlapping batch
  // (and a follow-up such as actor name resolution) before observing
  // their peers. Check the final value in *all* tabs, including the
  // case without Web Locks, then dismiss a card during unrelated writes.
  const tabs=[fault]
  try {
    while(tabs.length<4) {
      const p=await page.context().newPage()
      await shell(p)
      tabs.push(p)
    }
    for(const label of ['tabs','fallback']) {
      if(label==='fallback')await Promise.all(tabs.map(p=>p.evaluate(()=>{
        Object.defineProperty(navigator,'locks',{configurable:true,value:undefined})
      })))
      await Promise.all(tabs.map((p,k)=>p.evaluate(({id,k})=>{
        say(id,id+'_same',60)
        say(id,id+'_'+k,100+k)
        say(id+'solo'+k,id+'_'+k,101+k)
      },{id:label,k})))
      await Promise.all(tabs.map(p=>p.waitForFunction(id=>{
        const rows=read().list, e=rows.find(r=>r.convId===id)
        return e?.mid===id+'_3' && e.n===5 &&
          rows.filter(r=>r.convId?.startsWith(id+'solo')).length===4
      },label)))
      await Promise.all(tabs.map((p,k)=>p.evaluate(({label,k})=>{
        if(k) say(label+'next'+k,'new'+k,510+k)
        else {
          if(!WarmthNotify.isOpen()) WarmthNotify.open('n')
          const id=read().list.find(e=>e.convId===label).id
          const card=[...document.querySelectorAll('.wos-nc-card')].find(el=>el.dataset.id===id)
          card.querySelector('[data-a="del"]').click()
        }
      },{label,k})))
      await Promise.all(tabs.map(p=>p.waitForFunction(id=>{
        const keys=names()
        return !keys.includes('msg:'+id) && keys.filter(k=>k.startsWith('msg:'+id+'next')).length===3
      },label)))
    }
    await Promise.all(tabs.map(p=>p.evaluate(()=>dispatchEvent(new Event('pagehide')))))
    await fault.waitForTimeout(350)
    assert.deepEqual(await fault.evaluate(()=>['tabs','fallback'].map(id=>names().includes('msg:'+id))),[false,false])
    // The first message is an old replay, the second really did arrive
    // after the dismissal. Do not carry a previous card's count forward.
    await fault.evaluate(()=>{
      say('tabs','tabs_3',103)
      say('tabs','tabs_same',60)
      dispatchEvent(new Event('pagehide'))
    })
    assert.equal(await fault.evaluate(()=>names().includes('msg:tabs')),false)
    await fault.evaluate(()=>{
      say('tabs','again',702)
      say('late-room','backfill',5)
      dispatchEvent(new Event('pagehide'))
    })
    const result=await fault.evaluate(()=>{
      const {list}=read(), entry=list.find(e=>e.convId==='tabs')
      return [entry?.mid,entry?.n,list.at(-1).mid,list.every((v,i)=>!i||list[i-1].at>=v.at)]
    })
    assert.deepEqual(result,['again',1,'backfill',true])
    console.log('✓ four-tab overlaps, follow-ups and concurrent dismissals with and without Web Locks')
  } finally {await Promise.all(tabs.slice(1).map(p=>p.close()))}
  await fault.evaluate(()=>{
    Object.defineProperty(navigator,'locks',{configurable:true,value:undefined})
    say('older-browser','safe')
  })
  await fault.waitForFunction(()=>names()?.includes('msg:older-browser'))
  await fault.evaluate(()=>{
    say('old-scope','stale')
    document.dispatchEvent(new Event('yw:owner-leaving'))
    dispatchEvent(new Event('pagehide'))
  })
  assert.equal(await fault.evaluate(()=>names().includes('msg:old-scope')),false)
  console.log('✓ same-key bursts stay ordered, the fallback works and an expired owner cannot flush')
  // The local API can settle after a switch even when an abort signal
  // was sent. A late call must not open over another account or panel.
  for (const action of ['switch','reopen','leave','twice','dismiss','front','clear','hide']) {
    const nav=await browser.newPage()
    try {
      await shell(nav)
      const result=await nav.evaluate(async action=>{
        const deadline=async promise=>{
          let timer
          try {
            return await Promise.race([promise,new Promise((_,fail)=>{
              timer=setTimeout(()=>fail(new Error('Notification navigation did not settle: '+action)),8000)
            })])
          } finally { clearTimeout(timer) }
        }
        const finish=()=>new Promise(resolve=>setTimeout(resolve,0))
        const seen=[],waiting=[]
        let begin,complete
        const started=new Promise(ok=>{begin=ok})
        const opened=new Promise(ok=>{complete=ok})
        WarmthOS.nav=id=>seen.push(id)
        WarmthOS.openApp=id=>{seen.push(id);complete()}
        window.WarmthIsland={openConv:id=>seen.push(id)}
        WarmthNotify.open('n')
        await finish()
        window.fetch=async (url,init={})=>{
          if(url.startsWith('/api/characters')) return Response.json({id:'r',name:'小雨'})
          if(url.startsWith('/api/calls/') || url.includes('conversations')) {
            if(action==='reopen' && url.startsWith('/api/calls/')) return Response.json({status:'missed'})
            return new Promise(resolve=>{
              waiting.push({resolve,signal:init.signal,url})
              begin()
            })
          }
          return Response.json([])
        }
        notify({type:'call',callId:'held-'+action,characterId:'r'})
        const click=()=>document.querySelector('.wos-nc-card[data-id^="call:"] [data-a=open]').click()
        click()
        if(action==='twice') click()
        await deadline(started)
        if(action==='switch') document.querySelector('[data-v=c][role=tab]').click()
        if(action==='reopen') WarmthNotify.open('c')
        if(action==='dismiss') document.querySelector('.wos-nc-card [data-a=del]').click()
        if(action==='clear') document.querySelector('[data-a=clear]').click()
        if(action==='hide') dispatchEvent(new Event('pagehide'))
        if(action==='front'){
          document.body.appendChild(document.createElement('section')).className='wos-win top'
          dispatchEvent(new Event('wos:front'))
        }
        if(action==='leave') document.dispatchEvent(new Event('yw:owner-leaving'))
        const held=waiting.splice(0)
        for(const q of held)q.resolve(Response.json(q.url.includes('conversations')?[{id:'other',type:'direct',members:['r']}]:{status:'active'}))
        if(action==='twice') await deadline(opened)
        await finish()
        return [held.length,held[0]?.signal?.aborted??null,seen,WarmthNotify.isOpen()]
      },action)
      if(action==='twice') assert.deepEqual(result,[1,false,['#/call/held-twice'],false])
      else assert.deepEqual(result,[1,true,[],action!=='leave'],action)
    }finally{await nav.close()}
  }
  console.log('✓ held call and direct lookups stop on panel or account change and ignore double taps')
  const legacy=await browser.newPage()
  try {
    await shell(legacy)
    assert.deepEqual(await legacy.evaluate(async()=>{
      delete window.__yuwenLocal
      const calls=[]
      window.fetch=async (url,options={})=>{
        if(url.startsWith('/api/conversations')) {
          calls.push([url,!!options.headers])
          return Response.json([{id:'room',type:'group',title:'相容群組',unread:1}])
        }
        return Response.json([])
      }
      say('room','legacy')
      WarmthNotify.open('n')
      return calls
    }),[['/api/conversations',false]])
    await legacy.waitForFunction(()=>document.querySelector('.wos-nc-card b')?.textContent.includes('相容群組'))
  } finally {await legacy.close()}
  const calendar=await browser.newPage({timezoneId:'America/New_York'})
  try {
    await shell(calendar)
    await calendar.clock.setFixedTime(new Date('2026-03-09T03:59:45Z'))
    await calendar.evaluate(()=>{
      say('early','mar7',Date.parse('2026-03-08T04:30:00Z'))
      say('late','mar8',Date.now()-5000)
      WarmthNotify.open('n')
    })
    await calendar.waitForFunction(()=>document.querySelector('.wos-nc-card b')?.textContent==='小雨')
    await calendar.evaluate(()=>{window.heldRow=document.querySelector('.wos-nc-card')})
    const checkDate=()=>calendar.evaluate(()=>{
      document.dispatchEvent(new Event('visibilitychange'))
      const node=document.querySelector('.wos-nc-card')
      return {
        headings:[...document.querySelectorAll('.wos-nc-day')].map(n=>n.textContent),
        same:node===heldRow,
        time:node.querySelector('time').textContent,
        label:node.querySelector('[data-a=open]').getAttribute('aria-label')
      }
    })
    assert.deepEqual((await checkDate()).headings,['今天','昨天'])
    await calendar.clock.setFixedTime(new Date('2026-03-09T04:01:00Z'))
    const after=await checkDate()
    assert.deepEqual(after.headings,['昨天','3 月 7 日'])
    assert.equal(after.same,true)
    assert.equal(after.time,'1 分鐘前')
    assert.match(after.label,/mar8，1 分鐘前/)
    await calendar.clock.setFixedTime(new Date('2026-11-02T05:01:00Z'))
    await calendar.evaluate(()=>say('autumn','nov1',Date.parse('2026-11-01T04:30:00Z')))
    const autumn=await checkDate()
    assert.equal(autumn.headings[0],'昨天')
    assert.equal(autumn.time,'昨天 00:30')
    console.log('✓ timestamps stay current on a 23 / 25 hour day without replacing the card')
  } finally {await calendar.close()}
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  srv.close()
}
