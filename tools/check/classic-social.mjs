import assert from 'node:assert/strict'

// Called only in the temporary, network-isolated browser used for classic views.
// The source of the posts and cursors is the app's own local SQLite database.
export async function seedClassicSocial(page) {
  await page.evaluate(async()=>{
    const native=window.fetch
    window.socialRequests=[]
    window.fetch=async(input,init)=>{
      const url=new URL(input.url||input,location.href)
      if(url.pathname.startsWith('/api/angel/'))window.socialRequests.push(url.pathname+url.search)
      if(url.pathname==='/api/angel/posts' && url.searchParams.has('beforeId')){
        if(window.failMore){window.failMore=false;return new Response('',{status:503})}
        if(window.holdMore){
          const response=await native.call(window,input,init)
          window.moreSignal=init.signal
          await new Promise(ok=>{window.releaseMore=ok})
          return response
        }
      }
      return native.call(window,input,init)
    }
    for(let i=0;i<33;i++){
      const res=await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({content:'簷下測試信箋 '+String(i).padStart(2,'0')})})
      if(!res.ok)throw Error('seed '+res.status)
    }
  })
}
export async function verifyClassicSocial(page,go,matches) {
  const content=page.locator('#root .page.angel')
  const locate=async word=>page.waitForFunction(word=>document.querySelector('#root .page.angel')?.textContent.includes(word),word)
  async function ready(path,title){
    await matches(path,title)
    // Most of these titles also occur in the permanent navigation bar.
    // Wait for React to replace the actual page, not just the location.
    await page.waitForFunction(([path,title])=>location.hash==='#'+path &&
      document.querySelector('#root .page.angel .an-top h1')?.textContent===title,[path,title])
  }
  await ready('/feed/me','我的主頁')
  await locate('簷下測試信箋 32')
  assert.equal((await content.textContent()).match(/簷下測試信箋 /g)?.length,30)
  const older=content.getByRole('button',{name:'載入更多',exact:true})
  await locate('≥30 貼文')
  await page.evaluate(()=>{window.failMore=true})
  await older.click()
  await locate('暫時無法讀取貼文')
  assert.equal((await content.textContent()).match(/簷下測試信箋 /g)?.length,30)
  await content.getByRole('button',{name:'重新讀取',exact:true}).click()
  await locate('簷下測試信箋 00')
  await locate('33 貼文')
  assert.equal((await content.textContent()).match(/簷下測試信箋 /g)?.length,33)
  assert.equal(await older.count(),0)
  const calls=await page.evaluate(()=>socialRequests.filter(path=>path.startsWith('/api/angel/posts?tab=mine')))
  const more=calls.filter(url=>url.includes('&beforeId='))
  assert.equal(more.length,2)
  assert.equal(more[0],more[1])
  assert.equal(calls.filter(url=>!url.includes('&before=')).length,1)
  await page.evaluate(async()=>{
    socialRequests.length=0
    const responses=await Promise.all(Array.from({length:12},(_,i)=>
      fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({content:'新篇章 '+i})})))
    if(responses.some(r=>!r.ok))throw Error('publish to local database')
  })
  await locate('新篇章 11')
  await locate('≥30 貼文')
  const reads=await page.evaluate(()=>socialRequests.filter(p=>p==='/api/angel/posts?tab=mine').length)
  assert.ok(reads>0 && reads<12,String(reads))
  await page.evaluate(()=>{window.holdMore=true})
  await older.evaluate(el=>{el.click();el.click()})
  await page.waitForFunction(()=>window.releaseMore)
  await go('/feed/saved')
  await locate('收藏喜歡的貼文')
  assert.deepEqual(await page.evaluate(()=>[moreSignal.aborted,socialRequests.filter(p=>p.includes('&beforeId=')).length]),[true,1])
  await page.evaluate(async()=>{
    window.holdMore=false;releaseMore()
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))
  })
  assert.doesNotMatch(await content.textContent(),/簷下測試信箋|新篇章/)
  console.log('PASS one profile read, retry, stale cursor cancelled, 12 new posts in',reads,'refreshes')
  for(const [path,title] of [['/feed/saved','收藏庫'],['/feed/notes','通知中心'],
    ['/feed/clubs','興趣社團'],['/feed/messages','訊息中心'],['/feed/settings','設定與管理'],
    ['/feed/explore','探索話題'],['/feed','動態廣場']]){
    await go(path)
    await ready(path,title)
  }
  await locate('簷下測試信箋 32')
  // Search twice while the first successful response is still held. No
  // unfiltered feed, previous matches or page navigation during the swap.
  const searchPath=word=>'/feed/explore?q='+encodeURIComponent(word)
  await page.evaluate(()=>{
    window.sessionMarker='keep'
    socialRequests.length=0
    const local=window.fetch
    window.fetch=async(input,init)=>{
      const url=new URL(input.url||input,location.href)
      if(url.pathname!=='/api/angel/search')return local(input,init)
      if(window.blockSearch){window.blockSearch=false;return new Response('',{status:503})}
      const response=await local(input,init)
      if(url.searchParams.get('q')==='新篇章 11' && !window.releaseSearch){
        window.searchSignal=init.signal
        await new Promise(ok=>{window.releaseSearch=ok})
      }
      return response
    }
  })
  // Separate the browser URL change from router delivery. A notification
  // in this gap must not schedule another request for the outgoing tab.
  await page.evaluate(async next=>{
    history.replaceState(history.state,'','#'+next)
    const result=await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({content:'頁面切換中的通知'})})
    if(!result.ok)throw Error('publish between routes')
    await new Promise(resolve=>setTimeout(resolve,160))
    window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}))
  },searchPath('新篇章 11'))
  await locate('搜尋中…')
  await page.waitForFunction(()=>window.releaseSearch)
  assert.doesNotMatch(await content.textContent(),/簷下測試信箋/)
  assert.equal(await content.locator('button[aria-label="收藏"]').count(),0)
  await go(searchPath('簷下測試信箋 01'))
  const save=content.locator('button[aria-label="收藏"]')
  await save.waitFor()
  assert.equal(await page.evaluate(()=>searchSignal.aborted),true)
  await page.evaluate(()=>releaseSearch())
  assert.equal(await content.locator('input[aria-label="搜尋社群"]').inputValue(),'簷下測試信箋 01')
  assert.equal(await save.getAttribute('aria-pressed'),'false')
  await save.click()
  await content.locator('button[aria-label="收藏"][aria-pressed="true"]').waitFor()
  assert.equal(await page.evaluate(()=>window.sessionMarker),'keep')
  assert.equal(await page.evaluate(()=>socialRequests.filter(p=>p.startsWith('/api/angel/posts?tab=all')).length),0)
  await page.evaluate(()=>{window.blockSearch=true})
  await go(searchPath('新篇章 11'))
  await locate('暫時無法搜尋社群')
  assert.doesNotMatch(await content.textContent(),/簷下測試信箋/)
  await content.getByRole('button',{name:'重新搜尋',exact:true}).click()
  await save.waitFor()
  await go('/feed/saved')
  await locate('簷下測試信箋 01')
  assert.doesNotMatch(await content.textContent(),/新篇章/)
  console.log('PASS stale search discarded, saved item updated in place, local retry and persisted collection')
  console.log('PASS classic ANGEL.NET profile, 33 saved local posts, pagination, eight views')
}
