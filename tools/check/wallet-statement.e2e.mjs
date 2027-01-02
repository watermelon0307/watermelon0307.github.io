// Disposable local profile. No external model request or real balance.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const {page,base,browser,srv}=await localBrowser({width:320,height:692})
const errors=[]
page.setDefaultTimeout(22000)
page.on('pageerror',error=>errors.push(error.name))
await page.addInitScript(()=>{
  if(top!==window)return
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
  sessionStorage.setItem('warmth.intro.session','1')
  if(!localStorage.getItem('yowen_session')){
    const data={'warmth.beta.welcome.v1':1,'warmth.intro.v2':1,'warmth.intro.seen':1,
      'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.localDraft.42':'草稿保存',
      yowen_supabase_auth_v1:JSON.stringify({refresh_token:'fixture',user:{id:'u_test'}}),
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})}
    for(const [k,v] of Object.entries(data))localStorage.setItem(k,v)
  }
})

try {
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:35000})
  await page.evaluate(()=>{
    window.checks=[]
    window.operations=0
    const unexpected=()=>{++window.operations;throw Error('unexpected write')}
    // No live account, no order, no charges. Only let the read-only
    // wallet calls complete in a controlled order.
    const q={items:[],tier:'free',limits:{},used:{}}
    window.YWOfficial={...window.YWOfficial,base:location.origin,signedIn:true,plans:async()=>null,
      quota:async()=>q,status:async()=>({ready:true}),tasks:async()=>({tasks:[]}),
      order:unexpected,buyQpack:unexpected,spend:unexpected,
      wallet:async limit=>{
        checks.push(limit)
        if(window.phase==='failed')throw Error('temporary read failure')
        const wallet={coins:400,paid:350,bonus:50,tx:Array.from({length:200},(_,i)=>{
          const kind=i%2?'chat':'voice'
          return {kind,amount:-4,bonus:[0,-1,-4,0][i%4],balance:400+4*i,ref:kind+':test-'+i,
            created_at:new Date(1780700000000-i*60000).toISOString(),note:'本機測試 '+i}
        })}
        if(window.phase==='changed'){
          wallet.voiceRecovery={pending:1}
          wallet.tx[1].amount=-7
          wallet.tx.pop()
          wallet.tx.unshift({...wallet.tx[0],note:'最新測試',ref:'voice:add',balance:400})
        }
        return wallet
      }}
    WarmthOS.nav('Store.html#wallet-chat-bill')
  })
  const holder=page.locator('iframe[src*="Store.html"]').last()
  await holder.waitFor()
  const store=await (await holder.elementHandle()).contentFrame()
  const list=store.locator('#sttxl')
  const waitRows=length=>store.waitForFunction(length=>{
    const target=document.getElementById('sttxl')
    return target && !target.hasAttribute('aria-busy') && target.querySelectorAll('.st-li.tx').length===length
  },length,{timeout:16000})
  await waitRows(100)
  // A finger can land before the opening transition completes. With a
  // small viewport the footer must be in the same place at either end.
  const motion=await list.evaluate(async el=>{
    const sheet=el.closest('.st-sheet')
    const enter=sheet.getAnimations().find(anim=>anim.animationName==='stTxEnter')
    if(!enter)throw Error('Missing statement transition')
    const ok=sheet.querySelector('[data-s="close"]')
    const frames=[]
    enter.pause()
    try {
      const duration=enter.effect.getComputedTiming().duration
      for(const fraction of [0,.25,.5,1]){
        enter.currentTime=duration*fraction
        const {left,top,width,height}=ok.getBoundingClientRect()
        const x=left+width/2, y=top+height/2
        frames.push({x,y,hit:ok.contains(document.elementFromPoint(x,y)),height})
      }
    } finally {enter.finish()}
    return frames
  })
  console.log('Close target',motion)
  for(const f of motion){
    assert.ok(f.hit && f.height>=44)
    assert.ok(Math.abs(f.x-motion[0].x)<.5 && Math.abs(f.y-motion[0].y)<.5,'Statement moved during press')
  }
  const all=store.locator('[data-s="txf"][data-k="all"]')
  await all.click()
  await waitRows(200)
  // Keep a reference to the visible receipt, an expanded detail and the
  // scroll container itself. A fresh copy of the same data is not an edit.
  const initial=await list.evaluate(el=>{
    const detail=el.querySelectorAll('details')[28]
    detail.open=true
    detail.scrollIntoView({block:'center'})
    window.kept={first:el.firstElementChild,detail,scroll:el.scrollTop}
    return {
      count:el.querySelectorAll('*').length,
      coins:el.querySelectorAll('.rc3').length,
      layers:el.querySelectorAll('.ed,.ba').length,
      chars:el.innerHTML.length,
      scroll:el.scrollTop
    }
  })
  console.log('200 records',initial)
  assert.ok(initial.coins===250 && initial.scroll>0)
  const before=await page.evaluate(()=>checks.length)
  await store.locator('[data-s="txretry"]').click()
  await page.waitForFunction(n=>checks.length>n,before)
  await waitRows(200)
  const after=await list.evaluate(el=>({
    same:kept.first===el.firstElementChild,open:kept.detail.isConnected && kept.detail.open,
    scroll:Math.abs(el.scrollTop-kept.scroll)<2
  }))
  console.log('retained after recheck',after)
  const refresh=async phase=>{
    const before=await page.evaluate(next=>{window.phase=next;return checks.length},phase)
    await store.locator('[data-s="txretry"]').click()
    await page.waitForFunction(n=>checks.length>n,before)
    await waitRows(200)
  }
  const marks=await list.evaluate(el=>['paid','free'].map(key=>{
    const icon=el.querySelector('.tx-thumb.'+key+' > .fa > i')
    return icon && getComputedStyle(icon).backgroundImage.startsWith('url("data:image/svg+xml')
  }))
  assert.deepEqual(marks,[true,true])
  // A new entry displaces the last one, an amount changes, and a notice
  // arrives. Keep unrelated visible records and avoid showing stale data.
  await list.evaluate(()=>{kept.y=kept.detail.getBoundingClientRect().top})
  await refresh('changed')
  const change=await list.evaluate(el=>{
    const rows=el.querySelectorAll('.st-li.tx')
    return {
      first:rows[0].textContent.includes('最新測試'),
      next:rows[1]===kept.first,
      amount:rows[2].querySelector('span.tx').textContent,
      notice:!!el.querySelector('[role="status"]'),
      open:kept.detail.isConnected && kept.detail.open,
      stable:Math.abs(kept.detail.getBoundingClientRect().top-kept.y)<2,
      dropped:!el.textContent.includes('本機測試 199')
    }
  })
  console.log('read-only changes',change)
  assert.deepEqual(change,{first:true,next:true,amount:'−7',notice:true,open:true,stable:true,dropped:true})
  await refresh('failed')
  await refresh('failed')
  assert.equal(await list.locator('[role="alert"]').count(),1)
  assert.equal(await list.locator('.st-li.tx details[open]').count(),1)
  await refresh('original')
  assert.equal(await list.locator('[role="alert"],[role="status"]').count(),0)
  assert.equal(await list.locator('.st-li.tx details[open]').count(),1)
  assert.ok(await list.evaluate(el=>el.firstElementChild===kept.first && Math.abs(kept.detail.getBoundingClientRect().top-kept.y)<2))
  // Simulate a repeated dismissal followed by an immediate reopen before
  // the outgoing transition has ended. Old timers cannot touch new data.
  const reopened=await store.evaluate(async()=>{
    const close=document.querySelector('.st-sheet [data-s="close"]')
    close.click()
    close.click()
    const launch=document.querySelector('[data-s="chatbill"]')||document.querySelector('[data-s="txlist"]')
    if(!launch)throw Error('missing read-only statement entry')
    launch.click()
    const reopened=document.getElementById('sttxl')
    await new Promise(ok=>setTimeout(ok,420))
    return !!reopened && reopened.isConnected && !reopened.closest('[hidden]')
  })
  console.log('reopened',reopened)
  assert.equal(reopened,true,'Dismissal of an older dialog must not close the new one')
  assert.deepEqual(after,{same:true,open:true,scroll:true})
  assert.equal(initial.layers,0,'Static rows must not duplicate 3D edges and back faces')
  assert.ok(initial.count<3500)
  assert.equal(await page.evaluate(()=>operations),0)
  assert.deepEqual(errors,[])
  console.log('✓ Stable read-only statement, retained position, compact icons, rapid dismiss and reopen')
}finally{await browser.close();srv.close()}
