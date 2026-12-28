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
  await matches('/feed/me','我的主頁')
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
    await matches(path,title)
    await locate(title)
  }
  await locate('簷下測試信箋 32')
  console.log('PASS classic ANGEL.NET profile, 33 saved local posts, pagination, eight views')
}
